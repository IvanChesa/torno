// Los búferes de las canciones: la nota en construcción y el bus de cada pista, una ventana que
// avanza y no guarda lo que ya ha sonado.
import { describe, expect, it } from 'vitest';
import { Bus, createStereo, gather, NoteBuffer, panGains } from './stereo';
import { chop } from './test-harness';

/** Lo siguiente que da el bus por la izquierda; por la derecha, silencio. */
function taken(bus: Bus, count: number): number[] {
  const out = createStereo(count);
  out.left.fill(9);
  out.right.fill(9);
  bus.take(out);
  expect(out.right.every((x) => x === 0)).toBe(true);
  return [...out.left];
}

/** Suma `value` por la izquierda en las muestras de `from` a `to`. */
function add(bus: Bus, from: number, to: number, value: number): void {
  const origin = bus.reserve(from, to);
  for (let i = from; i < to; i++) bus.left[i - origin] = bus.left[i - origin]! + value;
}

const times = (count: number, value: number) => Array<number>(count).fill(value);

describe('el estéreo', () => {
  it('el paneo reparte sin cambiar la potencia', () => {
    for (const pan of [-1, -0.4, 0, 0.7, 1]) {
      const [left, right] = panGains(pan);
      expect(left ** 2 + right ** 2).toBeCloseTo(2);
    }
    expect(panGains(0)[0]).toBeCloseTo(1);
    expect(panGains(-1)[1]).toBeCloseTo(0);
    expect(panGains(3)).toEqual(panGains(1));
  });

  it('troceado y vuelto a juntar, es el mismo', () => {
    const audio = createStereo(10);
    audio.left.set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect([...chop(audio, 4)].map(({ left }) => left.length)).toEqual([4, 4, 2]);
    expect(gather(chop(audio, 4), 10)).toEqual(audio);
  });
});

describe('la nota en construcción', () => {
  it('se vacía al reutilizarla y se corta en los bordes de la canción', () => {
    const note = new NoteBuffer();
    note.reset(4).left.set([1, 2, 3, 4]);
    const bus = new Bus(3);
    note.mixInto(bus, -2, 1, 1);
    note.mixInto(bus, 2, 0.5, 1);
    note.mixInto(bus, 9, 1, 1);
    expect(taken(bus, 3)).toEqual([3, 4, 0.5]);
    expect([...note.reset(3).left.subarray(0, 3)]).toEqual([0, 0, 0]);
  });

  it('una copia no cambia con la nota siguiente', () => {
    const note = new NoteBuffer();
    note.reset(2).left.set([5, 6]);
    const copy = note.clone();
    note.reset(2);
    expect([...copy.left]).toEqual([5, 6]);
    expect(copy).toHaveLength(2);
  });
});

describe('el bus', () => {
  it('entrega por orden lo que le suman, y silencio donde no hay nada', () => {
    const bus = new Bus(100);
    expect(taken(bus, 2)).toEqual([0, 0]);
    add(bus, 3, 6, 1);
    add(bus, 5, 8, 2);
    expect(taken(bus, 4)).toEqual([0, 1, 1, 3]);
    // Lo que queda sigue en su sitio aunque la ventana crezca.
    add(bus, 7, 40, 4);
    expect(taken(bus, 4)).toEqual([2, 6, 4, 4]);
    expect(taken(bus, 32)).toEqual([...times(30, 4), 0, 0]);
    expect(taken(bus, 3)).toEqual([0, 0, 0]);
  });

  it('al mover la ventana, lo que deja libre queda a cero', () => {
    const bus = new Bus(1000);
    add(bus, 0, 80, 1);
    expect(taken(bus, 70)).toEqual(times(70, 1));
    for (let at = 80; at < 400; at += 10) {
      add(bus, at, at + 10, at);
      expect(taken(bus, 10)).toEqual(times(10, at === 80 ? 1 : at - 10));
    }
  });

  it('después de una nota larga, devuelve la memoria', () => {
    const bus = new Bus(100_000);
    add(bus, 0, 50_000, 1);
    const most = bus.left.length;
    expect(taken(bus, 50_000)).toEqual(times(50_000, 1));
    for (let at = 50_000; at < 90_000; at += 100) {
      add(bus, at, at + 200, 1);
      expect(taken(bus, 100)).toEqual(times(100, at === 50_000 ? 1 : 2));
    }
    expect(bus.left.length).toBeLessThan(most / 10);
  });

  it('no deja sumar en lo que ya se ha llevado la mesa', () => {
    const bus = new Bus(100);
    taken(bus, 10);
    expect(() => bus.reserve(9, 20)).toThrow('La muestra 9 llega tarde: la mesa ya va por la 10');
    expect(taken(bus, 5)).toEqual(times(5, 0));
  });
});
