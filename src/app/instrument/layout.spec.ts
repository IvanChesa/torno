// Las medidas del aparato «Marfil» (fase 11): cada pieza de la cubierta en su parte plana, sin tocar
// el disco, las juntas, la pantalla ni a las demás; la rueda y el reposo, en la parte recta de su
// canto; el brazo, del reposo sobre el vinilo hacia el centro del disco. Las zonas táctiles de 44 px
// se prueban con la proyección de verdad (`scene/projection.spec.ts`).
import { describe, expect, it } from 'vitest';
import { CONTROLS, type ControlId } from './catalog';
import {
  ARM,
  armHead,
  BODY,
  controlCenter,
  DECK,
  DECK_HEIGHT,
  DISC,
  EDGE_HEIGHT,
  FEET,
  isKey,
  KEY,
  keyCenter,
  KEYS,
  onVinyl,
  PLACEMENTS,
  PLINTH,
  polar,
  SCREEN,
  SEAMS,
  STANDBY,
  WHEEL,
  type PlacedControl,
  type Point,
} from './layout';

const placed = Object.keys(PLACEMENTS) as PlacedControl[];
/** Las piezas de la cubierta (la rueda y el reposo van en los cantos). */
const onTop = placed.filter((id) => PLACEMENTS[id].face === 'top');
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
/** Hueco mínimo entre dos piezas, en mm. */
const GAP = 6;

/** La mitad de lo que ocupa una pieza en planta, en x y en z (las teclas, con su cama). */
function half(id: PlacedControl): { x: number; z: number } {
  const placement = PLACEMENTS[id];
  if (placement.shape === 'key') return { x: KEY.width / 2 + 0.8, z: KEY.depth / 2 + 0.8 };
  // Los diales, con su pozo.
  return { x: placement.footprint + 1.4, z: placement.footprint + 1.4 };
}

/** Las teclas, de las dos maneras (`KEY_ROW`): juntas y separadas. */
const SPACINGS = ['joined', 'apart'] as const;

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

  it.each(SPACINGS)('las piezas de la cubierta caben en su parte plana (teclas: %s)', (keys) => {
    // A 5 mm del canto, y sin tocar el disco.
    for (const id of onTop) {
      const center = controlCenter(id, 0, keys);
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

  it.each(SPACINGS)('ninguna pieza se solapa con otra (teclas: %s)', (keys) => {
    // Ni con la pantalla, y ninguna cruza una junta.
    const at = (id: PlacedControl) => controlCenter(id, 0, keys);
    for (let i = 0; i < onTop.length; i++) {
      const a = onTop[i]!;
      for (let j = i + 1; j < onTop.length; j++) {
        const b = onTop[j]!;
        // Las teclas juntas comparten cama: su hueco se mira aparte.
        if (keys === 'joined' && isKey(a) && isKey(b)) continue;
        expect(apart(at(a), half(a), at(b), half(b), GAP), `${a}–${b}`).toBe(true);
      }
      expect(apart(at(a), half(a), SCREEN, SCREEN_FRAME, 4), `${a}–pantalla`).toBe(true);
      const { x, z } = at(a);
      const h = half(a);
      expect(Math.abs(x - SEAMS.x), `${a} y la junta a lo hondo`).toBeGreaterThan(h.x + 2);
      if (x > SEAMS.x) {
        expect(Math.abs(z - SEAMS.z), `${a} y la junta a lo ancho`).toBeGreaterThan(h.z + 2);
      }
    }
  });

  it('las teclas juntas son un bloque a 2 mm, centrado bajo la pantalla y tan ancho como ella', () => {
    const [record, play, undo] = KEYS.map((id) => keyCenter(id, 'joined'));
    expect(play!.x).toBe(SCREEN.x);
    expect(play!.x - record!.x - KEY.width).toBe(2);
    expect(undo!.x - play!.x - KEY.width).toBe(2);
    const block = undo!.x - record!.x + KEY.width;
    expect(Math.abs(block - SCREEN.width)).toBeLessThanOrEqual(5);
    // Separadas (el móvil), centradas igual y con hueco para sus zonas (`projection.spec.ts`).
    const spread = KEYS.map((id) => keyCenter(id, 'apart').x);
    expect(spread).toEqual([80, SCREEN.x, 180]);
    // Las piezas del aparato, con las teclas como en la maqueta: juntas.
    for (const id of KEYS) expect(PLACEMENTS[id]).toMatchObject(keyCenter(id, 'joined'));
  });

  it('la rueda asoma por el canto derecho y el reposo, por la trasera, a media altura del cuerpo', () => {
    const body = { bottom: FEET.height + PLINTH.height, top: DECK_HEIGHT };
    // Rectos: lejos de las esquinas redondeadas.
    const straight = {
      x: DECK.width / 2 - DECK.cornerRadius,
      z: DECK.depth / 2 - DECK.cornerRadius,
    };
    const wheel = PLACEMENTS.volume;
    expect(wheel.face).toBe('right');
    expect(wheel.x).toBe(DECK.width / 2 + WHEEL.exposed);
    expect(Math.abs(wheel.z) + WHEEL.width / 2 + 2).toBeLessThan(straight.z);
    // La rueda entera, dentro del cuerpo a lo alto; lo que asoma, en la parte recta del lateral.
    expect(EDGE_HEIGHT - WHEEL.diameter / 2).toBeGreaterThan(body.bottom);
    expect(EDGE_HEIGHT + WHEEL.diameter / 2).toBeLessThan(body.top - 1);
    const radius = WHEEL.diameter / 2;
    const out = Math.sqrt(radius ** 2 - (radius - WHEEL.exposed) ** 2);
    expect(EDGE_HEIGHT - out - 1.5).toBeGreaterThan(body.bottom);
    expect(EDGE_HEIGHT + out + 1.5).toBeLessThan(body.top - BODY.bevel);
    expect(DECK_HEIGHT + wheel.height).toBe(EDGE_HEIGHT);
    const standby = PLACEMENTS.standby;
    expect(standby.face).toBe('back');
    expect(standby.z).toBe(-DECK.depth / 2 - STANDBY.exposed);
    expect(Math.abs(standby.x) + STANDBY.size / 2 + 2).toBeLessThan(straight.x);
    expect(EDGE_HEIGHT - STANDBY.size / 2 - 1.5).toBeGreaterThan(body.bottom);
    expect(EDGE_HEIGHT + STANDBY.size / 2 + 1.5).toBeLessThan(body.top - BODY.bevel);
  });

  it('el brazo: en reposo, el fieltro sobre el vinilo, abajo a la derecha; girado del todo, más dentro', () => {
    const rest = armHead(0);
    const full = armHead(1);
    const from = (point: Point) => ({
      x: point.x - DISC.center.x,
      z: point.z - DISC.center.z,
    });
    // A unos 4/5 del radio, como en la maqueta, y todo el fieltro sobre el vinilo.
    const restReach = distance(rest, DISC.center);
    expect(restReach).toBeGreaterThan(0.75 * DISC.radius);
    expect(restReach).toBeLessThan(DISC.radius - ARM.headRadius - 4);
    expect(from(rest).x).toBeGreaterThan(0);
    expect(from(rest).z).toBeGreaterThan(0);
    // Girado del todo, más cerca del centro, sin llegar a la etiqueta.
    const reach = distance(full, DISC.center);
    expect(reach).toBeLessThan(restReach - 30);
    expect(reach).toBeGreaterThan(DISC.labelRadius + ARM.headRadius);
    for (const value of [0, 0.25, 0.5, 0.75, 1]) expect(onVinyl(armHead(value))).toBe(true);
  });

  it.each([0, 0.25, 0.5, 0.75, 1])(
    'el brazo, en %s, no pasa por encima del dial del tempo, de la pantalla ni de las teclas',
    (value) => {
      const head = armHead(value);
      const main = controlCenter('main');
      const clear = PLACEMENTS.main.footprint + 4;
      expect(toSegment(main, ARM.pivot, head), 'el dial y la barra').toBeGreaterThan(clear);
      expect(distance(main, head), 'el dial y la cabeza').toBeGreaterThan(clear + ARM.headRadius);
      for (const point of [SCREEN, controlCenter('record'), controlCenter('undo')]) {
        expect(toSegment(point, ARM.pivot, head)).toBeGreaterThan(SCREEN.width / 2 + 4);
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
