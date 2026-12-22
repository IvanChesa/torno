/**
 * Lo impreso en la cubierta (PLAN §4.6, «rótulos»; modelo «Marfil»): el número de cada capa, la
 * escala del dial del tempo y «TORNO» grabado delante a la izquierda, en tinta gris sobre el marfil.
 * La rueda está en el canto y el brazo, sobre el vinilo: no llevan nada impreso. Las marcas se
 * calculan en mm (sin DOM, se prueban en Node) y se pintan una vez en una textura de canvas que
 * cubre la parte plana de la cubierta. Con ellas van las juntas del panel.
 */
import type { CanvasTexture } from 'three';
import {
  BODY,
  DECK,
  ENGRAVING,
  LAYER_CONTROLS,
  LAYER_NUMBER,
  LAYER_ROW,
  PLACEMENTS,
  SEAMS,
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

export interface PrintLine {
  readonly kind: 'line';
  readonly from: Point;
  readonly to: Point;
  readonly width: number;
}

export type PrintMark =
  | PrintLine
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
  // El número de cada capa, arriba a la derecha de su dial.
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
  // «TORNO», grabado a la izquierda, a la altura de los diales.
  marks.push({
    kind: 'text',
    at: { x: ENGRAVING.x, z: ENGRAVING.z },
    text: 'TORNO',
    size: ENGRAVING.size,
    align: 'left',
    weight: 600,
    tracking: ENGRAVING.tracking,
  });
  return marks;
}

/**
 * Las juntas del panel en la cubierta, de canto a canto de la parte plana: a lo hondo y, desde ella,
 * a lo ancho hasta la derecha. Pintadas y no en relieve: miden 0,8 mm y, con el aparato entero en
 * pantalla, menos de un píxel; en relieve se veían a trazos, y la textura las suaviza a cualquier
 * distancia. Por los cantos siguen en relieve (`deckRecesses`).
 */
export function deckSeams(): PrintLine[] {
  const x = PRINT_AREA.width / 2;
  const z = PRINT_AREA.depth / 2;
  const { width } = SEAMS;
  return [
    { kind: 'line', from: { x: SEAMS.x, z: -z }, to: { x: SEAMS.x, z }, width },
    { kind: 'line', from: { x: SEAMS.x, z: SEAMS.z }, to: { x, z: SEAMS.z }, width },
  ];
}

/**
 * Pinta lo impreso y las juntas en una textura de `size` px de ancho que cubre la parte plana de la
 * cubierta (el alto, en proporción).
 */
export function printTexture(size: number): CanvasTexture {
  const height = Math.round((size * PRINT_AREA.depth) / PRINT_AREA.width);
  const { element, context } = canvas(size, height);
  const scale = size / PRINT_AREA.width;
  const px = (point: Point) => ({
    x: (point.x + PRINT_AREA.width / 2) * scale,
    y: (point.z + PRINT_AREA.depth / 2) * scale,
  });
  const line = (mark: PrintLine) => {
    const from = px(mark.from);
    const to = px(mark.to);
    context.lineWidth = mark.width * scale;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  };
  context.strokeStyle = PALETTE.recess;
  deckSeams().forEach(line);
  context.fillStyle = PALETTE.ink;
  context.strokeStyle = PALETTE.ink;
  context.lineCap = 'round';
  context.textBaseline = 'middle';
  for (const mark of deckPrint()) {
    switch (mark.kind) {
      case 'line':
        line(mark);
        break;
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
