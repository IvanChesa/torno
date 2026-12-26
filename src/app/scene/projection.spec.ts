// Los controles en la pantalla (PLAN §4.7 y fase 6): cada pieza proyectada con los encuadres de
// «Tocar», en el lienzo del escritorio (5:4) y en el del móvil (1:1). Lo que se comprueba aquí, en
// Node, es la geometría: las zonas de 44 px no se pisan (las de las tres teclas, tan anchas como el
// paso entre ellas si no les caben) y todo cae dentro del lienzo.
import { PerspectiveCamera, Raycaster, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import {
  CONTROLS,
  controlCenter,
  DECK_HEIGHT,
  ENGRAVING,
  isKey,
  KEY,
  KEYS,
  SCREEN,
  type ControlId,
} from '../instrument';
import { shadowRing, shotPoints, silhouette } from './camera/shots';
import {
  fit,
  FOV,
  orbitPlacement,
  orbitSphere,
  place,
  SHOT_MARGIN,
  shotPlacement,
  VIEW_ANGLES,
} from './camera/views';
import { createMaterials } from './materials/materials';
import { firstRowFont, fitRow, SCREEN_LAYOUT, screenAspect, screenText } from './materials/screen';
import { MM } from './model/geometry';
import { buildInstrument } from './model/instrument';
import type { ControlBox, Shot } from './options';
import { controlShapes, projectControls, separateZones } from './projection';
import { QUALITY } from './quality';

const model = buildInstrument(createMaterials({ grainSize: 16 }), QUALITY.low);
const shapes = controlShapes(model);
const outline = [...silhouette(model), ...shadowRing()];
const shots = shotPoints(model, shapes, outline);

/**
 * El lienzo cuadrado del móvil, que llega de lado a lado de la pantalla: de los 320 px de WCAG 1.4.10 a
 * un móvil grande y una tableta.
 */
const PHONES = [320, 344, 360, 375, 390, 430, 600].map((size) => [size, size] as const);
/**
 * El cuadrado de una ventana estrecha y baja, con hueco a los lados: 568 × 320 px, 700 × 600 a pantalla
 * completa y en la página, y 683 × 650 (media pantalla de un portátil).
 */
const LOOSE = [336, 340, 568, 618].map((size) => [size, size] as const);
/**
 * El lienzo ancho (5:4): con el móvil tumbado, del más pequeño (`--stage-min-width`) a uno grande; en
 * el escritorio, a 1024, 1920 y 1440 px, y a pantalla completa, en una ventana mediana y en una de
 * 1920 × 1080.
 */
const WIDE = [
  [342, 274],
  [368, 294],
  [440, 352],
  [448, 358],
  [531, 425],
  [615, 492],
  [637, 509],
  [900, 720],
  [1171, 937],
] as const;

/** La cámara de un encuadre de «Tocar» en un lienzo; con `bleed`, el que llega de lado a lado. */
function shotCamera(shot: Shot, width: number, height: number, bleed = false): PerspectiveCamera {
  const camera = new PerspectiveCamera(FOV, width / height, 0.01, 10);
  shotPlacement(camera, shot, shots, bleed);
  camera.updateMatrixWorld();
  return camera;
}

function boxes(shot: Shot, width: number, height: number, bleed = false): ControlBox[] {
  return projectControls(shapes, shotCamera(shot, width, height, bleed), width, height);
}

const meshes: Mesh[] = [];
model.root.traverse((object) => {
  if ((object as Mesh).isMesh) meshes.push(object as Mesh);
});

/** Hasta dónde llega el aparato, con todos sus vértices, en el lienzo (el borde, en 1). */
function reach(camera: PerspectiveCamera): number {
  const point = new Vector3();
  let extent = 0;
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).project(camera);
      extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
    }
  }
  return extent;
}

/** Hasta dónde llega la sombra de contacto, donde ya se ha desvanecido. */
function shadowReach(camera: PerspectiveCamera): number {
  const spread = shadowRing().map((point) => point.project(camera));
  return Math.max(...spread.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
}

/**
 * El alto de la letra del estado en la pantalla de cerca, en píxeles CSS, como lo mide el motor
 * (`screenFontPx`): la fila que sale más pequeña, con lo que se oye a la primera. La fuente es de paso
 * fijo: 0,6 em por letra, y 1 em entre los dos textos de una fila.
 */
function statusLetter(camera: PerspectiveCamera, width: number, height: number): number {
  const edge = (k: number) =>
    new Vector3(SCREEN.x, DECK_HEIGHT, SCREEN.z + k * SCREEN.depth)
      .multiplyScalar(MM)
      .project(camera);
  const [top, bottom] = [edge(-0.5), edge(0.5)];
  const tall = Math.hypot(((top.x - bottom.x) * width) / 2, ((top.y - bottom.y) * height) / 2);
  const text = screenText(
    {
      mode: 'main',
      title: '',
      lines: ['90 BPM · EN MARCHA', 'CAPA 1 · BATERÍA · ALFAR'],
      rows: [],
      status: 'TOMA LIBRE',
      pilots: [],
      summary: '',
      song: false,
    },
    true,
  );
  const across = screenAspect() * (1 - 2 * SCREEN_LAYOUT.padX);
  const shrinks = text.rows.map(({ left, right }) => {
    const needed = firstRowFont(text) * (0.6 * (left.length + right.length) + 1);
    return fitRow(needed, across, text.narrowest).shrink;
  });
  return tall * firstRowFont(text) * Math.min(...shrinks);
}

/**
 * El lado mínimo de una zona de toque y lo menos que mide de ancho la de una tecla (PLAN §4.7; el
 * criterio 2.5.8 de WCAG 2.2).
 */
const TARGET = 44;
const KEY_LEAST = 24;

/** La zona de toque de la capa de controles: la que ocupa el elemento HTML. */
function zone(box: ControlBox) {
  return { x: box.zoneX, y: box.zoneY, width: box.zoneWidth, height: box.zoneHeight };
}

/** La zona cubre su pieza entera (con medio píxel de redondeo). */
function covers(box: ControlBox): boolean {
  const z = zone(box);
  return (
    z.x - z.width / 2 <= box.x - box.width / 2 + 0.5 &&
    z.x + z.width / 2 >= box.x + box.width / 2 - 0.5 &&
    z.y - z.height / 2 <= box.y - box.height / 2 + 0.5 &&
    z.y + z.height / 2 >= box.y + box.height / 2 - 0.5
  );
}

/** Dos zonas se pisan. El disco es redondo (su elemento también: `border-radius`). */
function overlap(a: ControlBox, b: ControlBox): boolean {
  const za = zone(a);
  const zb = zone(b);
  if (a.id === 'disc' || b.id === 'disc') {
    const [disc, other] = a.id === 'disc' ? [za, zb] : [zb, za];
    // La esquina del rectángulo más cerca del centro del disco, en el círculo unidad del disco.
    const nearX = Math.max(other.x - other.width / 2, Math.min(disc.x, other.x + other.width / 2));
    const nearY = Math.max(
      other.y - other.height / 2,
      Math.min(disc.y, other.y + other.height / 2),
    );
    const dx = (nearX - disc.x) / (disc.width / 2);
    const dy = (nearY - disc.y) / (disc.height / 2);
    return dx * dx + dy * dy < 1;
  }
  return (
    Math.abs(za.x - zb.x) < (za.width + zb.width) / 2 &&
    Math.abs(za.y - zb.y) < (za.height + zb.height) / 2
  );
}

/**
 * El brazo acaba sobre el vinilo (fase 11): su zona pisa la del disco a propósito. Va después en el
 * documento, así que queda encima, y el disco se sigue tocando por todo lo demás.
 */
const ALLOWED = new Set(['disc–arm']);

function overlaps(list: readonly ControlBox[]): string[] {
  const found: string[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const pair = `${list[i]!.id}–${list[j]!.id}`;
      if (overlap(list[i]!, list[j]!) && !ALLOWED.has(pair)) found.push(pair);
    }
  }
  return found;
}

/**
 * El criterio de PLAN §4.7: ninguna zona pisa a otra ni se sale del lienzo, todas cubren su pieza y
 * miden 44 × 44 px como poco. Las tres teclas van juntas (decisión de Iván del 22-12): la de en
 * medio, 44 de alto y, a lo ancho, lo que hay de una tecla a la siguiente, nunca menos de 24 px y, en
 * cuanto caben, los 44; las de los lados llegan siempre, hacia fuera.
 */
function expectTargets(list: readonly ControlBox[], width: number, height: number): void {
  expect(list.filter((box) => !box.visible).map((box) => box.id)).toEqual([]);
  expect(overlaps(list)).toEqual([]);
  const at = (id: ControlId) => list.find((box) => box.id === id)!;
  const pitch = Math.min(at('play').x - at('record').x, at('undo').x - at('play').x);
  // Medio píxel de holgura entre dos zonas y una décima de redondeo.
  const middle = Math.max(KEY_LEAST, Math.min(TARGET, pitch - 0.6));
  for (const box of list) {
    // De una tecla, su cara de arriba: por la perspectiva, su caja pisa la de la vecina.
    const face = { ...box, width: box.width * KEY.taper, height: box.height * KEY.taper };
    expect(covers(isKey(box.id) ? face : box), box.id).toBe(true);
    const least = box.id === 'play' ? middle : TARGET;
    expect(box.zoneWidth, box.id).toBeGreaterThanOrEqual(least - 1e-6);
    expect(box.zoneHeight, box.id).toBeGreaterThanOrEqual(TARGET);
    if (box.id === 'disc') continue;
    const z = zone(box);
    expect(z.x - z.width / 2, box.id).toBeGreaterThanOrEqual(-0.01);
    expect(z.x + z.width / 2, box.id).toBeLessThanOrEqual(width + 0.01);
    expect(z.y - z.height / 2, box.id).toBeGreaterThanOrEqual(-0.01);
    expect(z.y + z.height / 2, box.id).toBeLessThanOrEqual(height + 0.01);
  }
}

/** Los controles (sin el disco ni el brazo) que reciben un toque en un punto de la cara de una tecla. */
function touched(
  list: readonly ControlBox[],
  camera: PerspectiveCamera,
  [width, height]: readonly [number, number],
  x: number,
  z: number,
): ControlId[] {
  const point = new Vector3(x, DECK_HEIGHT + KEY.height, z).multiplyScalar(MM).project(camera);
  const [px, py] = [((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height];
  return list
    .filter((box) => box.id !== 'disc' && box.id !== 'arm')
    .filter((box) => Math.abs(px - box.zoneX) <= box.zoneWidth / 2)
    .filter((box) => Math.abs(py - box.zoneY) <= box.zoneHeight / 2)
    .map((box) => box.id);
}

/** Una rejilla de 25 puntos sobre la cara de arriba de una tecla, en mm de la cubierta. */
function keyFace(id: ControlId): (readonly [number, number])[] {
  const { x, z } = controlCenter(id);
  const side = (size: number) => [-1, -0.5, 0, 0.5, 1].map((k) => (k * KEY.taper * size) / 2);
  return side(KEY.width).flatMap((dx) => side(KEY.depth).map((dz) => [x + dx, z + dz] as const));
}

describe('los controles en la pantalla', () => {
  it('cada control tiene su pieza (en el orden del catálogo) y su eje de arrastre', () => {
    expect(shapes.map((shape) => shape.id)).toEqual(CONTROLS.map((spec) => spec.id));
    const list = boxes('completo', 900, 720);
    const axis = (id: ControlId) => list.find((box) => box.id === id)!.axis;
    // Los diales, hacia arriba; el brazo, de fuera hacia el disco (en la pantalla: a la izquierda y
    // hacia arriba); la rueda, hacia el fondo (hacia arriba).
    expect(axis('layer-0')).toEqual({ x: 0, y: -1 });
    expect(axis('arm').x).toBeLessThan(-0.5);
    expect(axis('arm').y).toBeLessThan(0);
    expect(axis('volume').y).toBeLessThan(-0.9);
    for (const box of list) expect(Math.hypot(box.axis.x, box.axis.y)).toBeCloseTo(1, 6);
  });

  for (const shot of ['completo', 'capas', 'controles'] as const) {
    it(`«${shot}» en el escritorio: lo que encuadra cae dentro del lienzo`, () => {
      const list = boxes(shot, 900, 720);
      const framed: Record<Shot, readonly ControlId[]> = {
        completo: CONTROLS.map((spec) => spec.id),
        capas: ['layer-0', 'layer-1', 'layer-2', 'layer-3'],
        controles: CONTROLS.map((spec) => spec.id),
      };
      for (const id of framed[shot]) {
        const box = list.find((item) => item.id === id)!;
        expect(box.visible, id).toBe(true);
        expect(box.x - box.width / 2, id).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width / 2, id).toBeLessThanOrEqual(900);
        expect(box.y - box.height / 2, id).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height / 2, id).toBeLessThanOrEqual(720);
      }
    });
  }

  it('«Controles» en el escritorio: el aparato y su sombra, enteros; el lienzo no corta la carcasa', () => {
    for (const [width, height] of [...WIDE, ...LOOSE]) {
      const camera = shotCamera('controles', width, height);
      const where = `${width}×${height}`;
      expect(reach(camera), where).toBeLessThan(1 - SHOT_MARGIN.tight + 0.005);
      expect(shadowReach(camera), where).toBeLessThanOrEqual(1);
    }
  });

  // En la 1.2.1, el estado medía 4,5 px en el de 637. La cámara de «Controles» mira desde más arriba
  // que la de «Completo»: sin acercarse, las teclas y la pantalla salen más altas.
  for (const [width, height, letter] of [
    [531, 425, 9.5],
    [637, 509, 11.4],
    [1171, 937, 21],
  ] as const) {
    it(`«Controles» a ${width}×${height}: el estado se lee, y las teclas crecen a lo alto`, () => {
      const key = (shot: Shot) => boxes(shot, width, height).find(({ id }) => id === 'play')!;
      expect(key('controles').height).toBeGreaterThan(1.4 * key('completo').height);
      const camera = shotCamera('controles', width, height);
      expect(statusLetter(camera, width, height)).toBeGreaterThan(letter);
    });
  }

  it('«Controles» en el móvil: se acerca al panel, el estado se lee y el disco se agarra', () => {
    const size = 375;
    const wide = boxes('completo', size, size, true);
    const near = boxes('controles', size, size, true);
    const box = (list: ControlBox[], id: ControlId) => list.find((item) => item.id === id)!;
    for (const id of ['main', 'play'] as const) {
      expect(box(near, id).width, id).toBeGreaterThan(1.15 * box(wide, id).width);
    }
    // El disco se agarra por la mitad que se ve, y las primeras capas y el reposo se quedan para los
    // otros encuadres.
    const hidden = near.filter((item) => !item.visible).map((item) => item.id);
    expect(hidden).toEqual(['layer-0', 'layer-1', 'standby']);
    const camera = shotCamera('controles', size, size, true);
    expect(statusLetter(camera, size, size)).toBeGreaterThan(9.5);
    // «TORNO», fuera del todo: que no asome por la izquierda un trozo de la última letra.
    const { x: from, z, size: letter, tracking } = ENGRAVING;
    for (const dz of [-letter / 2, letter / 2]) {
      const end = new Vector3(from + letter * (0.6 * 5 + tracking * 4), DECK_HEIGHT, z + dz);
      expect(end.multiplyScalar(MM).project(camera).x).toBeLessThan(-1);
    }
  });

  it('la vista de detalle (la imagen de la guía): el dial, la pantalla y las teclas, sin cortar', () => {
    const [width, height] = [1152, 864];
    const camera = new PerspectiveCamera(FOV, width / height, 0.01, 10);
    fit(camera, VIEW_ANGLES.detalle, shots.detalle);
    const list = projectControls(shapes, camera, width, height);
    const framed = (['main', ...KEYS] as const).map((id) => list.find((box) => box.id === id)!);
    const left = Math.min(...framed.map((box) => box.x - box.width / 2));
    const right = Math.max(...framed.map((box) => box.x + box.width / 2));
    expect(left).toBeGreaterThan(0.05 * width);
    expect(right).toBeLessThan(0.95 * width);
    expect(right - left).toBeGreaterThan(0.5 * width);
    for (const { id, y, height: tall } of framed) {
      expect(y - tall / 2, id).toBeGreaterThan(0);
      expect(y + tall / 2, id).toBeLessThan(height);
    }
    for (const x of [-0.5, 0.5]) {
      for (const z of [-0.5, 0.5]) {
        const corner = new Vector3(
          SCREEN.x + x * SCREEN.width,
          DECK_HEIGHT,
          SCREEN.z + z * SCREEN.depth,
        )
          .multiplyScalar(MM)
          .project(camera);
        expect(Math.max(Math.abs(corner.x), Math.abs(corner.y))).toBeLessThan(0.95);
      }
    }
  });

  // «Controles» también enseña las doce, menos en el móvil, que se acerca.
  for (const [shot, sizes] of [
    ['completo', [...PHONES, ...LOOSE, ...WIDE]],
    ['controles', [...LOOSE, ...WIDE]],
  ] as const) {
    for (const [width, height] of sizes) {
      it(`«${shot}» a ${width}×${height}: las doce zonas miden lo que pide el plan, sin pisarse ni salirse`, () => {
        expectTargets(boxes(shot, width, height), width, height);
      });
    }
  }

  it('en el móvil, tocar una tecla en cualquier punto de su cara es tocar esa tecla y ninguna más', () => {
    for (const size of [320, 360, 390]) {
      const camera = shotCamera('completo', size, size);
      const list = projectControls(shapes, camera, size, size);
      for (const id of KEYS) {
        for (const [x, z] of keyFace(id)) {
          expect(touched(list, camera, [size, size], x, z), `${id} a ${size} px`).toEqual([id]);
        }
      }
    }
  });

  it('la tecla de en medio: 25 px de ancho a 320, 28 a 360, y los 44 desde un lienzo de 560', () => {
    const middle = (size: number) =>
      boxes('completo', size, size).find((box) => box.id === 'play')!.zoneWidth;
    expect(middle(320)).toBeGreaterThanOrEqual(25);
    expect(middle(360)).toBeGreaterThanOrEqual(28);
    expect(middle(560)).toBeGreaterThanOrEqual(TARGET);
  });

  for (const width of [320, 360, 390]) {
    it(`en el móvil (${width}×${width}), la sombra de contacto se desvanece dentro del lienzo`, () => {
      // Revisión de la fase 10, #1: el borde de abajo la cortaba en recto con alfa 0,1, y sobre el
      // fondo claro se veía. La de detrás también cae dentro: el aparato la tapa.
      expect(shadowReach(shotCamera('completo', width, width))).toBeLessThanOrEqual(1);
    });
  }

  it('al girar alrededor («Inspeccionar»), lo que tapa otra pieza no se ve', () => {
    const camera = new PerspectiveCamera(FOV, 1.25, 0.01, 10);
    const sphere = orbitSphere(outline);
    const occlusion = { raycaster: new Raycaster(), root: model.root };
    const look = (azimuth: number, elevation: number) => {
      place(camera, orbitPlacement(camera, { azimuth, elevation }, sphere.center, sphere.radius));
      camera.updateProjectionMatrix();
      return projectControls(shapes, camera, 900, 720, occlusion);
    };
    const seen = (list: ControlBox[], id: ControlId) => list.find((box) => box.id === id)!.visible;
    // El reposo está en la trasera: desde delante lo tapa el cuerpo; desde detrás (lo más que se
    // gira, 150°), se ve.
    const front = look(0, 40);
    expect(seen(front, 'standby')).toBe(false);
    expect(seen(look(150, 20), 'standby')).toBe(true);
    // La rueda asoma por el lateral derecho: desde delante y arriba se ve su canto; desde la
    // izquierda y bajo, el cuerpo la tapa.
    expect(seen(front, 'volume')).toBe(true);
    expect(seen(look(-80, 10), 'volume')).toBe(false);
  });

  it('el puntero no alcanza el reposo desde delante (no se ve), y desde detrás, sí', () => {
    const away = (list: ControlBox[]) => list.filter((box) => box.away).map((box) => box.id);
    // En los encuadres de «Tocar», solo el teclado: el control sigue ahí.
    for (const shot of ['completo', 'capas', 'controles'] as const) {
      expect(away(boxes(shot, 900, 720)), shot).toEqual(['standby']);
    }
    const camera = new PerspectiveCamera(FOV, 1.25, 0.01, 10);
    const { center, radius } = orbitSphere(outline);
    place(camera, orbitPlacement(camera, { azimuth: 150, elevation: 20 }, center, radius));
    expect(away(projectControls(shapes, camera, 900, 720))).toEqual([]);
  });

  it('al girar, cada tecla responde en su cara, aunque vayan en diagonal', () => {
    const sphere = orbitSphere(outline);
    const size = [637, 509] as const;
    const camera = new PerspectiveCamera(FOV, size[0] / size[1], 0.01, 10);
    for (const elevation of [15, 30, 45, 60, 80]) {
      for (const azimuth of [-90, -60, -38, -20, 0, 20, 38, 60, 90]) {
        place(camera, orbitPlacement(camera, { azimuth, elevation }, sphere.center, sphere.radius));
        const list = projectControls(shapes, camera, ...size);
        const hits = (x: number, z: number) => touched(list, camera, size, x, z);
        for (const id of KEYS) {
          const { x, z } = controlCenter(id);
          const where = `${id} a ${azimuth}°, ${elevation}°`;
          expect(hits(x, z), where).toEqual([id]);
          // Y casi toda la cara: solo las esquinas, en diagonal, pueden caer en la de al lado.
          const points = keyFace(id);
          const own = points.filter((point) => hits(...point).join() === id);
          expect(own.length / points.length, where).toBeGreaterThanOrEqual(0.75);
        }
      }
    }
  });

  it('la silueta, de unos 8000 puntos, encuadra el aparato entero (fase 10)', () => {
    // Encuadrar proyecta cada punto ocho veces: con el modelo de la fase 10, uno de cada cinco
    // vértices eran 23 400 puntos en alta y 12 000 en baja.
    // Más los cantos del cuerpo, arriba y abajo (64 puntos cada uno), que es lo que más sale.
    expect(silhouette(model).length).toBeLessThanOrEqual(8000 + meshes.length + 128);
    // Con la cámara puesta con la silueta, todos los vértices caben en el lienzo con su margen.
    expect(reach(shotCamera('completo', 900, 720))).toBeLessThan(1 - SHOT_MARGIN.wide + 0.005);
  });
});

describe('separateZones', () => {
  const box = (id: ControlId, x: number, width = 30): ControlBox => ({
    id,
    x,
    y: 100,
    width,
    height: 30,
    zoneX: x,
    zoneY: 100,
    zoneWidth: width,
    zoneHeight: 30,
    axis: { x: 0, y: -1 },
    visible: true,
    away: false,
  });

  it('aparta dos zonas que se pisan, a medias y por el eje en el que se pisan menos', () => {
    const [a, b] = separateZones([box('layer-0', 100), box('volume', 140)]);
    // Se pisaban 4 px: cada una se aparta 2,25 (con el medio píxel de holgura), en horizontal.
    expect(a!.zoneX).toBeCloseTo(97.75, 6);
    expect(b!.zoneX).toBeCloseTo(142.25, 6);
    expect(a!.zoneY).toBe(100);
    expect(b!.zoneX - a!.zoneX).toBeGreaterThanOrEqual(44);
  });

  it('si una no puede moverse (su pieza ya mide 44 px), la otra pone lo que falta', () => {
    const [a, b] = separateZones([box('layer-0', 100, 44), box('volume', 140)]);
    expect(a!.zoneX).toBe(100);
    expect(b!.zoneX).toBeCloseTo(144.5, 6);
  });

  it('si se pisan las propias piezas, el corte cae a medio camino; si una va delante, no hay', () => {
    // Dos piezas de 44 px a 20 entre centros: cada una se queda con su lado de los 110.
    const [a, b] = separateZones([box('layer-0', 100, 44), box('volume', 120, 44)]);
    expect(a!.zoneX + a!.zoneWidth / 2).toBeCloseTo(109.75, 6);
    expect(b!.zoneX - b!.zoneWidth / 2).toBeCloseTo(110.25, 6);
    // A 8 px, una tapa casi toda la otra: se quedan como están.
    const [c, d] = separateZones([box('layer-0', 100, 44), box('volume', 108, 44)]);
    expect([c!.zoneX, d!.zoneX]).toEqual([100, 108]);
    expect([c!.zoneWidth, d!.zoneWidth]).toEqual([44, 44]);
  });

  it('lo que no se puede separar (tres teclas juntas), se recorta a medio camino de cada pareja', () => {
    // Teclas de 34 px a 37 entre ejes, 3 px de hueco: les sobran 5 px por lado y piden 7.
    const list = separateZones([box('record', 63, 34), box('play', 100, 34), box('undo', 137, 34)]);
    const [record, play, undo] = list.map((item) => ({
      start: item.zoneX - item.zoneWidth / 2,
      end: item.zoneX + item.zoneWidth / 2,
    }));
    // Entre dos piezas (de 80 a 83 y de 117 a 120), el corte cae en su hueco.
    expect(record!.end).toBeLessThan(play!.start);
    expect(play!.end).toBeLessThan(undo!.start);
    expect(play!.start).toBeLessThanOrEqual(83);
    expect(play!.end).toBeGreaterThanOrEqual(117);
    for (const item of list) {
      expect(covers(item), item.id).toBe(true);
      expect(item.zoneHeight).toBe(44);
    }
    // La de en medio, el paso entre teclas menos el hueco; las de los lados, sus 44, hacia fuera.
    expect(list[1]!.zoneWidth).toBeGreaterThanOrEqual(36.5);
    expect([list[0]!.zoneWidth, list[2]!.zoneWidth]).toEqual([44, 44]);
  });

  it('lo que el recorte le quita a una zona no lo gana pisando otra ni saliéndose del lienzo', () => {
    const keys = [box('record', 63, 34), box('play', 100, 34), box('undo', 137, 34)];
    // Con otro control pegado a la izquierda, la de grabar se queda recortada.
    const [, record] = separateZones([box('layer-0', 26, 34), ...keys]);
    expect(record!.zoneWidth).toBeLessThan(44);
    // Con el lienzo de 157 px, la de deshacer, también: hasta su borde le quedan 38.
    const undo = separateZones(keys, { width: 157, height: 200 })[2]!;
    expect(undo.zoneX + undo.zoneWidth / 2).toBeLessThanOrEqual(157);
    expect(undo.zoneWidth).toBeLessThan(44);
  });

  it('ni mueve el disco, ni los controles que no se ven', () => {
    const hidden = { ...box('volume', 140), visible: false };
    expect(separateZones([box('disc', 100), box('layer-0', 140)])[0]!.zoneX).toBe(100);
    expect(separateZones([box('layer-0', 100), hidden])[0]!.zoneX).toBe(100);
  });

  it('las que pisan el disco se apartan de él lo justo, salvo el brazo', () => {
    // El disco, de 30 px de diámetro (hasta 115); la zona de 44 px de la capa, desde 128 − 22 = 106.
    const disc = { ...box('disc', 100), width: 30 };
    const [, layer] = separateZones([disc, box('layer-0', 128, 14)]);
    const moved = Math.hypot(layer!.zoneX - 128, layer!.zoneY - 100);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(15 * Math.SQRT2);
    // Ya no pisa el círculo del disco.
    const nearX = Math.max(layer!.zoneX - 22, Math.min(100, layer!.zoneX + 22));
    const nearY = Math.max(layer!.zoneY - 22, Math.min(100, layer!.zoneY + 22));
    expect(Math.hypot(nearX - 100, nearY - 100)).toBeGreaterThanOrEqual(15);
    const [, arm] = separateZones([disc, box('arm', 128, 14)]);
    expect(arm!.zoneX).toBe(128);
  });

  it('con el lienzo, no saca ninguna zona de él', () => {
    const [a, b] = separateZones([box('layer-0', 260, 20), box('volume', 296, 20)], {
      width: 320,
      height: 320,
    });
    expect(b!.zoneX + 22).toBeLessThanOrEqual(320);
    expect(b!.zoneX - a!.zoneX).toBeGreaterThanOrEqual(44);
  });
});
