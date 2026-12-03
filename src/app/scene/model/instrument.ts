/**
 * El aparato (PLAN §4.6; modelo nuevo de la fase 10): cada pieza de `instrument/layout.ts` con su
 * detalle y los materiales de DISENO.md §7. Un cuerpo de barro torneado sobre un zócalo oscuro, con
 * el canto en chaflán y un filete de latón embutido; el disco dentro de un bisel de latón; diales de
 * latón torneados (pestaña, moleteado y tapa achaflanada); teclas bajas de cerámica, cada una en su
 * cama; pilotos y reposo con su bisel. Sin DOM: las texturas de canvas (pantalla, cubierta impresa,
 * rótulos y sombra) las pone quien lo monta, así que se puede construir y medir en Node.
 *
 * En la escena, y = 0 es la mesa, x va a la derecha y z hacia quien toca; todo en metros.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  PlaneGeometry,
  RingGeometry,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  type Material,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ARM,
  armDirection,
  BODY,
  DECK_HEIGHT,
  DISC,
  DISC_OUTER_RADIUS,
  INLAY,
  KEY,
  LAYER_CONTROLS,
  LAYER_DIAL_SIZE,
  PILOTS,
  PLACEMENTS,
  PLINTH,
  polar,
  SCREEN,
  STANDBY_SIZE,
  TRAY,
  WHEEL,
  type ControlId,
  type PlacedControl,
} from '../../instrument';
import type { InstrumentMaterials } from '../materials/materials';
import { PRINT_INNER_RADIUS, PRINT_RADIUS } from '../materials/print';
import type { LabelIcon } from '../materials/textures';
import {
  lathe,
  latheSector,
  MM,
  profilePoints,
  rad,
  shade,
  tileLathe,
  type ProfilePoint,
} from './geometry';

/** Los segmentos de las piezas torneadas (según la calidad). */
export interface ModelOptions {
  /** Alrededor de las piezas grandes: el cuerpo, el disco y la cubierta. */
  readonly roundSegments: number;
  /** Alrededor de las pequeñas: diales, pilotos, tornillos. */
  readonly smallSegments: number;
}

export type KeyId = 'play' | 'record' | 'undo' | 'standby';

/** Lo que el montaje de la escena necesita tocar después de construir el aparato. */
export interface InstrumentModel {
  readonly root: Group;
  /**
   * La pieza de cada control: el grupo que gira (diales, rueda, brazo, disco) o que se hunde
   * (teclas). Su posición es la del control en la escena.
   */
  readonly controls: ReadonlyMap<ControlId, Object3D>;
  /** La rueda gira sobre un eje propio (en tangente), dentro de su grupo. */
  readonly wheel: Object3D;
  /** Los pilotos de las capas, en orden, y el de grabar. */
  readonly pilots: readonly Mesh[];
  readonly recordLed: Mesh;
  /** El anillo de luz que rodea el dial de la capa elegida. */
  readonly selection: Object3D;
  /** La pantalla, lo impreso en la cubierta y el plano de cada rótulo, para ponerles su textura. */
  readonly screen: Mesh;
  readonly print: Mesh;
  readonly labels: ReadonlyMap<LabelIcon, Mesh>;
  /**
   * Las piezas en niveles, de abajo arriba, para la vista despiezada (PLAN fase 7): cada nivel sube
   * su `lift` (en metros) cuando está despiezado del todo.
   */
  readonly levels: readonly ExplodeLevel[];
}

export interface ExplodeLevel {
  readonly group: Group;
  readonly lift: number;
}

/**
 * Lo que sube cada nivel en la vista despiezada, en mm: el cuerpo se queda; la cubierta con lo
 * impreso, los biseles, las camas de las teclas y los pilotos; la bandeja con la pantalla; el disco;
 * y, arriba del todo, el latón y la cerámica que se tocan (diales, teclas, rueda, reposo y brazo).
 */
export const EXPLODE_LIFT_MM = [0, 34, 62, 84, 118] as const;

/** El mosaico de la cerámica: una vez cada 80 mm. */
export const CERAMIC_TILE_MM = 80;
const TILE = CERAMIC_TILE_MM * MM;
/** Estrías del moleteado alrededor de un dial de capa (las demás piezas, en proporción). */
const KNURL_RIDGES_PER_MM = 1 / 1.1;

/** Inclinación de la cara de dentro de la bandeja: lo que avanza hacia fuera por mm de alto. */
const LEAN = Math.tan(rad(TRAY.lean));
/** Radio de la cara de dentro de la bandeja a una altura sobre la cubierta. */
const trayInner = (height: number) => TRAY.innerRadius + height * LEAN;

/**
 * Lo que multiplica el color del esmalte donde se quiebra (el canto del disco): un tostado claro,
 * el barro que asoma bajo el esmalte fino.
 */
const GLAZE_BREAK = [2.2, 1.15, 1.6] as const;

/** Radio de la cubierta plana: la cubre hasta el filete de latón, que tapa la junta con el cuerpo. */
const DECK_RADIUS = INLAY.inner + 1.5;
/** Grosor de la cubierta, que apoya en una repisa del cuerpo (se ve en la vista despiezada). */
const DECK_THICKNESS = 3;
/**
 * El hueco de dentro del cuerpo, oscuro: lo que se ve al despiezar, cuando sube la cubierta. Sin él,
 * la cubierta subía sobre un cuerpo macizo del mismo barro y el despiece no se leía (fase 10).
 */
const HOLLOW = { radius: DECK_RADIUS - 5, floor: PLINTH.height + 6 } as const;

/** Coloca un objeto en un punto polar de la cubierta (mm), girado hacia fuera, a una altura (mm). */
function place(object: Object3D, radius: number, angle: number, height = DECK_HEIGHT): void {
  const point = polar(radius, angle);
  object.position.set(point.x * MM, height * MM, point.z * MM);
  object.rotation.y = rad(angle);
}

function mesh(geometry: BufferGeometry, material: Material, name: string): Mesh {
  const result = new Mesh(geometry, material);
  result.name = name;
  return result;
}

/** Un torneado sin color propio: blanco por vértice (los materiales con colores por vértice). */
const plain = (geometry: BufferGeometry) => shade(geometry, () => 1);

const smoothstep = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * La pátina del latón: más oscuro donde la pieza toca la cubierta (ahí se acumula) y limpio donde se
 * toca. `floor` es la altura de la cubierta en el sistema de la geometría, en mm.
 */
function patina(geometry: BufferGeometry, floor = 0, reach = 2.2): BufferGeometry {
  return shade(geometry, (_x, y) => 0.66 + 0.34 * smoothstep(0, reach, y / MM - floor));
}

/** Un color por vértice (RGB, multiplica el del material), según su posición en metros. */
function tint(
  geometry: BufferGeometry,
  factor: (x: number, y: number, z: number) => readonly [number, number, number],
): BufferGeometry {
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(3 * position.count);
  for (let i = 0; i < position.count; i++) {
    const [r, g, b] = factor(position.getX(i), position.getY(i), position.getZ(i));
    colors.set([r, g, b], 3 * i);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}

/** Une geometrías de un mismo material (todas sin índice) y libera las de partida. */
function merge(parts: BufferGeometry[], name: string): BufferGeometry {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const merged = mergeGeometries(flat);
  for (const part of new Set([...parts, ...flat])) part.dispose();
  if (!merged) throw new Error(`No se pudo unir: ${name}`);
  return merged;
}

/** Un rectángulo de esquinas redondeadas, centrado, en el plano (x, y). */
function roundedRect(width: number, depth: number, radius: number): Shape {
  const shape = new Shape();
  const [w, d, r] = [width / 2, depth / 2, Math.min(radius, width / 2, depth / 2)];
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);
  return shape;
}

/** Lleva una geometría del plano (x, y) a la cubierta: tumbada, a una altura (mm) y girada. */
function onDeck(geometry: BufferGeometry, radius: number, angle: number, height: number) {
  geometry.rotateX(-Math.PI / 2);
  geometry.rotateY(rad(angle));
  const point = polar(radius, angle);
  geometry.translate(point.x * MM, height * MM, point.z * MM);
  return geometry;
}

export function buildInstrument(
  materials: InstrumentMaterials,
  options: ModelOptions,
): InstrumentModel {
  const root = new Group();
  root.name = 'torno';
  const controls = new Map<ControlId, Object3D>();

  const [base, cover, tray3d, platter, top] = EXPLODE_LIFT_MM.map(() => new Group()) as [
    Group,
    Group,
    Group,
    Group,
    Group,
  ];
  root.add(base, cover, tray3d, platter, top);
  base.add(body(materials, options), plinth(materials, options));
  cover.add(...deck(materials, options));
  const disc = discGroup(materials, options);
  controls.set('disc', disc);
  const print = mesh(
    new RingGeometry(PRINT_INNER_RADIUS * MM, PRINT_RADIUS * MM, options.roundSegments, 1),
    materials.print,
    'cubierta impresa',
  );
  print.rotation.x = -Math.PI / 2;
  print.position.y = (DECK_HEIGHT + 0.05) * MM;
  platter.add(disc);
  cover.add(print, deckBrass(materials, options), deckRecesses(materials, options));

  const tray = trayGroup(materials, options);
  tray3d.add(tray.group);

  const labels = new Map<LabelIcon, Mesh>();
  for (const id of ['play', 'record', 'undo'] as const) {
    const key = keyGroup(materials, id);
    controls.set(id, key.group);
    labels.set(id, key.label);
    top.add(key.group);
  }
  const standby = standbyGroup(materials, options);
  controls.set('standby', standby.group);
  labels.set('standby', standby.label);
  top.add(standby.group);

  for (const id of [...LAYER_CONTROLS, 'main'] as PlacedControl[]) {
    const dial = dialGroup(materials, options, id);
    controls.set(id, dial);
    top.add(dial);
  }
  const lights = pilots(materials, options);
  cover.add(...lights.pilots, lights.recordLed);

  const selection = mesh(
    new TorusGeometry((LAYER_DIAL_SIZE / 2 + 2.6) * MM, 0.55 * MM, 8, options.smallSegments * 2),
    materials.selection,
    'capa elegida',
  );
  selection.rotation.x = -Math.PI / 2;
  selection.position.y = (DECK_HEIGHT + 0.4) * MM;
  cover.add(selection);

  const wheel = wheelGroup(materials, options);
  controls.set('volume', wheel.group);
  top.add(wheel.group);

  const arm = armGroup(materials, options);
  controls.set('arm', arm);
  top.add(arm);

  return {
    root,
    controls,
    wheel: wheel.pivot,
    pilots: lights.pilots,
    recordLed: lights.recordLed,
    selection,
    screen: tray.screen,
    print,
    labels,
    levels: [base, cover, tray3d, platter, top].map((group, i) => ({
      group,
      lift: (EXPLODE_LIFT_MM[i] ?? 0) * MM,
    })),
  };
}

/**
 * El cuerpo: una pieza de barro torneada. Por debajo, plano, hasta la panza, que se abre con una
 * curva amplia hasta la pared; la pared sube recta con dos anillos de torneado y termina en un
 * chaflán a 45°. Por dentro, un escalón y el suelo, a `DECK_THICKNESS` bajo la cubierta: lo que se
 * ve cuando la cubierta sube en la vista despiezada.
 */
function body(materials: InstrumentMaterials, { roundSegments }: ModelOptions): Mesh {
  const bottom = PLINTH.height;
  const R = BODY.radius;
  const top = DECK_HEIGHT;
  const chamfer = BODY.chamfer;
  // Dos anillos de torneado en la pared: un surco suave de medio mm.
  const ring = (y: number): ProfilePoint[] => [
    [R, y - 0.9, 0.9],
    [R - 0.45, y, 0.9],
    [R, y + 0.9, 0.9],
  ];
  const profile: ProfilePoint[] = [
    // Por debajo no se ve nunca (está sobre el zócalo): sin tapa.
    [PLINTH.radius - 4, bottom],
    [BODY.baseRadius, bottom, 2],
    [R, bottom + 3, 13],
    ...ring(bottom + 19),
    ...ring(bottom + 23.5),
    [R, top - chamfer, 0.5],
    [R - chamfer, top, 0.5],
    [DECK_RADIUS, top],
    // La repisa en la que apoya la cubierta; dentro, el hueco (en `plinth`).
    [DECK_RADIUS, top - DECK_THICKNESS],
    [HOLLOW.radius, top - DECK_THICKNESS],
  ];
  const points = profilePoints(profile, { segments: 8 });
  const geometry = lathe(points, roundSegments);
  tileLathe(geometry, points, roundSegments, {
    uRepeat: Math.round((2 * Math.PI * BODY.radius) / CERAMIC_TILE_MM),
    tile: TILE,
  });
  return mesh(geometry, materials.body, 'cuerpo');
}

/**
 * El zócalo oscuro sobre el que flota el cuerpo (en lugar de las patas) y, de la misma goma, el
 * hueco de dentro: su pared y su suelo, que solo se ven al despiezar. Una sola pieza.
 */
function plinth(materials: InstrumentMaterials, { roundSegments }: ModelOptions): Mesh {
  const foot = profilePoints([
    [PLINTH.radius - 6, 0],
    [PLINTH.radius, 0, 1.2],
    [PLINTH.radius, PLINTH.height + 1],
  ]);
  const inside = profilePoints([
    [HOLLOW.radius, DECK_HEIGHT - DECK_THICKNESS],
    [HOLLOW.radius, HOLLOW.floor],
    [0, HOLLOW.floor],
  ]);
  const parts = [lathe(foot, roundSegments), lathe(inside, roundSegments)];
  return mesh(merge(parts, 'zócalo'), materials.rubber, 'zócalo');
}

/**
 * La cubierta: el plano de arriba hasta el filete, con el mosaico en planta, y su canto (lo que se
 * ve cuando sube en la vista despiezada).
 */
function deck(materials: InstrumentMaterials, { roundSegments }: ModelOptions): Mesh[] {
  const geometry = new CircleGeometry(DECK_RADIUS * MM, roundSegments);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / TILE, position.getY(i) / TILE);
  }
  const plate = mesh(geometry, materials.body, 'cubierta');
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = DECK_HEIGHT * MM;
  const edgePoints = profilePoints([
    [DECK_RADIUS, DECK_HEIGHT - DECK_THICKNESS],
    [DECK_RADIUS, DECK_HEIGHT],
  ]);
  const edgeGeometry = lathe(edgePoints, roundSegments);
  tileLathe(edgeGeometry, edgePoints, roundSegments, {
    uRepeat: Math.round((2 * Math.PI * DECK_RADIUS) / CERAMIC_TILE_MM),
    tile: TILE,
  });
  return [plate, mesh(edgeGeometry, materials.body, 'canto de la cubierta')];
}

/**
 * El latón fijo a la cubierta, en una sola malla: el filete del canto, el bisel del disco y los de
 * los pilotos, el reposo y la ranura de la rueda.
 */
function deckBrass(
  materials: InstrumentMaterials,
  { roundSegments, smallSegments }: ModelOptions,
): Mesh {
  const D = DECK_HEIGHT;
  const parts: BufferGeometry[] = [];
  // El filete: una cinta de latón embutida, a ras (asoma una décima).
  const inlay = lathe(
    profilePoints(
      [
        [INLAY.inner, D - 0.5],
        [INLAY.outer, D - 0.5],
        [INLAY.outer, D + 0.12, 0.12],
        [INLAY.inner, D + 0.12, 0.12],
      ],
      { closed: true, segments: 2 },
    ),
    roundSegments,
  );
  parts.push(shade(inlay, () => 0.92));
  // El bisel del disco: un aro de latón con sus dos cantos achaflanados.
  const bezelIn = DISC_OUTER_RADIUS - DISC.bezelWidth;
  const bezel = lathe(
    profilePoints(
      [
        [bezelIn, D - 0.5],
        [DISC_OUTER_RADIUS, D - 0.5],
        [DISC_OUTER_RADIUS, D + 0.6, 0.3],
        [DISC_OUTER_RADIUS - 0.9, D + 1.6, 0.3],
        [bezelIn + 0.9, D + 1.6, 0.3],
        [bezelIn, D + 0.6, 0.3],
      ],
      { closed: true, segments: 3 },
    ),
    roundSegments,
  );
  parts.push(patina(bezel, D, 1.4));
  // Los biseles de los pilotos y del reposo: un aro bajo con el canto achaflanado.
  const ringAt = (inner: number, outer: number, height: number, radius: number, angle: number) => {
    const geometry = lathe(
      profilePoints(
        [
          [inner, -0.3],
          [outer, -0.3],
          [outer, height * 0.55, 0.2],
          [outer - 0.5, height, 0.2],
          [inner, height],
        ],
        { closed: true, segments: 2 },
      ),
      Math.max(16, smallSegments),
    );
    const point = polar(radius, angle);
    geometry.translate(point.x * MM, D * MM, point.z * MM);
    return patina(geometry, D, height);
  };
  for (const id of LAYER_CONTROLS) {
    parts.push(
      ringAt(2.3, PILOTS.size / 2, 0.9, PILOTS.radius, PLACEMENTS[id as PlacedControl].angle),
    );
  }
  parts.push(ringAt(2.3, PILOTS.size / 2, 0.9, PILOTS.recordRadius, PLACEMENTS.record.angle));
  parts.push(
    ringAt(
      STANDBY_SIZE / 2 - 1.6,
      STANDBY_SIZE / 2,
      1.2,
      PLACEMENTS.standby.radius,
      PLACEMENTS.standby.angle,
    ),
  );
  // El marco de la ranura de la rueda: un rectángulo de latón con el canto redondeado.
  const frame = roundedRect((WHEEL.width + 8) * MM, (WHEEL.diameter + 8) * MM, 3.5 * MM);
  frame.holes.push(roundedRect((WHEEL.width + 4.6) * MM, (WHEEL.diameter + 4.6) * MM, 1.8 * MM));
  const frameGeometry = new ExtrudeGeometry(frame, {
    depth: 0.5 * MM,
    bevelEnabled: true,
    bevelThickness: 0.35 * MM,
    bevelSize: 0.35 * MM,
    bevelSegments: 2,
    curveSegments: 6,
  });
  parts.push(
    patina(
      onDeck(frameGeometry, PLACEMENTS.volume.radius, PLACEMENTS.volume.angle, D - 0.2),
      D,
      1.2,
    ),
  );
  return mesh(merge(parts, 'latón de la cubierta'), materials.brass, 'latón de la cubierta');
}

/**
 * Lo oscuro de la cubierta, en una sola malla: el hueco alrededor del disco y las camas de las
 * teclas (la sombra de un milímetro que deja cada tecla alrededor).
 */
function deckRecesses(materials: InstrumentMaterials, { roundSegments }: ModelOptions): Mesh {
  const parts: BufferGeometry[] = [];
  const well = new RingGeometry(
    (DISC.radius - 4) * MM,
    (DISC_OUTER_RADIUS - DISC.bezelWidth + 0.2) * MM,
    roundSegments,
  );
  well.rotateX(-Math.PI / 2);
  well.translate(0, (DECK_HEIGHT + 0.04) * MM, 0);
  parts.push(well);
  for (const id of ['play', 'record', 'undo'] as const) {
    const bed = new ShapeGeometry(roundedRect(KEY.width + 1.8, KEY.depth + 1.8, 4.4), 6);
    bed.scale(MM, MM, 1);
    const placement = PLACEMENTS[id];
    parts.push(onDeck(bed, placement.radius, placement.angle, DECK_HEIGHT + 0.04));
  }
  return mesh(merge(parts, 'huecos de la cubierta'), materials.recess, 'huecos de la cubierta');
}

/**
 * El disco: cerámica con un esmalte de ceniza oliva que se oscurece hacia el borde, donde se
 * acumula, y se quiebra a tostado en el chaflán, donde es más fino; el eje de latón torneado y la
 * marca crema que da la vuelta.
 */
function discGroup(
  materials: InstrumentMaterials,
  { roundSegments, smallSegments }: ModelOptions,
): Group {
  const group = new Group();
  group.name = 'disco';
  const base = DECK_HEIGHT + DISC.gap;
  const top = base + DISC.thickness;
  const r = DISC.radius;
  const chamfer = 1.6;
  // La cara de arriba en anillos, para que el esmalte cambie poco a poco hacia el borde.
  const glaze: ProfilePoint[] = [
    [0, base],
    [r - 0.6, base],
    [r, base + 0.6, 0.4],
    [r, top - chamfer, 0.6],
    [r - chamfer, top, 0.6],
    [r * 0.94, top],
    [r * 0.86, top],
    [r * 0.74, top],
    [r * 0.6, top],
    [0, top],
  ];
  const glazeGeometry = tint(
    lathe(profilePoints(glaze, { segments: 4 }), roundSegments),
    (x, y, z) => {
      const radius = Math.hypot(x, z) / MM;
      // Se oscurece hacia el borde (donde se acumula el esmalte)…
      const pool = 1 - 0.22 * smoothstep(0.7 * r, r - chamfer, radius);
      // …y en el chaflán y el canto, donde es más fino, se quiebra a tostado: deja ver el barro.
      const height = y / MM;
      const edge = radius > r - chamfer - 0.3 ? smoothstep(top, top - chamfer - 1, height) : 0;
      const k = 0.8 * edge;
      return [
        (1 - k) * pool + k * GLAZE_BREAK[0],
        (1 - k) * pool + k * GLAZE_BREAK[1],
        (1 - k) * pool + k * GLAZE_BREAK[2],
      ];
    },
  );
  // Coordenadas en planta, como la cubierta: el grano de la cerámica, apenas, bajo el esmalte.
  const glazeUv = glazeGeometry.getAttribute('uv');
  const glazePosition = glazeGeometry.getAttribute('position');
  for (let i = 0; i < glazeUv.count; i++) {
    glazeUv.setXY(i, glazePosition.getX(i) / TILE, glazePosition.getZ(i) / TILE);
  }
  group.add(mesh(glazeGeometry, materials.glaze, 'esmalte'));

  // El eje: dos escalones torneados y un punto hundido en el centro.
  const hub: ProfilePoint[] = [
    [0, top],
    [DISC.hubRadius, top],
    [DISC.hubRadius, top + 1.4, 0.3],
    [DISC.hubRadius - 0.8, top + 2.1, 0.2],
    [DISC.hubRadius - 2.4, top + 2.1, 0.2],
    [DISC.hubRadius - 2.4, top + 3.2, 0.3],
    [DISC.hubRadius - 3.2, top + 3.8, 0.2],
    [1.4, top + 3.8, 0.4],
    [0, top + 3.2],
  ];
  group.add(
    mesh(
      patina(lathe(profilePoints(hub), smallSegments), top, 1.2),
      materials.brass,
      'eje del disco',
    ),
  );

  const mark = mesh(new CircleGeometry(3 * MM, smallSegments), materials.key, 'marca');
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(0, (top + 0.05) * MM, DISC.markRadius * MM);
  group.add(mark);
  return group;
}

/**
 * La bandeja de detrás: la pared de barro con su remate de latón, la pantalla curva en su cara de
 * dentro, en un marco oscuro, y cuatro tornillos.
 */
function trayGroup(
  materials: InstrumentMaterials,
  { roundSegments, smallSegments }: ModelOptions,
): { group: Group; screen: Mesh } {
  const group = new Group();
  group.name = 'bandeja';
  const D = DECK_HEIGHT;
  // Arranca por debajo de la cubierta, para salir de ella sin dejar hueco.
  const sunk = -DECK_THICKNESS - 1;
  const outer = TRAY.innerRadius + TRAY.thickness;
  const capHeight = 1.4;
  const clay = TRAY.height - capHeight;
  const profile: ProfilePoint[] = [
    [outer + sunk * LEAN, D + sunk],
    [outer + clay * LEAN, D + clay, 0.3],
    [trayInner(clay), D + clay, 0.3],
    [trayInner(sunk), D + sunk],
  ];
  const segments = Math.max(24, Math.round((roundSegments * 2 * TRAY.halfAngle) / 360) * 2);
  const arc = TRAY.innerRadius * rad(2 * TRAY.halfAngle);
  group.add(
    mesh(
      latheSector(
        profilePoints(profile, { closed: true }),
        segments,
        180 - TRAY.halfAngle,
        180 + TRAY.halfAngle,
        { uRepeat: arc / CERAMIC_TILE_MM, tile: TILE },
      ),
      materials.body,
      'bandeja',
    ),
  );
  // El remate de latón, un poco más ancho que el barro y con los cantos achaflanados.
  const cap: ProfilePoint[] = [
    [outer + clay * LEAN + 0.35, D + clay],
    [outer + TRAY.height * LEAN + 0.35, D + TRAY.height - 0.6, 0.2],
    [outer + TRAY.height * LEAN - 0.25, D + TRAY.height, 0.2],
    [trayInner(TRAY.height) + 0.25, D + TRAY.height, 0.2],
    [trayInner(TRAY.height) - 0.35, D + TRAY.height - 0.6, 0.2],
    [trayInner(clay) - 0.35, D + clay],
  ];
  group.add(
    mesh(
      plain(
        latheSector(
          profilePoints(cap, { closed: true, segments: 2 }),
          segments,
          180 - TRAY.halfAngle - 0.3,
          180 + TRAY.halfAngle + 0.3,
        ),
      ),
      materials.brass,
      'remate de la bandeja',
    ),
  );

  // El marco: una banda oscura algo mayor que la pantalla, a un cuarto de mm de la cara.
  const frameMargin = 1.8;
  const frameProfile: ProfilePoint[] = [
    [trayInner(SCREEN.top + frameMargin) - 0.25, D + SCREEN.top + frameMargin],
    [trayInner(SCREEN.bottom - frameMargin) - 0.25, D + SCREEN.bottom - frameMargin],
  ];
  const frameAngle = SCREEN.halfAngle + (frameMargin / TRAY.innerRadius) * (180 / Math.PI);
  group.add(
    mesh(
      lathe(
        profilePoints(frameProfile),
        Math.max(24, segments),
        180 - frameAngle,
        180 + frameAngle,
      ),
      materials.recess,
      'marco de la pantalla',
    ),
  );

  // La pantalla, medio mm por delante de la cara: de arriba abajo, para que mire al disco.
  const offset = 0.5;
  const screenProfile: ProfilePoint[] = [
    [trayInner(SCREEN.top) - offset, D + SCREEN.top],
    [trayInner(SCREEN.bottom) - offset, D + SCREEN.bottom],
  ];
  const geometry = lathe(
    profilePoints(screenProfile),
    Math.max(24, segments),
    180 - SCREEN.halfAngle,
    180 + SCREEN.halfAngle,
  );
  // Vista desde delante, la pantalla va de derecha a izquierda y de arriba abajo al revés que sus
  // coordenadas de textura: se giran las dos para que el texto se lea.
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), 1 - uv.getY(i));
  const screen = mesh(geometry, materials.screen, 'pantalla');
  group.add(screen);
  group.add(...screws(materials, smallSegments));
  return { group, screen };
}

/** Los tornillos de las esquinas de la pantalla, con su ranura (dos geometrías unidas). */
function screws(materials: InstrumentMaterials, segments: number): Mesh[] {
  const heads: BufferGeometry[] = [];
  const slots: BufferGeometry[] = [];
  const screwAngle = SCREEN.halfAngle + (TRAY.halfAngle - SCREEN.halfAngle) / 2;
  for (const angle of [180 - screwAngle, 180 + screwAngle]) {
    for (const height of [SCREEN.bottom + 2, SCREEN.top - 2]) {
      const head: ProfilePoint[] = [
        [0, 0],
        [2.2, 0],
        [2.2, 0.5, 0.2],
        [1.6, 1.0, 0.3],
        [0, 1.1],
      ];
      const holder = new Group();
      const screw = new Group();
      // La cabeza mira hacia el disco, perpendicular a la cara inclinada de la bandeja (su eje, y,
      // pasa a apuntar hacia dentro y un poco hacia arriba).
      screw.rotation.x = rad(TRAY.lean) - Math.PI / 2;
      holder.add(screw);
      place(holder, trayInner(height) - 0.2, angle, DECK_HEIGHT + height);
      // La ranura, en diagonal, como si los hubieran apretado a mano.
      screw.rotation.y = rad(35 + angle);
      holder.updateMatrixWorld(true);
      const headGeometry = lathe(profilePoints(head), segments);
      headGeometry.applyMatrix4(screw.matrixWorld);
      heads.push(headGeometry);
      const slot = new BoxGeometry(3.4 * MM, 0.5 * MM, 0.5 * MM);
      slot.translate(0, 0.95 * MM, 0);
      slot.applyMatrix4(screw.matrixWorld);
      slots.push(slot);
    }
  }
  const merged = [
    mesh(plain(mergeGeometries(heads)!), materials.brass, 'tornillos'),
    mesh(mergeGeometries(slots)!, materials.recess, 'ranuras de los tornillos'),
  ];
  for (const geometry of [...heads, ...slots]) geometry.dispose();
  return merged;
}

/**
 * Una tecla de cerámica crema, baja y con el canto redondeado fino, vuelta hacia el disco, con su
 * rótulo encima. Su cama oscura va en la cubierta (`deckRecesses`).
 */
function keyGroup(
  materials: InstrumentMaterials,
  id: 'play' | 'record' | 'undo',
): { group: Group; label: Mesh } {
  const group = new Group();
  group.name = `tecla ${id}`;
  const bevel = 1;
  const geometry = new ExtrudeGeometry(
    roundedRect((KEY.width - 2 * bevel) * MM, (KEY.depth - 2 * bevel) * MM, 2.6 * MM),
    {
      depth: (KEY.height - 2 * bevel) * MM,
      bevelEnabled: true,
      bevelThickness: bevel * MM,
      bevelSize: bevel * MM,
      bevelSegments: 3,
      curveSegments: 6,
    },
  );
  // De pie en el plano (x, y) a tumbada sobre la cubierta: la extrusión pasa a ir hacia arriba.
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel * MM, 0);
  // El grano de la cerámica, al tamaño del de la cubierta (las coordenadas salen en metros).
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
  group.add(mesh(geometry, materials.key, 'tecla'));
  const label = mesh(new PlaneGeometry(13 * MM, 13 * MM), materials.key, 'rótulo');
  label.rotation.x = -Math.PI / 2;
  label.position.y = (KEY.height + 0.05) * MM;
  group.add(label);
  const placement = PLACEMENTS[id];
  place(group, placement.radius, placement.angle);
  return { group, label };
}

/** El reposo: un botón redondo y bajo de cerámica, delante de la pantalla, en su bisel de latón. */
function standbyGroup(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
): { group: Group; label: Mesh } {
  const group = new Group();
  group.name = 'reposo';
  const radius = STANDBY_SIZE / 2 - 1.9;
  const height = PLACEMENTS.standby.height - 1.2;
  const profile: ProfilePoint[] = [
    [0, 0],
    [radius, 0],
    [radius, height - 0.6, 0.8],
    [radius - 1, height, 0.8],
    [0, height + 0.25],
  ];
  group.add(mesh(lathe(profilePoints(profile), smallSegments), materials.key, 'botón'));
  const label = mesh(new PlaneGeometry(7.5 * MM, 7.5 * MM), materials.key, 'rótulo');
  label.rotation.x = -Math.PI / 2;
  label.position.y = (height + 0.3) * MM;
  group.add(label);
  place(group, PLACEMENTS.standby.radius, PLACEMENTS.standby.angle);
  // Va detrás: sin girarlo, su rótulo se lee derecho desde delante.
  group.rotation.y = 0;
  return { group, label };
}

/**
 * Un dial de latón torneado: una pestaña baja con el canto achaflanado, el cuerpo moleteado y la
 * tapa con un chaflán pulido y la cara un poco cóncava, con una raya grabada que señala su valor. El
 * grupo gira sobre su eje; en reposo, la raya mira hacia quien toca. La pátina oscurece la pestaña,
 * donde se acumula.
 */
function dialGroup(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
  id: PlacedControl,
): Group {
  const placement = PLACEMENTS[id];
  const radius = placement.footprint;
  const height = placement.height;
  const grip = radius * 0.8;
  const flange = 2.2;
  const capHeight = Math.max(2.6, height * 0.2);
  const group = new Group();
  group.name = `dial ${id}`;

  const flangePoints: ProfilePoint[] = [
    [radius - 0.6, 0],
    [radius, 0.5, 0.2],
    [radius, flange - 0.7, 0.2],
    [radius - 0.7, flange, 0.2],
    [grip, flange],
  ];
  group.add(
    mesh(
      patina(lathe(profilePoints(flangePoints, { segments: 2 }), smallSegments * 2), 0, flange),
      materials.brass,
      'pestaña',
    ),
  );

  const gripPoints = profilePoints([
    [grip, flange - 0.01],
    [grip, height - capHeight],
  ]);
  const gripGeometry = lathe(gripPoints, smallSegments * 2);
  const ridges = Math.round(2 * Math.PI * grip * KNURL_RIDGES_PER_MM);
  tileLathe(gripGeometry, gripPoints, smallSegments * 2, { uRepeat: ridges, tile: 1 });
  group.add(mesh(gripGeometry, materials.knurl, 'moleteado'));

  const chamfer = Math.min(1.2, radius * 0.08);
  const cap: ProfilePoint[] = [
    [grip, height - capHeight],
    [grip + 0.25, height - capHeight + 0.25, 0.15],
    [grip + 0.25, height - chamfer, 0.25],
    [grip + 0.25 - chamfer, height, 0.25],
    [grip * 0.45, height - 0.15],
    [0, height - 0.4],
  ];
  group.add(
    mesh(
      plain(lathe(profilePoints(cap, { segments: 3 }), smallSegments * 2)),
      materials.brass,
      'tapa',
    ),
  );
  // La raya, grabada: de cerca del centro hasta el chaflán.
  const lineLength = grip * 0.62;
  const line = mesh(new BoxGeometry(1.1 * MM, 0.3 * MM, lineLength * MM), materials.recess, 'raya');
  line.position.set(0, (height - 0.05) * MM, (grip - chamfer - lineLength / 2 - 0.3) * MM);
  group.add(line);
  const point = polar(placement.radius, placement.angle);
  group.position.set(point.x * MM, DECK_HEIGHT * MM, point.z * MM);
  return group;
}

/** Los pilotos de las capas, entre cada dial y el disco, y el de grabar, detrás de su tecla. */
function pilots(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
): { pilots: Mesh[]; recordLed: Mesh } {
  const dome = (radius: number, angle: number, material: Material, name: string) => {
    const geometry = lathe(
      profilePoints([
        [0, 0],
        [2.2, 0],
        [2.2, 0.6, 2],
        [0, 1.9],
      ]),
      Math.max(16, smallSegments / 2),
    );
    const pilot = mesh(geometry, material, name);
    place(pilot, radius, angle);
    return pilot;
  };
  return {
    pilots: LAYER_CONTROLS.map((id, layer) =>
      dome(
        PILOTS.radius,
        PLACEMENTS[id as PlacedControl].angle,
        materials.pilots[layer]!,
        `piloto ${layer + 1}`,
      ),
    ),
    recordLed: dome(
      PILOTS.recordRadius,
      PLACEMENTS.record.angle,
      materials.ledRecord,
      'piloto de grabar',
    ),
  };
}

/**
 * La rueda de volumen: su eje va en tangente y asoma por una ranura con marco de latón, así que su
 * canto se mueve hacia dentro y hacia fuera (arrastrar hacia el fondo, más volumen). El canto,
 * moleteado; los lados, lisos.
 */
function wheelGroup(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
): { group: Group; pivot: Group } {
  const placement = PLACEMENTS.volume;
  const group = new Group();
  group.name = 'rueda';
  place(group, 0, placement.angle, 0);
  const radius = WHEEL.diameter / 2;
  const half = WHEEL.width / 2;
  const pivot = new Group();
  pivot.name = 'eje de la rueda';
  pivot.position.set(0, (DECK_HEIGHT + WHEEL.exposed - radius) * MM, placement.radius * MM);
  // El torneado de la rueda sale con su eje en y: se tumba para que quede en x (en tangente).
  const spin = new Group();
  spin.rotation.z = Math.PI / 2;
  pivot.add(spin);
  const edgePoints = profilePoints([
    [radius - 0.8, -half],
    [radius, -half + 0.8],
    [radius, half - 0.8],
    [radius - 0.8, half],
  ]);
  const edge = lathe(edgePoints, smallSegments * 2);
  tileLathe(edge, edgePoints, smallSegments * 2, {
    uRepeat: Math.round(2 * Math.PI * radius * KNURL_RIDGES_PER_MM),
    tile: 1,
  });
  spin.add(mesh(edge, materials.knurl, 'canto de la rueda'));
  for (const side of [-1, 1]) {
    const face = new CircleGeometry((radius - 0.8) * MM, smallSegments);
    const disc = mesh(plain(face), materials.brass, 'lado de la rueda');
    // Cada lado mira hacia fuera de la rueda (+y o −y antes de tumbarla).
    disc.rotation.x = -side * (Math.PI / 2);
    disc.position.y = side * half * MM;
    spin.add(disc);
  }
  const slot = mesh(
    new BoxGeometry((WHEEL.width + 4) * MM, 0.3 * MM, (WHEEL.diameter + 4) * MM),
    materials.recess,
    'ranura',
  );
  slot.position.set(0, (DECK_HEIGHT + 0.1) * MM, placement.radius * MM);
  group.add(pivot, slot);
  return { group, pivot };
}

/**
 * El brazo: el eje (una base de latón, un collar moleteado y un poste con su tornillo), la barra y
 * la costilla, una hoja de latón con forma de riñón, de canto hacia el disco, como la que usa el
 * alfarero. El grupo gira sobre el eje; en reposo mira hacia delante.
 */
function armGroup(materials: InstrumentMaterials, { smallSegments }: ModelOptions): Group {
  const group = new Group();
  group.name = 'brazo';
  const pivot = polar(ARM.pivotRadius, ARM.pivotAngle);
  group.position.set(pivot.x * MM, DECK_HEIGHT * MM, pivot.z * MM);
  const rest = armDirection(0);
  group.rotation.y = Math.atan2(rest.x, rest.z);

  const postTop = ARM.barHeight + 3;
  const post: ProfilePoint[] = [
    [0, 0],
    [ARM.pivotSize, 0],
    [ARM.pivotSize, 0.8, 0.2],
    [ARM.pivotSize - 0.6, 1.4, 0.2],
    [ARM.pivotSize * 0.62, 1.4],
    [ARM.pivotSize * 0.62, postTop - 0.8, 0.2],
    [ARM.pivotSize * 0.62 - 0.8, postTop, 0.2],
    [0, postTop],
  ];
  group.add(
    mesh(patina(lathe(profilePoints(post), smallSegments), 0, 1.4), materials.brass, 'eje'),
  );
  const collarRadius = ARM.pivotSize * 0.8;
  const collarPoints = profilePoints([
    [collarRadius, 1.4],
    [collarRadius, 6.4],
  ]);
  const collar = lathe(collarPoints, smallSegments * 2);
  tileLathe(collar, collarPoints, smallSegments * 2, {
    uRepeat: Math.round(2 * Math.PI * collarRadius * KNURL_RIDGES_PER_MM),
    tile: 1,
  });
  group.add(mesh(collar, materials.knurl, 'collar del eje'));
  const collarTop = mesh(
    new RingGeometry(ARM.pivotSize * 0.62 * MM, collarRadius * MM, smallSegments),
    materials.brassPlain,
    'tapa del collar',
  );
  collarTop.rotation.x = -Math.PI / 2;
  collarTop.position.y = 6.4 * MM;
  group.add(collarTop);
  const slot = mesh(
    new BoxGeometry(6 * MM, 0.5 * MM, 0.8 * MM),
    materials.recess,
    'ranura del eje',
  );
  slot.position.y = (postTop + 0.05) * MM;
  slot.rotation.y = rad(30);
  group.add(slot);

  const barLength = ARM.length - ARM.pivotSize * 0.62;
  const bar = mesh(
    new RoundedBoxGeometry(4.2 * MM, 3.4 * MM, barLength * MM, 2, 1.1 * MM),
    materials.brassPlain,
    'barra',
  );
  bar.position.set(0, ARM.barHeight * MM, (ARM.pivotSize * 0.62 + barLength / 2) * MM);
  group.add(bar);

  // La costilla: un riñón, con el lado de arriba un poco hundido y el de abajo lleno.
  const w = (ARM.ribWidth / 2) * MM;
  const h = (ARM.ribHeight / 2) * MM;
  const outline = new Shape();
  outline.moveTo(-w, -0.1 * h);
  outline.bezierCurveTo(-w, 0.75 * h, -0.55 * w, h, -0.18 * w, 0.78 * h);
  outline.bezierCurveTo(0.05 * w, 0.66 * h, 0.2 * w, 0.66 * h, 0.4 * w, 0.8 * h);
  outline.bezierCurveTo(0.75 * w, h, w, 0.7 * h, w, -0.1 * h);
  outline.bezierCurveTo(w, -0.8 * h, 0.55 * w, -h, 0, -h);
  outline.bezierCurveTo(-0.55 * w, -h, -w, -0.8 * h, -w, -0.1 * h);
  const thickness = ARM.ribThickness - 1;
  const ribGeometry = new ExtrudeGeometry(outline, {
    depth: (thickness - 1) * MM,
    bevelEnabled: true,
    bevelThickness: 0.5 * MM,
    bevelSize: 0.6 * MM,
    bevelSegments: 2,
    curveSegments: Math.max(8, smallSegments / 2),
  });
  ribGeometry.translate(0, 0, (-(thickness - 1) / 2) * MM);
  const rib = mesh(ribGeometry, materials.brassPlain, 'costilla');
  // La hoja, vertical y en el plano de la barra.
  rib.rotation.y = -Math.PI / 2;
  rib.position.set(0, ARM.barHeight * MM, ARM.length * MM);
  group.add(rib);
  return group;
}
