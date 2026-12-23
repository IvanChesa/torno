/**
 * Lo que encuadra cada encuadre (PLAN fase 6): la silueta del aparato con su sombra, y los puntos de
 * los de cerca de «Tocar». Se toman una vez, al construir el aparato.
 */
import { Box3, Vector3, type Mesh } from 'three';
import {
  DECK,
  DECK_HEIGHT,
  DISC,
  DISC_TOP,
  FEET,
  KEYS,
  LAYER_CONTROLS,
  PLINTH,
  SEAMS,
  type ControlId,
} from '../../instrument';
import { MM } from '../model/geometry';
import type { InstrumentModel } from '../model/instrument';
import type { Shot } from '../options';
import { corners, type ControlShape } from '../projection';

/**
 * La sombra de contacto se desvanece del todo 8 mm más allá del canto del cuerpo, y el encuadre la
 * incluye entera (antes, el lienzo la cortaba en recto: revisión de la fase 5, #2).
 */
export const SHADOW_MARGIN = 8;
/** El rectángulo de la sombra, con sus esquinas redondeadas, en mm. */
export const SHADOW = {
  width: DECK.width + 2 * SHADOW_MARGIN,
  depth: DECK.depth + 2 * SHADOW_MARGIN,
  cornerRadius: DECK.cornerRadius + SHADOW_MARGIN,
} as const;
/** Puntos del borde de la sombra que entran en la silueta del encuadre. */
const SHADOW_RING_POINTS = 48;
/** Y de cada canto del cuerpo. */
const BODY_RING_POINTS = 64;
/** Y del borde del disco. */
const DISC_RING_POINTS = 32;
/** Cada cuántos vértices se toma uno para la silueta del encuadre, como poco. */
const SILHOUETTE_STEP = 5;
/**
 * Los puntos de la silueta, como mucho. Encuadrar los proyecta todos ocho veces (`fit`): con el
 * modelo de la fase 10, un vértice de cada cinco eran 23 400 puntos y encuadrar costaba el triple.
 * Con 8000, el encuadre cambia menos de un 0,13 % y nada se sale del margen.
 */
const SILHOUETTE_POINTS = 8000;
/**
 * Los vértices se eligen con una secuencia de Weyl (la parte decimal de k veces la razón áurea):
 * se reparten por toda la malla sin alinearse con el orden en que el torno los genera.
 */
const GOLDEN = (Math.sqrt(5) - 1) / 2;
/** Lo que se separan los encuadres de cerca de las piezas que encuadran, en mm. */
const SHOT_MARGIN_MM = 12;
/** Y la vista de detalle (la imagen de la guía). */
const DETAIL_MARGIN_MM = 13;
/**
 * Lo que se ve alrededor de un control en su encuadre de cerca (la guía, PLAN fase 7), en mm: lo
 * bastante para saber dónde está en el aparato (sus rótulos y lo que tiene al lado).
 */
const CONTROL_MARGIN_MM = 34;

/**
 * Un rectángulo de esquinas redondeadas (en mm, centrado) a una altura, recorrido a pasos iguales
 * desde el centro del lado de delante.
 */
export function roundedRing(
  width: number,
  depth: number,
  radius: number,
  height: number,
  count: number,
): Vector3[] {
  const r = radius;
  const [w, d] = [width / 2 - r, depth / 2 - r];
  // Los centros de las esquinas, en el orden en que se recorren (hacia +x por delante).
  const centers = [
    [w, d],
    [w, -d],
    [-w, -d],
    [-w, d],
  ] as const;
  // Hacia fuera de cada lado (el que acaba en esa esquina).
  const outward = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ] as const;
  const straight = [2 * w, 2 * d, 2 * w, 2 * d];
  const corner = (Math.PI / 2) * r;
  const perimeter = straight.reduce((sum, side) => sum + side, 0) + 4 * corner;
  const at = (x: number, z: number) => new Vector3(x * MM, height * MM, z * MM);
  const point = (s: number): Vector3 => {
    let left = (s + w) % perimeter;
    for (let side = 0; side < 4; side++) {
      const [fromX, fromZ] = centers[(side + 3) % 4]!;
      const [toX, toZ] = centers[side]!;
      const [outX, outZ] = outward[side]!;
      const length = straight[side]!;
      if (left <= length) {
        const t = length === 0 ? 0 : left / length;
        return at(fromX + (toX - fromX) * t + outX * r, fromZ + (toZ - fromZ) * t + outZ * r);
      }
      left -= length;
      if (left <= corner) {
        // La esquina, alrededor de su centro: del lado que acaba al que empieza.
        const angle = Math.atan2(outZ, outX) - left / r;
        return at(toX + r * Math.cos(angle), toZ + r * Math.sin(angle));
      }
      left -= corner;
    }
    return at(0, d + r);
  };
  return Array.from({ length: count }, (_, i) => point((perimeter * i) / count));
}

/** El borde de la sombra de contacto, en la mesa: el encuadre la deja entera dentro del lienzo. */
export function shadowRing(): Vector3[] {
  return roundedRing(SHADOW.width, SHADOW.depth, SHADOW.cornerRadius, 0, SHADOW_RING_POINTS);
}

/**
 * Los cantos del cuerpo, arriba y abajo: lo que más sale del aparato. Los vértices que se toman al
 * azar para la silueta caen pocas veces justo en ellos.
 */
function bodyRings(): Vector3[] {
  const bottom = FEET.height + PLINTH.height;
  return [bottom, DECK_HEIGHT].flatMap((height) =>
    roundedRing(DECK.width, DECK.depth, DECK.cornerRadius, height, BODY_RING_POINTS),
  );
}

/** El borde del disco, a la altura de la cara del vinilo. */
function discRing(): Vector3[] {
  const { center, radius } = DISC;
  return Array.from({ length: DISC_RING_POINTS }, (_, i) => {
    const angle = (2 * Math.PI * i) / DISC_RING_POINTS;
    return new Vector3(
      center.x + radius * Math.cos(angle),
      DECK_HEIGHT + DISC_TOP,
      center.z + radius * Math.sin(angle),
    ).multiplyScalar(MM);
  });
}

/** El canto de delante del panel de la derecha, sin su esquina: que el lienzo no lo corte. */
function panelFront(): Vector3[] {
  const right = DECK.width / 2 - DECK.cornerRadius;
  return bodyRings().filter(({ x, z }) => z > 0 && x >= SEAMS.x * MM && x <= right * MM);
}

/** Unos cuantos vértices de todo el aparato, en coordenadas de la escena: su silueta. */
export function silhouette(model: InstrumentModel): Vector3[] {
  const meshes: Mesh[] = [];
  model.root.updateMatrixWorld(true);
  model.root.traverse((object) => {
    if ((object as Mesh).isMesh) meshes.push(object as Mesh);
  });
  const vertices = meshes.reduce(
    (sum, mesh) => sum + mesh.geometry.getAttribute('position').count,
    0,
  );
  const step = Math.max(SILHOUETTE_STEP, vertices / SILHOUETTE_POINTS);
  const points: Vector3[] = [];
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    const samples = Math.ceil(position.count / step);
    for (let k = 0; k < samples; k++) {
      const i = Math.floor(((k * GOLDEN) % 1) * position.count);
      points.push(new Vector3().fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld));
    }
  }
  points.push(...bodyRings());
  return points;
}

/**
 * Los puntos de cada encuadre de «Tocar», los que cambian en el lienzo cuadrado del móvil
 * (`aparato`, los del completo, y `panel`, los de los controles) y los de la vista de detalle.
 */
export type ShotPoints = Readonly<
  Record<Shot | 'aparato' | 'panel' | 'detalle', readonly Vector3[]>
>;

/**
 * Lo que encuadra cada encuadre de «Tocar»: el aparato entero (`outline`); los diales de las capas
 * con sus pilotos; o los controles más de cerca, algo de lado: el panel de la derecha (el dial del
 * tempo, la pantalla y las teclas), el brazo entero (su eje y todo el recorrido de la cabeza), el
 * disco y los diales de las capas. Con un margen alrededor de las piezas que importan en cada uno,
 * para que los rótulos de la cubierta entren.
 */
export function shotPoints(
  model: InstrumentModel,
  shapes: readonly ControlShape[],
  outline: readonly Vector3[],
): ShotPoints {
  const around = (ids: readonly ControlId[], marginMm = SHOT_MARGIN_MM) => {
    const margin = new Vector3(marginMm * MM, 0, marginMm * MM);
    return ids.flatMap((id) =>
      corners(new Box3().setFromObject(model.controls.get(id)!).expandByVector(margin)),
    );
  };
  const arm = shapes.find((shape) => shape.id === 'arm')?.points ?? [];
  const panel = [
    ...around(['main', 'play', 'record', 'undo', 'arm']),
    ...arm,
    ...panelFront(),
    new Vector3(DISC.center.x, DECK_HEIGHT + DISC_TOP, DISC.center.z).multiplyScalar(MM),
  ];
  return {
    completo: [...outline],
    // El completo del móvil, que apura el aparato hasta los bordes: sin la sombra de detrás, que el
    // aparato tapa, pero con la de delante, para que se desvanezca dentro del lienzo y el borde no la
    // corte en recto (revisión de la fase 10, #1: sobre el fondo claro se veía).
    aparato: [...silhouette(model), ...shadowRing().filter((point) => point.z > 0)],
    capas: [...around(LAYER_CONTROLS), ...model.pilots.map((pilot) => pilot.position.clone())],
    // En el lienzo ancho caben el disco y las cuatro capas sin alejar apenas la cámara. En el
    // cuadrado, no: el disco se agarra por la mitad que se ve, y las capas tienen su encuadre
    // (fase 13).
    controles: [...panel, ...discRing(), ...around(LAYER_CONTROLS, 0)],
    panel,
    // De cerca, el dial del tempo, la pantalla y las teclas.
    detalle: around(['main', ...KEYS], DETAIL_MARGIN_MM),
  };
}

/**
 * Lo que encuadra el encuadre de cerca de un control: su pieza con un margen alrededor y, con el
 * dial principal, la pantalla, donde está su menú (los ajustes, los sonidos y la sesión).
 */
export function controlPoints(model: InstrumentModel, id: ControlId): Vector3[] {
  const margin = new Vector3(CONTROL_MARGIN_MM * MM, 0, CONTROL_MARGIN_MM * MM);
  const piece = model.controls.get(id);
  const points = piece ? corners(new Box3().setFromObject(piece).expandByVector(margin)) : [];
  if (id === 'main') points.push(...corners(new Box3().setFromObject(model.screen)));
  return points;
}
