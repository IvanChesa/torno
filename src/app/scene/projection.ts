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
  isKey,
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
  /** Hacia dónde mira su cara, si solo se ve desde ese lado (el reposo, hacia atrás). */
  readonly facing?: Vector3;
  readonly piece: Object3D;
}

/**
 * El lado mínimo de la zona de un control (PLAN §4.7: 44 × 44 px; las teclas, a lo ancho, lo que
 * deja la de al lado), lo que tiene que quedar dentro del lienzo para que se vea: la capa de
 * controles recorta lo de fuera.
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
/** Hacia lo hondo: adonde mira la trasera del aparato. */
const BACKWARD = new Vector3(0, 0, -1);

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
    if (isKey(id)) {
      const { x, z } = PLACEMENTS[id];
      return {
        id,
        points: rectangle(x, z, KEY.width, KEY.depth, KEY.height),
        top: deckPoint(x, z, KEY.height),
        axis: null,
        piece,
      };
    }
    const { x, z, footprint, height } = PLACEMENTS[id];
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
      const points = standingCircle(x, z, footprint, height);
      return { id, points, top, axis: null, facing: BACKWARD, piece };
    }
    return { id, points: circle(x, z, footprint, height), top, axis: null, piece };
  });
}

/** Puntos de la cabeza del brazo en cada muestra de su recorrido. */
const HEAD_POINTS = 8;

/** El brazo: la cabeza del fieltro en todo su recorrido, del reposo (sin filtro) al centro. */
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
const eye = new Vector3();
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
 * dentro del lienzo, ni metiéndola en él lo que le sobra a su pieza (en «Capas» y «Controles», lo
 * que queda fuera del encuadre), ni, con `occlusion`, uno que tapa otra pieza (el primer choque del
 * rayo no es suyo).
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
    const inside =
      x >= 0 &&
      x <= width &&
      y >= 0 &&
      y <= height &&
      keptZone(x, maxX - minX, width) >= MIN_ZONE_PX - 0.5 &&
      keptZone(y, maxY - minY, height) >= MIN_ZONE_PX - 0.5;
    return {
      id: shape.id,
      x,
      y,
      width: maxX - minX,
      height: maxY - minY,
      zoneX: x,
      zoneY: y,
      zoneWidth: maxX - minX,
      zoneHeight: maxY - minY,
      axis,
      visible: inside && (!occlusion || unobstructed(shape, camera, occlusion)),
      away: facesAway(shape, camera),
    };
  });
  return separateZones(boxes, { width, height });
}

const clampTo = (value: number, { low, high }: { low: number; high: number }): number =>
  Math.min(high, Math.max(low, value));

/**
 * Entre dónde y dónde puede ir el centro de una zona en un eje, sin dejar de cubrir su pieza: una
 * zona de 44 px es más grande que la suya y le sobra un poco por cada lado. Con `limit` (el tamaño
 * del lienzo), solo los sitios en los que cabe entera; si en ninguno cabe (la pieza misma se sale),
 * el que menos se sale.
 */
function zoneRange(
  center: number,
  piece: number,
  limit?: number,
): { low: number; high: number; size: number } {
  const size = Math.max(MIN_ZONE_PX, piece);
  const slack = (size - piece) / 2;
  const covers = { low: center - slack, high: center + slack };
  if (limit === undefined) return { ...covers, size };
  const low = Math.max(covers.low, size / 2);
  const high = Math.min(covers.high, limit - size / 2);
  if (low <= high) return { low, high, size };
  const nearest = clampTo(clampTo(center, { low: size / 2, high: limit - size / 2 }), covers);
  return { low: nearest, high: nearest, size };
}

/** Lo que queda de una zona dentro del lienzo, en un eje, metida en él lo que le sobra a su pieza. */
function keptZone(center: number, piece: number, limit: number): number {
  const { low, high, size } = zoneRange(center, piece, limit);
  const at = clampTo(center, { low, high });
  return Math.min(limit, at + size / 2) - Math.max(0, at - size / 2);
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
 * del lienzo): cada pareja se separa por el eje en el que se pisa menos, a medias, y, si una no
 * puede más, la otra pone el resto. El disco (una elipse del tamaño de su pieza) no se mueve: las
 * que lo pisan se apartan de él lo menos posible (salvo el brazo, que acaba encima del vinilo y va
 * por encima en la capa de controles). Lo que no se puede separar sin destapar una pieza (las tres
 * teclas, juntas, si no caben sus 44 px) se recorta a medio camino entre las dos (`trim`): la de en
 * medio queda tan ancha como el paso entre teclas, y las de los lados se alargan hacia fuera.
 */
export function separateZones(
  boxes: readonly ControlBox[],
  bounds: ZoneBounds | null = null,
): ControlBox[] {
  const moving = boxes.map((box) => {
    // El disco es su pieza (una elipse) y no se mueve; las demás, al menos 44 px.
    if (box.id === 'disc') {
      const { x, y, width, height } = box;
      return { box, x, y, width, height, rangeX: { low: x, high: x }, rangeY: { low: y, high: y } };
    }
    const rangeX = zoneRange(box.x, box.width, bounds?.width);
    const rangeY = zoneRange(box.y, box.height, bounds?.height);
    // La que asoma por un borde del lienzo (la rueda, en el canto) empieza ya metida en él.
    const x = clampTo(box.x, rangeX);
    const y = clampTo(box.y, rangeY);
    return { box, x, y, width: rangeX.size, height: rangeY.size, rangeX, rangeY };
  });
  type Moving = (typeof moving)[number];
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
  for (let i = 0; i < moving.length; i++) {
    for (let j = i + 1; j < moving.length; j++) {
      const [a, b] = [moving[i]!, moving[j]!];
      if (a.box.visible && b.box.visible && a !== disc && b !== disc) trim(a, b);
    }
  }
  const zones = moving.filter((item) => item !== disc && item.box.visible);
  for (const item of zones) widen(item, zones, bounds);
  return moving.map(({ box, x, y, width, height }) => ({
    ...box,
    zoneX: x,
    zoneY: y,
    zoneWidth: width,
    zoneHeight: height,
  }));
}

/** Una zona mientras se coloca: su control y su centro y tamaño de ahora. */
interface Zone {
  readonly box: ControlBox;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Lo menos que se separan dos piezas (fracción de su tamaño) para cortar entre ellas. */
const TRIM_LEAST = 0.25;

/**
 * Dos zonas que aún se pisan, recortadas a medio camino entre sus piezas: ninguna se lleva un toque de
 * la otra. Las cajas de dos teclas se pisan aunque ellas no se toquen (por la perspectiva y, al girar
 * en «Inspeccionar», porque van en diagonal): el corte cae igual entre las dos. Lo que queda llega a
 * los 24 px de WCAG 2.2 (2.5.8) también a 320 px de ancho, y es lo que Iván eligió para las tres
 * teclas (22-12; PLAN §4.7). Lo demás no se recorta en ningún encuadre (`projection.spec.ts`).
 */
function trim(a: Zone, b: Zone): void {
  if (Math.abs(b.x - a.x) >= (a.width + b.width) / 2) return;
  if (Math.abs(b.y - a.y) >= (a.height + b.height) / 2) return;
  // Por el eje en el que las piezas están más separadas para lo que miden.
  const apartX = (2 * Math.abs(b.box.x - a.box.x)) / (a.box.width + b.box.width);
  const apartY = (2 * Math.abs(b.box.y - a.box.y)) / (a.box.height + b.box.height);
  // Una pieza delante de la otra: no hay corte que valga.
  if (Math.max(apartX, apartY) < TRIM_LEAST) return;
  const [axis, size] = apartX >= apartY ? (['x', 'width'] as const) : (['y', 'height'] as const);
  const [first, second] = a.box[axis] <= b.box[axis] ? [a, b] : [b, a];
  const middle =
    (first.box[axis] + first.box[size] / 2 + (second.box[axis] - second.box[size] / 2)) / 2;
  const start = first[axis] - first[size] / 2;
  const end = second[axis] + second[size] / 2;
  const firstEnd = Math.min(middle - ZONE_GAP_PX / 2, first[axis] + first[size] / 2);
  const secondStart = Math.max(middle + ZONE_GAP_PX / 2, second[axis] - second[size] / 2);
  [first[axis], first[size]] = [(start + firstEnd) / 2, firstEnd - start];
  [second[axis], second[size]] = [(secondStart + end) / 2, end - secondStart];
}

/**
 * Lo que un recorte le ha quitado de ancho a una zona, por el lado que tenga libre: las teclas de los
 * lados llegan a sus 44 px en cualquier tamaño, y la de en medio, en cuanto le caben.
 */
function widen(zone: Zone, zones: readonly Zone[], bounds: ZoneBounds | null): void {
  const missing = MIN_ZONE_PX - zone.width;
  if (missing <= 0) return;
  const side = [1, -1].find((sign) => {
    const edge = zone.x + sign * (zone.width / 2 + missing);
    if (bounds && (edge < 0 || edge > bounds.width)) return false;
    // Hasta la primera zona que haya de ese lado, a su misma altura.
    return zones.every((other) => {
      const away = sign * (other.x - zone.x);
      if (other === zone || away <= 0) return true;
      if (Math.abs(other.y - zone.y) >= (other.height + zone.height) / 2) return true;
      return away - (other.width + zone.width) / 2 >= missing + ZONE_GAP_PX;
    });
  });
  if (side === undefined) return;
  zone.x += (side * missing) / 2;
  zone.width = MIN_ZONE_PX;
}

/** La cara de la pieza mira hacia otro lado que la cámara (solo las que se ven desde uno). */
function facesAway({ facing, top }: ControlShape, camera: Camera): boolean {
  return !!facing && eye.setFromMatrixPosition(camera.matrixWorld).sub(top).dot(facing) <= 0;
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
