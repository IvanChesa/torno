/**
 * Lo impreso en la cubierta (PLAN §4.6, «rótulos»; modelo «Marfil»): el número de cada capa, la
 * escala del dial del tempo, los signos de la rueda, la escala del brazo y «TORNO» grabado delante a
 * la izquierda, en tinta gris sobre el marfil. Las marcas se calculan en mm (sin DOM, se prueban en
 * Node) y se pintan una vez en una textura de canvas que cubre la parte plana de la cubierta.
 */
import type { CanvasTexture } from 'three';
import {
  armHead,
  BODY,
  DECK,
  DISC,
  ENGRAVING,
  LAYER_CONTROLS,
  LAYER_NUMBER,
  LAYER_ROW,
  onVinyl,
  PLACEMENTS,
  WHEEL,
  type Point,
} from '../../instrument';
import { rad } from '../model/geometry';
import { PALETTE } from './palette';
import { canvas, canvasTexture, MONO } from './textures';

/** Lo que cubre lo impreso: la parte plana de la cubierta (sin el canto redondeado), en mm. */
export const PRINT_AREA = {
  width: DECK.width - 2 * BODY.bevel,
  depth: DECK.depth - 2 * BODY.bevel,
} as const;

/** Lo más cerca del canto que llega lo impreso. */
export const PRINT_MARGIN = 6;

export type PrintMark =
  | { readonly kind: 'line'; readonly from: Point; readonly to: Point; readonly width: number }
  | { readonly kind: 'dot'; readonly at: Point; readonly radius: number }
  | {
      readonly kind: 'text';
      readonly at: Point;
      readonly text: string;
      readonly size: number;
      readonly align?: 'left' | 'center';
      readonly weight?: number;
      readonly tracking?: number;
    };

/** El recorrido de la raya del dial del tempo: de −135° a 135° desde las 12 (al fondo). */
const SWEEP = 135;
/** Marcas de su escala: cada 27°; la primera, la del medio y la última, más largas. */
const TICKS = 11;

/**
 * La dirección de la raya de un dial vista desde arriba, para un ángulo en grados desde las 12 (el
 * fondo, −z) en el sentido de las agujas del reloj (hacia +x).
 */
export function needleDirection(degrees: number): Point {
  return { x: Math.sin(rad(degrees)), z: -Math.cos(rad(degrees)) };
}

/** La escala del dial del tempo, alrededor de su faldón. */
function mainScale(): PrintMark[] {
  const placement = PLACEMENTS.main;
  const inner = placement.footprint + 2.4;
  const marks: PrintMark[] = [];
  for (let i = 0; i < TICKS; i++) {
    const angle = -SWEEP + (2 * SWEEP * i) / (TICKS - 1);
    const major = i === 0 || i === TICKS - 1 || i === (TICKS - 1) / 2;
    const direction = needleDirection(angle);
    const at = (distance: number): Point => ({
      x: placement.x + direction.x * distance,
      z: placement.z + direction.z * distance,
    });
    marks.push({
      kind: 'line',
      from: at(inner),
      to: at(inner + (major ? 3.4 : 2.2)),
      width: major ? 0.8 : 0.5,
    });
  }
  return marks;
}

export function deckPrint(): PrintMark[] {
  const marks: PrintMark[] = [];
  // El número de cada capa, arriba a la derecha de su dial (su piloto va debajo).
  LAYER_CONTROLS.forEach((_, layer) => {
    const x = LAYER_ROW.x[layer] ?? 0;
    marks.push({
      kind: 'text',
      at: { x: x + LAYER_NUMBER.dx, z: LAYER_ROW.z + LAYER_NUMBER.dz },
      text: String(layer + 1),
      size: 5.6,
      weight: 500,
    });
  });
  marks.push(...mainScale());
  // La rueda: más volumen hacia el fondo, menos hacia delante; los signos, a su derecha.
  const wheel = PLACEMENTS.volume;
  const side = wheel.x + WHEEL.width / 2 + 9;
  const reach = WHEEL.diameter / 2 - 3;
  marks.push(
    { kind: 'text', at: { x: side, z: wheel.z - reach }, text: '+', size: 4.2 },
    { kind: 'text', at: { x: side, z: wheel.z + reach }, text: '−', size: 4.2 },
  );
  // El brazo: puntos en el recorrido del fieltro, de fuera (sin filtro) hacia el disco, solo donde
  // hay cubierta (sobre el vinilo no se imprime).
  for (let i = 0; i <= 8; i++) {
    const at = armHead(i / 8);
    const fromDisc = Math.hypot(at.x - DISC.center.x, at.z - DISC.center.z);
    if (onVinyl(at) || fromDisc < DISC.radius + 4) continue;
    marks.push({ kind: 'dot', at, radius: i === 0 ? 1 : 0.6 });
  }
  // «TORNO», grabado a la izquierda, a la altura de los diales.
  marks.push({
    kind: 'text',
    at: { x: ENGRAVING.x, z: ENGRAVING.z },
    text: 'TORNO',
    size: ENGRAVING.size,
    align: 'left',
    weight: 600,
    tracking: 0.12,
  });
  return marks;
}

/**
 * Pinta lo impreso en una textura de `size` px de ancho que cubre la parte plana de la cubierta (el
 * alto, en proporción).
 */
export function printTexture(size: number): CanvasTexture {
  const height = Math.round((size * PRINT_AREA.depth) / PRINT_AREA.width);
  const { element, context } = canvas(size, height);
  const scale = size / PRINT_AREA.width;
  const px = (point: Point) => ({
    x: (point.x + PRINT_AREA.width / 2) * scale,
    y: (point.z + PRINT_AREA.depth / 2) * scale,
  });
  context.fillStyle = PALETTE.ink;
  context.strokeStyle = PALETTE.ink;
  context.lineCap = 'round';
  context.textBaseline = 'middle';
  for (const mark of deckPrint()) {
    switch (mark.kind) {
      case 'line': {
        const from = px(mark.from);
        const to = px(mark.to);
        context.lineWidth = mark.width * scale;
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.stroke();
        break;
      }
      case 'dot': {
        const at = px(mark.at);
        context.beginPath();
        context.arc(at.x, at.y, mark.radius * scale, 0, 2 * Math.PI);
        context.fill();
        break;
      }
      case 'text': {
        const at = px(mark.at);
        context.textAlign = mark.align ?? 'center';
        context.font = `${mark.weight ?? 500} ${mark.size * scale}px ${MONO}`;
        context.letterSpacing = `${(mark.tracking ?? 0) * mark.size * scale}px`;
        context.fillText(mark.text, at.x, at.y);
        break;
      }
    }
  }
  const texture = canvasTexture(element, 'cubierta impresa');
  texture.anisotropy = 4;
  return texture;
}
