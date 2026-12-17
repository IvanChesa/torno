/**
 * Los controles en la pantalla (PLAN §4.7, D10): de cada pieza, unos puntos de su contorno en la
 * escena y la dirección en la que sube su valor al arrastrarla; con la cámara, su caja y su eje en
 * píxeles CSS del lienzo. La capa de controles pone encima de cada caja su elemento HTML.
 *
 * El contorno es la cara que se toca, la de arriba de cada pieza, y sale de las medidas de
 * `instrument/layout.ts`: un círculo en las redondas (diales y disco) y un rectángulo en las
 * teclas. Con toda la pieza (o su caja en la escena, alineada con los ejes), las zonas de las de
 * detrás se montaban en las de delante. Las piezas giran sobre su eje y las teclas bajan 2 mm: su
 * contorno no cambia. El brazo se mueve: su zona es todo el recorrido de su cabeza, el fieltro, que
 * va sobre el vinilo (y su zona, sobre la del disco). Las de los cantos, de pie en su cara: lo que
 * asoma la rueda por el lateral derecho y la cara redonda del reposo, en la trasera.
 */
import { Box3, Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three';
import {
  ARM,
  armHead,
  CONTROLS,
  DECK,
  DECK_HEIGHT,
  DISC,
  DISC_TOP,
  KEY,
  PLACEMENTS,
  WHEEL,
  type ControlId,
} from '../instrument';
import { MM } from './model/geometry';
import { armHeadHeight, type InstrumentModel } from './model/instrument';
import type { ControlBox } from './options';

export interface ControlShape {
  readonly id: ControlId;
  /** El contorno de la pieza (o de su recorrido), en la escena. */
  readonly points: readonly Vector3[];
  /** Encima de la pieza, en su centro: hacia ahí va el rayo que dice si se ve. */
  readonly top: Vector3;
  /** De dónde a dónde sube su valor al arrastrarla, en la escena; `null`: hacia arriba. */
  readonly axis: readonly [Vector3, Vector3] | null;
  readonly piece: Object3D;
}

/**
 * El lado mínimo de la zona de un control (PLAN §4.7: 44 × 44 px), lo que tiene que quedar dentro
 * del lienzo para que se vea: la capa de controles recorta lo de fuera.
 */
export const MIN_ZONE_PX = 44;
/** Valores del brazo en los que se toma la costilla para su zona. */
const ARM_SAMPLES = 5;
/** Puntos del contorno de una pieza redonda (en su base y en su cima). */
const CIRCLE_POINTS = 32;
/**
 * Adónde va el rayo de la rueda: a su canto, algo por encima de su centro, lo que se ve desde
 * arriba (lo más saliente, a la altura del centro, solo se ve de lado).
 */
const WHEEL_RAY_ANGLE = Math.PI / 6;

const deckPoint = (x: number, z: number, height: number) =>
  new Vector3(x * MM, (DECK_HEIGHT + height) * MM, z * MM);

export function corners(box: Box3): Vector3[] {
  const { min, max } = box;
  const points: Vector3[] = [];
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) points.push(new Vector3(x, y, z));
    }
  }
  return points;
}

/** Un círculo (centro y radio en mm) a una altura sobre la cubierta: la cara de una pieza redonda. */
function circle(x: number, z: number, radius: number, height: number): Vector3[] {
  return Array.from({ length: CIRCLE_POINTS }, (_, i) => {
    const angle = (2 * Math.PI * i) / CIRCLE_POINTS;
    return deckPoint(x + radius * Math.sin(angle), z + radius * Math.cos(angle), height);
  });
}

/** Un círculo de pie, mirando a lo hondo (en el plano x, y), a `z` mm: la cara del reposo. */
function standingCircle(x: number, z: number, radius: number, height: number): Vector3[] {
  return Array.from({ length: CIRCLE_POINTS }, (_, i) => {
    const angle = (2 * Math.PI * i) / CIRCLE_POINTS;
    return deckPoint(x + radius * Math.sin(angle), z, height + radius * Math.cos(angle));
  });
}

/** Un rectángulo de `width` (en x) por `depth` (en z) mm, a una altura sobre la cubierta. */
function rectangle(x: number, z: number, width: number, depth: number, height: number): Vector3[] {
  const points: Vector3[] = [];
  for (const u of [-width / 2, width / 2]) {
    for (const v of [-depth / 2, depth / 2]) points.push(deckPoint(x + u, z + v, height));
  }
  return points;
}

/** El contorno y el eje de cada control, en el orden del catálogo. */
export function controlShapes(model: InstrumentModel): ControlShape[] {
  return CONTROLS.map(({ id }) => {
    const piece = model.controls.get(id)!;
    if (id === 'arm') return armShape(piece);
    if (id === 'disc') {
      const { x, z } = DISC.center;
      return {
        id,
        // La cara del vinilo, sin el plato.
        points: circle(x, z, DISC.radius, DISC_TOP),
        top: deckPoint(x, z + DISC.markRadius / 2, DISC_TOP),
        axis: null,
        piece,
      };
    }
    const { x, z, shape, footprint, height } = PLACEMENTS[id];
    const top = deckPoint(x, z, height);
    if (id === 'volume') {
      // Lo que asoma la rueda por el canto derecho, de la cara del lateral a lo más saliente de su
      // canto (`x`). Su canto sube y baja: hacia arriba, más volumen.
      const radius = WHEEL.diameter / 2;
      const reach = Math.sqrt(radius ** 2 - (radius - WHEEL.exposed) ** 2);
      const points: Vector3[] = [];
      for (const px of [DECK.width / 2, x]) {
        for (const dz of [-WHEEL.width / 2, WHEEL.width / 2]) {
          for (const dy of [-reach, reach]) points.push(deckPoint(px, z + dz, height + dy));
        }
      }
      const rim = {
        x: x - radius * (1 - Math.cos(WHEEL_RAY_ANGLE)),
        y: height + radius * Math.sin(WHEEL_RAY_ANGLE),
      };
      return {
        id,
        points,
        top: deckPoint(rim.x, z, rim.y),
        axis: [deckPoint(x, z, height - reach), deckPoint(x, z, height + reach)],
        piece,
      };
    }
    if (id === 'standby') {
      // El reposo, en la trasera: su cara redonda, de pie, que mira hacia atrás.
      return { id, points: standingCircle(x, z, footprint, height), top, axis: null, piece };
    }
    const points =
      shape === 'key'
        ? rectangle(x, z, KEY.width, KEY.depth, KEY.height)
        : circle(x, z, footprint, height);
    return { id, points, top, axis: null, piece };
  });
}

/** Puntos de la cabeza del brazo en cada muestra de su recorrido. */
const HEAD_POINTS = 8;

/** El brazo: la cabeza del fieltro en todo su recorrido, del reposo (sin filtro) hacia el disco. */
function armShape(piece: Object3D): ControlShape {
  const points: Vector3[] = [];
  const { top: high, bottom: low } = armHeadHeight();
  for (let i = 0; i < ARM_SAMPLES; i++) {
    const head = armHead(i / (ARM_SAMPLES - 1));
    for (let j = 0; j < HEAD_POINTS; j++) {
      const angle = (2 * Math.PI * j) / HEAD_POINTS;
      const x = head.x + ARM.headRadius * Math.sin(angle);
      const z = head.z + ARM.headRadius * Math.cos(angle);
      points.push(deckPoint(x, z, high), deckPoint(x, z, low));
    }
  }
  const start = armHead(0);
  const end = armHead(1);
  const middle = armHead(0.5);
  return {
    id: 'arm',
    points,
    top: deckPoint(middle.x, middle.z, high),
    axis: [deckPoint(start.x, start.z, high), deckPoint(end.x, end.z, high)],
    piece,
  };
}

const ndc = new Vector3();
const ray = new Vector2();

/** Un punto de la escena en píxeles CSS del lienzo (y hacia abajo). */
function toScreen(point: Vector3, camera: Camera, width: number, height: number) {
  ndc.copy(point).project(camera);
  return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height, z: ndc.z };
}

/** Lo que dice si un control se ve: un rayo desde la cámara hasta encima de la pieza. */
export interface Occlusion {
  readonly raycaster: Raycaster;
  readonly root: Object3D;
}

/**
 * Las cajas de los controles con esta cámara. No se ve un control al que no le quedan 44 px de zona
 * dentro del lienzo (en «Capas» y «Controles», lo que queda fuera del encuadre), ni, con
 * `occlusion`, uno que tapa otra pieza (el primer choque del rayo no es suyo).
 */
export function projectControls(
  shapes: readonly ControlShape[],
  camera: Camera,
  width: number,
  height: number,
  occlusion: Occlusion | null = null,
): ControlBox[] {
  camera.updateMatrixWorld();
  const boxes = shapes.map((shape): ControlBox => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of shape.points) {
      const p = toScreen(point, camera, width, height);
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    let axis = { x: 0, y: -1 };
    if (shape.axis) {
      const from = toScreen(shape.axis[0], camera, width, height);
      const to = toScreen(shape.axis[1], camera, width, height);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length > 1e-6) axis = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
    }
    const x = (minX + maxX) / 2;
    const y = (minY + maxY) / 2;
    // Lo que queda de su zona (la pieza y nunca menos de 44 px) dentro del lienzo.
    const halfWidth = Math.max(MIN_ZONE_PX, maxX - minX) / 2;
    const halfHeight = Math.max(MIN_ZONE_PX, maxY - minY) / 2;
    const keptWidth = Math.min(width, x + halfWidth) - Math.max(0, x - halfWidth);
    const keptHeight = Math.min(height, y + halfHeight) - Math.max(0, y - halfHeight);
    const inside =
      x >= 0 &&
      x <= width &&
      y >= 0 &&
      y <= height &&
      keptWidth >= MIN_ZONE_PX - 0.5 &&
      keptHeight >= MIN_ZONE_PX - 0.5;
    return {
      id: shape.id,
      x,
      y,
      width: maxX - minX,
      height: maxY - minY,
      zoneX: x,
      zoneY: y,
      axis,
      visible: inside && (!occlusion || unobstructed(shape, camera, occlusion)),
    };
  });
  return separateZones(boxes, { width, height });
}

/** Lo que se aparta de más una zona de otra al separarlas (para no quedarse rozando). */
const ZONE_GAP_PX = 0.5;
/**
 * Las vueltas de la separación: en una fila de cuatro diales, apartar una pareja vuelve a juntar la
 * de al lado, y el reparto tarda unas cuantas en asentarse.
 */
const SEPARATION_PASSES = 16;

/** El lienzo, para que una zona apartada no se salga de él. */
export interface ZoneBounds {
  readonly width: number;
  readonly height: number;
}

/**
 * Aparta las zonas de toque que se pisan (PLAN §4.7; revisión de la fase 6, #13): a 320 px de
 * ancho, las de 44 px de las capas y de las teclas se pisan. Una zona de 44 px es más grande que su
 * pieza, así que se puede mover lo que le sobra sin dejar de cubrirla (y, con `bounds`, sin salirse
 * del lienzo; antes, la que asoma por un borde entra lo que puede): cada pareja se separa por el
 * eje en el que se pisa menos, a medias, y, si una no puede más, la otra pone el resto. El disco (una elipse del tamaño de su pieza) no se mueve: las
 * que lo pisan se apartan de él lo menos posible (salvo el brazo, que acaba encima del vinilo y va
 * por encima en la capa de controles). Lo que no se puede separar sin destapar una pieza, se queda
 * como está.
 */
export function separateZones(
  boxes: readonly ControlBox[],
  bounds: ZoneBounds | null = null,
): ControlBox[] {
  const range = (center: number, size: number, piece: number, limit: number | undefined) => {
    const slack = Math.max(0, (MIN_ZONE_PX - piece) / 2);
    let low = center - slack;
    let high = center + slack;
    if (limit !== undefined) {
      low = Math.min(center, Math.max(low, size / 2));
      high = Math.max(center, Math.min(high, limit - size / 2));
    }
    return { low, high };
  };
  const moving = boxes.map((box) => {
    const fixed = box.id === 'disc';
    // El disco es su pieza (una elipse); las demás, al menos 44 px.
    const width = fixed ? box.width : Math.max(MIN_ZONE_PX, box.width);
    const height = fixed ? box.height : Math.max(MIN_ZONE_PX, box.height);
    return {
      box,
      width,
      height,
      x: box.x,
      y: box.y,
      rangeX: fixed ? { low: box.x, high: box.x } : range(box.x, width, box.width, bounds?.width),
      rangeY: fixed
        ? { low: box.y, high: box.y }
        : range(box.y, height, box.height, bounds?.height),
    };
  });
  type Moving = (typeof moving)[number];
  const clampTo = (value: number, { low, high }: { low: number; high: number }) =>
    Math.min(high, Math.max(low, value));
  // Lo que asoma por el borde del lienzo (la rueda, en el canto) entra lo que le sobra de zona.
  if (bounds) {
    const inside = (value: number, size: number, limit: number) =>
      Math.min(Math.max(value, size / 2), limit - size / 2);
    for (const item of moving) {
      if (item.box.id === 'disc') continue;
      item.x = clampTo(inside(item.x, item.width, bounds.width), item.rangeX);
      item.y = clampTo(inside(item.y, item.height, bounds.height), item.rangeY);
    }
  }
  const rangeOf = (item: Moving, axis: 'x' | 'y') => (axis === 'x' ? item.rangeX : item.rangeY);
  const disc = moving.find((item) => item.box.id === 'disc' && item.box.visible);
  /** La zona de `item`, en (x, y), pisa la elipse del disco. */
  const onDisc = (item: Moving, x: number, y: number) => {
    if (!disc) return false;
    const nearX = Math.max(x - item.width / 2, Math.min(disc.x, x + item.width / 2));
    const nearY = Math.max(y - item.height / 2, Math.min(disc.y, y + item.height / 2));
    const dx = (nearX - disc.x) / (disc.width / 2);
    const dy = (nearY - disc.y) / (disc.height / 2);
    return dx * dx + dy * dy < 1;
  };
  for (let pass = 0; pass < SEPARATION_PASSES; pass++) {
    let moved = false;
    for (let i = 0; i < moving.length; i++) {
      for (let j = i + 1; j < moving.length; j++) {
        const a = moving[i]!;
        const b = moving[j]!;
        if (!a.box.visible || !b.box.visible || a.box.id === 'disc' || b.box.id === 'disc') {
          continue;
        }
        const overlapX = (a.width + b.width) / 2 - Math.abs(b.x - a.x);
        const overlapY = (a.height + b.height) / 2 - Math.abs(b.y - a.y);
        if (overlapX <= 0 || overlapY <= 0) continue;
        const axis = overlapX <= overlapY ? 'x' : 'y';
        const need = (axis === 'x' ? overlapX : overlapY) + ZONE_GAP_PX;
        const sign = b[axis] >= a[axis] ? 1 : -1;
        const aRange = rangeOf(a, axis);
        const bRange = rangeOf(b, axis);
        const aTo = clampTo(a[axis] - (sign * need) / 2, aRange);
        const left = need - Math.abs(aTo - a[axis]);
        const bTo = clampTo(b[axis] + sign * left, bRange);
        // Lo que no ha podido poner la segunda, la primera (si le queda).
        const rest = need - Math.abs(aTo - a[axis]) - Math.abs(bTo - b[axis]);
        const aFinal = clampTo(aTo - sign * rest, aRange);
        if (aFinal !== a[axis] || bTo !== b[axis]) moved = true;
        a[axis] = aFinal;
        b[axis] = bTo;
      }
    }
    // Las que pisan el disco se apartan de él: por el eje (o en diagonal) que pide menos.
    for (const item of moving) {
      if (!disc || item === disc || item.box.id === 'arm' || !item.box.visible) continue;
      if (!onDisc(item, item.x, item.y)) continue;
      const sx = item.x >= disc.x ? 1 : -1;
      const sy = item.y >= disc.y ? 1 : -1;
      for (let t = 0.5; t <= MIN_ZONE_PX / 2; t += 0.5) {
        const options = [
          [clampTo(item.x + sx * t, item.rangeX), item.y],
          [item.x, clampTo(item.y + sy * t, item.rangeY)],
          [clampTo(item.x + sx * t, item.rangeX), clampTo(item.y + sy * t, item.rangeY)],
        ] as const;
        const free = options.find(([x, y]) => !onDisc(item, x, y));
        if (free) {
          [item.x, item.y] = free;
          moved = true;
          break;
        }
      }
    }
    if (!moved) break;
  }
  return moving.map(({ box, x, y }) => ({ ...box, zoneX: x, zoneY: y }));
}

function unobstructed(
  shape: ControlShape,
  camera: Camera,
  { raycaster, root }: Occlusion,
): boolean {
  ndc.copy(shape.top).project(camera);
  ray.set(ndc.x, ndc.y);
  raycaster.setFromCamera(ray, camera);
  const [first] = raycaster.intersectObject(root, true);
  if (!first) return true;
  // La pieza misma (o algo suyo), o un choque a menos de 1 mm de su cima: se ve.
  let object: Object3D | null = first.object;
  while (object) {
    if (object === shape.piece) return true;
    object = object.parent;
  }
  return first.distance >= raycaster.ray.origin.distanceTo(shape.top) - MM;
}
