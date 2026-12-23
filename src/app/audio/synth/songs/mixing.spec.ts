// La mezcla y el acabado: la sala que dura lo que se le pide, el eco de lado a lado, los filtros, el
// compresor, la sonoridad según la norma (con las señales de prueba de la UER) y el limitador.
import { describe, expect, it } from 'vitest';
import { spectrum } from '../../core/analysis';
import { dbToGain, gainToDb, peakOf, rmsOf } from '../effects';
import { createRandom, noise } from '../random';
import {
  applyBiquad,
  biquad,
  compressor,
  equalizer,
  integratedLoudness,
  limit,
  powerToLufs,
  truePeak,
  warm,
  weightedBlocks,
  type Band,
} from './mastering';
import { chorus, echo, room, tremolo, type RoomOptions } from './space';
import { createStereo, gather, type Effect, type Stereo } from './stereo';
import { chop, cut } from './test-harness';

const RATE = 48_000;

/** Un seno en los dos canales, con un nivel (pico, en dBFS) por tramo. */
function tone(hz: number, parts: readonly (readonly [seconds: number, db: number])[], rate = RATE) {
  const frames = parts.reduce((sum, [seconds]) => sum + Math.round(seconds * rate), 0);
  const out = createStereo(frames);
  let i = 0;
  for (const [seconds, db] of parts) {
    const end = i + Math.round(seconds * rate);
    for (; i < end; i++) out.left[i] = dbToGain(db) * Math.sin((2 * Math.PI * hz * i) / rate);
  }
  out.right.set(out.left);
  return out;
}

const slice = (signal: Float32Array, from: number, to: number, rate = RATE) =>
  cut(signal, rate, from, to);

function impulse(seconds: number, rate = RATE): Stereo {
  const out = createStereo(Math.round(seconds * rate));
  out.left[0] = 1;
  out.right[0] = 1;
  return out;
}

const HALL: RoomOptions = {
  size: 1.2,
  seconds: 2.4,
  secondsHigh: 1,
  predelay: 0.02,
  lowCut: 180,
  early: 0.7,
};

describe('la sala', () => {
  /** Segundos hasta −60 dB de una banda, por la energía que queda (Schroeder), de −5 a −30 dB. */
  function decay(signal: Float32Array, rate: number, hz: number): number {
    const band = Float32Array.from(signal);
    applyBiquad(band, biquad(['highpass', hz / 1.4], rate));
    applyBiquad(band, biquad(['lowpass', hz * 1.4], rate));
    let left = 0;
    const remaining = new Float64Array(band.length);
    for (let i = band.length - 1; i >= 0; i--) remaining[i] = left += band[i]! ** 2;
    const when = (db: number) => remaining.findIndex((e) => 10 * Math.log10(e / left) <= db) / rate;
    return (60 / 25) * (when(-30) - when(-5));
  }

  it.each([24_000, 48_000])('dura lo que se le pide, y menos en los agudos (%i Hz)', (rate) => {
    const wet = createStereo(4 * rate);
    room(rate, HALL, 1)(impulse(4, rate), wet);
    for (const channel of [wet.left, wet.right]) {
      expect(decay(channel, rate, 700)).toBeGreaterThan(2.4 * 0.85);
      expect(decay(channel, rate, 700)).toBeLessThan(2.4 * 1.15);
      expect(decay(channel, rate, 7000)).toBeLessThan(0.75 * 2.4);
      // La primera reflexión llega a los 9 ms, no antes.
      expect(peakOf(slice(channel, 0, 0.0085, rate))).toBeLessThan(1e-3);
      expect(peakOf(slice(channel, 0.009, 0.02, rate))).toBeGreaterThan(1e-3);
      expect(channel.every(Number.isFinite)).toBe(true);
    }
    // Los dos lados, distintos: por eso se abre.
    expect(correlation(slice(wet.left, 0.2, 2, rate), slice(wet.right, 0.2, 2, rate))).toBeLessThan(
      0.4,
    );
  });

  it('suena casi igual a cualquier frecuencia de muestreo y no deja pasar los graves', () => {
    const level = (rate: number, hz: number) => {
      const wet = createStereo(3 * rate);
      room(rate, HALL, 1)(tone(hz, [[3, 0]], rate), wet);
      return gainToDb(rmsOf(slice(wet.left, 1, 3, rate)));
    };
    expect(Math.abs(level(44_100, 600) - level(48_000, 600))).toBeLessThan(4);
    expect(level(48_000, 45)).toBeLessThan(level(48_000, 600) - 12);
  });

  it('la del navegador, que trabaja a la mitad de la frecuencia, es la misma que la de los tests', () => {
    /** Nivel por octavas de la sala de un golpe de ruido, idéntico a las dos frecuencias. */
    const bands = (rate: number) => {
      const send = createStereo(2 * rate);
      const random = createRandom(11);
      // El golpe: 200 senos entre 100 Hz y 9 kHz que se apagan en una décima.
      for (let k = 0; k < 200; k++) {
        const hz = 100 * 90 ** ((k + random()) / 200);
        const phase = 2 * Math.PI * random();
        for (let i = 0; i < 0.5 * rate; i++) {
          const t = i / rate;
          send.left[i]! += 0.02 * Math.exp(-t / 0.1) * Math.sin(2 * Math.PI * hz * t + phase);
        }
      }
      send.right.set(send.left);
      const wet = createStereo(2 * rate);
      room(rate, HALL, 1)(send, wet);
      const { magnitude, binHz } = spectrum(
        slice(wet.left, 0, 2, rate),
        rate,
        (1 << 16) * (rate / 24_000),
      );
      return [125, 250, 500, 1000, 2000, 4000, 8000].map((hz) => {
        const band = magnitude.slice(
          Math.round(hz / 1.41 / binHz),
          Math.round((hz * 1.41) / binHz),
        );
        return 10 * Math.log10(band.reduce((sum, x) => sum + x * x, 0));
      });
    };
    const [tests, browser] = [bands(24_000), bands(48_000)];
    browser!.forEach((db, index) => {
      // Al bajar y subir la frecuencia se pierde algo de lo más agudo, que en una sala no se echa en falta.
      expect(db - tests![index]!, `octava ${index + 1}`).toBeGreaterThan(index < 5 ? -1 : -4.5);
      expect(db - tests![index]!, `octava ${index + 1}`).toBeLessThan(1);
    });
  });

  it('lo que no cabe en la sala no vuelve como otra nota', () => {
    const level = (hz: number, at: number) => {
      const wet = createStereo(2 * RATE);
      room(RATE, HALL, 1)(tone(hz, [[2, 0]]), wet);
      const { magnitude, binHz } = spectrum(slice(wet.left, 0.5, 2), RATE, 1 << 17);
      const around = magnitude.slice(Math.round((at - 40) / binHz), Math.round((at + 40) / binHz));
      return gainToDb(Math.max(...around));
    };
    // 18 kHz, al quedarse con una de cada dos muestras, caería en 6 kHz.
    expect(level(18_000, 6000)).toBeLessThan(level(6000, 6000) - 12);
    // Y al volver a subir, 6 kHz se reflejaría en 18.
    expect(level(6000, 18_000)).toBeLessThan(level(6000, 6000) - 12);
  });

  it('con una sala larguísima no se dispara', () => {
    const wet = createStereo(12 * 24_000);
    const send = createStereo(12 * 24_000);
    const random = createRandom(3);
    for (let i = 0; i < 24_000; i++) send.left[i] = send.right[i] = 0.3 * noise(random);
    room(24_000, { ...HALL, seconds: 9, secondsHigh: 5 }, 1)(send, wet);
    const [early, late] = [slice(wet.left, 1, 2, 24_000), slice(wet.left, 11, 12, 24_000)];
    expect(rmsOf(late)).toBeLessThan(rmsOf(early));
    expect(rmsOf(late)).toBeGreaterThan(0);
  });
});

describe('el eco y el movimiento', () => {
  it('repite a la izquierda, a la derecha y cada vez más flojo, y alimenta la sala', () => {
    const out = createStereo(2 * RATE);
    const hall = createStereo(2 * RATE);
    const options = { seconds: 0.25, feedback: 0.5, lowCut: 100, highCut: 6000 };
    echo(RATE, options, 1, 0.5)(impulse(2), out, hall);
    const level = (channel: Float32Array, n: number) =>
      peakOf(slice(channel, 0.25 * n - 0.01, 0.25 * n + 0.05));
    expect(level(out.left, 1)).toBeGreaterThan(3 * level(out.right, 1));
    expect(level(out.right, 2)).toBeGreaterThan(3 * level(out.left, 2));
    expect(level(out.left, 3)).toBeLessThan(0.6 * level(out.left, 1));
    expect(peakOf(slice(out.left, 0, 0.24))).toBe(0);
    expect(level(hall.left, 1)).toBeCloseTo(0.5 * level(out.left, 1), 6);
  });

  it('el trémolo mueve el volumen lo justo y a su velocidad', () => {
    const bus = createStereo(RATE);
    bus.left.fill(1);
    bus.right.fill(1);
    tremolo(RATE, 5, 0.4)(bus);
    expect(Math.min(...bus.left.filter((_, i) => i % 16 === 0))).toBeCloseTo(0.6, 2);
    expect(peakOf(bus.left)).toBeCloseTo(1, 3);
    // Cinco vueltas por segundo: la muestra de una vuelta después vale lo mismo.
    expect(bus.left[RATE / 5 + 700]).toBeCloseTo(bus.left[700]!, 6);
    expect(bus.left).not.toEqual(bus.right);
  });

  it('el coro abre un sonido mono sin tocarlo con la mezcla a cero', () => {
    const bus = tone(440, [[1, -12]]);
    const before = Float32Array.from(bus.left);
    chorus(RATE, 0)(bus);
    expect(bus.left).toEqual(before);
    chorus(RATE, 0.5)(bus);
    expect(correlation(bus.left, bus.right)).toBeLessThan(0.98);
    expect(peakOf(bus.left)).toBeLessThanOrEqual(1.51 * peakOf(before));
  });
});

describe('los filtros y la dinámica', () => {
  /** Ganancia de una banda del ecualizador a una frecuencia, en dB. */
  function response(band: Band, hz: number): number {
    const bus = impulse(0.7);
    equalizer(RATE, [band])(bus);
    const re = [...bus.left].reduce(
      (s, x, i) => s + x * Math.cos((2 * Math.PI * hz * i) / RATE),
      0,
    );
    const im = [...bus.left].reduce(
      (s, x, i) => s + x * Math.sin((2 * Math.PI * hz * i) / RATE),
      0,
    );
    return gainToDb(Math.hypot(re, im));
  }

  it.each([
    [
      ['lowpass', 1000],
      [100, 1000, 8000],
      [0, -3, -36],
    ],
    [
      ['highpass', 200],
      [25, 200, 4000],
      [-36, -3, 0],
    ],
    [
      ['peak', 1500, 6, 1],
      [60, 1500, 20_000],
      [0, 6, 0],
    ],
    [
      ['lowshelf', 200, -4],
      [25, 200, 8000],
      [-4, -2, 0],
    ],
    [
      ['highshelf', 3000, 3],
      [100, 3000, 20_000],
      [0, 1.5, 3],
    ],
  ] as const)('%s da lo que dice', (band, frequencies, expected) => {
    frequencies.forEach((hz, index) => {
      const tolerance = expected[index]! < -30 ? 2 : 0.2;
      expect(Math.abs(response(band, hz) - expected[index]!), `${hz} Hz`).toBeLessThan(tolerance);
    });
  });

  it('el compresor baja lo que pasa del umbral según su proporción, y nada más', () => {
    const options = { threshold: -20, ratio: 2, attack: 0.005, release: 0.05, knee: 6 };
    const level = (db: number) => {
      const bus = tone(1000, [[1, db]]);
      compressor(RATE, options)(bus);
      return gainToDb(rmsOf(slice(bus.left, 0.5, 1))) + 3.01;
    };
    // El detector mira el pico de los dos canales juntos: un seno de −7 dBFS está 13 dB por encima.
    expect(level(-7)).toBeGreaterThan(-14);
    expect(level(-7)).toBeLessThan(-11);
    expect(level(-40)).toBeCloseTo(-40, 1);
    // En la rodilla, algo intermedio.
    expect(level(-17)).toBeLessThan(-17.05);
    expect(level(-17)).toBeGreaterThan(-18.5);
  });

  it('el compresor puede no hacer caso de los graves, para que el bombo no agache lo demás', () => {
    const options = { threshold: -20, ratio: 4, attack: 0.005, release: 0.05, knee: 6 };
    const change = (hz: number, lowCut?: number) => {
      const bus = tone(hz, [[1, -6]]);
      compressor(RATE, lowCut ? { ...options, lowCut } : options)(bus);
      return gainToDb(rmsOf(slice(bus.left, 0.5, 1))) + 3.01 + 6;
    };
    expect(change(45)).toBeLessThan(-9);
    expect(change(45, 180)).toBeGreaterThan(-2);
    expect(change(1500, 180)).toBeCloseTo(change(1500), 0);
  });

  it('la saturación redondea los picos y no cambia lo flojo', () => {
    const loud = tone(200, [[0.2, 6]]);
    warm(loud, 1);
    expect(peakOf(loud.left)).toBeLessThan(1);
    const soft = tone(200, [[0.2, -50]]);
    const before = Float32Array.from(soft.left);
    warm(soft, 1);
    expect(peakOf(soft.left.map((x, i) => x - before[i]!))).toBeLessThan(1e-6);
  });
});

describe('la sonoridad', () => {
  const lufs = (bus: Stereo, rate = RATE) => integratedLoudness(weightedBlocks(bus, rate));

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
    expect(Math.abs(lufs(tone(1000, parts)) - expected)).toBeLessThan(0.1);
    expect(Math.abs(lufs(tone(1000, parts, 24_000), 24_000) - expected)).toBeLessThan(0.1);
  });

  it('un solo canal cuenta la mitad, y el silencio no rompe nada', () => {
    const bus = tone(1000, [[10, -23]]);
    bus.right.fill(0);
    expect(lufs(bus)).toBeCloseTo(-26, 1);
    expect(lufs(createStereo(RATE))).toBeLessThan(-100);
    expect(powerToLufs(1)).toBeCloseTo(-0.69, 2);
  });
});

describe('el pico', () => {
  /** Lo pasa de una vez por el limitador. */
  const limited = (bus: Stereo, ceiling: number) =>
    gather(limit([bus], RATE, ceiling), bus.left.length);

  it('ve lo que pasa entre las muestras', () => {
    // Un seno a un cuarto de la frecuencia de muestreo, cogido siempre a 45°: las muestras llegan a
    // 0,707 y la onda, a 1.
    const bus = createStereo(4800);
    for (let i = 0; i < 4800; i++) {
      bus.left[i] = Math.sin((Math.PI / 2) * i + Math.PI / 4);
    }
    expect(gainToDb(peakOf(bus.left))).toBeCloseTo(-3.01, 1);
    expect(Math.abs(gainToDb(truePeak(bus)))).toBeLessThan(0.35);
  });

  it('el limitador no deja pasar nada del techo y no toca lo que no llega', () => {
    const ceiling = dbToGain(-1.2);
    const random = createRandom(9);
    const bus = createStereo(2 * RATE);
    for (let i = 0; i < bus.left.length; i++) {
      // Ruido con ráfagas de hasta +6 dBFS cada cuarto de segundo.
      const burst = i % 12_000 < 600 ? 2 : 0.2;
      bus.left[i] = burst * noise(random);
      bus.right[i] = burst * noise(random);
    }
    const out = limited(bus, ceiling);
    expect(peakOf(out.left)).toBeLessThanOrEqual(ceiling + 1e-6);
    expect(gainToDb(truePeak(out))).toBeLessThan(-1.2 + 0.1);
    expect(gainToDb(truePeak(out))).toBeGreaterThan(-2);
    const quiet = tone(300, [[0.5, -6]]);
    expect(limited(quiet, ceiling)).toEqual(quiet);
  });

  it('baja antes del pico, sin escalón, y vuelve despacio', () => {
    const bus = tone(100, [[1, -20]]);
    bus.left[24_000] = 1.5;
    const out = limited(bus, 0.5);
    const gain = (i: number) => out.left[i]! / bus.left[i]!;
    const at = [100, 23_700, 23_900, 23_990, 24_130, 27_000, 45_000].map(gain);
    expect(at[0]).toBe(1);
    expect(at[1]).toBeGreaterThan(0.75);
    expect(at[2]).toBeLessThan(at[1]!);
    expect(at[3]).toBeLessThan(0.45);
    expect(Math.abs(out.left[24_000]!)).toBeLessThanOrEqual(0.5 + 1e-6);
    expect(at[4]).toBeLessThan(0.45);
    expect(at[5]).toBeGreaterThan(at[4]!);
    expect(at[6]).toBeGreaterThan(0.98);
  });
});

describe('de trozo en trozo', () => {
  /** Un segundo de ruido con golpes y silencios, distinto en cada lado. */
  function hits(rate: number): Stereo {
    const random = createRandom(21);
    const out = createStereo(rate + 37);
    for (let i = 0; i < out.left.length; i++) {
      const level =
        1.6 * Math.exp((-8 * (i % (rate / 4))) / rate) * (i % rate < 0.8 * rate ? 1 : 0);
      out.left[i] = level * noise(random);
      out.right[i] = level * noise(random);
    }
    return out;
  }

  const squeeze = { threshold: -20, ratio: 3, attack: 0.01, release: 0.1, knee: 6 };
  const effects: readonly (readonly [string, (rate: number) => Effect])[] = [
    [
      'el ecualizador',
      (rate) =>
        equalizer(rate, [
          ['highpass', 80],
          ['peak', 900, 4],
        ]),
    ],
    ['el compresor', (rate) => compressor(rate, squeeze)],
    ['el compresor sin graves', (rate) => compressor(rate, { ...squeeze, lowCut: 150 })],
    ['el trémolo', (rate) => tremolo(rate, 5.3, 0.4)],
    ['el coro', (rate) => chorus(rate, 0.5)],
    [
      'la sala',
      (rate) => {
        const pour = room(rate, HALL, 0.5);
        return (chunk) => pour(...split(chunk));
      },
    ],
    [
      'el eco',
      (rate) => {
        const pour = echo(
          rate,
          { seconds: 0.11, feedback: 0.6, lowCut: 200, highCut: 4000 },
          1,
          0.5,
        );
        return (chunk) => pour(...split(chunk), createStereo(chunk.left.length));
      },
    ],
  ];

  /** El trozo hace de envío y de mezcla a la vez: se manda una copia. */
  const split = (chunk: Stereo): [Stereo, Stereo] => [
    { left: chunk.left.slice(), right: chunk.right.slice() },
    chunk,
  ];

  it.each(effects)('%s da los mismos bytes que de una vez', (_name, open) => {
    // La sala, a 48 y a 96 kHz, trabaja con una de cada dos muestras y con una de cada cuatro.
    for (const rate of [24_000, 48_000, 96_000]) {
      const whole = hits(rate);
      open(rate)(whole);
      for (const size of [256, 4096]) {
        const effect = open(rate);
        const chunks = [...chop(hits(rate), size)];
        chunks.forEach(effect);
        expect(gather(chunks, whole.left.length), `${rate} Hz, de ${size} en ${size}`).toEqual(
          whole,
        );
      }
    }
  });

  it('el limitador también, aunque sus trozos salgan con retraso', () => {
    const input = hits(RATE);
    const frames = input.left.length;
    // Un pico justo antes de cada corte, y otro en la última muestra.
    for (const i of [255, 4095, 8191, frames - 1]) input.left[i] = 1.9;
    const whole = gather(limit([input], RATE, 0.5), frames);
    expect(peakOf(whole.left)).toBeLessThanOrEqual(0.5 + 1e-6);
    for (const size of [7, 256, 4096, 5000]) {
      const out = gather(limit(chop(input, size), RATE, 0.5), frames);
      expect(out, `de ${size} en ${size}`).toEqual(whole);
    }
    expect(gather(limit([], RATE, 0.5), 0).left).toHaveLength(0);
  });
});

function correlation(a: Float32Array, b: Float32Array): number {
  let both = 0;
  a.forEach((x, i) => (both += x * b[i]!));
  return both / (a.length * rmsOf(a) * rmsOf(b));
}

describe('las herramientas de estos tests', () => {
  it('un seno a 1 kHz da un pico en 1 kHz', () => {
    const { magnitude, binHz } = spectrum(tone(1000, [[1, 0]]).left, RATE, 1 << 15);
    expect(magnitude.indexOf(Math.max(...magnitude)) * binHz).toBeCloseTo(1000, -1);
  });
});
