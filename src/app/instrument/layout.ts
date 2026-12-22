/**
 * Medidas y distribución del aparato, en mm (PLAN fase 11, rediseño «Marfil»; DISENO.md §7). Es la
 * fuente del 3D (`scene/`), del instrumento HTML y de la guía.
 *
 * El aparato es un deck rectangular de aluminio marfil, bajo, sobre un zócalo grafito con patas de
 * goma (la maqueta aprobada por Iván, `docs/maqueta/marfil/`): el disco de vinilo a la izquierda, un
 * panel a la derecha separado por juntas finas, con el brazo arriba, el dial del tempo, la pantalla
 * de puntos y las tres teclas cobalto en fila; delante, los cuatro diales de las capas. Lo que las
 * imágenes no enseñan va donde casi no se ve desde delante (revisión de la sesión de estrategia,
 * punto 4): la rueda de volumen, en el canto derecho; el reposo, en la trasera; el piloto de cada
 * capa, en la raya de su dial, y el de grabar, dentro de su tecla.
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

/**
 * Las patas de goma, por debajo del zócalo, cerca de las esquinas: su centro, `insetX` mm del
 * lateral y `insetZ` mm del canto de delante o de detrás. Asoman un poco bajo el zócalo y se ven
 * desde delante, como en la maqueta (revisión de estrategia, punto 6).
 */
export const FEET = { radius: 12, height: 6, insetX: 42, insetZ: 15 } as const;

/**
 * El zócalo grafito: el mismo rectángulo, apenas metido hacia dentro, con grosor que se ve bajo el
 * cuerpo. Arriba, una línea oscura (`line`, de alto) lo separa del marfil.
 */
export const PLINTH = { inset: 1, height: 9, line: 1.2 } as const;

/** Altura de la cubierta sobre la mesa. */
export const DECK_HEIGHT = FEET.height + PLINTH.height + BODY.height;

/** La altura del centro de las piezas de los cantos (la rueda y el reposo): a media altura del cuerpo. */
export const EDGE_HEIGHT = FEET.height + PLINTH.height + BODY.height / 2;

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

/** La cara del cuerpo en la que va una pieza: la cubierta, el canto derecho o la trasera. */
export type PieceFace = 'top' | 'right' | 'back';

/**
 * Dónde va un control y qué ocupa. En la cubierta, `x` y `z` son su centro en planta y `height`, su
 * alto sobre ella. En un canto, `x` y `z` son el punto de la pieza que más asoma y `height`, la
 * altura de su centro respecto a la cubierta (negativa: por debajo).
 */
export interface Placement {
  readonly x: number;
  readonly z: number;
  /** Giro de la pieza en planta, en grados (0: mira hacia quien toca). */
  readonly angle: number;
  readonly shape: PieceShape;
  readonly face: PieceFace;
  /** Radio de la huella de la pieza sobre su cara (o la mitad de su lado mayor). */
  readonly footprint: number;
  readonly height: number;
}

/** Los controles que son una pieza fija (todos menos el disco y el brazo). */
export type PlacedControl = Exclude<ControlId, 'disc' | 'arm'>;

const dial = (x: number, z: number, size: number, height: number): Placement => ({
  x,
  z,
  angle: 0,
  shape: 'dial',
  face: 'top',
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
 * Las teclas de transporte, cobalto, con perfil de tecla de teclado: arriba miden `taper` de lo que
 * miden abajo.
 */
export const KEY = { width: 26, depth: 24, height: 10, taper: 0.8 } as const;

/** De izquierda a derecha: grabar, reproducir y deshacer. */
export const KEYS = ['record', 'play', 'undo'] as const;
export type TransportKey = (typeof KEYS)[number];

/** Cómo van las teclas: juntas o separadas (`KEY_ROW`). */
export type KeySpacing = 'joined' | 'apart';

/**
 * La fila de las teclas, bajo la pantalla y centrada con ella, de dos maneras:
 * - **juntas**, a 2 mm y en una sola cama, un bloque tan ancho como la pantalla: como en la maqueta
 *   (revisión de estrategia, punto 1);
 * - **separadas**, a 50 mm entre ejes, solo en el móvil (`keySpacing`, en
 *   `scene/camera/views.ts`). Allí cada una necesita su zona de 44 px (PLAN §4.7): a 320 px (unos
 *   0,75 px/mm), dos zonas que cubren cada una su tecla piden `22/0,75 + ancho/2` ≈ 43 mm entre ejes,
 *   y la de deshacer no puede salirse del lienzo ni la de grabar pisar la de la capa 4
 *   (`projection.spec.ts`).
 */
export const KEY_ROW = {
  z: 135,
  x: { joined: [102, 130, 158], apart: [80, 130, 180] },
} as const satisfies { z: number; x: Record<KeySpacing, readonly number[]> };

/**
 * El botón de reposo, en la trasera, cerca de la esquina de la izquierda: redondo, asoma `exposed`
 * mm de la cara de atrás, a media altura del cuerpo. Desde delante no se ve; su control sigue en su
 * sitio (y, en el plato del móvil, su zona de 44 px no pisa la del disco).
 */
export const STANDBY = { size: 12, exposed: 2.5, x: -176 } as const;
/**
 * La rueda de volumen, en el canto derecho, entre la base del brazo y la junta del panel: su eje va
 * a lo hondo (z) y su canto asoma `exposed` mm por una ranura del lateral, a media altura del
 * cuerpo. Hacia arriba, más volumen (como una rueda de pulgar). En el plato HTML, su ranura queda
 * entre la arandela del brazo y el dial del tempo.
 */
export const WHEEL = { diameter: 26, width: 8, exposed: 4, z: -40 } as const;

export const isKey = (id: ControlId): id is TransportKey =>
  (KEYS as readonly ControlId[]).includes(id);

/** El centro de una tecla en planta, con las tres juntas o separadas. */
export function keyCenter(id: TransportKey, spacing: KeySpacing): Point {
  return { x: KEY_ROW.x[spacing][KEYS.indexOf(id)]!, z: KEY_ROW.z };
}

const key = (id: TransportKey): Placement => ({
  ...keyCenter(id, 'joined'),
  angle: 0,
  shape: 'key',
  face: 'top',
  footprint: KEY.width / 2,
  height: KEY.height,
});

/** Cada pieza en su sitio (las teclas, juntas; separadas, en `keyCenter`). */
export const PLACEMENTS: Readonly<Record<PlacedControl, Placement>> = {
  record: key('record'),
  play: key('play'),
  undo: key('undo'),
  'layer-0': dial(LAYER_ROW.x[0], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  'layer-1': dial(LAYER_ROW.x[1], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  'layer-2': dial(LAYER_ROW.x[2], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  'layer-3': dial(LAYER_ROW.x[3], LAYER_ROW.z, LAYER_DIAL_SIZE, LAYER_ROW.height),
  main: dial(130, 35, MAIN_DIAL_SIZE, 22),
  // En los cantos: la rueda asoma por el lateral derecho y el reposo, por la trasera.
  volume: {
    x: DECK.width / 2 + WHEEL.exposed,
    z: WHEEL.z,
    angle: 0,
    shape: 'wheel',
    face: 'right',
    footprint: WHEEL.diameter / 2,
    height: EDGE_HEIGHT - DECK_HEIGHT,
  },
  standby: {
    x: STANDBY.x,
    z: -DECK.depth / 2 - STANDBY.exposed,
    angle: 0,
    shape: 'button',
    face: 'back',
    footprint: STANDBY.size / 2,
    height: EDGE_HEIGHT - DECK_HEIGHT,
  },
};

/**
 * El piloto de cada capa: un punto de luz en la raya de su dial, junto al borde de la tapa, en un
 * aro oscuro (`socket`, de radio); gira con él. Apagado, es el punto del final de la raya; encendido,
 * su luz contrasta con el aro (el verde, 10,6:1; `scripts/contrast.mjs`).
 */
export const DIAL_PILOT = { radius: 1, socket: 1.45 } as const;

/** El número de cada capa, impreso arriba a la derecha de su dial. */
export const LAYER_NUMBER = { dx: 15, dz: -7 } as const;

/**
 * «TORNO», grabado delante a la izquierda, a la altura de los diales: desde `x`, unos 21 mm de largo,
 * con aire hasta el hueco del primer dial (como en la maqueta).
 */
export const ENGRAVING = { x: -197, z: 140, size: 6, tracking: 0.12 } as const;

/**
 * El brazo de aluminio, con su base arriba a la derecha y el contrapeso detrás: la barra, larga,
 * acaba en un fieltro gris (no una aguja). En reposo (sin filtro), el fieltro descansa sobre el
 * vinilo, abajo a la derecha, a unos 4/5 del radio (como en la maqueta: revisión de estrategia,
 * punto 7); al girar hacia el centro del disco, el sonido se oscurece.
 */
export const ARM = {
  pivot: { x: 152, z: -102 },
  /** Del eje al centro del fieltro. */
  length: 224,
  /** Dirección de la barra en reposo, en grados desde +z (hacia quien toca) hacia +x. */
  restAngle: -45,
  /** Lo que gira de un extremo a otro, en grados (hacia el centro del disco). */
  sweep: 11.5,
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

/** Lo que vuela el fieltro sobre el vinilo. */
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

/** El ángulo de la barra del brazo para un valor de 0 (reposo) a 1 (hacia el centro del disco). */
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

/** El centro de un control en planta (el del brazo, en ese valor; las teclas, juntas o separadas). */
export function controlCenter(id: ControlId, armValue = 0, keys: KeySpacing = 'joined'): Point {
  if (id === 'disc') return DISC.center;
  if (id === 'arm') return armHead(armValue);
  if (isKey(id)) return keyCenter(id, keys);
  const { x, z } = PLACEMENTS[id];
  return { x, z };
}

/** Si un punto de la planta cae sobre el vinilo. */
export function onVinyl({ x, z }: Point): boolean {
  return Math.hypot(x - DISC.center.x, z - DISC.center.z) <= DISC.radius;
}
