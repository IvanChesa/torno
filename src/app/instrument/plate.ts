/**
 * El plato del instrumento HTML (PLAN fase 5.b; rectangular desde la fase 11, «Marfil»): la cubierta
 * del aparato vista desde arriba. Arriba, las piezas grandes en su sitio del aparato en 3D
 * (`layout.ts`): el disco a la izquierda, el dial del tempo a la derecha, el brazo, la rueda y el
 * reposo; en fracciones de la zona (de −1 a 1), para colocarlas con CSS. En la pantalla, x va a la
 * derecha y z hacia abajo (hacia quien toca, como en el aparato visto desde arriba). Las piezas de
 * los cantos van en su borde: la rueda, junto al canto derecho, y el reposo, en el de detrás.
 *
 * Delante, la fila de los cuatro diales y las tres teclas, en el mismo orden que en el aparato, va
 * en una fila flexible y no en milímetros: en un móvil de 320 px, las zonas de 44 px de siete piezas
 * no caben en los 420 mm de ancho (se pisarían) y la fila se parte en dos.
 *
 * Quien toca sin WebGL encuentra cada control donde está en el aparato, y la guía (fase 7) puede
 * señalar el mismo sitio en los dos.
 */
import { armHead, ARM, DECK, DISC, PLACEMENTS, WHEEL, type Point } from './layout';

/**
 * La zona de arriba del plato, en mm de la cubierta: todo el ancho y, a lo hondo, del canto de
 * detrás (con 18 mm más, para que las zonas de 44 px del reposo y de la rueda con todo el volumen no
 * se salgan en el móvil) hasta algo por delante del disco. La fila de delante va debajo.
 */
export const PLATE_AREA = {
  left: -DECK.width / 2,
  right: DECK.width / 2,
  top: -DECK.depth / 2 - 18,
  bottom: 118,
} as const;

const HALF_WIDTH = (PLATE_AREA.right - PLATE_AREA.left) / 2;
const HALF_DEPTH = (PLATE_AREA.bottom - PLATE_AREA.top) / 2;
const MIDDLE = (PLATE_AREA.bottom + PLATE_AREA.top) / 2;

/** Un punto de la zona de arriba, en fracciones de su medio ancho (x) y de su medio fondo (z). */
export interface PlateSpot {
  readonly x: number;
  readonly z: number;
}

/**
 * Una ranura recta (el brazo y la rueda): su centro, su largo (en fracciones del ancho del plato),
 * su giro en la pantalla (grados) y hacia dónde sube el valor al arrastrar.
 */
export interface PlateTrack extends PlateSpot {
  readonly length: number;
  readonly angle: number;
  readonly axis: { readonly x: number; readonly y: number };
}

/** Hacia dónde sale el rótulo de su punto. */
export type LabelSide = 'right' | 'left' | 'bottom';

export interface PlateLabel extends PlateSpot {
  readonly side: LabelSide;
}

/** Los rótulos de la zona de arriba (en el móvil no caben: van en una leyenda). */
export type PlateLabelId = 'main' | 'volume' | 'standby' | 'arm';

/**
 * La ranura del brazo, algo más larga que el recorrido de su fieltro, y solo hacia fuera (hacia
 * dentro acaba sobre el disco): se agarra mejor.
 */
const ARM_TRACK_EXTRA = 0.1;
/** Lo que se separan los rótulos de su pieza, en mm (con la pieza a su tamaño de escritorio). */
const LABEL_GAP = 5;
/** La zona de toque más pequeña, en mm del plato del escritorio (44 px a unos 1,33 px/mm). */
const TARGET_MM = 33;
/**
 * La rueda está en el canto derecho del aparato: en el plato, su ranura va a lo hondo junto a ese
 * canto, `VOLUME_INSET` mm por dentro (más volumen hacia el fondo, como su canto sube en el 3D).
 */
const VOLUME_INSET = 12;

export const spot = ({ x, z }: Point): PlateSpot => ({
  x: x / HALF_WIDTH,
  z: (z - MIDDLE) / HALF_DEPTH,
});

/** Una ranura de `from` (el valor 0) a `to` (el 1), en mm. */
function track(from: Point, to: Point): PlateTrack {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  return {
    ...spot({ x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 }),
    length: length / (2 * HALF_WIDTH),
    angle: (Math.atan2(dz, dx) * 180) / Math.PI,
    axis: { x: dx / length, y: dz / length },
  };
}

const rest = armHead(0);
const full = armHead(1);
const armStart = {
  x: rest.x + (rest.x - full.x) * ARM_TRACK_EXTRA,
  z: rest.z + (rest.z - full.z) * ARM_TRACK_EXTRA,
};
const { main, standby } = PLACEMENTS;
const volume = { x: DECK.width / 2 - VOLUME_INSET, z: WHEEL.z };
const volumeReach = WHEEL.diameter / 2;

export const PLATE = {
  /** Ancho entre alto de la zona de arriba. */
  aspect: (2 * HALF_WIDTH) / (2 * HALF_DEPTH),
  /** El disco: su centro, su diámetro y el de su etiqueta (en fracciones del ancho). */
  disc: {
    ...spot(DISC.center),
    size: (2 * DISC.radius) / (2 * HALF_WIDTH),
    label: DISC.labelRadius / DISC.radius,
  },
  controls: {
    main: spot(main),
    standby: spot(standby),
  },
  /** El dial del tempo, en fracciones del ancho (los diales de capa y las teclas van en la fila). */
  mainSize: (2 * main.footprint) / (2 * HALF_WIDTH),
  /** La base del brazo, que no se toca: de ella sale la barra. */
  armPivot: spot(ARM.pivot),
  armWasher: (2 * ARM.washerRadius) / (2 * HALF_WIDTH),
  /** El brazo: del reposo (sin filtro, abajo a la derecha del vinilo) hacia el centro del disco. */
  arm: track(armStart, full),
  /** La rueda, junto al canto derecho: más volumen hacia el fondo. */
  volume: track(
    { x: volume.x, z: volume.z + volumeReach },
    { x: volume.x, z: volume.z - volumeReach },
  ),
  labels: {
    main: { ...spot({ x: main.x, z: main.z + main.footprint + LABEL_GAP }), side: 'bottom' },
    // A la izquierda de su ranura (a la derecha está el canto), a la altura de su mitad de delante:
    // lejos del rótulo del brazo, que va debajo de su arandela.
    volume: {
      ...spot({ x: volume.x - TARGET_MM / 2 - LABEL_GAP, z: volume.z + volumeReach / 2 }),
      side: 'left',
    },
    standby: {
      ...spot({ x: standby.x + TARGET_MM / 2 + LABEL_GAP, z: standby.z }),
      side: 'right',
    },
    arm: {
      ...spot({ x: ARM.pivot.x, z: ARM.pivot.z + ARM.washerRadius + LABEL_GAP }),
      side: 'bottom',
    },
  } as Readonly<Record<PlateLabelId, PlateLabel>>,
} as const;
