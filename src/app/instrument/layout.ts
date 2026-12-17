/**
 * Medidas y distribución del aparato, en mm (PLAN fase 11, rediseño «Marfil»; DISENO.md §7). Es la
 * fuente del 3D (`scene/`), del instrumento HTML y de la guía.
 *
 * El aparato es un deck rectangular de aluminio marfil, bajo, sobre un zócalo grafito con patas de
 * goma (la maqueta aprobada por Iván, `docs/maqueta/marfil/`): el disco de vinilo a la izquierda, un
 * panel a la derecha separado por juntas finas, con el brazo arriba, el dial del tempo, la pantalla
 * de puntos y las tres teclas cobalto en fila; delante, los cuatro diales de las capas. Lo que las
 * imágenes no enseñan (la rueda de volumen y el reposo) va detrás, en la franja trasera.
 *
 * Coordenadas en planta, con el origen en el centro de la cubierta: x a la derecha y z hacia quien
 * toca; en el 3D, y hacia arriba, con la cubierta a `DECK_HEIGHT` de la mesa.
 */
import type { ControlId } from './catalog';

/** La cubierta: un rectángulo de esquinas redondeadas, más ancho que hondo. */
export const DECK = {
  width: 420,
  depth: 330,
  /** Radio de las esquinas en planta. */
  cornerRadius: 20,
} as const;

/**
 * El cuerpo de aluminio marfil, sin el zócalo: macizo y con el canto de arriba redondeado
 * (`bevel`). Lo impreso y las piezas quedan dentro de la parte plana.
 */
export const BODY = {
  height: 30,
  bevel: 2.5,
} as const;

/** Las patas de goma, en las cuatro esquinas por debajo del zócalo. */
export const FEET = { radius: 11, height: 4, inset: 34 } as const;

/** El zócalo grafito: el mismo rectángulo metido hacia dentro, entre las patas y el cuerpo. */
export const PLINTH = { inset: 5, height: 8 } as const;

/** Altura de la cubierta sobre la mesa. */
export const DECK_HEIGHT = FEET.height + PLINTH.height + BODY.height;

/**
 * Las juntas del panel de la derecha: una a lo hondo, que lo separa del disco, y otra a lo ancho,
 * que separa la parte del brazo de la de los controles. Bajan también por el canto.
 */
export const SEAMS = { x: 60, z: -20, width: 0.8 } as const;

/**
 * El disco: un plato grafito con el vinilo negro encima, su etiqueta marfil y el eje de acero.
 * `markRadius`: la marca cobalto de la etiqueta, que da una vuelta por compás.
 */
export const DISC = {
  center: { x: -70, z: -18 },
  /** Radio del vinilo (el del plato es algo menor). */
  radius: 122,
  platterRadius: 117,
  /** Del plato a la cubierta, el alto del plato y el grosor del vinilo. */
  gap: 1,
  platterHeight: 7,
  vinylThickness: 2,
  labelRadius: 42,
  spindleRadius: 3.2,
  markRadius: 32,
} as const;

/** Lo que sube la cara del vinilo sobre la cubierta. */
export const DISC_TOP = DISC.gap + DISC.platterHeight + DISC.vinylThickness;

/** Radio exterior del disco (el del vinilo, que vuela sobre el plato). */
export const DISC_OUTER_RADIUS = DISC.radius;

/** La pantalla de puntos ámbar, plana en el panel: centro y medidas en planta. */
export const SCREEN = { x: 130, z: 92, width: 84, depth: 20 } as const;

export type PieceShape = 'dial' | 'key' | 'button' | 'wheel';

/** Dónde va un control sobre la cubierta y qué ocupa. */
export interface Placement {
  readonly x: number;
  readonly z: number;
  /** Giro de la pieza en planta, en grados (0: mira hacia quien toca). */
  readonly angle: number;
  readonly shape: PieceShape;
  /** Radio de la huella de la pieza sobre la cubierta (o la mitad de su lado mayor). */
  readonly footprint: number;
  /** Alto de la pieza sobre la cubierta. */
  readonly height: number;
}

/** Los controles que son una pieza fija (todos menos el disco y el brazo). */
export type PlacedControl = Exclude<ControlId, 'disc' | 'arm'>;

const dial = (x: number, z: number, size: number, height: number): Placement => ({
  x,
  z,
  angle: 0,
  shape: 'dial',
  footprint: size / 2,
  height,
});

/** Diámetro de los diales de capa y del principal (el del tempo, grande y moleteado). */
export const LAYER_DIAL_SIZE = 20;
export const MAIN_DIAL_SIZE = 52;
/**
 * Los diales de las capas, de la 1 a la 4 de izquierda a derecha, en una fila delante del disco.
 * Separados 48 mm: a 320 px de ancho (el aparato entero, a unos 0,7 px/mm), sus zonas de 44 px aún
 * se pueden apartar sin destapar la pieza (PLAN §4.7; lo prueba `projection.spec.ts`).
 */
export const LAYER_ROW = { z: 140, x: [-156, -108, -60, -12], height: 16 } as const;

/**
 * Las teclas de transporte, cobalto, con forma de tecla de teclado (más estrechas arriba), en fila
 * bajo la pantalla: grabar, reproducir y deshacer. Separadas 50 mm y a 30 del canto: en el móvil
 * (320 px), sus zonas de 44 px se pueden apartar sin salirse del lienzo (`projection.spec.ts`).
 */
export const KEY = { width: 26, depth: 24, height: 10 } as const;
export const KEY_ROW = { z: 135, x: [80, 130, 180] } as const;
/** El botón de reposo. */
export const STANDBY_SIZE = 14;
/**
 * La rueda de volumen: su eje va a lo ancho (x) y su canto asoma por una ranura a lo hondo; hacia el
 * fondo, más volumen.
 */
export const WHEEL = { diameter: 32, width: 12, exposed: 8 } as const;

const key = (x: number): Placement => ({
  x,
  z: KEY_ROW.z,
  angle: 0,
  shape: 'key',
  footprint: KEY.width / 2,
  height: KEY.height,
});

export const PLACEMENTS: Readonly<Record<PlacedControl, Placement>> = {
  record: key(KEY_ROW.x[0]),
  play: key(KEY_ROW.x[1]),
  undo: key(KEY_ROW.x[2]),
  'layer-0': dial(LAYER_ROW.x[0], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  'layer-1': dial(LAYER_ROW.x[1], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  'layer-2': dial(LAYER_ROW.x[2], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  'layer-3': dial(LAYER_ROW.x[3], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  main: dial(130, 35, MAIN_DIAL_SIZE, 22),
  // Detrás: la rueda en el panel de la derecha, junto a la base del brazo, y el reposo en la esquina
  // de la izquierda. Los dos, lo bastante lejos del disco para que sus zonas de 44 px no lo pisen.
  volume: {
    x: 100,
    z: -138,
    angle: 0,
    shape: 'wheel',
    footprint: WHEEL.diameter / 2,
    height: WHEEL.exposed,
  },
  standby: {
    x: -190,
    z: -148,
    angle: 0,
    shape: 'button',
    footprint: STANDBY_SIZE / 2,
    height: 5,
  },
};

/**
 * Los pilotos: un punto de luz delante y a la derecha de cada dial de capa, bajo su número; y el de
 * grabar, a la izquierda de la pantalla.
 */
export const PILOTS = {
  /** Del centro del dial al del piloto. */
  dx: 15,
  dz: 7,
  /** Diámetro del bisel (el punto de luz, algo menor). */
  size: 6,
  record: { x: 73, z: SCREEN.z },
} as const;

/** El número de cada capa, impreso encima de su piloto. */
export const LAYER_NUMBER = { dx: 15, dz: -7 } as const;

/** El centro del piloto de una capa (de 0 a 3). */
export function pilotCenter(layer: number): Point {
  const x = LAYER_ROW.x[layer] ?? 0;
  return { x: x + PILOTS.dx, z: LAYER_ROW.z + PILOTS.dz };
}

/** «TORNO», grabado delante a la izquierda, a la altura de los diales. */
export const ENGRAVING = { x: -192, z: 140, size: 7 } as const;

/**
 * El brazo de aluminio, con su base arriba a la derecha y el contrapeso detrás: la barra acaba en
 * un fieltro gris (no una aguja). En reposo (sin filtro), el fieltro descansa fuera del vinilo, a su
 * derecha, sobre un poste; al girar hacia el disco, baja sobre el vinilo y el sonido se oscurece.
 */
export const ARM = {
  pivot: { x: 152, z: -102 },
  /** Del eje al centro del fieltro. */
  length: 151,
  /** Dirección de la barra en reposo, en grados desde +z (hacia quien toca) hacia +x. */
  restAngle: -33,
  /** Lo que gira de un extremo a otro, en grados (hacia el disco). */
  sweep: 24,
  /** La cabeza: un cilindro de aluminio sobre el fieltro. */
  headRadius: 9.5,
  feltHeight: 3,
  headHeight: 6,
  /** La base: una arandela marfil y el poste de aluminio. */
  washerRadius: 15,
  pivotSize: 8,
  /** Alto de la barra sobre la cubierta junto al eje. */
  barHeight: 25,
  /** El contrapeso, detrás del eje. */
  counterweight: { radius: 8, length: 20, offset: 30 },
} as const;

/** Lo que vuela el fieltro sobre el vinilo (o sobre su poste, en reposo). */
export const FELT_CLEARANCE = 1;

export interface Point {
  readonly x: number;
  readonly z: number;
}

const rad = (degrees: number): number => (degrees * Math.PI) / 180;

/** Un punto a `radius` mm de un centro, en un ángulo (grados desde +z hacia +x). */
export function polar(radius: number, angle: number, center: Point = { x: 0, z: 0 }): Point {
  return {
    x: center.x + radius * Math.sin(rad(angle)),
    z: center.z + radius * Math.cos(rad(angle)),
  };
}

/** El ángulo de la barra del brazo para un valor de 0 (reposo) a 1 (girado hacia el disco). */
export function armAngle(value: number): number {
  return ARM.restAngle - ARM.sweep * Math.min(1, Math.max(0, value));
}

/** Dirección de la barra del brazo para un valor de 0 a 1. */
export function armDirection(value: number): Point {
  return polar(1, armAngle(value));
}

/** El centro del fieltro del brazo para un valor de 0 a 1. */
export function armHead(value: number): Point {
  return polar(ARM.length, armAngle(value), ARM.pivot);
}

/** El centro de un control sobre la cubierta (el del brazo, en ese valor). */
export function controlCenter(id: ControlId, armValue = 0): Point {
  if (id === 'disc') return DISC.center;
  if (id === 'arm') return armHead(armValue);
  const { x, z } = PLACEMENTS[id];
  return { x, z };
}

/** Si un punto de la planta cae sobre el vinilo. */
export function onVinyl({ x, z }: Point): boolean {
  return Math.hypot(x - DISC.center.x, z - DISC.center.z) <= DISC.radius;
}
