// La sonoridad según la norma, con las señales de prueba de la UER, y que por trozos sale lo mismo.
import { describe, expect, it } from 'vitest';
import { integratedLoudness, LoudnessMeter, powerToLufs, weightedBlocks } from './loudness';
import { seededRandom } from './test-harness';

const RATE = 48_000;

/** Un seno de 1 kHz por partes: segundos y nivel de cada una, en dBFS. */
function tone(parts: readonly (readonly [seconds: number, db: number])[], rate = RATE) {
  const seconds = parts.reduce((sum, [length]) => sum + length, 0);
  const signal = new Float32Array(Math.round(seconds * rate));
  let i = 0;
  for (const [length, db] of parts) {
    const amplitude = 10 ** (db / 20);
    for (const end = i + Math.round(length * rate); i < end; i++) {
      signal[i] = amplitude * Math.sin((2 * Math.PI * 1000 * i) / rate);
    }
  }
  return signal;
}

const lufs = (left: Float32Array, right = left, rate = RATE) =>
  integratedLoudness(weightedBlocks(left, right, rate));

describe('la sonoridad', () => {
  // EBU Tech 3341, señales 1 a 4: un seno de 1 kHz en estéreo, con tolerancia de 0,1 LU.
  it.each([
    ['−23 dBFS', [[20, -23]], -23],
    ['−33 dBFS', [[20, -33]], -33],
    [
      'la puerta relativa',
      [
        [10, -36],
        [60, -23],
        [10, -36],
      ],
      -23,
    ],
    [
      'la puerta absoluta',
      [
        [10, -72],
        [10, -36],
        [60, -23],
        [10, -36],
        [10, -72],
      ],
      -23,
    ],
  ] as const)('mide como pide la norma: %s', (_name, parts, expected) => {
    // A 48 y a 24 kHz: los filtros se calculan para cada frecuencia de muestreo.
    expect(Math.abs(lufs(tone(parts)) - expected)).toBeLessThan(0.1);
    const slow = tone(parts, 24_000);
    expect(Math.abs(lufs(slow, slow, 24_000) - expected)).toBeLessThan(0.1);
  });

  it('un solo canal cuenta la mitad, y el silencio no rompe nada', () => {
    const signal = tone([[10, -23]]);
    const silence = new Float32Array(signal.length);
    expect(lufs(signal, silence)).toBeCloseTo(-26, 1);
    expect(lufs(silence)).toBeLessThan(-100);
    expect(lufs(new Float32Array(10))).toBeLessThan(-100);
    expect(powerToLufs(1)).toBeCloseTo(-0.69, 2);
  });

  it('por trozos, y desde cualquier sitio, mide exactamente lo mismo que de una vez', () => {
    const random = seededRandom(5);
    const left = Float32Array.from({ length: 3 * RATE + 77 }, () => random() - 0.5);
    const right = Float32Array.from({ length: left.length }, () => 0.3 * (random() - 0.5));
    const whole = weightedBlocks(left, right, RATE);
    expect(whole).toHaveLength(30);
    for (const size of [1000, 4096, 4800, 70_001]) {
      const meter = new LoudnessMeter(RATE);
      for (let at = 0; at < left.length; at += size) {
        meter.push(left, right, at, Math.min(left.length, at + size));
      }
      expect(meter.blocks).toEqual(whole);
      expect(meter.lufs).toBe(lufs(left, right));
    }
  });
});
