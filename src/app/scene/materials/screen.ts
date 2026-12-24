/**
 * La pantalla del aparato (PLAN §4.5, §4.6 y fase 6): el modelo de pantalla del instrumento pintado
 * en una textura de canvas, en ámbar sobre negro, como la del instrumento HTML. Desde la fase 11
 * («Marfil») es plana, de matriz de puntos: la rejilla la pone el *shader*.
 *
 * Ocupa todo el ancho (revisión del bloque C, hallazgo 1): arriba, el texto grande. En la pantalla
 * principal, debajo, un carril por capa con su forma de onda y su medidor (PLAN §0.2). El texto y
 * las formas de onda se pintan en la textura solo cuando cambian. Lo que se mueve con el audio (el
 * cabezal de cada carril y los medidores) lo pinta el *shader* de la pantalla con unos *uniforms*,
 * sin volver a subir la textura a cada fotograma.
 *
 * De cerca (el encuadre «Controles»), la principal deja los carriles y da a dos filas cortas todo
 * el alto: el estado se lee en el propio aparato (fase 13).
 *
 * En reposo (`restingDisplay`: recién abierto, sin nada grabado), un rótulo: «torno» en grande, en
 * una matriz de puntos gruesa de 9 filas, que se lee desde la portada (revisión de estrategia,
 * punto 2). Al primer cambio, la lectura entera.
 */
import {
  Color,
  type CanvasTexture,
  type Material,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import {
  INSTRUMENT_CONTENT,
  LAYER_COUNT,
  menuWindow,
  restingDisplay,
  SCREEN,
  type DisplayModel,
} from '../../instrument';
import type { Waveform } from '../options';
import { PALETTE } from './palette';
import { canvas, canvasTexture, MONO } from './textures';

/** Una fila de texto: a la izquierda y, si hay, a la derecha; `size`, su alto relativo. */
export interface ScreenRow {
  readonly left: string;
  readonly right: string;
  readonly size: number;
  /** La fila elegida del menú, invertida (fósforo de fondo). */
  readonly inverted: boolean;
  /** Los títulos, a media luz. */
  readonly dim: boolean;
}

/** La letra de las filas. */
interface ScreenType {
  /** Su alto, en fracción del de la fila. */
  readonly font: number;
  /** Lo que se estrecha, como mucho, una fila que no cabe a lo ancho, antes de encogerse (1, nada). */
  readonly narrowest: number;
}

/** Lo que se pinta: las filas de texto y, en la pantalla principal, los carriles de las capas. */
export interface ScreenText extends ScreenType {
  readonly rows: readonly ScreenRow[];
  readonly lanes: boolean;
}

/** Lo que enseña el carril de una capa. */
export interface ScreenLane {
  readonly waveform: Waveform;
  /** Tiene sonido. */
  readonly active: boolean;
  readonly muted: boolean;
  readonly selected: boolean;
}

/**
 * Dónde va cada cosa, en fracciones del ancho (x) y del alto (y) de la textura, con y hacia abajo.
 * El *shader* usa las mismas cifras.
 */
export const SCREEN_LAYOUT = {
  padX: 0.025,
  padY: 0.07,
  /** En la pantalla principal, el texto llega hasta aquí; debajo van los carriles. */
  textBottom: 0.66,
  lanesTop: 0.71,
  lanesBottom: 0.93,
  /** Hueco entre carriles, en fracción del ancho. */
  laneGap: 0.014,
  /** El medidor ocupa el final de cada carril; la forma de onda llega hasta `waveEnd`. */
  waveEnd: 0.86,
  meterStart: 0.9,
} as const;

/** La letra de siempre, con aire; una fila que no cabe se encoge. */
const FAR_TYPE: ScreenType = { font: 0.74, narrowest: 1 };
/**
 * La letra de «Controles», apurada: son mayúsculas, y a lo alto queda aire. La cámara mira la pantalla
 * inclinada y la letra se ve más ancha que alta, así que una fila que no cabe primero se estrecha:
 * vuelve a su proporción y sigue ocupando todo su alto (fase 13).
 */
const CLOSE_TYPE: ScreenType = { font: 0.95, narrowest: 0.8 };
/** Lo que separa los datos de una línea de la pantalla («CAPA 1 · BATERÍA · ALFAR»). */
const SEPARATOR = ' · ';
const CATEGORIES: readonly string[] = Object.values(INSTRUMENT_CONTENT.menu.categories);
/** Filas del menú que caben a la vez: la elegida y la siguiente (o la anterior, al final). */
export const VISIBLE_MENU_ROWS = 2;

/** El ancho de un carril y el paso de uno al siguiente, en fracción del ancho. */
export function laneGeometry(): {
  readonly x0: number;
  readonly width: number;
  readonly step: number;
} {
  const { padX, laneGap } = SCREEN_LAYOUT;
  const width = (1 - 2 * padX - (LAYER_COUNT - 1) * laneGap) / LAYER_COUNT;
  return { x0: padX, width, step: width + laneGap };
}

function row(left: string, right = '', size = 1, inverted = false, dim = false): ScreenRow {
  return { left, right, size, inverted, dim };
}

/**
 * La principal, de cerca: la capa con su sonido y el tempo; debajo, el estado y la toma. Lo mismo
 * que de lejos menos la categoría del sonido (la lectura de debajo del aparato la dice), repartido
 * en dos filas de un largo parecido: en una de 30 letras, el estado no pasaba de 9 px.
 */
function closeRows({ lines: [transport = '', layer = ''], status }: DisplayModel): ScreenRow[] {
  const [tempo = '', ...state] = transport.split(SEPARATOR);
  const sound = layer.split(SEPARATOR).filter((part) => !CATEGORIES.includes(part));
  return [row(sound.join(SEPARATOR), tempo), row(state.join(SEPARATOR), status)];
}

/**
 * Lo que dice la pantalla, en filas: en la principal, la capa elegida en grande y, debajo, el
 * tempo con el estado (con `close`, las de `closeRows`, sin los carriles); en el menú, el título y
 * una ventana de dos filas alrededor de la elegida.
 */
export function screenText(display: DisplayModel, close = false): ScreenText {
  switch (display.mode) {
    case 'main':
      if (close) return { ...CLOSE_TYPE, rows: closeRows(display), lanes: false };
      return {
        ...FAR_TYPE,
        rows: [row(display.lines[1] ?? ''), row(display.lines[0] ?? '', display.status, 0.72)],
        lanes: true,
      };
    case 'menu':
      return {
        ...FAR_TYPE,
        rows: [
          row(display.title, display.status, 0.62, false, true),
          ...menuWindow(display.rows, VISIBLE_MENU_ROWS).map((item) =>
            row(item.label, item.editing ? `‹ ${item.value} ›` : item.value, 1, item.selected),
          ),
        ],
        lanes: false,
      };
    case 'confirm':
      return {
        ...FAR_TYPE,
        rows: [
          ...display.lines.map((line) => row(line, '', 0.9)),
          ...display.rows.map((item) => row(item.label, '', 0.85, item.selected)),
        ],
        lanes: false,
      };
    case 'text':
      return {
        ...FAR_TYPE,
        rows: [
          row(display.title, display.status, 0.62, false, true),
          ...display.lines.map((line) => row(line, '', 0.85)),
        ],
        lanes: false,
      };
  }
}

/** La proporción de la pantalla: su ancho entre su fondo (es plana). */
export function screenAspect(): number {
  return SCREEN.width / SCREEN.depth;
}

/** Los puntos de la matriz: uno cada `DOT_TEXELS` texels de la textura, en las dos direcciones. */
export const DOT_TEXELS = 4;

/**
 * El rótulo de la pantalla en reposo: la palabra y las filas de puntos de la pantalla (las columnas
 * salen de su proporción). Cada letra, de 5 × 7 puntos, con uno de separación.
 */
export const BANNER = { word: 'torno', rows: 9 } as const;
const GLYPH = { width: 5, height: 7, gap: 1 } as const;
/** Las letras de la palabra, de arriba abajo: `#`, punto encendido. Dibujo propio. */
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  t: ['.#...', '.#...', '####.', '.#...', '.#...', '.#..#', '..##.'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  n: ['.....', '.....', '#.##.', '##..#', '#...#', '#...#', '#...#'],
};

/** La rejilla del rótulo: sus columnas y filas de puntos, y los encendidos (columna, fila). */
export interface BannerDots {
  readonly columns: number;
  readonly rows: number;
  readonly lit: readonly (readonly [number, number])[];
}

/** El rótulo en la rejilla de la pantalla: la palabra, centrada. */
export function bannerDots(aspect = screenAspect()): BannerDots {
  const rows = BANNER.rows;
  const columns = Math.round(rows * aspect);
  const letters = [...BANNER.word];
  const width = letters.length * (GLYPH.width + GLYPH.gap) - GLYPH.gap;
  const left = Math.floor((columns - width) / 2);
  const top = Math.floor((rows - GLYPH.height) / 2);
  const lit: [number, number][] = [];
  letters.forEach((letter, k) => {
    (GLYPHS[letter] ?? []).forEach((line, y) => {
      [...line].forEach((cell, x) => {
        if (cell === '#') lit.push([left + k * (GLYPH.width + GLYPH.gap) + x, top + y]);
      });
    });
  });
  return { columns, rows, lit };
}

/** Lo que se ve del rótulo entre punto y punto, y de los puntos apagados (fracción de un encendido). */
const BANNER_OFF = 0.1;

/** Cómo cabe una fila a lo ancho sin cortarse: cuánto se estrecha y, después, cuánto se encoge. */
export function fitRow(
  needed: number,
  width: number,
  narrowest: number,
): { readonly stretch: number; readonly shrink: number } {
  const stretch = Math.min(1, Math.max(narrowest, width / needed));
  return { stretch, shrink: Math.min(1, width / (needed * stretch)) };
}

/**
 * El alto de la letra de la primera fila, en fracción del alto de la pantalla (antes de encogerla
 * si no cabe a lo ancho): con el alto de la pantalla en píxeles, el cuerpo de letra que se ve.
 */
export function firstRowFont(text: ScreenText): number {
  const { padY, textBottom } = SCREEN_LAYOUT;
  const area = (text.lanes ? textBottom : 1 - padY) - padY;
  const total = text.rows.reduce((sum, row) => sum + row.size, 0);
  const first = text.rows[0];
  return first && total > 0 ? (text.font * area * first.size) / total : 0;
}

/** Lo que identifica lo que se pinta: si no cambia, no se repinta. */
function signature(text: ScreenText, lanes: readonly ScreenLane[], banner: boolean): string {
  return JSON.stringify([
    banner || text,
    !banner && text.lanes ? lanes.map((lane) => [lane.active, lane.muted, lane.selected]) : null,
  ]);
}

export class ScreenPainter {
  readonly texture: CanvasTexture;
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  #signature = '';
  #waveforms: readonly Waveform[] = [];
  /** La letra más pequeña de lo último pintado, ya encogida si no cabía (fracción del alto). */
  #smallestFont = 0;
  /** Lo último pintado lleva carriles. */
  #lanes = false;
  /** Lo último pintado es el rótulo de reposo. */
  #banner = false;

  constructor(height = 256) {
    const width = Math.round((height * screenAspect()) / 64) * 64;
    const { element, context } = canvas(width, height);
    this.#canvas = element;
    this.#context = context;
    this.texture = canvasTexture(element, 'pantalla');
  }

  /** El alto de la letra de la fila más pequeña de lo que se ve, en fracción del alto. */
  get smallestFont(): number {
    return this.#smallestFont;
  }

  /** Lo que se ve lleva los carriles de las capas (la pantalla principal). */
  get lanes(): boolean {
    return this.#lanes;
  }

  /** Lo que se ve es el rótulo de reposo (con su matriz de puntos gruesa). */
  get banner(): boolean {
    return this.#banner;
  }

  /**
   * Pinta la pantalla si ha cambiado lo que dice o sus carriles; dice si lo ha hecho. Con `close`,
   * como se ve de cerca (`screenText`).
   */
  paint(display: DisplayModel, lanes: readonly ScreenLane[], close = false): boolean {
    const banner = restingDisplay(display);
    const text = screenText(display, close);
    const waveforms = lanes.map((lane) => lane.waveform);
    const sameWaves =
      waveforms.length === this.#waveforms.length &&
      waveforms.every((wave, i) => wave === this.#waveforms[i]);
    const next = signature(text, lanes, banner);
    if (next === this.#signature && (sameWaves || banner || !text.lanes)) return false;
    this.#signature = next;
    this.#waveforms = waveforms;
    this.#banner = banner;
    this.#lanes = !banner && text.lanes;
    const { width, height } = this.#canvas;
    const context = this.#context;
    context.fillStyle = PALETTE.screen;
    context.fillRect(0, 0, width, height);
    if (banner) {
      this.#paintBanner();
      this.#smallestFont = GLYPH.height / BANNER.rows;
      this.texture.needsUpdate = true;
      return true;
    }
    const { padX, padY, textBottom } = SCREEN_LAYOUT;
    const top = padY * height;
    const bottom = (text.lanes ? textBottom : 1 - padY) * height;
    const total = text.rows.reduce((sum, row) => sum + row.size, 0);
    let y = top;
    const sizes = text.rows.map((row) => {
      const rowHeight = ((bottom - top) * row.size) / total;
      const size = this.#row(row, text, padX * width, y, width * (1 - 2 * padX), rowHeight);
      y += rowHeight;
      return size;
    });
    this.#smallestFont = sizes.length > 0 ? Math.min(...sizes) / height : 0;
    if (text.lanes) lanes.forEach((lane, i) => this.#lane(lane, i));
    this.texture.needsUpdate = true;
    return true;
  }

  /** El rótulo: cada punto, una celda de la rejilla (el *shader* la pinta redonda). */
  #paintBanner(): void {
    const context = this.#context;
    const { width, height } = this.#canvas;
    const { columns, rows, lit } = bannerDots(width / height);
    const cellX = width / columns;
    const cellY = height / rows;
    context.fillStyle = PALETTE.phosphor;
    // Los apagados, a media luz: la matriz entera se adivina.
    context.globalAlpha = BANNER_OFF;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
    for (const [x, y] of lit) {
      context.fillRect(
        Math.round(x * cellX),
        Math.round(y * cellY),
        Math.ceil(cellX),
        Math.ceil(cellY),
      );
    }
  }

  /** Pinta una fila y devuelve el cuerpo de su letra (su alto), en texels. */
  #row(
    row: ScreenRow,
    { font, narrowest }: ScreenType,
    x: number,
    y: number,
    width: number,
    height: number,
  ): number {
    const context = this.#context;
    let size = Math.round(height * font);
    context.font = `500 ${size}px ${MONO}`;
    const gap = size;
    const needed =
      context.measureText(row.left).width +
      (row.right ? gap + context.measureText(row.right).width : 0);
    const { stretch, shrink } = fitRow(needed, width, narrowest);
    if (shrink < 1) {
      size = Math.floor(size * shrink);
      context.font = `500 ${size}px ${MONO}`;
    }
    if (row.inverted) {
      context.fillStyle = PALETTE.phosphor;
      context.fillRect(x - height * 0.12, y + height * 0.08, width + height * 0.24, height * 0.84);
    }
    context.fillStyle = row.inverted ? PALETTE.screen : PALETTE.phosphor;
    context.globalAlpha = row.dim ? 0.78 : 1;
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    context.save();
    context.translate(x, y + height / 2);
    context.scale(stretch, 1);
    context.fillText(row.left, 0, 0);
    if (row.right) {
      context.textAlign = 'right';
      context.fillText(row.right, width / stretch, 0);
    }
    context.restore();
    context.globalAlpha = 1;
    return size;
  }

  /** El carril de una capa: su forma de onda (a media luz; el *shader* aviva lo ya sonado). */
  #lane(lane: ScreenLane, index: number): void {
    const context = this.#context;
    const { width, height } = this.#canvas;
    const { lanesTop, lanesBottom, waveEnd, meterStart } = SCREEN_LAYOUT;
    const geometry = laneGeometry();
    const x0 = (geometry.x0 + index * geometry.step) * width;
    const laneWidth = geometry.width * width;
    const top = lanesTop * height;
    const laneHeight = (lanesBottom - lanesTop) * height;
    const middle = top + laneHeight / 2;
    const waveWidth = laneWidth * waveEnd;
    context.fillStyle = PALETTE.phosphor;
    // La capa elegida, enmarcada.
    if (lane.selected) {
      context.globalAlpha = 0.9;
      const line = Math.max(1, Math.round(height / 128));
      context.strokeStyle = PALETTE.phosphor;
      context.lineWidth = line;
      context.strokeRect(
        x0 - 2 * line,
        top - 2 * line,
        waveWidth + 4 * line,
        laneHeight + 4 * line,
      );
    }
    const peaks = lane.waveform;
    if (lane.active && peaks && peaks.length > 0) {
      context.globalAlpha = lane.muted ? 0.22 : lane.selected ? 0.62 : 0.5;
      const bin = waveWidth / peaks.length;
      for (let i = 0; i < peaks.length; i++) {
        const half = Math.max(0.5, (peaks[i]! * laneHeight) / 2);
        context.fillRect(x0 + i * bin, middle - half, Math.max(1, bin * 0.8), 2 * half);
      }
    } else {
      // Vacía (o sin forma de onda aún): una raya en el centro.
      context.globalAlpha = 0.25;
      context.fillRect(x0, middle - 0.5, waveWidth, 1);
    }
    // El hueco del medidor: lo llena el *shader*.
    context.globalAlpha = 0.12;
    context.fillRect(x0 + laneWidth * meterStart, top, laneWidth * (1 - meterStart), laneHeight);
    context.globalAlpha = 1;
  }

  dispose(): void {
    this.texture.dispose();
  }
}

/** Los *uniforms* de lo que se mueve en la pantalla: el cabezal y el nivel de cada capa. */
export interface ScreenOverlay {
  /** Los carriles se ven (la pantalla principal). */
  setLanes(on: boolean): void;
  /** Se ve el rótulo de reposo: la matriz de puntos pasa a la gruesa de `bannerDots`. */
  setBanner(on: boolean): void;
  /** Por dónde va cada capa (0–1; negativo: sin cabezal) y su nivel (0–1). */
  set(heads: readonly number[], levels: readonly number[]): boolean;
}

/**
 * Añade al material de la pantalla lo que se mueve con el audio, en su *shader*: el cabezal de cada
 * carril (con lo ya sonado más vivo) y los medidores. Va detrás del mapa emisivo (`three` 0.186:
 * `#include <emissivemap_fragment>`). El ancho de la textura da el grosor del cabezal en texels. Al
 * final, la rejilla de la matriz de puntos: cada texel de luz se ve como un punto redondo; de lejos,
 * cuando los puntos ya no se distinguen, se funde en un gris parejo (sin muaré).
 */
export function screenOverlay(
  material: Material,
  textureWidth: number,
  textureHeight: number,
): ScreenOverlay {
  const fine = { x: textureWidth / DOT_TEXELS, y: textureHeight / DOT_TEXELS };
  const coarse = bannerDots(textureWidth / textureHeight);
  const uniforms = {
    uScreenLanes: { value: 0 },
    /** Los puntos de la matriz a lo ancho y a lo alto, y lo que luce entre punto y punto. */
    uScreenDots: { value: [fine.x, fine.y] },
    uScreenGap: { value: 0.3 },
    uScreenHead: { value: Array.from({ length: LAYER_COUNT }, () => -1) },
    uScreenLevel: { value: Array.from({ length: LAYER_COUNT }, () => 0) },
    uScreenInk: { value: new Color(PALETTE.phosphor) },
  };
  const lane = laneGeometry();
  const { lanesTop, lanesBottom, waveEnd, meterStart } = SCREEN_LAYOUT;
  const number = (value: number) => value.toFixed(5);
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `uniform float uScreenLanes;
uniform vec2 uScreenDots;
uniform float uScreenGap;
uniform float uScreenHead[ ${LAYER_COUNT} ];
uniform float uScreenLevel[ ${LAYER_COUNT} ];
uniform vec3 uScreenInk;
void main() {`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef USE_EMISSIVEMAP
if ( uScreenLanes > 0.5 ) {
  vec2 screenP = vec2( vEmissiveMapUv.x, 1.0 - vEmissiveMapUv.y );
  if ( screenP.y >= ${number(lanesTop)} && screenP.y <= ${number(lanesBottom)} ) {
    for ( int i = 0; i < ${LAYER_COUNT}; i ++ ) {
      float local = ( screenP.x - ( ${number(lane.x0)} + float( i ) * ${number(lane.step)} ) ) / ${number(lane.width)};
      if ( local < 0.0 || local > 1.0 ) continue;
      if ( local < ${number(waveEnd)} ) {
        float head = uScreenHead[ i ];
        if ( head >= 0.0 ) {
          float headX = head * ${number(waveEnd)};
          if ( local < headX ) totalEmissiveRadiance *= 1.6;
          if ( abs( local - headX ) * ${number(lane.width * textureWidth)} < 1.25 ) totalEmissiveRadiance = uScreenInk * emissive;
        }
      } else if ( local > ${number(meterStart)} ) {
        float fill = ( ${number(lanesBottom)} - screenP.y ) / ${number(lanesBottom - lanesTop)};
        if ( fill < uScreenLevel[ i ] ) totalEmissiveRadiance = uScreenInk * emissive;
      }
    }
  }
}
{
  vec2 screenDots = vEmissiveMapUv * uScreenDots;
  float screenDot = 1.0 - smoothstep( 0.3, 0.48, length( fract( screenDots ) - 0.5 ) );
  float screenBlur = clamp( fwidth( screenDots.y ) * 2.0 - 0.6, 0.0, 1.0 );
  totalEmissiveRadiance *= mix( mix( uScreenGap, 1.1, screenDot ), 0.82, screenBlur );
}
#endif`,
      );
  };
  material.customProgramCacheKey = () => `pantalla-carriles-${textureWidth}x${textureHeight}`;
  return {
    setLanes(on) {
      uniforms.uScreenLanes.value = on ? 1 : 0;
    },
    setBanner(on) {
      uniforms.uScreenDots.value = on ? [coarse.columns, coarse.rows] : [fine.x, fine.y];
      // En el rótulo, entre punto y punto, casi negro: los puntos gruesos se ven sueltos.
      uniforms.uScreenGap.value = on ? 0.05 : 0.3;
    },
    set(heads, levels) {
      let changed = false;
      for (let i = 0; i < LAYER_COUNT; i++) {
        const head = heads[i] ?? -1;
        const level = Math.min(1, Math.max(0, levels[i] ?? 0));
        if (uniforms.uScreenHead.value[i] !== head || uniforms.uScreenLevel.value[i] !== level) {
          uniforms.uScreenHead.value[i] = head;
          uniforms.uScreenLevel.value[i] = level;
          changed = true;
        }
      }
      return changed;
    },
  };
}
