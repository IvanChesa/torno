/**
 * El aparato (PLAN §4.6; modelo «Marfil» de la fase 11): cada pieza de `instrument/layout.ts` con su
 * detalle y los materiales de DISENO.md §7. Un deck rectangular de aluminio lacado en marfil, con el
 * canto redondeado y un panel a la derecha separado por juntas, sobre un zócalo grafito con patas de
 * goma; el disco de vinilo negro sobre su plato, con la etiqueta marfil y el eje de acero; el brazo
 * de aluminio con su contrapeso, que acaba en un fieltro; diales de aluminio torneados y moleteados;
 * teclas cobalto con forma de tecla de teclado; la pantalla de puntos en su marco. Sin DOM: las
 * texturas de canvas (pantalla, cubierta impresa, rótulos y sombra) las pone quien lo monta, así que
 * se puede construir y medir en Node.
 *
 * En la escena, y = 0 es la mesa, x va a la derecha y z hacia quien toca; todo en metros.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ARM,
  armDirection,
  BODY,
  DECK,
  DECK_HEIGHT,
  DISC,
  DIAL_PILOT,
  DISC_TOP,
  EDGE_HEIGHT,
  FEET,
  FELT_CLEARANCE,
  KEY,
  KEY_ROW,
  keyCenter,
  KEYS,
  LAYER_CONTROLS,
  LAYER_DIAL_SIZE,
  PLACEMENTS,
  PLINTH,
  SCREEN,
  SEAMS,
  STANDBY,
  WHEEL,
  type ControlId,
  type KeySpacing,
  type PlacedControl,
  type TransportKey,
} from '../../instrument';
import type { InstrumentMaterials } from '../materials/materials';
import { PRINT_AREA } from '../materials/print';
import type { LabelIcon } from '../materials/textures';
import { lathe, MM, profilePoints, shade, tileLathe, type ProfilePoint } from './geometry';

/** Los segmentos de las piezas torneadas (según la calidad). */
export interface ModelOptions {
  /** Alrededor de las piezas grandes: el disco y su plato; y en las esquinas del cuerpo. */
  readonly roundSegments: number;
  /** Alrededor de las pequeñas: diales, pilotos, el brazo. */
  readonly smallSegments: number;
}

/** Lo que el montaje de la escena necesita tocar después de construir el aparato. */
export interface InstrumentModel {
  readonly root: Group;
  /**
   * La pieza de cada control: el grupo que gira (diales, rueda, brazo, disco) o que se hunde
   * (teclas). Su posición es la del control en la escena.
   */
  readonly controls: ReadonlyMap<ControlId, Group>;
  /** La rueda gira sobre un eje propio (a lo hondo), dentro de su grupo. */
  readonly wheel: Group;
  /** Los pilotos de las capas, en orden (un punto en la raya de cada dial). */
  readonly pilots: readonly Mesh[];
  /** El piloto de grabar: el círculo del icono de su tecla, que se enciende en rojo. */
  readonly recordLed: Mesh;
  /** La cama de las teclas, en la cubierta: una para las tres juntas, o una para cada una. */
  readonly keyBeds: Readonly<Record<KeySpacing, Mesh>>;
  /** El anillo de luz que rodea el dial de la capa elegida. */
  readonly selection: Mesh;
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
 * Lo que sube cada nivel en la vista despiezada, en mm: el zócalo con las patas se queda; la placa
 * de dentro con el motor; el cuerpo marfil con lo que lleva fijo (lo impreso, las juntas, la
 * pantalla y la base del brazo); el disco; y, arriba del todo, lo que se toca (diales con sus
 * pilotos, teclas, rueda, reposo y brazo).
 */
export const EXPLODE_LIFT_MM = [0, 22, 64, 98, 128] as const;

/** El mosaico del grano del lacado: una vez cada 80 mm. */
export const CERAMIC_TILE_MM = 80;
const TILE = CERAMIC_TILE_MM * MM;
/** Estrías del moleteado por mm de vuelta (las de un dial de capa, unas 57). */
const KNURL_RIDGES_PER_MM = 1 / 1.1;
/**
 * El piloto de grabar, dentro del círculo del icono de su tecla (`labelTexture`: 62 px de radio en un
 * rótulo de 256 px y 11 mm): apagado, crema como el icono; grabando, rojo, con un aro crema alrededor
 * (3,4:1 sobre él).
 */
const KEY_LABEL_MM = 11;
const RECORD_LED_RADIUS = 0.64 * (62 / 256) * KEY_LABEL_MM;
/** Lo que asoma la ranura de la rueda en el canto, a cada lado de su centro (donde corta su canto). */
const WHEEL_SLOT_HALF =
  Math.sqrt((WHEEL.diameter / 2) ** 2 - (WHEEL.diameter / 2 - WHEEL.exposed) ** 2) + 1.2;

/** La cara de arriba del plato y del vinilo, y la cara de abajo del vinilo, sobre la mesa (mm). */
const PLATTER_TOP = DECK_HEIGHT + DISC.gap + DISC.platterHeight;
const VINYL_TOP = DECK_HEIGHT + DISC_TOP;
/** Donde apoya el fieltro: sobre el vinilo, con su holgura. */
const FELT_BOTTOM = DISC_TOP + FELT_CLEARANCE;

function mesh(geometry: BufferGeometry, material: Material, name: string): Mesh {
  const result = new Mesh(geometry, material);
  result.name = name;
  return result;
}

function group(name: string): Group {
  const result = new Group();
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
 * La sombra de las piezas de aluminio: algo más oscuras donde tocan la cubierta. `floor` es la
 * altura de la cubierta en el sistema de la geometría, en mm.
 */
function patina(geometry: BufferGeometry, floor = 0, reach = 2): BufferGeometry {
  return shade(geometry, (_x, y) => 0.8 + 0.2 * smoothstep(0, reach, y / MM - floor));
}

/** Une geometrías de un mismo material (todas sin índice) y libera las de partida. */
function merge(parts: BufferGeometry[], name: string): BufferGeometry {
  const flat = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const merged = mergeGeometries(flat);
  for (const part of new Set([...parts, ...flat])) part.dispose();
  if (!merged) throw new Error(`No se pudo unir: ${name}`);
  return merged;
}

/** Un rectángulo de esquinas redondeadas, centrado, en el plano (x, y), en metros. */
export function roundedRect(width: number, depth: number, radius: number): Shape {
  const shape = new Shape();
  const [w, d, r] = [width / 2, depth / 2, Math.min(radius, width / 2, depth / 2)];
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.absarc(w - r, -d + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(w, d - r);
  shape.absarc(w - r, d - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-w + r, d);
  shape.absarc(-w + r, d - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-w, -d + r);
  shape.absarc(-w + r, -d + r, r, Math.PI, 1.5 * Math.PI, false);
  return shape;
}

/** Los tramos de un canto redondeado (`slab`). Las juntas doblan por él con los mismos. */
const BEVEL_SEGMENTS = 4;

/**
 * Un bloque de esquinas redondeadas en planta y con los cantos de arriba y de abajo redondeados
 * (`bevel`), de `bottom` a `bottom + height` (todo en mm). Las coordenadas de textura, en planta y
 * en mosaico (el grano del lacado).
 */
function slab(
  width: number,
  depth: number,
  corner: number,
  bottom: number,
  height: number,
  bevel: number,
  curveSegments: number,
): BufferGeometry {
  const geometry = new ExtrudeGeometry(roundedRect(width * MM, depth * MM, corner * MM), {
    depth: (height - 2 * bevel) * MM,
    bevelEnabled: true,
    bevelThickness: bevel * MM,
    bevelSize: bevel * MM,
    bevelOffset: -bevel * MM,
    bevelSegments: BEVEL_SEGMENTS,
    curveSegments,
  });
  // De pie en el plano (x, y) a tumbada: la extrusión pasa a ir hacia arriba (y), y la y del
  // rectángulo, hacia el fondo (−z).
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, (bottom + bevel) * MM, 0);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
  return geometry;
}

/** Lleva una geometría del plano (x, y) a la cubierta: tumbada, en (x, z) y a una altura (mm). */
function onDeck(geometry: BufferGeometry, x: number, z: number, height: number): BufferGeometry {
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x * MM, height * MM, z * MM);
  return geometry;
}

/** Un torneado (perfil en mm, con su eje en y) llevado a un punto de la cubierta. */
function turned(
  points: ProfilePoint[],
  segments: number,
  x: number,
  z: number,
  segmentsPerCorner = 3,
) {
  const geometry = lathe(profilePoints(points, { segments: segmentsPerCorner }), segments);
  geometry.translate(x * MM, 0, z * MM);
  return geometry;
}

export function buildInstrument(
  materials: InstrumentMaterials,
  options: ModelOptions,
): InstrumentModel {
  const root = group('torno');
  const controls = new Map<ControlId, Group>();

  const [base, inside, cover, platter, top] = [
    group('base'),
    group('interior'),
    group('cuerpo'),
    group('disco'),
    group('controles'),
  ];
  root.add(base, inside, cover, platter, top);
  base.add(...plinth(materials, options));
  inside.add(...board(materials, options));

  const print = mesh(printGeometry(), materials.print, 'cubierta impresa');
  print.position.y = (DECK_HEIGHT + 0.05) * MM;
  const screen = screenMesh(materials);
  const keyBeds = keyBedMeshes(materials);
  cover.add(
    body(materials, options),
    print,
    deckRecesses(materials, options),
    keyBeds.joined,
    keyBeds.apart,
    deckAluminium(materials, options),
    washer(materials, options),
    screen,
  );
  const selection = mesh(
    new TorusGeometry((LAYER_DIAL_SIZE / 2 + 0.9) * MM, 0.5 * MM, 8, options.smallSegments * 2),
    materials.selection,
    'capa elegida',
  );
  selection.rotation.x = -Math.PI / 2;
  selection.position.y = (DECK_HEIGHT + 0.2) * MM;
  cover.add(selection);

  const disc = discGroup(materials, options);
  controls.set('disc', disc);
  platter.add(disc);

  const labels = new Map<LabelIcon, Mesh>();
  let recordLed: Mesh | null = null;
  for (const id of KEYS) {
    const key = keyGroup(materials, id);
    controls.set(id, key.group);
    labels.set(id, key.label);
    recordLed ??= key.led;
    top.add(key.group);
  }
  const standby = standbyGroup(materials, options);
  controls.set('standby', standby.group);
  labels.set('standby', standby.label);
  top.add(standby.group);

  const pilotLights: Mesh[] = [];
  for (const id of [...LAYER_CONTROLS, 'main'] as PlacedControl[]) {
    const dial = dialGroup(materials, options, id);
    controls.set(id, dial.group);
    if (dial.pilot) pilotLights.push(dial.pilot);
    top.add(dial.group);
  }

  const wheel = wheelGroup(materials, options);
  controls.set('volume', wheel.group);
  top.add(wheel.group);

  const arm = armGroup(materials, options);
  controls.set('arm', arm);
  top.add(arm);

  if (!recordLed) throw new Error('Sin el piloto de grabar');
  const model: InstrumentModel = {
    root,
    controls,
    wheel: wheel.pivot,
    pilots: pilotLights,
    recordLed,
    keyBeds,
    selection,
    screen,
    print,
    labels,
    levels: [base, inside, cover, platter, top].map((level, i) => ({
      group: level,
      lift: (EXPLODE_LIFT_MM[i] ?? 0) * MM,
    })),
  };
  setKeySpacing(model, 'joined');
  return model;
}

/** Pone las teclas juntas o separadas (`KEY_ROW`), con su cama. */
export function setKeySpacing(
  { controls, keyBeds }: Pick<InstrumentModel, 'controls' | 'keyBeds'>,
  spacing: KeySpacing,
): void {
  for (const id of KEYS) controls.get(id)!.position.x = keyCenter(id, spacing).x * MM;
  keyBeds.joined.visible = spacing === 'joined';
  keyBeds.apart.visible = spacing === 'apart';
}

/**
 * El plano de lo impreso: la parte plana de la cubierta, con sus esquinas redondeadas (un rectángulo
 * asomaría por ellas), tumbado y con la textura de canto a canto (arriba, el fondo).
 */
function printGeometry(): BufferGeometry {
  const { width, depth } = PRINT_AREA;
  const geometry = new ShapeGeometry(
    roundedRect(width * MM, depth * MM, (DECK.cornerRadius - BODY.bevel) * MM),
    8,
  );
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, position.getX(i) / (width * MM) + 0.5, position.getY(i) / (depth * MM) + 0.5);
  }
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * El cuerpo: un bloque de aluminio lacado en marfil, macizo (por debajo no se ve nunca), con el canto
 * de arriba redondeado. La cara de arriba es la cubierta.
 */
function body(materials: InstrumentMaterials, { roundSegments }: ModelOptions): Mesh {
  const geometry = slab(
    DECK.width,
    DECK.depth,
    DECK.cornerRadius,
    FEET.height + PLINTH.height,
    BODY.height,
    BODY.bevel,
    Math.max(4, Math.round(roundSegments / 10)),
  );
  return mesh(geometry, materials.body, 'cuerpo');
}

/**
 * El zócalo grafito, apenas metido hacia dentro y con grosor que se ve bajo el cuerpo, y las cuatro
 * patas de goma de debajo, cerca de las esquinas (se ven desde delante): una malla. Arriba, una
 * línea oscura lo separa del marfil (revisión de la sesión de estrategia, punto 6).
 */
function plinth(
  materials: InstrumentMaterials,
  { roundSegments, smallSegments }: ModelOptions,
): Mesh[] {
  const inset = PLINTH.inset;
  const corner = Math.max(4, Math.round(roundSegments / 12));
  const parts: BufferGeometry[] = [
    slab(
      DECK.width - 2 * inset,
      DECK.depth - 2 * inset,
      DECK.cornerRadius - inset,
      FEET.height - 0.5,
      PLINTH.height - PLINTH.line + 0.5,
      // Los cantos, redondeados: el de arriba recoge una línea de luz bajo la junta.
      2,
      corner,
    ),
  ];
  const fx = DECK.width / 2 - FEET.insetX;
  const fz = DECK.depth / 2 - FEET.insetZ;
  for (const [x, z] of [
    [-fx, -fz],
    [fx, -fz],
    [-fx, fz],
    [fx, fz],
  ] as const) {
    parts.push(
      turned(
        [
          [0, 0],
          [FEET.radius - 1.2, 0, 1],
          [FEET.radius, 1.4, 1],
          [FEET.radius, FEET.height + 0.5],
          [0, FEET.height + 0.5],
        ],
        Math.max(16, smallSegments),
        x,
        z,
        2,
      ),
    );
  }
  // Las coordenadas de textura no se usan (el grafito no tiene): fuera, para poder unirlas.
  for (const part of parts) part.deleteAttribute('uv');
  // La línea: una banda oscura algo más metida, entre lo grafito y el cuerpo.
  const lineInset = inset + 1.2;
  const line = slab(
    DECK.width - 2 * lineInset,
    DECK.depth - 2 * lineInset,
    DECK.cornerRadius - lineInset,
    FEET.height + PLINTH.height - PLINTH.line - 0.1,
    PLINTH.line + 0.2,
    0.3,
    corner,
  );
  line.deleteAttribute('uv');
  return [
    mesh(merge(parts, 'zócalo'), materials.graphite, 'zócalo'),
    mesh(line, materials.recess, 'línea del zócalo'),
  ];
}

/**
 * Lo de dentro, que se ve al despiezar: la placa, con el motor bajo el eje del disco y unos chips.
 * Montado, queda dentro del cuerpo.
 */
function board(materials: InstrumentMaterials, { smallSegments }: ModelOptions): Mesh[] {
  const y = FEET.height + PLINTH.height;
  const plate = new BoxGeometry((DECK.width - 40) * MM, 1.6 * MM, (DECK.depth - 40) * MM);
  plate.translate(0, (y + 0.8) * MM, 0);
  const chips: BufferGeometry[] = [];
  for (const [x, z, w, d] of [
    [120, -60, 34, 34],
    [150, 40, 22, 14],
    [100, 110, 40, 10],
    [-170, 120, 18, 18],
    [20, -120, 26, 16],
  ] as const) {
    const chip = new BoxGeometry(w * MM, 2.4 * MM, d * MM);
    chip.translate(x * MM, (y + 2.8) * MM, z * MM);
    chips.push(chip);
  }
  const motor = turned(
    [
      [0, y + 1.6],
      [22, y + 1.6],
      [22, y + 13, 1.5],
      [6, y + 14],
      [3, y + 14],
      [3, y + 22],
      [0, y + 22],
    ],
    Math.max(24, smallSegments),
    DISC.center.x,
    DISC.center.z,
  );
  return [
    mesh(plate, materials.board, 'placa'),
    mesh(merge(chips, 'chips'), materials.recess, 'chips'),
    mesh(plain(motor), materials.aluminium, 'motor'),
  ];
}

/**
 * Lo oscuro del cuerpo, en una sola malla: las juntas del panel por los cantos (en la cubierta van
 * pintadas: `deckSeams`), el marco de la pantalla, los pozos de los diales, la ranura de la rueda en
 * el canto derecho y la sombra alrededor del reposo, en la trasera.
 */
function deckRecesses(materials: InstrumentMaterials, { smallSegments }: ModelOptions): Mesh {
  const D = DECK_HEIGHT;
  const parts: BufferGeometry[] = [];
  // Las juntas siguen por los cantos: doblan con el redondeo, a una décima de él y con sus mismos
  // tramos, y bajan por la cara. A lo hondo, delante y detrás; a lo ancho, a la derecha.
  const proud = 0.1;
  const seamBottom = FEET.height + PLINTH.height + 0.4;
  const seamTop = D - BODY.bevel;
  const edgeSeam = (turn: number, x: number, z: number) => {
    // De frente, mirando a +z: el cuarto de vuelta (el eje, a lo ancho) y la tira de debajo.
    const bend = new CylinderGeometry(
      (BODY.bevel + proud) * MM,
      (BODY.bevel + proud) * MM,
      SEAMS.width * MM,
      BEVEL_SEGMENTS,
      1,
      true,
      0,
      Math.PI / 2,
    );
    bend.rotateZ(Math.PI / 2);
    bend.translate(0, seamTop * MM, -BODY.bevel * MM);
    const drop = new PlaneGeometry(SEAMS.width * MM, (seamTop - seamBottom) * MM);
    drop.translate(0, ((seamTop + seamBottom) / 2) * MM, proud * MM);
    for (const part of [bend, drop]) {
      part.rotateY(turn);
      part.translate(x * MM, 0, z * MM);
      parts.push(part);
    }
  };
  edgeSeam(0, SEAMS.x, DECK.depth / 2);
  edgeSeam(Math.PI, SEAMS.x, -DECK.depth / 2);
  edgeSeam(Math.PI / 2, DECK.width / 2, SEAMS.z);

  const plate = (x: number, z: number, width: number, depth: number, radius: number) =>
    parts.push(
      onDeck(
        new ShapeGeometry(roundedRect(width * MM, depth * MM, radius * MM), 6),
        x,
        z,
        D + 0.04,
      ),
    );
  // El marco de la pantalla.
  plate(SCREEN.x, SCREEN.z, SCREEN.width + 5, SCREEN.depth + 5, 3);
  // Los pozos de los diales: un aro oscuro alrededor de la base de cada uno.
  for (const id of [...LAYER_CONTROLS, 'main'] as PlacedControl[]) {
    const { x, z, footprint } = PLACEMENTS[id];
    parts.push(
      onDeck(
        new RingGeometry((footprint - 0.4) * MM, (footprint + 1.4) * MM, smallSegments * 2),
        x,
        z,
        D + 0.04,
      ),
    );
  }
  // La ranura de la rueda, en el canto derecho: mira hacia fuera (+x).
  const slot = new ShapeGeometry(
    roundedRect((WHEEL.width + 2.4) * MM, 2 * WHEEL_SLOT_HALF * MM, 1.5 * MM),
    4,
  );
  slot.rotateY(Math.PI / 2);
  slot.translate((DECK.width / 2 + 0.06) * MM, EDGE_HEIGHT * MM, WHEEL.z * MM);
  parts.push(slot);
  // La sombra del reposo, en la trasera: mira hacia atrás (−z).
  const shadow = new RingGeometry(
    (STANDBY.size / 2 - 0.2) * MM,
    (STANDBY.size / 2 + 2.2) * MM,
    Math.max(16, smallSegments),
  );
  shadow.rotateY(Math.PI);
  shadow.translate(STANDBY.x * MM, EDGE_HEIGHT * MM, (-DECK.depth / 2 - 0.06) * MM);
  parts.push(shadow);
  for (const part of parts) {
    if (part.getAttribute('uv')) part.deleteAttribute('uv');
  }
  return mesh(merge(parts, 'huecos del cuerpo'), materials.recess, 'huecos del cuerpo');
}

/** Lo que asoma la cama de las teclas alrededor de ellas, en mm. */
const KEY_BED_MARGIN = 0.8;

/**
 * Las camas de las teclas: el hueco oscuro que asoma alrededor. Juntas, una sola para las tres, que
 * se ve también entre ellas (como en la maqueta); separadas, una para cada una.
 */
function keyBedMeshes(materials: InstrumentMaterials): Record<KeySpacing, Mesh> {
  const bed = (x: number, width: number) => {
    const [w, d] = [width + 2 * KEY_BED_MARGIN, KEY.depth + 2 * KEY_BED_MARGIN];
    const shape = new ShapeGeometry(roundedRect(w * MM, d * MM, 3.6 * MM), 6);
    shape.deleteAttribute('uv');
    return onDeck(shape, x, KEY_ROW.z, DECK_HEIGHT + 0.04);
  };
  const { joined, apart } = KEY_ROW.x;
  const block = joined[2] - joined[0] + KEY.width;
  return {
    joined: mesh(bed(joined[1], block), materials.recess, 'cama de las teclas juntas'),
    apart: mesh(
      merge(
        apart.map((x) => bed(x, KEY.width)),
        'camas de las teclas',
      ),
      materials.recess,
      'camas de las teclas separadas',
    ),
  };
}

/** El aluminio fijo al cuerpo: el bisel del reposo, en la trasera. */
function deckAluminium(materials: InstrumentMaterials, { smallSegments }: ModelOptions): Mesh {
  const r = STANDBY.size / 2;
  const bezel = patina(
    turned(
      [
        [r + 0.2, -0.3],
        [r + 1.5, -0.3],
        [r + 1.5, 0.5, 0.2],
        [r + 1, 1, 0.2],
        [r + 0.2, 1],
      ],
      Math.max(16, smallSegments),
      0,
      0,
      2,
    ),
    0,
    1,
  );
  // Su eje, de +y a −z: hacia fuera de la trasera.
  bezel.rotateX(-Math.PI / 2);
  bezel.translate(STANDBY.x * MM, EDGE_HEIGHT * MM, (-DECK.depth / 2) * MM);
  if (bezel.getAttribute('uv')) bezel.deleteAttribute('uv');
  return mesh(bezel, materials.aluminium, 'bisel del reposo');
}

/** La arandela marfil sobre la que gira el brazo. */
function washer(materials: InstrumentMaterials, { smallSegments }: ModelOptions): Mesh {
  const D = DECK_HEIGHT;
  return mesh(
    turned(
      [
        [0, D],
        [ARM.washerRadius, D],
        [ARM.washerRadius, D + 1.2, 0.4],
        [ARM.washerRadius - 0.8, D + 1.8, 0.4],
        [0, D + 1.8],
      ],
      Math.max(24, smallSegments * 2),
      ARM.pivot.x,
      ARM.pivot.z,
      2,
    ),
    materials.label,
    'arandela del brazo',
  );
}

/** La pantalla de puntos, plana en su marco, una décima por encima. */
function screenMesh(materials: InstrumentMaterials): Mesh {
  const geometry = new PlaneGeometry(SCREEN.width * MM, SCREEN.depth * MM);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(SCREEN.x * MM, (DECK_HEIGHT + 0.12) * MM, SCREEN.z * MM);
  return mesh(geometry, materials.screen, 'pantalla');
}

/**
 * El disco: el plato grafito, el vinilo con sus surcos y su canto, la etiqueta marfil, el eje de
 * acero y la marca de la etiqueta, que da una vuelta por compás. El grupo está en el eje del
 * disco y gira sobre él.
 */
function discGroup(
  materials: InstrumentMaterials,
  { roundSegments, smallSegments }: ModelOptions,
): Group {
  const disc = group('disco');
  disc.position.set(DISC.center.x * MM, 0, DISC.center.z * MM);
  const R = DISC.radius;
  const P = DISC.platterRadius;
  const bottom = DECK_HEIGHT + DISC.gap;

  // El plato, con el canto redondeado y un escalón donde apoya el vinilo.
  disc.add(
    mesh(
      lathe(
        profilePoints(
          [
            [0, bottom],
            [P - 1.4, bottom],
            [P, bottom + 1.4, 1.2],
            [P, PLATTER_TOP - 1, 1],
            [P - 1, PLATTER_TOP],
            [0, PLATTER_TOP],
          ],
          { segments: 3 },
        ),
        roundSegments,
      ),
      materials.graphite,
      'plato',
    ),
  );

  // El vinilo: la cara de arriba (de la etiqueta al borde) y el canto con la cara de abajo, que
  // vuela unos milímetros sobre el plato. Las coordenadas de textura, a lo largo del radio (v), para
  // los surcos.
  const face = lathe(
    profilePoints([
      [R - 0.8, VINYL_TOP],
      [DISC.labelRadius, VINYL_TOP],
    ]),
    roundSegments,
  );
  const edge = lathe(
    profilePoints(
      [
        [P - 4, PLATTER_TOP],
        [R - 0.6, PLATTER_TOP],
        [R, PLATTER_TOP + 0.6, 0.5],
        [R, VINYL_TOP - 0.6, 0.5],
        [R - 0.8, VINYL_TOP],
      ],
      { segments: 2 },
    ),
    roundSegments,
  );
  const vinyl = merge([face, edge], 'vinilo');
  const position = vinyl.getAttribute('position');
  const uv = vinyl.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    const radius = Math.hypot(position.getX(i), position.getZ(i)) / MM;
    const up = position.getY(i) / MM > VINYL_TOP - 0.05;
    // El canto y la cara de abajo, lisos: la entrada del borde (v = 1).
    uv.setY(i, up ? (radius - DISC.labelRadius) / (R - DISC.labelRadius) : 1);
  }
  disc.add(mesh(vinyl, materials.vinyl, 'vinilo'));

  // La etiqueta: papel, una décima sobre el vinilo.
  const label = new CircleGeometry(DISC.labelRadius * MM, Math.max(32, roundSegments / 2));
  label.rotateX(-Math.PI / 2);
  label.translate(0, (VINYL_TOP + 0.1) * MM, 0);
  disc.add(mesh(label, materials.label, 'etiqueta'));

  // El eje de acero, con la punta redondeada.
  const s = DISC.spindleRadius;
  disc.add(
    mesh(
      plain(
        lathe(
          profilePoints([
            [0, VINYL_TOP],
            [s, VINYL_TOP],
            [s, VINYL_TOP + 5, 1.2],
            [0, VINYL_TOP + 6.6],
          ]),
          smallSegments,
        ),
      ),
      materials.aluminium,
      'eje del disco',
    ),
  );

  // La marca de la etiqueta, hacia quien toca en la posición 0: un punto pequeño, casi del color del
  // papel (revisión de estrategia, punto 4). Da una vuelta por compás.
  const mark = mesh(new CircleGeometry(1.5 * MM, smallSegments), materials.labelMark, 'marca');
  mark.rotation.x = -Math.PI / 2;
  mark.position.set(0, (VINYL_TOP + 0.15) * MM, DISC.markRadius * MM);
  disc.add(mark);
  return disc;
}

/**
 * Una tecla cobalto, con forma de tecla de teclado: más estrecha arriba que abajo y con los cantos
 * redondeados, con su icono encima. Su cama oscura va en la cubierta (`keyBedMeshes`). La de grabar
 * lleva su piloto: el círculo de su icono, que se enciende en rojo.
 */
function keyGroup(
  materials: InstrumentMaterials,
  id: TransportKey,
): { group: Group; label: Mesh; led: Mesh | null } {
  const key = group(`tecla ${id}`);
  const bevel = 1.6;
  const geometry = new ExtrudeGeometry(
    roundedRect((KEY.width - 2 * bevel) * MM, (KEY.depth - 2 * bevel) * MM, 3 * MM),
    {
      depth: (KEY.height - 2 * bevel) * MM,
      bevelEnabled: true,
      bevelThickness: bevel * MM,
      bevelSize: bevel * MM,
      bevelSegments: 3,
      curveSegments: 6,
    },
  );
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel * MM, 0);
  // Perfil de tecla: se estrecha hacia arriba.
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    const k = 1 - (1 - KEY.taper) * smoothstep(0, KEY.height * MM, position.getY(i));
    position.setX(i, position.getX(i) * k);
    position.setZ(i, position.getZ(i) * k);
  }
  geometry.deleteAttribute('uv');
  geometry.computeVertexNormals();
  key.add(mesh(geometry, materials.key, 'tecla'));
  const label = mesh(
    new PlaneGeometry(KEY_LABEL_MM * MM, KEY_LABEL_MM * MM),
    materials.key,
    'rótulo',
  );
  label.rotation.x = -Math.PI / 2;
  label.position.y = (KEY.height + 0.05) * MM;
  key.add(label);
  let led: Mesh | null = null;
  if (id === 'record') {
    led = mesh(
      new CircleGeometry(RECORD_LED_RADIUS * MM, 32),
      materials.ledRecord,
      'piloto de grabar',
    );
    led.rotation.x = -Math.PI / 2;
    led.position.y = (KEY.height + 0.12) * MM;
    key.add(led);
  }
  const { x, z } = PLACEMENTS[id];
  key.position.set(x * MM, DECK_HEIGHT * MM, z * MM);
  return { group: key, label, led };
}

/**
 * El reposo: un botón redondo y bajo de aluminio en la trasera, en su bisel, con su icono grabado.
 * Mira hacia atrás; al pulsarlo se hunde hacia dentro (`pose.ts`).
 */
function standbyGroup(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
): { group: Group; label: Mesh } {
  const button = group('reposo');
  const radius = STANDBY.size / 2 - 0.5;
  const front = STANDBY.exposed;
  const profile: ProfilePoint[] = [
    [0, -0.6],
    [radius, -0.6],
    [radius, front - 0.5, 0.5],
    [radius - 0.7, front, 0.5],
    [0, front + 0.15],
  ];
  const cap = patina(lathe(profilePoints(profile), smallSegments), 0, 1);
  // Su eje, de +y a −z: hacia fuera de la trasera.
  cap.rotateX(-Math.PI / 2);
  button.add(mesh(cap, materials.aluminium, 'botón'));
  const label = mesh(new PlaneGeometry(5.5 * MM, 5.5 * MM), materials.key, 'rótulo');
  // El plano mira a +z: media vuelta para que mire hacia atrás, derecho visto desde detrás.
  label.rotation.y = Math.PI;
  label.position.z = -(front + 0.2) * MM;
  button.add(label);
  button.position.set(STANDBY.x * MM, EDGE_HEIGHT * MM, (-DECK.depth / 2) * MM);
  return { group: button, label };
}

/**
 * Un dial de aluminio: el faldón moleteado abajo y la tapa lisa, torneada, con el canto achaflanado
 * y una raya grabada que señala su valor. El grupo gira sobre su eje; en reposo, la raya mira hacia
 * quien toca. Los de las capas, pequeños; el del tempo, grande.
 */
function dialGroup(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
  id: PlacedControl,
): { group: Group; pilot: Mesh | null } {
  const placement = PLACEMENTS[id];
  const radius = placement.footprint;
  const height = placement.height;
  const big = id === 'main';
  const skirt = height * (big ? 0.5 : 0.42);
  const chamfer = big ? 1.8 : 1;
  const segments = smallSegments * (big ? 3 : 2);
  const dial = group(`dial ${id}`);

  const gripPoints = profilePoints([
    [radius - 0.3, 0],
    [radius, 0.3],
    [radius, skirt],
  ]);
  const grip = lathe(gripPoints, segments);
  tileLathe(grip, gripPoints, segments, {
    uRepeat: Math.round(2 * Math.PI * radius * KNURL_RIDGES_PER_MM),
    tile: 1,
  });
  dial.add(mesh(grip, materials.knurl, 'moleteado'));

  // La tapa: un escalón fino sobre el moleteado, la pared lisa, el chaflán y la cara, apenas
  // abombada, torneada en círculo (el brillo del aluminio va alrededor).
  const cap: ProfilePoint[] = [
    [radius, skirt],
    [radius - 0.35, skirt + 0.3],
    [radius - 0.35, height - chamfer, 0.25],
    [radius - 0.35 - chamfer, height, 0.3],
    [radius * 0.5, height + (big ? 0.35 : 0.15)],
    [0, height + (big ? 0.5 : 0.2)],
  ];
  dial.add(
    mesh(
      patina(lathe(profilePoints(cap, { segments: 3 }), segments), skirt, 1.5),
      materials.aluminium,
      'tapa',
    ),
  );
  // La raya, grabada: del borde de la cara hacia el centro.
  const lineLength = (radius - chamfer) * (big ? 0.42 : 0.62);
  const line = mesh(
    new BoxGeometry((big ? 1.3 : 0.9) * MM, 0.3 * MM, lineLength * MM),
    materials.recess,
    'raya',
  );
  line.position.set(0, (height + 0.05) * MM, (radius - chamfer - lineLength / 2 - 0.6) * MM);
  dial.add(line);
  // El piloto de la capa: un punto en la raya, junto al borde de la tapa, en su aro oscuro. Apagado,
  // es el punto del final de la raya; se enciende cuando la capa tiene sonido (revisión de
  // estrategia, punto 4).
  let pilot: Mesh | null = null;
  const layer = (LAYER_CONTROLS as readonly string[]).indexOf(id);
  const material = materials.pilots[layer];
  if (material) {
    const at = (radius - chamfer - DIAL_PILOT.socket - 0.4) * MM;
    const socket = mesh(
      new CircleGeometry(DIAL_PILOT.socket * MM, 16),
      materials.recess,
      'aro del piloto',
    );
    socket.rotation.x = -Math.PI / 2;
    socket.position.set(0, (height + 0.2) * MM, at);
    pilot = mesh(new CircleGeometry(DIAL_PILOT.radius * MM, 16), material, `piloto ${layer + 1}`);
    pilot.rotation.x = -Math.PI / 2;
    pilot.position.set(0, (height + 0.25) * MM, at);
    dial.add(socket, pilot);
  }
  dial.position.set(placement.x * MM, DECK_HEIGHT * MM, placement.z * MM);
  return { group: dial, pilot };
}

/**
 * La rueda de volumen, en el canto derecho: su eje va a lo hondo y su canto asoma por una ranura del
 * lateral, así que se mueve hacia arriba y hacia abajo (hacia arriba, más volumen). El canto,
 * moleteado; los lados, lisos.
 */
function wheelGroup(
  materials: InstrumentMaterials,
  { smallSegments }: ModelOptions,
): { group: Group; pivot: Group } {
  const radius = WHEEL.diameter / 2;
  const half = WHEEL.width / 2;
  const wheel = group('rueda');
  wheel.position.set((PLACEMENTS.volume.x - radius) * MM, EDGE_HEIGHT * MM, WHEEL.z * MM);
  const pivot = group('eje de la rueda');
  // El torneado de la rueda sale con su eje en y: se tumba para que quede en z (a lo hondo).
  const spin = new Group();
  spin.rotation.x = Math.PI / 2;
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
    const disc = mesh(plain(face), materials.aluminium, 'lado de la rueda');
    // Cada lado mira hacia fuera de la rueda (+y o −y antes de tumbarla).
    disc.rotation.x = -side * (Math.PI / 2);
    disc.position.y = side * half * MM;
    spin.add(disc);
  }
  wheel.add(pivot);
  return { group: wheel, pivot };
}

/** Un cilindro de radio `radius` (mm) entre dos puntos (en metros). */
function rod(from: Vector3, to: Vector3, radius: number, segments: number): BufferGeometry {
  const axis = new Vector3().subVectors(to, from);
  const geometry = new CylinderGeometry(radius * MM, radius * MM, axis.length(), segments, 1, true);
  geometry.applyQuaternion(
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.clone().normalize()),
  );
  geometry.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return geometry;
}

/**
 * El brazo de aluminio: el poste sobre la arandela, el cubo a lo largo de la barra, el contrapeso
 * detrás, la barra y la cabeza, que acaba en un fieltro gris. El grupo gira sobre el eje; su z local
 * va a lo largo de la barra. En reposo, el fieltro descansa sobre el vinilo, abajo a la derecha.
 */
function armGroup(materials: InstrumentMaterials, { smallSegments }: ModelOptions): Group {
  const arm = group('brazo');
  arm.position.set(ARM.pivot.x * MM, DECK_HEIGHT * MM, ARM.pivot.z * MM);
  const rest = armDirection(0);
  arm.rotation.y = Math.atan2(rest.x, rest.z);
  const segments = Math.max(16, smallSegments);
  const hub = ARM.barHeight;

  // El poste, sobre la arandela (1,8 mm), hasta el cubo.
  const post: ProfilePoint[] = [
    [0, 1.8],
    [ARM.pivotSize, 1.8],
    [ARM.pivotSize, 8, 0.4],
    [ARM.pivotSize - 1.6, 9.6, 0.5],
    [ARM.pivotSize - 1.6, hub - 6],
    [0, hub - 6],
  ];
  const parts: BufferGeometry[] = [patina(lathe(profilePoints(post), segments), 1.8, 2)];
  // El cubo y el contrapeso: torneados a lo largo de la barra (su eje, de y a z).
  const along = (points: ProfilePoint[]) => {
    const geometry = lathe(profilePoints(points, { segments: 2 }), segments);
    geometry.rotateX(Math.PI / 2);
    geometry.translate(0, hub * MM, 0);
    return plain(geometry);
  };
  parts.push(
    along([
      [0, -9],
      [6.2, -9, 0.6],
      [6.8, -7, 0.6],
      [6.8, 9, 0.6],
      [5.6, 11],
      [0, 11],
    ]),
  );
  const { radius: cw, length: cl, offset } = ARM.counterweight;
  parts.push(
    along([
      [0, -offset - cl / 2],
      [cw - 1, -offset - cl / 2, 0.8],
      [cw, -offset - cl / 2 + 1, 0.8],
      [cw, -offset + cl / 2 - 1, 0.8],
      [cw - 1, -offset + cl / 2, 0.8],
      [0, -offset + cl / 2],
    ]),
  );
  arm.add(mesh(merge(parts, 'base del brazo'), materials.aluminium, 'base del brazo'));

  // La barra y el vástago del contrapeso.
  const headTop = FELT_BOTTOM + ARM.feltHeight + ARM.headHeight;
  const barEnd = new Vector3(0, (headTop - ARM.headHeight / 2) * MM, (ARM.length - 6) * MM);
  const bar = merge(
    [
      rod(new Vector3(0, hub * MM, 10 * MM), barEnd, 3, segments),
      rod(
        new Vector3(0, hub * MM, -8 * MM),
        new Vector3(0, hub * MM, (-offset + 2) * MM),
        2.4,
        segments,
      ),
    ],
    'barra',
  );
  bar.deleteAttribute('uv');
  arm.add(mesh(bar, materials.aluminiumPlain, 'barra'));

  // La cabeza: el cilindro de aluminio y, debajo, el fieltro.
  const head = lathe(
    profilePoints(
      [
        [0, FELT_BOTTOM + ARM.feltHeight],
        [ARM.headRadius, FELT_BOTTOM + ARM.feltHeight],
        [ARM.headRadius, headTop - 1, 0.6],
        [ARM.headRadius - 1, headTop, 0.6],
        [0, headTop],
      ],
      { segments: 3 },
    ),
    segments * 2,
  );
  head.translate(0, 0, ARM.length * MM);
  arm.add(mesh(patina(head, FELT_BOTTOM + ARM.feltHeight, 1.5), materials.aluminium, 'cabeza'));
  const felt = lathe(
    profilePoints(
      [
        [0, FELT_BOTTOM],
        [ARM.headRadius - 0.9, FELT_BOTTOM, 0.6],
        [ARM.headRadius - 0.6, FELT_BOTTOM + ARM.feltHeight + 0.1],
        [0, FELT_BOTTOM + ARM.feltHeight + 0.1],
      ],
      { segments: 2 },
    ),
    segments,
  );
  felt.translate(0, 0, ARM.length * MM);
  arm.add(mesh(felt, materials.felt, 'fieltro'));
  return arm;
}

/** La cabeza del brazo, en un valor, sobre la cubierta (mm): para la proyección y el resaltado. */
export function armHeadHeight(): { readonly bottom: number; readonly top: number } {
  return { bottom: FELT_BOTTOM, top: FELT_BOTTOM + ARM.feltHeight + ARM.headHeight };
}
