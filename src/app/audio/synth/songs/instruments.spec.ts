// Los instrumentos con altura de las canciones: afinados, a tiempo, sin chasquidos al acabar y con
// más brillo (no solo más volumen) al tocar fuerte. Se tocan de uno en uno, como los toca `render`.
import { describe, expect, it } from 'vitest';
import { frequencyToMidi, peaks, spectrum } from '../../core/analysis';
import { gainToDb, peakOf, rmsOf } from '../effects';
import { midiToFrequency } from '../music';
import { bars, CELESTA, GLOCKENSPIEL, KALIMBA, MARIMBA, MUSIC_BOX, VIBRAPHONE } from './bars';
import {
  electricPiano,
  SAW_CHORD,
  sub,
  synth,
  SYNTH_BASS,
  SYNTH_LEAD,
  SYNTH_PLUCK,
} from './electric';
import { CHOIR, ensemble, STRINGS, WARM_PAD } from './ensemble';
import { velocityGain, type Instrument, type PlayedNote } from './instrument';
import { ring, type Mode } from './modal';
import { piano, pianoModes } from './piano';
import { HARP, NYLON, PIZZICATO, plucked, stringModes, UPRIGHT } from './plucked';
import { createStereo, NoteBuffer, panGains, type Stereo } from './stereo';
import { cut, play as playAlone } from './test-harness';
import { FLUTE, OCARINA, wind } from './winds';

const RATE = 32_000;

const play = (
  instrument: Instrument,
  notes: readonly PlayedNote[],
  seconds: number,
  sampleRate = RATE,
) => playAlone(instrument, notes, seconds, sampleRate);

const note = (midi: number, velocity = 0.7, time = 0.5, seconds = 1): PlayedNote => ({
  time,
  seconds,
  midi,
  velocity,
});

const slice = ({ left }: Stereo, from: number, to: number) => cut(left, RATE, from, to);

/** Centro de gravedad del espectro, en Hz: cuánto brilla. */
function brightness(signal: Float32Array): number {
  const { magnitude, binHz } = spectrum(signal, RATE, 1 << 15);
  let sum = 0;
  let weighted = 0;
  magnitude.forEach((value, bin) => {
    sum += value * value;
    weighted += value * value * bin * binHz;
  });
  return weighted / sum;
}

/** [nombre, instrumento, nota de su registro, cents de tolerancia (el vibrato o el batido)]. */
const PITCHED: readonly (readonly [string, Instrument, number, number])[] = [
  ['piano', piano(), 57, 6],
  ['arpa', plucked(HARP), 60, 6],
  ['guitarra', plucked(NYLON), 55, 6],
  ['contrabajo', plucked(UPRIGHT), 38, 8],
  ['pizzicato', plucked(PIZZICATO), 57, 12],
  ['vibráfono', bars(VIBRAPHONE), 72, 4],
  ['marimba', bars(MARIMBA), 60, 6],
  ['kalimba', bars(KALIMBA), 72, 4],
  ['caja de música', bars(MUSIC_BOX), 84, 4],
  ['celesta', bars(CELESTA), 84, 4],
  ['glockenspiel', bars(GLOCKENSPIEL), 91, 4],
  ['cuerda', ensemble(STRINGS), 69, 12],
  ['coro', ensemble(CHOIR), 62, 14],
  ['colchón', ensemble(WARM_PAD), 57, 12],
  ['ocarina', wind(OCARINA), 76, 14],
  ['flauta', wind(FLUTE), 79, 12],
  ['piano eléctrico', electricPiano(), 60, 4],
  ['fondo', sub(), 36, 6],
  ['bajo', synth(SYNTH_BASS), 43, 10],
  ['púa', synth(SYNTH_PLUCK), 67, 12],
  ['solista', synth(SYNTH_LEAD), 74, 10],
  ['sierras', synth(SAW_CHORD), 62, 14],
];
/** El bajo y el solista llevan a propósito un seno una octava por debajo: su altura se mira sin él. */
const WITHOUT_SUB: Readonly<Record<string, Instrument>> = {
  bajo: synth({ ...SYNTH_BASS, sub: 0 }),
  solista: synth({ ...SYNTH_LEAD, sub: 0 }),
};

/** El pico más alto alrededor de una frecuencia (±6 %). */
function peakAround(spec: ReturnType<typeof spectrum>, hz: number): { hz: number; db: number } {
  const [first, ...rest] = peaks(spec, hz * 0.94, hz * 1.06, 0);
  if (!first) return { hz, db: -Infinity };
  const best = rest.reduce((a, b) => (b.magnitude > a.magnitude ? b : a), first);
  return { hz: best.hz, db: gainToDb(best.magnitude) };
}

describe.each(PITCHED)('%s', (name, instrument, midi, tolerance) => {
  const loud = play(instrument, [note(midi, 0.85)], 6);
  const soft = play(instrument, [note(midi, 0.4)], 6);

  it('está afinado y en su octava', () => {
    const hz = midiToFrequency(midi);
    const bare = WITHOUT_SUB[name];
    const audio = bare ? play(bare, [note(midi, 0.85)], 2) : loud;
    const spec = spectrum(slice(audio, 0.6, 1.5), RATE, 1 << 17);
    const found = peakAround(spec, hz);
    expect(Math.abs(frequencyToMidi(found.hz) - midi) * 100).toBeLessThan(tolerance);
    // La fundamental se oye: no más de 20 dB por debajo de lo más fuerte.
    expect(found.db - gainToDb(Math.max(...spec.magnitude))).toBeGreaterThan(-20);
    // Y es la fundamental, no el segundo armónico de una nota una octava más grave.
    expect(found.db - peakAround(spec, hz / 2).db).toBeGreaterThan(9);
  });

  it('se oye a tiempo, calla del todo, sin continua y sin acabar con un salto', () => {
    const peak = peakOf(loud.left);
    expect(peak).toBeGreaterThan(0.02);
    expect(peak).toBeLessThan(1);
    expect(spectrum(slice(loud, 0.6, 1.5), RATE, 1 << 15).magnitude[0]).toBeLessThan(0.02 * peak);
    // Antes de la nota, como mucho el arranque de una sección, que se adelanta un poco.
    expect(peakOf(slice(loud, 0, 0.35))).toBe(0);
    expect(rmsOf(slice(loud, 0.5, 0.7))).toBeGreaterThan(0.1 * peak);
    // Lo último que suena llega a cero por debajo de −60 dB, no de golpe.
    let end = loud.left.length - 1;
    while (end > 0 && loud.left[end] === 0) end--;
    expect(end).toBeLessThan(loud.left.length - 1);
    const last = loud.left.subarray(end - Math.round(0.002 * RATE), end + 1);
    expect(peakOf(last)).toBeLessThan(0.003 * peak);
    for (const channel of [loud.left, loud.right]) {
      expect(channel.every(Number.isFinite)).toBe(true);
    }
  });

  it('con más fuerza suena más alto y nunca más apagado', () => {
    const [a, b] = [slice(soft, 0.5, 1.5), slice(loud, 0.5, 1.5)];
    const step = gainToDb(rmsOf(b) / rmsOf(a));
    // La escala de fuerzas da 13,5 dB entre 0,4 y 0,85.
    expect(step).toBeGreaterThan(10);
    expect(step).toBeLessThan(18);
    expect(brightness(b)).toBeGreaterThan(0.98 * brightness(a));
  });
});

describe('lo que distingue a cada uno', () => {
  it('al tocar fuerte suben más los armónicos que la fundamental', () => {
    /** Lo que suena a partir de tantas veces la fundamental, respecto a ella, en dB. */
    const overtones = (signal: Float32Array, hz: number, times: number) => {
      const { magnitude, binHz } = spectrum(signal, RATE, 1 << 15);
      let above = 0;
      let below = 0;
      magnitude.forEach((value, bin) => {
        if (bin * binHz < 1.5 * hz) below += value * value;
        else if (bin * binHz > times * hz) above += value * value;
      });
      return 10 * Math.log10(above / below);
    };
    for (const [name, instrument, midi] of PITCHED) {
      // El fondo es un seno grave, siempre el mismo.
      if (name === 'fondo') continue;
      const [soft, loud] = [0.35, 0.95].map((velocity) =>
        slice(play(instrument, [note(midi, velocity)], 2), 0.5, 0.65),
      );
      // En unos cambian los primeros armónicos; en otros, los de más arriba.
      const gains = [1.5, 4, 8].map((times) => {
        const hz = midiToFrequency(midi);
        return overtones(loud!, hz, times) - overtones(soft!, hz, times);
      });
      expect(Math.max(...gains), name).toBeGreaterThan(1);
    }
  });

  it('las cuerdas del piano son algo rígidas y cada tecla tiene siempre el mismo timbre', () => {
    const modes = pianoModes(69, 0.6, 48_000);
    expect(pianoModes(69, 0.6, 48_000)).toEqual(modes);
    const partial = (n: number) => modes.filter((mode) => Math.round(mode.hz / 440) === n);
    // El octavo parcial, más agudo que ocho veces la fundamental: entre 10 y 60 cents.
    const high = partial(8).reduce((sum, mode) => sum + mode.hz, 0) / partial(8).length;
    const cents = (frequencyToMidi(high / 8) - 69) * 100;
    expect(cents).toBeGreaterThan(10);
    expect(cents).toBeLessThan(60);
    // Los agudos se apagan antes, y los graves suenan a la izquierda del teclado.
    expect(partial(8)[0]!.t60).toBeLessThan(partial(1)[0]!.t60);
    const balance = (midi: number) => {
      const all = pianoModes(midi, 0.6, 48_000);
      const power = (side: 'left' | 'right') => all.reduce((sum, mode) => sum + mode[side] ** 2, 0);
      return power('right') / power('left');
    };
    expect(balance(36)).toBeLessThan(0.7);
    expect(balance(96)).toBeGreaterThan(1.4);
  });

  it('una sección de cuerda, un coro o un colchón se reparten a los dos lados', () => {
    for (const spec of [STRINGS, CHOIR, WARM_PAD]) {
      const audio = play(ensemble(spec), [note(62, 0.7, 0.3, 4)], 5);
      const [left, right] = [audio.left, audio.right].map((side) => cut(side, RATE, 1, 4));
      expect(Math.abs(gainToDb(rmsOf(left!) / rmsOf(right!)))).toBeLessThan(2);
      let both = 0;
      left!.forEach((x, i) => (both += x * right![i]!));
      expect(both / (left!.length * rmsOf(left!) * rmsOf(right!))).toBeLessThan(0.95);
    }
  });

  it('los sintetizadores no inventan notas en los agudos (*aliasing*)', () => {
    // Sin corregir los saltos de la sierra, a 32 kHz los armónicos que no caben vuelven doblados.
    const { magnitude, binHz } = spectrum(
      slice(play(synth(SAW_CHORD), [note(98, 0.9, 0.2, 2)], 2.5), 0.6, 1.6),
      RATE,
      1 << 16,
    );
    const hz = midiToFrequency(98);
    let written = 0;
    let folded = 0;
    magnitude.forEach((value, bin) => {
      const harmonic = (bin * binHz) / hz;
      if (Math.abs(harmonic - Math.round(harmonic)) < 0.06) written += value * value;
      else folded += value * value;
    });
    expect(10 * Math.log10(folded / written)).toBeLessThan(-30);
  });

  it('una sección de pizzicato son tres músicos y una guitarra, uno', () => {
    const [first, second] = [0, 1].map((player) => stringModes(PIZZICATO, 60, 0.6, RATE, player));
    expect(first).not.toEqual(second);
    expect(PIZZICATO.players).toBe(3);
    expect(NYLON.players).toBeUndefined();
  });

  it('el viento liga las notas seguidas y respira entre frases', () => {
    const legato = play(wind(FLUTE), [note(72, 0.7, 0.2, 0.5), note(76, 0.7, 0.7, 0.5)], 2);
    const apart = play(wind(FLUTE), [note(72, 0.7, 0.2, 0.5), note(76, 0.7, 1.1, 0.5)], 2.4);
    const floor = (audio: Stereo, from: number, to: number) => {
      let lowest = Infinity;
      for (let t = from; t < to; t += 0.01) {
        lowest = Math.min(lowest, rmsOf(slice(audio, t, t + 0.02)));
      }
      return gainToDb(lowest / rmsOf(slice(audio, 0.4, 0.6)));
    };
    expect(floor(legato, 0.6, 0.8)).toBeGreaterThan(-9);
    expect(floor(apart, 0.7, 1.05)).toBeLessThan(-40);
  });

  it('el vibrato va siempre a su velocidad, también a los dos minutos de canción', () => {
    for (const [spec, hz] of [
      [FLUTE, 5.2],
      [OCARINA, 5],
    ] as const) {
      for (const time of [0.5, 37, 94, 121]) {
        const { left } = play(wind(spec), [note(76, 0.7, time, 3)], time + 3.5);
        // El vibrato mueve sobre todo el volumen: su velocidad es la de la envolvente.
        const envelope = Float32Array.from({ length: 200 }, (_, k) =>
          rmsOf(cut(left, RATE, time + 0.8 + k / 100, time + 0.82 + k / 100)),
        );
        const mean = envelope.reduce((sum, x) => sum + x, 0) / envelope.length;
        const spec100 = spectrum(
          envelope.map((x) => x - mean),
          100,
          1 << 12,
        );
        const [speed] = peaks(spec100, 2, 45, 0).sort((a, b) => b.magnitude - a.magnitude);
        expect(Math.abs(speed!.hz - hz), `en el segundo ${time}`).toBeLessThan(0.5);
      }
    }
  });

  it('el aire de los vientos pesa lo mismo a cualquier frecuencia de muestreo', () => {
    /** Energía entre 3 y 9 kHz, donde de una ocarina solo queda el soplo. */
    const air = (sampleRate: number) => {
      const { left } = play(wind(OCARINA), [note(76, 0.7, 0.1, 1)], 1.5, sampleRate);
      const { magnitude, binHz } = spectrum(cut(left, sampleRate, 0.3, 1), sampleRate, 1 << 17);
      const band = magnitude.slice(Math.round(3000 / binHz), Math.round(9000 / binHz));
      return 10 * Math.log10(band.reduce((sum, x) => sum + x * x, 0) * binHz);
    };
    for (const sampleRate of [24_000, 96_000]) {
      expect(Math.abs(air(sampleRate) - air(48_000)), `${sampleRate} Hz`).toBeLessThan(1);
    }
  });

  it('el final de una frase no chasquea aunque la nota corte en lo más alto', () => {
    for (const spec of [FLUTE, OCARINA]) {
      const audio = play(wind(spec), [note(81, 0.95, 0.2, 0.7)], 2);
      // Un chasquido es energía por encima de 8 kHz donde no la hay: comparo el corte con la nota.
      const high = (from: number, to: number) => {
        const { magnitude, binHz } = spectrum(slice(audio, from, to), RATE, 1 << 12);
        return Math.sqrt(
          magnitude.slice(Math.round(8000 / binHz)).reduce((sum, value) => sum + value * value, 0),
        );
      };
      const during = high(0.5, 0.55);
      for (let t = 0.88; t < 1.4; t += 0.02) {
        expect(high(t, t + 0.05)).toBeLessThan(1.6 * during);
      }
    }
  });

  it('el filtro de un sintetizador se abre desde fuera, y sin nada se queda como está', () => {
    const tone = (openness?: number) =>
      brightness(
        slice(
          play(
            synth(SYNTH_PLUCK, openness === undefined ? undefined : () => openness),
            [note(60)],
            2,
          ),
          0.5,
          1,
        ),
      );
    expect(tone(0.3)).toBeLessThan(0.8 * tone());
    expect(tone(2)).toBeGreaterThan(1.2 * tone());
    expect(tone(1)).toBe(tone());
  });

  it('a 8 kHz, una nota por encima de lo que cabe no estropea nada', () => {
    for (const [name, instrument] of PITCHED) {
      const { left, right } = play(instrument, [note(112, 0.8, 0.1, 0.4)], 1.5, 8000);
      expect(left.every(Number.isFinite) && right.every(Number.isFinite), name).toBe(true);
      expect(Math.max(peakOf(left), peakOf(right)), name).toBeLessThan(1.5);
    }
  });
});

describe('la síntesis modal', () => {
  const mode: Mode = { hz: 440, left: 0.5, right: 0.25, t60: 0.6, phaseLeft: 0.7, phaseRight: 2 };
  const buffer = new NoteBuffer();

  it('cada modo es un seno con su fase que cae 60 dB en su tiempo, y al apagarlo cae antes', () => {
    ring(buffer, [mode], { attack: 0, gate: 0.3, release: 0.1 }, RATE);
    const expected = (t: number) => {
      const level = t < 0.3 ? 1000 ** (-t / 0.6) : 1000 ** (-0.3 / 0.6 - (t - 0.3) / 0.1);
      return 0.5 * level * Math.sin(2 * Math.PI * 440 * t + 0.7);
    };
    for (const i of [1, 100, 5000, 9000]) {
      expect(buffer.left[i]).toBeCloseTo(expected(i / RATE), 9);
    }
    // Apagado: a mitad de la caída, dentro de un 2 % (el cambio cae en una muestra entera).
    const at = Math.round(0.33 * RATE);
    const around = Array.from({ length: 80 }, (_, k) => Math.abs(buffer.left[at + k]!));
    expect(Math.max(...around)).toBeCloseTo(0.5 * 1000 ** -0.5 * 1000 ** -0.3, 2);
  });

  it('calla solo, y lo que no se oye o no cabe no se calcula', () => {
    // De 0,5 a −96 dB con t60 = 0,6: 0,9 s.
    const length = ring(buffer, [mode], { attack: 0.001, gate: 5, release: 0.1 }, RATE);
    expect(length / RATE).toBeCloseTo((0.6 * Math.log(0.5 * 10 ** 4.8)) / Math.log(1000), 2);
    expect(Math.abs(buffer.left[length - 1]!)).toBeLessThan(1e-9);
    const strike = { attack: 0.001, gate: 1, release: 0.1 };
    expect(ring(buffer, [{ ...mode, hz: 15_500 }], strike, RATE)).toBe(0);
    expect(ring(buffer, [{ ...mode, left: 1e-6, right: 0 }], strike, RATE)).toBe(0);
    expect(ring(buffer, [], strike, RATE)).toBe(0);
  });
});

describe('los búferes', () => {
  it('el paneo reparte sin cambiar la potencia', () => {
    for (const pan of [-1, -0.4, 0, 0.7, 1]) {
      const [left, right] = panGains(pan);
      expect(left ** 2 + right ** 2).toBeCloseTo(2);
    }
    expect(panGains(0)[0]).toBeCloseTo(1);
    expect(panGains(-1)[1]).toBeCloseTo(0);
    expect(panGains(3)).toEqual(panGains(1));
  });

  it('una nota se vacía al reutilizarla y se corta en los bordes de la canción', () => {
    const buffer = new NoteBuffer();
    buffer.reset(4).left.set([1, 2, 3, 4]);
    const bus = createStereo(3);
    buffer.mixInto(bus, -2, 1, 1);
    expect([...bus.left]).toEqual([3, 4, 0]);
    buffer.mixInto(bus, 2, 0.5, 1);
    expect([...bus.left]).toEqual([3, 4, 0.5]);
    buffer.mixInto(bus, 9, 1, 1);
    expect([...bus.right]).toEqual([0, 0, 0]);
    expect([...buffer.reset(3).left.subarray(0, 3)]).toEqual([0, 0, 0]);
  });

  it('la escala de fuerzas va de −30 a 0 dB', () => {
    expect([1, 0.5, 0].map((velocity) => gainToDb(velocityGain(velocity)))).toEqual([
      expect.closeTo(0),
      expect.closeTo(-15),
      expect.closeTo(-30),
    ]);
  });
});
