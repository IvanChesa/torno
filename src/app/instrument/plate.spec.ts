// El plato del instrumento HTML (PLAN fase 5.b; rectangular desde la fase 11): las piezas de arriba
// en su sitio del aparato en 3D, todo dentro del plato, ranuras que siguen el recorrido del brazo y
// de la rueda, y zonas de toque de 44 px que no se pisan con el plato a 288 px (un móvil de 320 px).
// La fila de delante (diales y teclas) es flexible: la prueba un e2e.
import { describe, expect, it } from 'vitest';
import { ARM, armHead, DISC, PLACEMENTS } from './layout';
import { PLATE, PLATE_AREA } from './plate';

const HALF_WIDTH = (PLATE_AREA.right - PLATE_AREA.left) / 2;
const HALF_DEPTH = (PLATE_AREA.bottom - PLATE_AREA.top) / 2;
const MIDDLE = (PLATE_AREA.bottom + PLATE_AREA.top) / 2;
const mm = ({ x, z }: { x: number; z: number }) => ({
  x: x * HALF_WIDTH,
  z: z * HALF_DEPTH + MIDDLE,
});

const TARGET = 44;

describe('el plato', () => {
  it('cada pieza de arriba está donde está en el aparato (instrument/layout)', () => {
    for (const id of ['main', 'standby'] as const) {
      const { x, z } = mm(PLATE.controls[id]);
      expect(x).toBeCloseTo(PLACEMENTS[id].x, 9);
      expect(z).toBeCloseTo(PLACEMENTS[id].z, 9);
    }
    const disc = mm(PLATE.disc);
    expect(disc.x).toBeCloseTo(DISC.center.x, 9);
    expect(disc.z).toBeCloseTo(DISC.center.z, 9);
    expect(PLATE.disc.size * 2 * HALF_WIDTH).toBeCloseTo(2 * DISC.radius, 9);
    const pivot = mm(PLATE.armPivot);
    expect(pivot.x).toBeCloseTo(ARM.pivot.x, 9);
    expect(pivot.z).toBeCloseTo(ARM.pivot.z, 9);
    // La zona de arriba guarda la proporción de la cubierta: los milímetros miden igual a lo ancho
    // y a lo hondo.
    expect(PLATE.aspect).toBeCloseTo(HALF_WIDTH / HALF_DEPTH, 12);
  });

  it('todo queda dentro de la zona de arriba', () => {
    for (const spot of [
      ...Object.values(PLATE.controls),
      PLATE.disc,
      PLATE.armPivot,
      PLATE.arm,
      PLATE.volume,
      ...Object.values(PLATE.labels),
    ]) {
      expect(Math.abs(spot.x)).toBeLessThan(1);
      expect(Math.abs(spot.z)).toBeLessThan(1);
    }
  });

  it('el brazo va del reposo hacia el disco, y acaba sobre el vinilo; la rueda, hacia el fondo', () => {
    const rest = armHead(0);
    const full = armHead(1);
    const length = Math.hypot(full.x - rest.x, full.z - rest.z);
    expect(PLATE.arm.axis.x).toBeCloseTo((full.x - rest.x) / length, 9);
    expect(PLATE.arm.axis.y).toBeCloseTo((full.z - rest.z) / length, 9);
    // El final de la ranura (el valor 1), sobre el vinilo.
    const end = mm({
      x: PLATE.arm.x + PLATE.arm.axis.x * PLATE.arm.length * (HALF_WIDTH / HALF_WIDTH),
      z: PLATE.arm.z + (PLATE.arm.axis.y * PLATE.arm.length * 2 * HALF_WIDTH) / (2 * HALF_DEPTH),
    });
    expect(Math.hypot(end.x - DISC.center.x, end.z - DISC.center.z)).toBeLessThan(DISC.radius);
    expect(PLATE.volume.axis).toEqual({ x: 0, y: -1 });
  });

  it('a 288 px, las zonas de toque de arriba no se pisan ni pisan el disco (salvo el brazo)', () => {
    const scale = 288 / (2 * HALF_WIDTH);
    const px = (spot: { x: number; z: number }) => {
      const { x, z } = mm(spot);
      return { x: x * scale, z: z * scale };
    };
    const disc = { ...px(PLATE.disc), r: DISC.radius * scale };
    const main = {
      ...px(PLATE.controls.main),
      r: Math.max(TARGET, 2 * PLACEMENTS.main.footprint * scale) / 2,
    };
    const standby = { ...px(PLATE.controls.standby), r: TARGET / 2 };
    /** Las cuatro esquinas de una ranura de 44 px de grueso (y de largo, como poco). */
    const corners = (track: typeof PLATE.arm) => {
      const center = px(track);
      const half = Math.max(TARGET, track.length * 288) / 2;
      const normal = { x: -track.axis.y, z: track.axis.x };
      return [-1, 1].flatMap((along) =>
        [-1, 1].map((across) => ({
          x: center.x + along * track.axis.x * half + across * normal.x * (TARGET / 2),
          z: center.z + along * track.axis.y * half + across * normal.z * (TARGET / 2),
        })),
      );
    };
    /** Un cuadrado de 44 px (o la pieza, si es mayor) alrededor de un centro. */
    const square = (c: { x: number; z: number; r: number }) =>
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) => ({ x: c.x + u! * c.r, z: c.z + v! * c.r }));
    const zones = {
      main: square(main),
      standby: square(standby),
      volume: corners(PLATE.volume),
      arm: corners(PLATE.arm),
    };
    type Polygon = { x: number; z: number }[];
    /** Dos rectángulos (girados o no) separados: hay un eje, de sus lados, en el que no se pisan. */
    const apart = (a: Polygon, b: Polygon) =>
      [a, b].some((polygon) =>
        polygon.some((p, i) => {
          const q = polygon[(i + 1) % polygon.length]!;
          const axis = { x: q.z - p.z, z: p.x - q.x };
          const project = (points: Polygon) => points.map((r) => r.x * axis.x + r.z * axis.z);
          const pa = project(a);
          const pb = project(b);
          return (
            Math.max(...pa) <= Math.min(...pb) + 1e-9 || Math.max(...pb) <= Math.min(...pa) + 1e-9
          );
        }),
      );
    const ids = Object.keys(zones) as (keyof typeof zones)[];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        expect(apart(zones[ids[i]!], zones[ids[j]!]), `${ids[i]} y ${ids[j]}`).toBe(true);
      }
    }
    // Fuera del disco: la esquina de cada zona más cerca de su centro.
    for (const id of ['main', 'standby', 'volume'] as const) {
      const xs = zones[id].map((p) => p.x);
      const zs = zones[id].map((p) => p.z);
      const near = {
        x: Math.max(Math.min(...xs), Math.min(disc.x, Math.max(...xs))),
        z: Math.max(Math.min(...zs), Math.min(disc.z, Math.max(...zs))),
      };
      expect(Math.hypot(near.x - disc.x, near.z - disc.z), `${id} y el disco`).toBeGreaterThan(
        disc.r,
      );
    }
  });
});
