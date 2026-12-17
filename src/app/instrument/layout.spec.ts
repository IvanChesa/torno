// Las medidas del aparato «Marfil» (fase 11): cada pieza en la cubierta plana, sin tocar el disco,
// las juntas, la pantalla ni a las demás; el brazo, del reposo fuera del vinilo hasta encima de él.
// Las zonas táctiles de 44 px se prueban con la proyección de verdad (`scene/projection.spec.ts`).
import { describe, expect, it } from 'vitest';
import { CONTROLS, type ControlId } from './catalog';
import {
  ARM,
  armHead,
  BODY,
  controlCenter,
  DECK,
  DISC,
  KEY,
  onVinyl,
  pilotCenter,
  PILOTS,
  PLACEMENTS,
  polar,
  SCREEN,
  SEAMS,
  type PlacedControl,
  type Point,
} from './layout';

const placed = Object.keys(PLACEMENTS) as PlacedControl[];
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** Hueco mínimo entre dos piezas, en mm. */
const GAP = 6;

/** La mitad de lo que ocupa una pieza en planta, en x y en z (las teclas, con su cama). */
function half(id: PlacedControl): { x: number; z: number } {
  const placement = PLACEMENTS[id];
  if (placement.shape === 'key') return { x: KEY.width / 2 + 0.8, z: KEY.depth / 2 + 0.8 };
  if (placement.shape === 'wheel') return { x: 9.5, z: placement.footprint + 3.5 };
  // Los diales y el reposo, con su pozo o su bisel.
  return { x: placement.footprint + 1.4, z: placement.footprint + 1.4 };
}

/** Dos rectángulos (centro y mitades) separados al menos `gap` mm en x o en z. */
function apart(a: Point, ha: Point, b: Point, hb: Point, gap: number): boolean {
  return Math.abs(a.x - b.x) >= ha.x + hb.x + gap || Math.abs(a.z - b.z) >= ha.z + hb.z + gap;
}

/** La distancia de un punto a un segmento. */
function toSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

const FLAT = { x: DECK.width / 2 - BODY.bevel, z: DECK.depth / 2 - BODY.bevel };
const SCREEN_FRAME = { x: SCREEN.width / 2 + 2.5, z: SCREEN.depth / 2 + 2.5 };

describe('medidas del aparato', () => {
  it('cada control del catálogo tiene su sitio: una pieza fija, el disco o el brazo', () => {
    const ids = CONTROLS.map((spec) => spec.id).sort();
    expect([...placed, 'disc', 'arm'].sort()).toEqual(ids);
    expect(controlCenter('disc')).toEqual(DISC.center);
  });

  it('las posiciones polares: 0° delante, 90° a la derecha', () => {
    const front = polar(100, 0);
    const right = polar(100, 90);
    expect(front.x).toBeCloseTo(0);
    expect(front.z).toBeCloseTo(100);
    expect(right.x).toBeCloseTo(100);
    expect(right.z).toBeCloseTo(0);
  });

  it('las piezas caben en la cubierta plana, a 5 mm del canto, y no tocan el disco', () => {
    for (const id of placed) {
      const center = controlCenter(id);
      const h = half(id);
      expect(Math.abs(center.x) + h.x, id).toBeLessThanOrEqual(FLAT.x - 5);
      expect(Math.abs(center.z) + h.z, id).toBeLessThanOrEqual(FLAT.z - 5);
      // La esquina más cerca del centro del disco, fuera de él con su hueco.
      const near = {
        x: Math.max(center.x - h.x, Math.min(DISC.center.x, center.x + h.x)),
        z: Math.max(center.z - h.z, Math.min(DISC.center.z, center.z + h.z)),
      };
      expect(distance(near, DISC.center), id).toBeGreaterThanOrEqual(DISC.radius + GAP);
    }
  });

  it('ninguna pieza se solapa con otra ni con la pantalla, y ninguna cruza una junta', () => {
    for (let i = 0; i < placed.length; i++) {
      const a = placed[i]!;
      for (let j = i + 1; j < placed.length; j++) {
        const b = placed[j]!;
        expect(apart(controlCenter(a), half(a), controlCenter(b), half(b), GAP), `${a}–${b}`).toBe(
          true,
        );
      }
      expect(apart(controlCenter(a), half(a), SCREEN, SCREEN_FRAME, 4), `${a}–pantalla`).toBe(true);
      const { x, z } = controlCenter(a);
      const h = half(a);
      expect(Math.abs(x - SEAMS.x), `${a} y la junta a lo hondo`).toBeGreaterThan(h.x + 2);
      if (x > SEAMS.x) {
        expect(Math.abs(z - SEAMS.z), `${a} y la junta a lo ancho`).toBeGreaterThan(h.z + 2);
      }
    }
  });

  it('los pilotos, junto a su dial: fuera de él, del disco y de la cubierta', () => {
    for (let layer = 0; layer < 4; layer++) {
      const pilot = pilotCenter(layer);
      const dial = controlCenter(`layer-${layer}` as PlacedControl);
      expect(distance(pilot, dial)).toBeGreaterThan(
        PLACEMENTS['layer-0'].footprint + 1.4 + PILOTS.size / 2,
      );
      expect(onVinyl(pilot)).toBe(false);
      expect(pilot.z + PILOTS.size / 2).toBeLessThan(FLAT.z - 5);
    }
    // El de grabar, a la izquierda de la pantalla, fuera de su marco.
    expect(PILOTS.record.x + PILOTS.size / 2).toBeLessThan(SCREEN.x - SCREEN_FRAME.x);
    expect(PILOTS.record.x - PILOTS.size / 2).toBeGreaterThan(SEAMS.x + 2);
  });

  it('el brazo: en reposo, el fieltro fuera del vinilo; girado del todo, sobre él', () => {
    const rest = armHead(0);
    const full = armHead(1);
    expect(distance(rest, DISC.center)).toBeGreaterThan(DISC.radius + ARM.headRadius + 4);
    const reach = distance(full, DISC.center);
    expect(reach).toBeLessThan(DISC.radius - ARM.headRadius - 4);
    expect(reach).toBeGreaterThan(DISC.labelRadius + ARM.headRadius + 4);
    // El poste del reposo, del lado del panel, sin tocar la junta.
    expect(rest.x - 4.5).toBeGreaterThan(SEAMS.x + 2);
  });

  it.each([0, 0.25, 0.5, 0.75, 1])(
    'el brazo, en %s, no pasa por encima del dial del tempo ni de la rueda',
    (value) => {
      const head = armHead(value);
      for (const id of ['main', 'volume'] as const) {
        const center = controlCenter(id);
        const clear = PLACEMENTS[id].footprint + 4;
        expect(toSegment(center, ARM.pivot, head), `${id} y la barra`).toBeGreaterThan(clear);
        expect(distance(center, head), `${id} y la cabeza`).toBeGreaterThan(clear + ARM.headRadius);
      }
    },
  );

  it('el centro de cada control, también el del brazo en cualquier valor', () => {
    const ids: ControlId[] = ['play', 'arm', 'disc', 'volume'];
    for (const id of ids) {
      const center = controlCenter(id, 0.5);
      expect(Number.isFinite(center.x) && Number.isFinite(center.z)).toBe(true);
    }
    expect(controlCenter('arm', 0.5)).toEqual(armHead(0.5));
  });
});
