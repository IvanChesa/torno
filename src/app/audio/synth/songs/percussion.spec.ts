// La percusión y los ambientes: golpes que no se repiten idénticos, baterías escritas por compases,
// subidas y caídas, y lo que se oye alrededor sin tapar nada.
import { describe, expect, it } from 'vitest';
import { spectrum } from '../../core/analysis';
import { gainToDb, peakOf, rmsOf } from '../effects';
import { crickets, embers, stream } from './ambience';
import type { Instrument, PlayedNote } from './instrument';
import { drummer, HIT_NAMES, hitAt, kit, riser, type HitName } from './percussion';
import type { Stereo } from './stereo';
import { cut, play as playAlone } from './test-harness';

const RATE = 32_000;

const play = (instrument: Instrument, notes: readonly PlayedNote[], seconds: number) =>
  playAlone(instrument, notes, seconds, RATE);

const hit = (name: HitName, time: number, velocity = 0.85): PlayedNote => ({
  time,
  seconds: 0.25,
  midi: HIT_NAMES.indexOf(name),
  velocity,
});

const slice = (signal: Float32Array, from: number, to: number) => cut(signal, RATE, from, to);

/** Parte de la energía entre dos frecuencias. */
function share(signal: Float32Array, from: number, to: number): number {
  const { magnitude, binHz } = spectrum(signal, RATE, 1 << 16);
  let inside = 0;
  let all = 0;
  magnitude.forEach((value, bin) => {
    all += value * value;
    if (bin * binHz >= from && bin * binHz < to) inside += value * value;
  });
  return inside / all;
}

describe('los golpes', () => {
  it.each(HIT_NAMES)('%s suena, no satura y acaba en silencio', (name) => {
    const { left, right } = play(kit({}), [hit(name, 0.1)], 6);
    const peak = Math.max(peakOf(left), peakOf(right));
    expect(gainToDb(peak)).toBeGreaterThan(-26);
    // Cerca de 1: el nivel de verdad lo pone su canal.
    expect(gainToDb(peak)).toBeLessThan(4);
    expect(peakOf(slice(left, 0, 0.099))).toBe(0);
    expect(left.every(Number.isFinite) && right.every(Number.isFinite)).toBe(true);
    let end = left.length - 1;
    while (end > 0 && left[end] === 0) end--;
    expect(peakOf(left.subarray(end - 40, end + 1))).toBeLessThan(0.02 * peak);
  });

  it('dos golpes seguidos no son idénticos y la vuelta se repite cada tres', () => {
    const { left } = play(
      kit({}),
      [0, 1, 2, 3].map((k) => hit('brushTap', 0.5 * k)),
      2,
    );
    const take = (k: number) => [...slice(left, 0.5 * k, 0.5 * k + 0.4)];
    expect(take(0)).not.toEqual(take(1));
    expect(take(1)).not.toEqual(take(2));
    expect(take(0)).toEqual(take(3));
  });

  it('con más fuerza hay más nivel y otro timbre, y cada golpe va a su sitio', () => {
    const [soft, loud] = [0.35, 0.85].map((velocity) => {
      const { left } = play(kit({}), [hit('ride', 0, velocity)], 2);
      return { level: rmsOf(left), high: share(left, 5000, 16_000) };
    });
    expect(gainToDb(loud!.level / soft!.level)).toBeGreaterThan(12);
    expect(loud!.high).toBeGreaterThan(1.2 * soft!.high);
    const { left, right } = play(kit({ clubKick: { pan: -0.5, db: -6 } }), [hit('clubKick', 0)], 1);
    expect(rmsOf(left)).toBeGreaterThan(1.5 * rmsOf(right));
    const centre = play(kit({}), [hit('clubKick', 0)], 1);
    const power = (audio: Stereo) => rmsOf(audio.left) ** 2 + rmsOf(audio.right) ** 2;
    expect(10 * Math.log10(power({ left, right }) / power(centre))).toBeCloseTo(-6, 1);
  });

  it('un golpe que no existe es un error, y uno que se sale se corta', () => {
    expect(() => play(kit({}), [{ ...hit('kick', 0), midi: 99 }], 1)).toThrow(
      'Golpe desconocido: 99',
    );
    const { left } = play(kit({}), [hit('crash', 0.9)], 1);
    expect(peakOf(slice(left, 0.9, 1))).toBeGreaterThan(0.01);
  });
});

describe('las baterías escritas', () => {
  const groove = drummer({ a: { kick: 'x...x...' }, b: { kick: 'x.......', rim: '....X...' } }, 2);

  it('ponen cada compás en su sitio, con el punto en silencio y la fuerza que se le sume', () => {
    const notes = groove('ab.a', 3, 0.1);
    expect(notes.map(({ beat, midi }) => [beat, HIT_NAMES[midi]])).toEqual([
      [6, 'kick'],
      [7, 'kick'],
      [8, 'kick'],
      [9, 'rim'],
      [12, 'kick'],
      [13, 'kick'],
    ]);
    expect(notes[0]!.velocity).toBeCloseTo(groove('a', 0)[0]!.velocity + 0.1);
    expect(() => groove('ax', 0)).toThrow('No existe el compás de batería «x»');
  });

  it('un golpe suelto se escribe con su nombre', () => {
    expect(hitAt('crash', 12, 0.5)).toEqual({
      beat: 12,
      beats: 1,
      midi: HIT_NAMES.indexOf('crash'),
      velocity: 0.5,
    });
  });
});

describe('las subidas y las caídas', () => {
  const sweep = { time: 0, seconds: 2, midi: 60, velocity: 0.8 };

  it('una sube y se abre; la otra baja y se cierra', () => {
    const up = play(riser('up'), [sweep], 2.5).left;
    const down = play(riser('down'), [sweep], 2.5).left;
    expect(rmsOf(slice(up, 1.6, 1.9))).toBeGreaterThan(8 * rmsOf(slice(up, 0.3, 0.6)));
    expect(rmsOf(slice(down, 0.1, 0.4))).toBeGreaterThan(8 * rmsOf(slice(down, 1.4, 1.7)));
    expect(share(slice(up, 1.6, 1.9), 2500, 16_000)).toBeGreaterThan(0.8);
    expect(share(slice(up, 0.3, 0.6), 2500, 16_000)).toBeLessThan(0.1);
    // Se corta al acabar la nota, con un fundido corto.
    expect(peakOf(slice(up, 2, 2.5))).toBe(0);
    expect(Math.abs(up[2 * RATE - 1]!)).toBeLessThan(1e-3);
  });
});

describe('los ambientes', () => {
  const minute = { time: 0.5, seconds: 12, midi: 60, velocity: 0.7 };

  it.each([
    // [nombre, instrumento, banda en la que está casi toda su energía]
    ['los grillos', crickets(), 3500, 5600],
    ['la llama', embers(), 200, 6000],
    ['el río', stream(), 150, 6000],
  ] as const)(
    '%s: en su banda, siempre igual, con entrada y salida suaves',
    (_name, sound, from, to) => {
      const { left, right } = play(sound, [minute], 13);
      expect(share(slice(left, 1, 12), from, to)).toBeGreaterThan(0.85);
      expect([...play(sound, [minute], 13).left]).toEqual([...left]);
      // Más flojo que cualquier instrumento, aun antes de su canal.
      expect(gainToDb(rmsOf(slice(left, 3, 10)))).toBeLessThan(-20);
      expect(peakOf(slice(left, 0, 0.5))).toBe(0);
      expect(peakOf(slice(left, 0.5, 0.51))).toBeLessThan(0.002);
      expect(peakOf(slice(left, 12.49, 13))).toBeLessThan(0.002);
      // A los dos lados, y distinto en cada uno.
      expect(gainToDb(rmsOf(slice(right, 3, 10)))).toBeGreaterThan(-60);
      expect([...right]).not.toEqual([...left]);
    },
  );
});
