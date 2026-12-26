import { readFileSync } from 'node:fs';
import {
  Box3,
  BufferGeometry,
  Mesh,
  Vector3,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import {
  ARM,
  armHead,
  BODY,
  CONTROLS,
  DECK,
  DECK_HEIGHT,
  DISC,
  DISC_TOP,
  displayModel,
  EDGE_HEIGHT,
  initialState,
  instrumentPose,
  KEY,
  KEYS,
  LAYER_CONTROLS,
  PLACEMENTS,
  SEAMS,
  type InstrumentPose,
  type PlacedControl,
} from '../../instrument';
import { disposeObject } from '../dispose';
import { createMaterials, materialList, materialTextures } from '../materials/materials';
import { PALETTE } from '../materials/palette';
import { QUALITY } from '../quality';
import { latheSector, MM, profilePoints, rad } from './geometry';
import { buildInstrument, CERAMIC_TILE_MM, type InstrumentModel } from './instrument';
import { highlightCenter, highlightHeight, highlightRadius } from './highlight';
import { applyPose, dialAngle, KEY_TRAVEL, STANDBY_TRAVEL } from './pose';

const meshes = (root: Object3D) => {
  const list: Mesh[] = [];
  root.traverse((object) => {
    if ((object as Mesh).isMesh) list.push(object as Mesh);
  });
  return list;
};

const named = (model: InstrumentModel, name: string) =>
  meshes(model.root).find((mesh) => mesh.name === name)!;

/** La normal (media) de los vértices de una geometría que cumplen una condición. */
function normalWhere(geometry: BufferGeometry, test: (p: Vector3) => boolean): Vector3 {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const sum = new Vector3();
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    if (test(p)) sum.add(new Vector3().fromBufferAttribute(normal, i));
  }
  return sum.normalize();
}

describe('perfiles torneados', () => {
  it('redondea las esquinas (si no caben dos, el pequeño se respeta) y duplica las aristas vivas', () => {
    const points = profilePoints(
      [
        [0, 0],
        [10, 0, 2],
        [10, 10, 50],
        [0, 10],
      ],
      { segments: 4 },
    );
    // Extremos, 5 puntos por cada arco.
    expect(points).toHaveLength(2 + 5 + 5);
    // El primer arco empieza a 2 mm de la esquina (radio 2 en un ángulo recto).
    expect(points[1]!.x / MM).toBeCloseTo(8, 6);
    // El segundo, con un radio enorme, se queda con lo que le deja el primero en el lado común.
    expect(points[6]!.y / MM).toBeCloseTo(2, 6);
    expect(points[10]!.x / MM).toBeCloseTo(2, 6);
    const sharp = profilePoints([
      [0, 0],
      [10, 0],
      [10, 10],
    ]);
    expect(sharp).toHaveLength(4);
    expect(sharp[1]!.equals(sharp[2]!)).toBe(true);
  });

  it('un perfil cerrado vuelve a su primer punto', () => {
    const points = profilePoints(
      [
        [10, 0],
        [12, 0],
        [12, 4],
        [10, 4],
      ],
      { closed: true },
    );
    expect(points.at(-1)!.equals(points[0]!)).toBe(true);
  });

  it('un sector cerrado tiene sus dos tapas mirando hacia fuera', () => {
    const points = profilePoints(
      [
        [12, 0],
        [12, 4],
        [10, 4],
        [10, 0],
      ],
      { closed: true },
    );
    const geometry = latheSector(points, 16, 150, 210);
    // Cerca de cada extremo, la media de las normales apunta fuera del sector.
    const atAngle = (degrees: number) => (p: Vector3) =>
      Math.abs(Math.atan2(p.x, p.z) - Math.atan2(Math.sin(rad(degrees)), Math.cos(rad(degrees)))) <
      1e-6;
    const start = normalWhere(geometry, atAngle(150));
    const end = normalWhere(geometry, atAngle(210));
    const tangent = (degrees: number) =>
      new Vector3(Math.cos(rad(degrees)), 0, -Math.sin(rad(degrees)));
    expect(start.dot(tangent(150))).toBeLessThan(-0.3);
    expect(end.dot(tangent(210))).toBeGreaterThan(0.3);
    geometry.dispose();
  });
});

describe('el aparato', () => {
  const materials = createMaterials({ grainSize: 64 });
  const model = buildInstrument(materials, QUALITY.medium);
  model.root.updateMatrixWorld(true);

  it('mide lo que dice instrument/layout: 420 × 330 mm, y lo más alto es el brazo', () => {
    const bounds = new Box3().setFromObject(model.root);
    const bodyBounds = new Box3().setFromObject(named(model, 'cuerpo'));
    expect(bodyBounds.max.x).toBeCloseTo((DECK.width / 2) * MM, 4);
    expect(bodyBounds.min.z).toBeCloseTo((-DECK.depth / 2) * MM, 4);
    expect(bodyBounds.max.y).toBeCloseTo(DECK_HEIGHT * MM, 4);
    expect(bounds.min.y).toBeCloseTo(0, 4);
    // Por fuera del cuerpo solo asoman la rueda, por el lateral derecho, y el reposo con su
    // bisel, por la trasera (las juntas del canto, una décima).
    const edge = 0.15 * MM;
    expect(bounds.max.x).toBeCloseTo(PLACEMENTS.volume.x * MM, 4);
    expect(bounds.min.x).toBeGreaterThanOrEqual((-DECK.width / 2) * MM - edge);
    expect(bounds.max.z).toBeLessThanOrEqual((DECK.depth / 2) * MM + edge);
    expect(bounds.min.z).toBeGreaterThanOrEqual((PLACEMENTS.standby.z - 0.5) * MM);
    const outside = (object: Object3D) => {
      const box = new Box3().setFromObject(object);
      return box.max.x > (DECK.width / 2) * MM + edge || box.min.z < (-DECK.depth / 2) * MM - edge;
    };
    const sticking = model.root.children
      .flatMap((level) => level.children)
      .filter(outside)
      .map((object) => object.name);
    expect(sticking.sort()).toEqual(['bisel del reposo', 'reposo', 'rueda'].sort());
    // Lo más alto, el cubo del brazo con su contrapeso.
    const arm = new Box3().setFromObject(model.controls.get('arm')!);
    expect(arm.max.y).toBeCloseTo(bounds.max.y, 6);
    expect(bounds.max.y).toBeLessThan((DECK_HEIGHT + ARM.barHeight + 10) * MM);
  });

  it('las juntas doblan por el canto redondeado, a una décima de él, y bajan por la cara', () => {
    const position = named(model, 'huecos del cuerpo').geometry.getAttribute('position');
    const point = new Vector3();
    const [cz, cy] = [DECK.depth / 2 - BODY.bevel, DECK_HEIGHT - BODY.bevel];
    const seen = { front: 0, back: 0, lowest: Infinity };
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).divideScalar(MM);
      const outward = Math.abs(point.z) - cz;
      // Solo las de la junta a lo hondo, del redondeo hacia fuera.
      if (Math.abs(point.x - SEAMS.x) > SEAMS.width || outward < -1e-3) continue;
      if (point.y >= cy - 1e-3) {
        expect(Math.hypot(outward, point.y - cy)).toBeCloseTo(BODY.bevel + 0.1, 3);
        seen[point.z > 0 ? 'front' : 'back'] += 1;
      } else {
        expect(outward).toBeCloseTo(BODY.bevel + 0.1, 3);
        seen.lowest = Math.min(seen.lowest, point.y);
      }
    }
    expect(seen.front).toBeGreaterThan(8);
    expect(seen.back).toBe(seen.front);
    // Hasta abajo: la tira de la cara llega casi al zócalo.
    expect(seen.lowest).toBeLessThan(DECK_HEIGHT - BODY.height + 1);
  });

  /** Los triángulos del cuerpo (sin índice) con sus tres vértices cumpliendo una condición. */
  const bodyTriangles = (test: (p: Vector3) => boolean) => {
    const geometry = named(model, 'cuerpo').geometry;
    const position = geometry.getAttribute('position');
    const found: { points: Vector3[]; normal: Vector3; first: number }[] = [];
    for (let i = 0; i < position.count; i += 3) {
      const points = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(position, i + k));
      if (!points.every(test)) continue;
      const normal = new Vector3()
        .subVectors(points[1]!, points[0]!)
        .cross(new Vector3().subVectors(points[2]!, points[0]!))
        .normalize();
      found.push({ points, normal, first: i });
    }
    return found;
  };
  const onTop = (p: Vector3) => Math.abs(p.y - DECK_HEIGHT * MM) < 1e-6;

  it('las caras miran hacia fuera: la cubierta hacia arriba y los cantos hacia fuera', () => {
    const top = bodyTriangles(onTop);
    expect(top.length).toBeGreaterThan(8);
    for (const { normal } of top) expect(normal.y).toBeGreaterThan(0.999);
    const right = bodyTriangles((p) => p.x > (DECK.width / 2 - 1e-3) * MM);
    expect(right.length).toBeGreaterThan(0);
    for (const { normal } of right) expect(normal.x).toBeGreaterThan(0.999);
  });

  it('el grano del lacado va en mosaico en planta, sin estirarse (una vez cada 80 mm)', () => {
    const uv = named(model, 'cuerpo').geometry.getAttribute('uv');
    const top = bodyTriangles(onTop);
    for (const { points, first } of top) {
      points.forEach((p, k) => {
        // La u sigue a x y la v, a −z (el rectángulo se tumba): en mm, el mismo paso.
        expect(uv.getX(first + k) * CERAMIC_TILE_MM).toBeCloseTo(p.x / MM, 2);
        expect(uv.getY(first + k) * CERAMIC_TILE_MM).toBeCloseTo(-p.z / MM, 2);
      });
    }
  });

  it('los surcos del vinilo van a lo largo del radio: v de la etiqueta (0) al borde (1)', () => {
    const vinyl = named(model, 'vinilo');
    const geometry = vinyl.geometry;
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    const top = (DECK_HEIGHT + DISC_TOP) * MM;
    let face = 0;
    for (let i = 0; i < position.count; i++) {
      const r = Math.hypot(position.getX(i), position.getZ(i)) / MM;
      const v = uv.getY(i);
      if (Math.abs(position.getY(i) - top) < 1e-6) {
        expect(v).toBeCloseTo((r - DISC.labelRadius) / (DISC.radius - DISC.labelRadius), 6);
        face++;
      } else {
        // El canto y la cara de abajo, lisos: la entrada del borde.
        expect(v).toBe(1);
      }
    }
    expect(face).toBeGreaterThan(8);
    // El vinilo es del disco: gira con él, sobre su eje.
    expect(vinyl.parent).toBe(model.controls.get('disc'));
  });

  it('cada pieza de un material con colores por vértice los tiene (si no, saldría negra)', () => {
    for (const mesh of meshes(model.root)) {
      if ((mesh.material as Material).vertexColors) {
        expect(mesh.geometry.getAttribute('color'), mesh.name).toBeDefined();
      }
    }
  });

  it('cada control del catálogo tiene su pieza, y hay pantalla, cubierta impresa y rótulos', () => {
    for (const spec of CONTROLS) expect(model.controls.has(spec.id), spec.id).toBe(true);
    expect(model.screen.name).toBe('pantalla');
    expect(model.print.name).toBe('cubierta impresa');
    expect([...model.labels.keys()].sort()).toEqual(['play', 'record', 'standby', 'undo']);
    expect(model.pilots).toHaveLength(4);
  });

  it('la paleta es la de tokens.css (la fuente de los colores, DISENO.md)', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');
    const token = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`).exec(tokens)?.[1];
    expect(PALETTE.body).toBe(token('instrument-body'));
    expect(PALETTE.aluminium).toBe(token('instrument-aluminium'));
    expect(PALETTE.vinyl).toBe(token('instrument-vinyl'));
    expect(PALETTE.label).toBe(token('instrument-label'));
    expect(PALETTE.labelSong).toBe(token('instrument-label-song'));
    expect(PALETTE.labelSongMark).toBe(token('instrument-key-ink'));
    expect(PALETTE.graphite).toBe(token('instrument-graphite'));
    expect(PALETTE.recess).toBe(token('instrument-recess'));
    expect(PALETTE.key).toBe(token('instrument-key'));
    expect(PALETTE.keyInk).toBe(token('instrument-key-ink'));
    expect(PALETTE.pilot).toBe(token('instrument-led-on'));
    expect(PALETTE.ledRecord).toBe(token('instrument-led-rec'));
    expect(PALETTE.screen).toBe(token('color-screen'));
    expect(PALETTE.phosphor).toBe(token('color-phosphor'));
    expect(PALETTE.warning).toBe(token('instrument-led-pending'));
    expect(PALETTE.ink).toBe(token('instrument-ink'));
    expect(PALETTE.focus).toBe(token('instrument-focus'));
    expect(PALETTE.focusHalo).toBe(token('instrument-focus-halo'));
  });

  it('a más calidad, más segmentos: el alto tiene más triángulos que el bajo, con las mismas piezas', () => {
    const triangles = (level: 'low' | 'high') => {
      const built = buildInstrument(createMaterials({ grainSize: 16 }), QUALITY[level]);
      const names = meshes(built.root).map((mesh) => mesh.name);
      let count = 0;
      for (const mesh of meshes(built.root)) {
        const geometry = mesh.geometry;
        count += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
      disposeObject(built.root);
      return { count, names };
    };
    const low = triangles('low');
    const high = triangles('high');
    expect(high.names).toEqual(low.names);
    expect(high.count).toBeGreaterThan(1.5 * low.count);
  });

  it('dispose libera cada geometría, cada material y cada textura una vez', () => {
    const freshMaterials = createMaterials({ grainSize: 16 });
    const fresh = buildInstrument(freshMaterials, QUALITY.low);
    const geometries = new Set<BufferGeometry>();
    for (const mesh of meshes(fresh.root)) geometries.add(mesh.geometry);
    const textures = materialTextures(freshMaterials);
    let disposed = 0;
    for (const item of [...geometries, ...textures]) {
      item.addEventListener('dispose', () => disposed++);
    }
    disposeObject(fresh.root, materialList(freshMaterials));
    expect(disposed).toBe(geometries.size + textures.length);
    // El grano del lacado (rugosidad y normal), los surcos (color y rugosidad) y el moleteado.
    expect(textures.length).toBe(5);
    expect(geometries.size).toBeGreaterThan(30);
  });
});

describe('la pose en el modelo', () => {
  const materials = createMaterials({ grainSize: 16 });
  const model = buildInstrument(materials, QUALITY.low);
  const state = initialState();
  const audio = {
    transport: 'stopped' as const,
    recording: 'idle' as const,
    recordLayer: -1,
    standby: false,
    layers: Array.from({ length: 4 }, () => ({
      hasContent: false,
      source: 'empty' as const,
      soundId: '',
      pending: false,
      undo: 0,
      redo: 0,
      lengthBeats: 0,
      positionBeats: 0,
    })),
    song: null,
    songLoading: null,
  };
  const display = displayModel(state, audio, {
    recordSeconds: 0,
    countInBeats: 0,
    mic: 'off',
    autoLatencyMs: 0,
    message: '',
    task: '',
  });
  const base = instrumentPose(state, audio, display);
  const pose = (change: Partial<InstrumentPose>): InstrumentPose => ({ ...base, ...change });

  /** Hacia dónde mira la raya de un dial, vista desde arriba (x a la derecha, z hacia quien toca). */
  const needle = (angle: number) =>
    new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), angle);

  it('la raya de los diales va de las 7 y media (0) a las 4 y media (1), pasando por las 12', () => {
    const start = needle(dialAngle(0));
    expect(start.x).toBeCloseTo(-Math.SQRT1_2, 6);
    expect(start.z).toBeCloseTo(Math.SQRT1_2, 6);
    const middle = needle(dialAngle(0.5));
    expect(middle.z).toBeCloseTo(-1, 6);
    const end = needle(dialAngle(1));
    expect(end.x).toBeCloseTo(Math.SQRT1_2, 6);
    expect(end.z).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('gira cada dial con su capa, hunde las teclas y lleva el anillo a la capa elegida', () => {
    const layers = base.layers.map((layer, i) => ({ ...layer, level: i / 3 }));
    applyPose(
      model,
      materials,
      pose({ layers, selected: 2, pressed: { play: true, record: false, standby: false } }),
    );
    LAYER_CONTROLS.forEach((id, i) => {
      expect(model.controls.get(id)!.rotation.y).toBeCloseTo(dialAngle(i / 3), 9);
    });
    expect(model.controls.get('play')!.position.y).toBeCloseTo((DECK_HEIGHT - KEY_TRAVEL) * MM, 9);
    expect(model.controls.get('record')!.position.y).toBeCloseTo(DECK_HEIGHT * MM, 9);
    const placement = PLACEMENTS[LAYER_CONTROLS[2] as PlacedControl];
    expect(model.selection.position.x).toBeCloseTo(placement.x * MM, 9);
    expect(model.selection.position.z).toBeCloseTo(placement.z * MM, 9);
  });

  it('el brazo lleva el fieltro adonde dice instrument/layout', () => {
    for (const value of [0, 0.5, 1]) {
      applyPose(model, materials, pose({ arm: value }));
      const arm = model.controls.get('arm')!;
      arm.updateMatrixWorld(true);
      const felt = arm.children.find((child) => child.name === 'fieltro') as Mesh;
      felt.geometry.computeBoundingBox();
      const head = felt.geometry
        .boundingBox!.getCenter(new Vector3())
        .applyMatrix4(felt.matrixWorld);
      const expected = armHead(value);
      expect(head.x / MM).toBeCloseTo(expected.x, 6);
      expect(head.z / MM).toBeCloseTo(expected.z, 6);
    }
  });

  it('los pilotos: apagados no se ven (del color de su raya), encendidos, en cola y grabando', () => {
    const lights = ['off', 'content', 'pending', 'recording'] as const;
    applyPose(
      model,
      materials,
      pose({ layers: lights.map((pilot) => ({ level: 1, muted: false, pilot })) }),
    );
    const [off, content, pending, recording] = materials.pilots as MeshStandardMaterial[];
    expect(off!.emissiveIntensity).toBe(0);
    expect(`#${off!.color.getHexString()}`).toBe(PALETTE.recess);
    expect(content!.emissiveIntensity).toBeGreaterThan(1);
    expect(`#${content!.color.getHexString()}`).toBe(PALETTE.pilot);
    expect(`#${pending!.emissive.getHexString()}`).toBe(PALETTE.warning);
    expect(`#${recording!.emissive.getHexString()}`).toBe(PALETTE.ledRecord);
    // El de grabar es el círculo del icono de su tecla: apagado, crema como el icono.
    applyPose(model, materials, pose({ recordLight: 'on' }));
    expect(materials.ledRecord.emissiveIntensity).toBeGreaterThan(1);
    applyPose(model, materials, pose({ recordLight: 'off' }));
    expect(materials.ledRecord.emissiveIntensity).toBe(0);
    expect(`#${materials.ledRecord.color.getHexString()}`).toBe(PALETTE.keyInk);
  });

  it('con una canción puesta, la etiqueta del disco pasa a cobalto; la arandela del brazo, no', () => {
    const color = (name: string) => {
      const { material } = named(model, name) as Mesh;
      return `#${(material as MeshStandardMaterial).color.getHexString()}`;
    };
    expect(color('etiqueta')).toBe(PALETTE.label);
    applyPose(model, materials, pose({ song: true }));
    expect(color('etiqueta')).toBe(PALETTE.labelSong);
    expect(color('marca')).toBe(PALETTE.labelSongMark);
    expect(color('arandela del brazo')).toBe(PALETTE.label);
    applyPose(model, materials, pose({ song: false }));
    expect(color('etiqueta')).toBe(PALETTE.label);
    expect(color('marca')).toBe(PALETTE.labelMark);
  });

  it('las tres teclas van juntas, en una sola cama que asoma alrededor y entre ellas', () => {
    const flat = (object: Object3D) => {
      const { min, max } = new Box3().setFromObject(object);
      return { left: min.x / MM, right: max.x / MM, back: min.z / MM, front: max.z / MM };
    };
    const keys = KEYS.map((id) => flat(model.controls.get(id)!));
    const bed = flat(named(model, 'cama de las teclas'));
    // Cerca de 1 mm alrededor de la fila, por los cuatro lados.
    const margins = [
      keys[0]!.left - bed.left,
      bed.right - keys[2]!.right,
      keys[0]!.back - bed.back,
      bed.front - keys[0]!.front,
    ];
    for (const margin of margins) {
      expect(margin).toBeGreaterThan(0.7);
      expect(margin).toBeLessThan(1.3);
    }
    // Entre dos teclas, 2 mm y lo poco que estrecha el bisel (menos de 0,5 mm).
    for (const i of [0, 1]) {
      const between = keys[i + 1]!.left - keys[i]!.right;
      expect(between).toBeGreaterThanOrEqual(2 - 1e-6);
      expect(between).toBeLessThan(2.5);
    }
  });

  it('el anillo de luz de una tecla va encima de ella y no llega a la de al lado', () => {
    const top = DECK_HEIGHT + KEY.height;
    const pitch = PLACEMENTS.undo.x - PLACEMENTS.play.x;
    for (const id of KEYS) {
      const { x, z } = PLACEMENTS[id];
      expect(highlightHeight(id, 0)).toBeGreaterThan(top);
      expect(highlightCenter(id, 0)).toEqual({ x, z });
      // Con el aro crema de fuera (2 mm más), hasta donde empieza la cara de arriba de la vecina.
      expect(highlightRadius(id) + 2).toBeLessThan(pitch - (KEY.taper * KEY.width) / 2);
    }
  });

  it('cada piloto va en su sitio: en la raya de su dial y en la tecla de grabar', () => {
    LAYER_CONTROLS.forEach((id, i) => {
      const pilot = model.pilots[i]!;
      expect(pilot.parent).toBe(model.controls.get(id));
      expect(pilot.material).toBe(materials.pilots[i]);
    });
    expect(model.recordLed.parent).toBe(model.controls.get('record'));
    expect(model.recordLed.material).toBe(materials.ledRecord);
  });

  it('la rueda, en el canto, gira con el volumen alrededor de su eje (a lo hondo)', () => {
    applyPose(model, materials, pose({ volume: 0 }));
    expect(model.wheel.rotation.z).toBe(0);
    applyPose(model, materials, pose({ volume: 1 }));
    expect(model.wheel.rotation.z).toBeCloseTo(rad(300), 9);
  });

  it('el reposo, en la trasera, entra hacia dentro al pulsarlo', () => {
    const standby = model.controls.get('standby')!;
    applyPose(model, materials, pose({ pressed: { play: false, record: false, standby: false } }));
    const out = standby.position.z;
    applyPose(model, materials, pose({ pressed: { play: false, record: false, standby: true } }));
    expect(standby.position.z - out).toBeCloseTo(STANDBY_TRAVEL * MM, 9);
    expect(standby.position.y).toBeCloseTo(EDGE_HEIGHT * MM, 9);
  });
});
