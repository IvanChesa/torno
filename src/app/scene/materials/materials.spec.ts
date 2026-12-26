// Las texturas procedurales (ruido periódico, grano del lacado, surcos y moleteado), lo impreso en
// la cubierta y las filas de la pantalla (PLAN §4.6; DISENO.md §7).
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  controlCenter,
  DECK,
  DISC,
  ENGRAVING,
  onVinyl,
  PLACEMENTS,
  type DisplayModel,
  type PlacedControl,
} from '../../instrument';
import { deckPrint, deckSeams, needleDirection, PRINT_AREA, PRINT_MARGIN } from './print';
import {
  ceramicMaps,
  COLOR_MEAN,
  CERAMIC_ROUGHNESS,
  GROOVE_GAPS,
  GROOVE_RINGS,
  grooveMaps,
  grooveSmooth,
  knurlNormal,
  periodicNoise,
} from './procedural';
import {
  BANNER,
  bannerDots,
  firstRowFont,
  fitRow,
  laneGeometry,
  SCREEN_LAYOUT,
  screenAspect,
  ScreenPainter,
  screenText,
  VISIBLE_MENU_ROWS,
} from './screen';

/** Un texto pintado: de dónde a dónde llega en la textura, su cuerpo y cuánto se ha estrechado. */
interface DrawnText {
  readonly text: string;
  readonly from: number;
  readonly to: number;
  readonly size: number;
  readonly stretch: number;
}

/** Un lienzo de mentira, con una fuente de paso fijo (0,6 em): apunta los textos que se pintan. */
function fakeCanvas(): DrawnText[] {
  const drawn: DrawnText[] = [];
  let at = { x: 0, stretch: 1 };
  const saved: (typeof at)[] = [];
  const context = {
    font: '',
    textAlign: 'left',
    fillRect: () => undefined,
    save: () => saved.push(at),
    restore: () => (at = saved.pop()!),
    translate: (x: number) => (at = { ...at, x: at.x + x * at.stretch }),
    scale: (x: number) => (at = { ...at, stretch: at.stretch * x }),
    measureText: (text: string) => ({ width: 0.6 * size() * text.length }),
    fillText(text: string, x: number) {
      const width = context.measureText(text).width * at.stretch;
      const edge = at.x + x * at.stretch;
      const from = context.textAlign === 'right' ? edge - width : edge;
      drawn.push({ text, from, to: from + width, size: size(), stretch: at.stretch });
    },
  };
  const size = () => Number(/([\d.]+)px/.exec(context.font)![1]);
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => context }),
  });
  return drawn;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ruido periódico', () => {
  const size = 64;
  const noise = periodicNoise(size, { period: 4, octaves: 3, seed: 3 });

  it('es determinista y se queda en [−1, 1]', () => {
    expect(periodicNoise(size, { period: 4, octaves: 3, seed: 3 })).toEqual(noise);
    expect(periodicNoise(size, { period: 4, octaves: 3, seed: 4 })).not.toEqual(noise);
    for (const value of noise) expect(Math.abs(value)).toBeLessThanOrEqual(1);
  });

  it('se repite sin junta: el salto del borde es como cualquier otro salto entre vecinos', () => {
    let inside = 0;
    let seam = 0;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size - 1; x++) {
        inside = Math.max(inside, Math.abs(noise[y * size + x + 1]! - noise[y * size + x]!));
      }
      seam = Math.max(seam, Math.abs(noise[y * size]! - noise[y * size + size - 1]!));
    }
    expect(seam).toBeLessThanOrEqual(inside * 1.05);
  });
});

describe('cerámica', () => {
  const maps = ceramicMaps(128);
  const mean = (data: Uint8Array, channel: number) => {
    let sum = 0;
    for (let i = channel; i < data.length; i += 4) sum += data[i]!;
    return sum / (data.length / 4) / 255;
  };

  it('el grano del color varía ±4 % alrededor de su media (y los poros, algo más oscuros)', () => {
    expect(mean(maps.color, 0)).toBeCloseTo(COLOR_MEAN, 1);
    let min = 1;
    let max = 0;
    for (let i = 0; i < maps.color.length; i += 4) {
      min = Math.min(min, maps.color[i]! / 255);
      max = Math.max(max, maps.color[i]! / 255);
    }
    expect(max).toBeLessThanOrEqual(COLOR_MEAN + 0.045);
    expect(min).toBeGreaterThan(COLOR_MEAN - 0.2);
  });

  it('la rugosidad queda en 0,85 ± 0,08', () => {
    const roughness = CERAMIC_ROUGHNESS * mean(maps.roughness, 1);
    expect(roughness).toBeGreaterThan(0.83);
    expect(roughness).toBeLessThan(0.88);
    for (let i = 1; i < maps.roughness.length; i += 4) {
      const value = (CERAMIC_ROUGHNESS * maps.roughness[i]!) / 255;
      expect(value).toBeGreaterThan(0.76);
      expect(value).toBeLessThanOrEqual(CERAMIC_ROUGHNESS);
    }
  });

  it('el mapa normal mira hacia fuera de la superficie (z siempre la mayor)', () => {
    for (let i = 0; i < maps.normal.length; i += 4) {
      expect(maps.normal[i + 2]!).toBeGreaterThan(200);
    }
  });

  it('el moleteado: estrías en V simétricas a lo largo de u', () => {
    const knurl = knurlNormal(32);
    const x = (i: number) => knurl[4 * i]! - 128;
    // Simétricas salvo el redondeo a 8 bits.
    for (let i = 0; i < 16; i++) expect(Math.abs(x(i) + x(31 - i))).toBeLessThanOrEqual(1);
    expect(x(0)).toBeLessThan(0);
  });
});

describe('los surcos del vinilo', () => {
  const size = 512;
  const { color, roughness } = grooveMaps(size);
  // El texel cuyo centro, (i + 0,5) / size, cae justo después de `v`.
  const at = (v: number) => Math.ceil(v * size);

  it('las pausas entre pistas, lisas y más oscuras; los surcos, mates', () => {
    for (const gap of GROOVE_GAPS) {
      const i = at(gap);
      expect(color[4 * i]!).toBeLessThan(color[4 * at(gap + 0.06)]!);
      expect(roughness[4 * i + 1]!).toBeLessThan(roughness[4 * at(gap + 0.06) + 1]!);
    }
  });

  it('surcos finos y apretados (revisión de estrategia): muchos anillos, ninguno grueso', () => {
    const fine = grooveMaps(2048);
    const value = (i: number) => fine.roughness[4 * i + 1]!;
    // Los cambios de sentido de la rugosidad a lo largo del radio: cientos de anillos.
    let turns = 0;
    for (let i = 2; i < 2048; i++) {
      const before = value(i - 1) - value(i - 2);
      const after = value(i) - value(i - 1);
      if (before * after < 0) turns++;
    }
    expect(turns).toBeGreaterThan(200);
    // Lo liso, apenas distinto del surco: el color, a menos de un 10 % de la media.
    const surco: number[] = [];
    for (let i = 0; i < 2048; i++)
      if (!grooveSmooth((i + 0.5) / 2048)) surco.push(fine.color[4 * i]!);
    const mean = surco.reduce((sum, c) => sum + c, 0) / surco.length;
    const smooth = fine.color[4 * Math.ceil(GROOVE_GAPS[0] * 2048)]!;
    expect(smooth / mean).toBeGreaterThan(0.9);
    expect(smooth / mean).toBeLessThan(1);
    // Las tres escalas de anillos, de grueso a fino.
    expect(GROOVE_RINGS.map((ring) => ring.count)).toEqual([40, 170, 700]);
  });
});

describe('lo impreso en la cubierta', () => {
  const marks = deckPrint();
  const points = marks.flatMap((mark) => {
    switch (mark.kind) {
      case 'line':
        return [mark.from, mark.to];
      case 'text': {
        // De punta a punta: cada letra de Plex Mono avanza 0,6 de su tamaño, más el espaciado.
        const letters = mark.text.length;
        const width = mark.size * (0.6 * letters + (mark.tracking ?? 0) * (letters - 1));
        const left = mark.align === 'left' ? mark.at.x : mark.at.x - width / 2;
        return [
          { x: left, z: mark.at.z },
          { x: left + width, z: mark.at.z },
        ];
      }
    }
  });

  it('todo cae en la parte plana de la cubierta, fuera del disco', () => {
    for (const point of points) {
      expect(Math.abs(point.x)).toBeLessThan(PRINT_AREA.width / 2 - PRINT_MARGIN);
      expect(Math.abs(point.z)).toBeLessThan(PRINT_AREA.depth / 2 - PRINT_MARGIN);
      expect(onVinyl(point)).toBe(false);
      expect(Math.hypot(point.x - DISC.center.x, point.z - DISC.center.z)).toBeGreaterThan(
        DISC.radius + 2,
      );
    }
  });

  it('nada se imprime debajo de una pieza (ni de los diales ni de las teclas)', () => {
    for (const point of points) {
      for (const [id, placement] of Object.entries(PLACEMENTS)) {
        if (placement.face !== 'top') continue;
        const center = controlCenter(id as PlacedControl);
        const distance = Math.hypot(point.x - center.x, point.z - center.z);
        expect(distance, `${id} en (${point.x}, ${point.z})`).toBeGreaterThan(placement.footprint);
      }
    }
  });

  it('las juntas van de canto a canto y se juntan; nada impreso las toca', () => {
    const [deep, wide] = deckSeams();
    expect([deep!.from.z, deep!.to.z]).toEqual([-PRINT_AREA.depth / 2, PRINT_AREA.depth / 2]);
    expect(wide!.from.x).toBe(deep!.from.x);
    expect(wide!.to.x).toBe(PRINT_AREA.width / 2);
    for (const point of points) {
      expect(Math.abs(point.x - deep!.from.x)).toBeGreaterThan(PRINT_MARGIN);
      if (point.x > deep!.from.x) {
        expect(Math.abs(point.z - wide!.from.z)).toBeGreaterThan(PRINT_MARGIN);
      }
    }
  });

  it('entre «TORNO» y el primer dial queda aire, casi tanto como mide la palabra (la maqueta)', () => {
    // Revisión de estrategia (22-12), punto 3: a unos 8 mm, el dial le tapaba el final.
    const { x, size, tracking } = ENGRAVING;
    const length = size * (0.6 * 5 + tracking * 4);
    const dial = PLACEMENTS['layer-0'];
    expect(dial.x - dial.footprint - (x + length)).toBeGreaterThan(0.8 * length);
    // Y también hasta el canto izquierdo de la cubierta.
    expect(x + DECK.width / 2).toBeGreaterThan(10);
  });

  it('el número de cada capa, «TORNO» y la escala de 11 marcas del tempo, y nada más', () => {
    const texts = marks.filter((mark) => mark.kind === 'text').map((mark) => mark.text);
    expect(texts.sort()).toEqual(['1', '2', '3', '4', 'TORNO'].sort());
    // Solo las rayas de la escala: la rueda está en el canto y el brazo recorre el vinilo.
    expect(marks.filter((mark) => mark.kind === 'line')).toHaveLength(11);
    expect(marks).toHaveLength(16);
  });

  it('la aguja: a las 12 mira al fondo y a las 3 a la derecha', () => {
    expect(needleDirection(0).z).toBeCloseTo(-1, 10);
    expect(needleDirection(90).x).toBeCloseTo(1, 10);
  });
});

describe('la pantalla', () => {
  const display = (change: Partial<DisplayModel>): DisplayModel => ({
    mode: 'main',
    title: '',
    lines: ['90 BPM · PAUSA', 'CAPA 1 · BATERÍA · ALFAR'],
    rows: [],
    status: 'TOMA LIBRE',
    pilots: [],
    song: false,
    summary: '',
    ...change,
  });

  it('la principal, en todo el ancho: la capa en grande y debajo el tempo con el estado; y los carriles', () => {
    const text = screenText(display({}));
    expect(text.lanes).toBe(true);
    expect(text.rows.map((row) => [row.left, row.right])).toEqual([
      ['CAPA 1 · BATERÍA · ALFAR', ''],
      ['90 BPM · PAUSA', 'TOMA LIBRE'],
    ]);
    expect(text.rows[0]!.size).toBeGreaterThan(text.rows[1]!.size);
  });

  it('de cerca («Controles»), lo mismo en dos filas iguales de grandes, sin carriles ni categoría', () => {
    const rows = (part: Partial<DisplayModel>) =>
      screenText(display(part), true).rows.map((item) => [item.left, item.right]);
    const near = screenText(display({}), true);
    const far = screenText(display({}));
    expect(near.lanes).toBe(false);
    expect(near.rows.map((item) => item.size)).toEqual([1, 1]);
    // El estado, la fila de abajo, mide el doble que de lejos.
    expect(firstRowFont(near)).toBeGreaterThan(2 * 0.72 * firstRowFont(far));
    const lines = (transport: string, layer: string) => ({ lines: [transport, layer] });
    expect(rows(lines('90 BPM · EN MARCHA', 'CAPA 1 · BATERÍA · ALFAR'))).toEqual([
      ['CAPA 1 · ALFAR', '90 BPM'],
      ['EN MARCHA', display({}).status],
    ]);
    expect(rows(lines('120 BPM · PAUSA', 'CAPA 2 · VACÍA · SILENCIO'))[0]).toEqual([
      'CAPA 2 · VACÍA · SILENCIO',
      '120 BPM',
    ]);
    // El menú ya usaba toda la pantalla: es el mismo.
    const menu = display({ mode: 'menu', title: 'BUCLE', lines: [] });
    expect(screenText(menu, true)).toEqual(screenText(menu));
  });

  it('una fila que no cabe a lo ancho no se corta: de cerca se estrecha antes de encogerse', () => {
    const [far, near] = [false, true].map((close) => screenText(display({}), close).narrowest);
    // Lo que ocupa al final, sobre 100 de ancho.
    const taken = (needed: number, narrowest: number) => {
      const { stretch, shrink } = fitRow(needed, 100, narrowest);
      return needed * stretch * shrink;
    };
    // Si cabe, no se toca.
    expect(fitRow(90, 100, near!)).toEqual({ stretch: 1, shrink: 1 });
    // De lejos, se encoge; de cerca, se estrecha y no pierde alto, y solo si no basta, se encoge.
    expect(far).toBe(1);
    expect(fitRow(110, 100, far!)).toEqual({ stretch: 1, shrink: expect.closeTo(1 / 1.1, 10) });
    expect(fitRow(110, 100, near!)).toEqual({ stretch: expect.closeTo(1 / 1.1, 10), shrink: 1 });
    expect(fitRow(200, 100, near!)).toEqual({ stretch: near, shrink: expect.closeTo(0.625, 10) });
    for (const narrowest of [far!, near!]) {
      for (const needed of [110, 200]) expect(taken(needed, narrowest)).toBeCloseTo(100, 10);
    }
  });

  it('lo que pinta cabe: una fila larga acaba justo en el borde, estrechada, y no se pisa', () => {
    const drawn = fakeCanvas();
    const painter = new ScreenPainter();
    const lines = ['120 BPM · EN MARCHA', 'CAPA 1 · BATERÍA · ALFAR'];
    painter.paint(display({ lines, status: 'TOMA DE 2 COMPASES' }), [], true);
    const { width, height } = painter.texture.image as HTMLCanvasElement;
    const [from, to] = [SCREEN_LAYOUT.padX * width, (1 - SCREEN_LAYOUT.padX) * width];
    expect(drawn.map((item) => item.text)).toEqual([
      'CAPA 1 · ALFAR',
      '120 BPM',
      'EN MARCHA',
      'TOMA DE 2 COMPASES',
    ]);
    for (const [left, right] of [drawn.slice(0, 2), drawn.slice(2)] as const) {
      expect(left!.from).toBeCloseTo(from, 6);
      expect(right!.to).toBeCloseTo(to, 6);
      expect(right!.from).toBeGreaterThan(left!.to);
      expect(left!.stretch).toBeLessThan(1);
    }
    // Lo que mide el motor es la fila que peor se lee: aquí, la de la toma.
    expect(drawn[3]!.size).toBeLessThan(drawn[0]!.size);
    expect(painter.smallestFont).toBeCloseTo(drawn[3]!.size / height, 10);
  });

  it('en reposo, «torno» en grande en una matriz gruesa: 5 letras de 7 puntos, centradas', () => {
    const { columns, rows, lit } = bannerDots();
    expect(rows).toBe(BANNER.rows);
    expect(columns).toBe(Math.round(rows * screenAspect()));
    const xs = lit.map(([x]) => x);
    const ys = lit.map(([, y]) => y);
    // Las letras, de 7 puntos de alto: casi todo el alto de la pantalla.
    expect(Math.max(...ys) - Math.min(...ys) + 1).toBe(7);
    // La palabra entera (5 letras de 5 y 4 huecos), centrada a lo ancho, dentro de la rejilla.
    const width = Math.max(...xs) - Math.min(...xs) + 1;
    expect(width).toBe(29);
    expect(width / columns).toBeGreaterThan(0.6);
    expect(Math.abs(Math.min(...xs) - (columns - 1 - Math.max(...xs)))).toBeLessThanOrEqual(1);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...ys)).toBeLessThanOrEqual(rows - 2);
    // Ningún punto repetido.
    expect(new Set(lit.map(([x, y]) => `${x},${y}`)).size).toBe(lit.length);
  });

  it('la letra de la primera fila es el doble de la de antes (1/4 del alto, no 1/8): se lee', () => {
    // Antes: 5 filas iguales, con la letra al 72 % de cada una (0,127 del alto).
    expect(firstRowFont(screenText(display({})))).toBeGreaterThan(0.24);
  });

  it('el menú: el título a media luz con el estado, y la fila elegida (invertida) con la siguiente', () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({
      label: `FILA ${i}`,
      value: i === 5 ? '4' : '',
      selected: i === 5,
      editing: i === 5,
    }));
    const text = screenText(display({ mode: 'menu', title: 'BUCLE', lines: [], rows }));
    expect(text.lanes).toBe(false);
    expect(text.rows[0]).toEqual({
      left: 'BUCLE',
      right: 'TOMA LIBRE',
      size: 0.62,
      inverted: false,
      dim: true,
    });
    expect(text.rows.slice(1).map((row) => row.left)).toEqual(['FILA 5', 'FILA 6']);
    expect(text.rows.slice(1)).toHaveLength(VISIBLE_MENU_ROWS);
    expect(text.rows[1]).toMatchObject({ right: '‹ 4 ›', inverted: true });
    // Al final de la lista, la ventana enseña la anterior.
    const last = rows.map((row, i) => ({ ...row, selected: i === 6, editing: false }));
    const end = screenText(display({ mode: 'menu', title: 'BUCLE', lines: [], rows: last }));
    expect(end.rows.slice(1).map((row) => row.left)).toEqual(['FILA 5', 'FILA 6']);
  });

  it('la confirmación: la pregunta y las dos opciones, con la elegida invertida', () => {
    const text = screenText(
      display({
        mode: 'confirm',
        lines: ['¿BORRAR LA CAPA 2?'],
        rows: [
          { label: 'CANCELAR', value: '', selected: true, editing: false },
          { label: 'BORRAR', value: '', selected: false, editing: false },
        ],
      }),
    );
    expect(text.rows.map((row) => [row.left, row.inverted])).toEqual([
      ['¿BORRAR LA CAPA 2?', false],
      ['CANCELAR', true],
      ['BORRAR', false],
    ]);
  });

  it('los cuatro carriles caben en el ancho, con el medidor detrás de la forma de onda', () => {
    const lane = laneGeometry();
    expect(lane.x0 + 3 * lane.step + lane.width).toBeCloseTo(1 - SCREEN_LAYOUT.padX, 10);
    expect(SCREEN_LAYOUT.meterStart).toBeGreaterThan(SCREEN_LAYOUT.waveEnd);
    expect(SCREEN_LAYOUT.lanesTop).toBeGreaterThan(SCREEN_LAYOUT.textBottom);
  });
});
