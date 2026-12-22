// Los controles en la pantalla (PLAN §4.7 y fase 6): cada pieza proyectada con los encuadres de
// «Tocar», en el lienzo del escritorio (5:4) y en el del móvil (1:1). Lo que se comprueba aquí, en
// Node, es la geometría: las zonas de 44 px del móvil no se pisan y todo cae dentro del lienzo.
import { PerspectiveCamera, Raycaster, Vector3, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CONTROLS, type ControlId } from '../instrument';
import { shadowRing, shotPoints, silhouette } from './camera/shots';
import {
  FOV,
  orbitPlacement,
  orbitSphere,
  place,
  SHOT_MARGIN,
  shotPlacement,
} from './camera/views';
import { createMaterials } from './materials/materials';
import { buildInstrument } from './model/instrument';
import type { ControlBox, Shot } from './options';
import { controlShapes, projectControls, separateZones } from './projection';
import { QUALITY } from './quality';

const model = buildInstrument(createMaterials({ grainSize: 16 }), QUALITY.low);
const shapes = controlShapes(model);
const outline = [...silhouette(model), ...shadowRing()];
const shots = shotPoints(model, shapes, outline);

function boxes(shot: Shot, width: number, height: number): ControlBox[] {
  const camera = new PerspectiveCamera(FOV, width / height, 0.01, 10);
  shotPlacement(camera, shot, shots);
  return projectControls(shapes, camera, width, height);
}

/**
 * La zona de toque de la capa de controles: la caja de la pieza, y nunca menos de 44 px, en su
 * centro (el de la pieza, salvo que se haya apartado de otra).
 */
const TARGET = 44;
function zone(box: ControlBox) {
  const width = Math.max(TARGET, box.width);
  const height = Math.max(TARGET, box.height);
  return { x: box.zoneX, y: box.zoneY, width, height };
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
        controles: ['play', 'record', 'undo', 'disc', 'arm'],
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

  for (const width of [320, 360, 390]) {
    it(`en el móvil (${width}×${width}, el aparato entero): las zonas de 44 px no se pisan y cubren su pieza`, () => {
      const list = boxes('completo', width, width);
      // Las doce, a la vista: la rueda, en el canto derecho, también (su zona se mete en el lienzo).
      expect(list.filter((box) => !box.visible).map((box) => box.id)).toEqual([]);
      expect(overlaps(list)).toEqual([]);
      for (const box of list) expect(covers(box), box.id).toBe(true);
    });
  }

  it('a 320 px (el ancho mínimo de WCAG 1.4.10), las zonas apartadas no se salen del lienzo', () => {
    // Las cuatro capas (48 mm entre ejes, unos 36 px) y las tres teclas (50 mm) se reparten lo que
    // les sobra de sus 44 px; el reposo se aparta un poco del disco. Ninguna se sale del lienzo ni
    // se mueve más de lo que le sobra a su pieza (lo comprueba «cubren su pieza»).
    const list = boxes('completo', 320, 320);
    const moved = list.filter((box) => box.zoneX !== box.x || box.zoneY !== box.y);
    expect(moved.map((box) => box.id).sort()).toEqual(
      expect.arrayContaining(['layer-0', 'layer-3', 'record', 'undo']),
    );
    expect(moved.map((box) => box.id)).not.toContain('disc');
    for (const box of list) {
      const z = zone(box);
      expect(z.x - z.width / 2, box.id).toBeGreaterThanOrEqual(-0.01);
      expect(z.x + z.width / 2, box.id).toBeLessThanOrEqual(320.01);
      expect(z.y - z.height / 2, box.id).toBeGreaterThanOrEqual(-0.01);
      expect(z.y + z.height / 2, box.id).toBeLessThanOrEqual(320.01);
    }
  });

  for (const width of [320, 360, 390]) {
    it(`en el móvil (${width}×${width}), la sombra de contacto se desvanece dentro del lienzo`, () => {
      // Revisión de la fase 10, #1: el borde de abajo la cortaba en recto con alfa 0,1, y sobre el
      // fondo claro se veía. La de detrás también cae dentro: el aparato la tapa.
      const camera = new PerspectiveCamera(FOV, 1, 0.01, 10);
      shotPlacement(camera, 'completo', shots);
      camera.updateMatrixWorld();
      for (const point of shadowRing()) {
        const { x, y } = point.clone().project(camera);
        expect(Math.max(Math.abs(x), Math.abs(y)), `${point.x}, ${point.z}`).toBeLessThanOrEqual(1);
      }
    });
  }

  it('en el escritorio, ninguna zona se pisa tampoco', () => {
    expect(overlaps(boxes('completo', 900, 720))).toEqual([]);
  });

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

  it('la silueta, de unos 8000 puntos, encuadra el aparato entero (fase 10)', () => {
    // Encuadrar proyecta cada punto ocho veces: con el modelo de la fase 10, uno de cada cinco
    // vértices eran 23 400 puntos en alta y 12 000 en baja.
    const meshes: Mesh[] = [];
    model.root.traverse((object) => {
      if ((object as Mesh).isMesh) meshes.push(object as Mesh);
    });
    // Más los cantos del cuerpo, arriba y abajo (64 puntos cada uno), que es lo que más sale.
    expect(silhouette(model).length).toBeLessThanOrEqual(8000 + meshes.length + 128);
    // Con la cámara puesta con la silueta, todos los vértices caben en el lienzo con su margen.
    const camera = new PerspectiveCamera(FOV, 1.25, 0.01, 10);
    shotPlacement(camera, 'completo', shots);
    camera.updateMatrixWorld();
    const point = new Vector3();
    let extent = 0;
    for (const mesh of meshes) {
      const position = mesh.geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).project(camera);
        extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
      }
    }
    expect(extent).toBeLessThan(1 - SHOT_MARGIN.wide + 0.005);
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
    axis: { x: 0, y: -1 },
    visible: true,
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

  it('no destapa ninguna pieza: lo que no se puede separar, se queda', () => {
    const [a, b] = separateZones([box('layer-0', 100, 44), box('volume', 120, 44)]);
    expect([a!.zoneX, b!.zoneX]).toEqual([100, 120]);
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
