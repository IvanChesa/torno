/**
 * Lo que encuadra cada encuadre (PLAN fase 6): la silueta del aparato con su sombra, y los puntos de
 * los de cerca de «Tocar». Se toman una vez, al construir el aparato.
 */
import { Box3, Vector3, type Mesh } from 'three';
import { BODY, LAYER_CONTROLS, type ControlId } from '../../instrument';
import { MM } from '../model/geometry';
import type { InstrumentModel } from '../model/instrument';
import type { Shot } from '../options';
import { corners, type ControlShape } from '../projection';

/**
 * Radio de la sombra de contacto, en mm: se desvanece del todo 8 mm más allá del canto del cuerpo, y
 * el encuadre la incluye entera (antes, el lienzo la cortaba en recto: revisión de la fase 5, #2).
 */
export const SHADOW_RADIUS = BODY.radius + 8;
/** Puntos del borde de la sombra que entran en la silueta del encuadre. */
const SHADOW_RING_POINTS = 48;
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
/**
 * Lo que se ve alrededor de un control en su encuadre de cerca (la guía, PLAN fase 7), en mm: lo
 * bastante para saber dónde está en el aparato (sus rótulos y lo que tiene al lado).
 */
const CONTROL_MARGIN_MM = 34;

/** El borde de la sombra de contacto, en la mesa: el encuadre la deja entera dentro del lienzo. */
export function shadowRing(): Vector3[] {
  return Array.from({ length: SHADOW_RING_POINTS }, (_, i) => {
    const angle = (2 * Math.PI * i) / SHADOW_RING_POINTS;
    return new Vector3(
      SHADOW_RADIUS * MM * Math.sin(angle),
      0,
      SHADOW_RADIUS * MM * Math.cos(angle),
    );
  });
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
  return points;
}

/**
 * Lo que encuadra cada encuadre de «Tocar»: el aparato entero (`outline`); los diales de las capas
 * con sus pilotos; o las teclas, el disco y el brazo entero (su eje y todo el recorrido de la
 * costilla). Con un margen alrededor de cada pieza, para que los rótulos de la cubierta entren.
 */
export function shotPoints(
  model: InstrumentModel,
  shapes: readonly ControlShape[],
  outline: readonly Vector3[],
): Record<Shot | 'aparato', Vector3[]> {
  const margin = new Vector3(SHOT_MARGIN_MM * MM, 0, SHOT_MARGIN_MM * MM);
  const around = (ids: readonly ControlId[]) =>
    ids.flatMap((id) =>
      corners(new Box3().setFromObject(model.controls.get(id)!).expandByVector(margin)),
    );
  const arm = shapes.find((shape) => shape.id === 'arm')?.points ?? [];
  return {
    completo: [...outline],
    // El completo del móvil, que apura el aparato hasta los bordes: sin la sombra de detrás, que el
    // aparato tapa, pero con la de delante, para que se desvanezca dentro del lienzo y el borde no la
    // corte en recto (revisión de la fase 10, #1: sobre el fondo claro se veía).
    aparato: [...silhouette(model), ...shadowRing().filter((point) => point.z > 0)],
    capas: [...around(LAYER_CONTROLS), ...model.pilots.map((pilot) => pilot.position.clone())],
    controles: [...around(['play', 'record', 'undo', 'disc', 'arm']), ...arm],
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
