// La mesa: cada pista por su canal, la sala, lo que se agacha con el bombo y el acabado. Se prueba
// con una canción mínima, de un tono por pista, para saber qué tiene que salir.
import { describe, expect, it } from 'vitest';
import { gainToDb, peakOf, rmsOf } from '../effects';
import type { Channel } from './desk';
import type { Instrument } from './instrument';
import { equalizer } from './mastering';
import { measureSong } from './measure';
import {
  CEILING_DB,
  renderSong,
  renderStem,
  songSeconds,
  streamSong,
  type Song,
  type Track,
} from './render';
import { read } from './score';
import { gather, type Stereo } from './stereo';
import { fingerprint, renderProblems } from './test-harness';

const RATE = 16_000;

/** Un seno de amplitud 0,5 mientras dura cada nota. */
const tone = (hz: number): Instrument =>
  function* ({ sampleRate, bus }, notes) {
    for (const { time, seconds } of notes) {
      yield time;
      const start = Math.round(time * sampleRate);
      const end = Math.min(bus.frames, start + Math.round(seconds * sampleRate));
      const origin = bus.reserve(start, end);
      for (let i = start; i < end; i++) {
        const x = 0.5 * Math.sin((2 * Math.PI * hz * i) / sampleRate);
        bus.left[i - origin] = bus.left[i - origin]! + x;
        bus.right[i - origin] = bus.right[i - origin]! + x;
      }
    }
  };

const track = (channel: Partial<Channel> = {}, text = 'A4:8 .:8', hz = 440): Track => ({
  name: `tono de ${hz} Hz`,
  instrument: tone(hz),
  notes: read(text, { unit: 1, bar: 4 }),
  style: { loose: 0, uneven: 0 },
  channel: { db: 0, ...channel },
});

const song = (tracks: readonly Track[], more: Partial<Song> = {}): Song => ({
  id: 'prueba',
  title: 'PRUEBA',
  bpm: 120,
  beatsPerBar: 4,
  key: 'La menor',
  bars: 4,
  sections: [
    { name: 'con nota', bar: 0 },
    { name: 'sin nota', bar: 2 },
  ],
  lead: 0.5,
  tail: 1,
  room: {
    size: 1,
    seconds: 1.5,
    secondsHigh: 0.8,
    predelay: 0.02,
    lowCut: 100,
    early: 0.5,
    db: 0,
  },
  master: { lufs: -20, mixLufs: -20 },
  tracks,
  ...more,
});

/** Una pista sola con su canal; la nota suena de 0,5 a 4,5 s. */
const stem = (channel: Partial<Channel>, more: Partial<Song> = {}, text?: string) =>
  renderStem(song([track(channel, text)], more), 0, RATE);

const level = (signal: Float32Array, from: number, to: number) =>
  gainToDb(rmsOf(signal.subarray(Math.round(from * RATE), Math.round(to * RATE))) + 1e-12);

const PLAIN = -9.03; // Un seno de amplitud 0,5, en dB eficaces.

describe('la canción entera', () => {
  it('dura el silencio, los compases, lo que se estira el final y la cola', () => {
    const plain = song([track()]);
    expect(songSeconds(plain)).toBeCloseTo(9.5);
    expect(songSeconds({ ...plain, ending: [3, 2] })).toBeCloseTo(11.5);
    // El rubato no la alarga: vuelve a la rejilla al acabar la frase.
    expect(songSeconds({ ...plain, rubato: [2, 0.02] })).toBeCloseTo(9.5);
    expect(renderSong(plain, RATE).left).toHaveLength(9.5 * RATE);
  });

  it('pide una frecuencia de muestreo de verdad', () => {
    for (const rate of [0, 7999, 200_000, NaN, Infinity]) {
      expect(() => renderSong(song([]), rate)).toThrow('Frecuencia de muestreo no válida');
      expect(() => renderStem(song([track()]), 0, rate)).toThrow(RangeError);
      expect(() => streamSong(song([]), rate).next()).toThrow(RangeError);
    }
  });

  it('es determinista, y dos pistas iguales no se tocan igual', () => {
    const loose = { ...track(), style: { loose: 0.02 } };
    const twice = song([loose, loose]);
    expect(renderSong(twice, RATE)).toEqual(renderSong(twice, RATE));
    expect(renderStem(twice, 0, RATE)).not.toEqual(renderStem(twice, 1, RATE));
  });

  it('la mezcla es la suma de sus pistas, con el acabado encima', () => {
    const tracks = [
      track({ room: -6, pan: -0.4 }),
      track(
        { room: -3, pan: 0.5, echo: { db: -9, beats: 0.75, feedback: 0.4 } },
        '.:4 E5:6 .',
        660,
      ),
    ];
    const whole = song(tracks);
    const mix = renderSong(whole, RATE);
    const [a, b] = [0, 1].map((index) => renderStem(whole, index, RATE));
    const sum = {
      left: a!.left.map((x, i) => x + b!.left[i]!),
      right: a!.right.map((x, i) => x + b!.right[i]!),
    };
    equalizer(RATE, [['highpass', 28]])(sum);
    // Hasta el fundido del final, igual salvo el volumen.
    const [x, y] = [mix.left, sum.left].map((signal) => signal.subarray(RATE, 7 * RATE));
    let both = 0;
    x!.forEach((value, i) => (both += value * y![i]!));
    expect(both / (x!.length * rmsOf(x!) * rmsOf(y!))).toBeGreaterThan(0.99999);
  });
});

describe('el canal', () => {
  it('pone la pista a su volumen y en su sitio, y seca si no va a la sala', () => {
    const { left, right } = stem({ db: -6 });
    expect(level(left, 1, 4)).toBeCloseTo(PLAIN - 6, 1);
    expect(right).toEqual(left);
    expect(level(left, 4.6, 9)).toBeLessThan(-200);
    const side = stem({ pan: -1 });
    expect(level(side.left, 1, 4)).toBeCloseTo(PLAIN + 3, 1);
    expect(level(side.right, 1, 4)).toBeLessThan(-200);
    // Con sala, sigue sonando después de la nota y se apaga.
    const wet = stem({ room: -6 }).left;
    expect(level(wet, 4.6, 5)).toBeGreaterThan(-45);
    expect(level(wet, 8.5, 9)).toBeLessThan(level(wet, 4.6, 5) - 40);
  });

  it('el volumen sigue su curva, en pulsos', () => {
    const { left } = stem({
      fader: [
        [2, 0],
        [6, -20],
      ],
    });
    expect(level(left, 0.6, 1.4)).toBeCloseTo(PLAIN, 1);
    // En el pulso 4 (2,5 s), a mitad de camino.
    expect(level(left, 2.45, 2.55)).toBeCloseTo(PLAIN - 10, 0);
    expect(level(left, 3.6, 4.4)).toBeCloseTo(PLAIN - 20, 1);
  });

  it('si el final se estira, la curva va con él y no se adelanta', () => {
    // De los pulsos 0 a 16 se suman 16 s: el pulso 4 cae en el segundo 3,5 y no en el 2,5.
    const fader = [
      [4, 0],
      [4.1, -20],
    ] as const;
    const { left } = stem({ fader }, { ending: [0, 16] });
    expect(level(left, 2.6, 3.4)).toBeCloseTo(PLAIN, 1);
    expect(level(left, 3.7, 4.4)).toBeCloseTo(PLAIN - 20, 1);
  });

  it('se agacha con cada golpe y vuelve, solo si la canción lleva golpes', () => {
    const pump = { beats: [4], seconds: 0.4 };
    const { left } = stem({ duck: 12 }, { pump });
    expect(level(left, 1, 2.4)).toBeCloseTo(PLAIN, 1);
    expect(level(left, 2.5, 2.52)).toBeCloseTo(PLAIN - 12, 0);
    expect(level(left, 2.7, 2.72)).toBeGreaterThan(PLAIN - 8);
    expect(level(left, 2.95, 4)).toBeCloseTo(PLAIN, 1);
    expect(stem({ duck: 12 })).toEqual(stem({}));
    // Un golpe justo al final de la canción no se sale del búfer.
    expect(stem({ duck: 12 }, { pump: { beats: [17.9], seconds: 5 } }).left).toHaveLength(
      9.5 * RATE,
    );
  });

  it('el eco repite la pista al ritmo de la canción, y también suena en la sala', () => {
    const echo = { db: -6, beats: 1, feedback: 0.5 };
    const note = '.:4 A4:0.25 .:3.75 .:8';
    const { left, right } = stem({ echo }, {}, note);
    // La nota, en el pulso 4 (2,5 s); el eco, medio segundo después, a la izquierda; luego, enfrente.
    expect(level(left, 3, 3.1)).toBeGreaterThan(level(right, 3, 3.1) + 6);
    expect(level(right, 3.5, 3.6)).toBeGreaterThan(level(left, 3.5, 3.6) + 6);
    expect(level(left, 2.8, 2.95)).toBeLessThan(-60);
    expect(level(left, 3.3, 3.45)).toBeGreaterThan(-60);
    const dark = stem({ echo: { ...echo, highCut: 300 } }, {}, note);
    expect(level(dark.left, 3, 3.1)).toBeLessThan(level(left, 3, 3.1) - 3);
  });

  it('los demás efectos cambian el sonido y ninguno lo dispara', () => {
    const plain = stem({}).left;
    const effects: readonly Partial<Channel>[] = [
      { eq: [['lowpass', 440]] },
      { compressor: { threshold: -15, ratio: 3, attack: 0.01, release: 0.1, knee: 6 } },
      { drive: 1.5 },
      { tremolo: [5, 0.5] },
      { chorus: 0.4 },
    ];
    for (const effect of effects) {
      const { left } = stem(effect);
      const change = level(left, 1, 4) - level(plain, 1, 4);
      expect(left, JSON.stringify(effect)).not.toEqual(plain);
      expect(Math.abs(change), JSON.stringify(effect)).toBeLessThan(7);
    }
  });
});

describe('por trozos', () => {
  /** Una canción con todo lo que tiene memoria: cada efecto, la curva, los golpes, la sala y el eco. */
  const everything = song(
    [
      track({
        room: -8,
        eq: [['peak', 500, 3]],
        compressor: { threshold: -15, ratio: 3, attack: 0.01, release: 0.1, knee: 6 },
        drive: 1.2,
        tremolo: [5, 0.3],
        chorus: 0.4,
        duck: 6,
        fader: [
          [0, 0],
          [5, -9],
          [9, 0],
        ],
      }),
      track(
        { room: -3, pan: 0.5, echo: { db: -6, beats: 0.75, feedback: 0.5 } },
        '.:4 E5:6 .',
        660,
      ),
    ],
    {
      pump: { beats: [0, 1, 2, 3, 4, 5.5, 7], seconds: 0.3 },
      ending: [2, 1],
      master: {
        lufs: -14,
        mixLufs: 0,
        eq: [['highshelf', 2000, 2]],
        compressor: { threshold: -20, ratio: 2, attack: 0.02, release: 0.2, knee: 6 },
        drive: 1,
      },
    },
  );

  it.each([RATE, 48_000])('sale lo mismo que de una vez (%i Hz)', (rate) => {
    const { mixLufs, ...whole } = renderSong(everything, rate);
    const measured = { ...everything, master: { ...everything.master, mixLufs } };
    expect(gather(streamSong(measured, rate), whole.left.length)).toEqual(whole);
  });

  it('con otra medida, solo cambia el volumen', () => {
    const { mixLufs, left } = renderSong(song([track()]), RATE);
    const louder = song([track()], { master: { lufs: -20, mixLufs: mixLufs - 6 } });
    const stream = gather(streamSong(louder, RATE), left.length);
    expect(level(stream.left, 1, 4) - level(left, 1, 4)).toBeCloseTo(6, 3);
  });

  it('la primera media de segundo sale sin haber tocado las notas del final', () => {
    const played: number[] = [];
    const spy: Instrument = function* (stage, notes) {
      for (const note of notes) {
        yield note.time;
        played.push(note.time);
      }
    };
    const notes = song([{ ...track({}, 'A4:1 A4 A4 A4 A4 A4 A4 A4 .:8'), instrument: spy }]);
    const chunks = streamSong(notes, RATE);
    chunks.next();
    expect(played).toEqual([0.5]);
    expect(gather(chunks, 9.5 * RATE).left).toHaveLength(9.5 * RATE);
    expect(played).toHaveLength(8);
  });

  it('una nota que llega cuando la mesa ya ha pasado por ahí es un fallo, no un silencio', () => {
    const late: Instrument = function* ({ bus }) {
      yield 3;
      bus.reserve(0, 10);
    };
    expect(() => renderSong(song([{ ...track(), instrument: late }]), RATE)).toThrow(
      'llega tarde: la mesa ya va por la',
    );
  });
});

describe('el acabado', () => {
  const busy = song([track({ room: -8 }), track({ pan: 0.3 }, 'E5:16', 660)], {
    master: {
      lufs: -14,
      mixLufs: 0,
      eq: [['highshelf', 2000, 2]],
      compressor: { threshold: -20, ratio: 2, attack: 0.02, release: 0.2, knee: 6 },
      drive: 1,
    },
  });

  it('deja la canción a su sonoridad, por debajo del techo y sin saltos en los bordes', () => {
    const quiet = song([track()], { master: { lufs: -23, mixLufs: 0 } });
    expect(measureSong(quiet, renderSong(quiet, RATE), RATE).lufs).toBeCloseTo(-23, 1);
    const audio = renderSong(busy, RATE);
    const report = measureSong(busy, audio, RATE);
    expect(Math.abs(report.lufs + 14)).toBeLessThan(1);
    expect(report.peakDb).toBeLessThanOrEqual(CEILING_DB + 0.1);
    expect(audio.left[0]).toBe(0);
    expect(Math.abs(audio.left.at(-1)!)).toBeLessThan(1e-6);
    expect(peakOf(audio.left.subarray(-40))).toBeLessThan(1e-3);
  });

  it('el limitador sujeta una canción que pide más de lo que cabe', () => {
    const loud = song([track()], { master: { lufs: 0, mixLufs: 0 } });
    expect(measureSong(loud, renderSong(loud, RATE), RATE).peakDb).toBeLessThanOrEqual(-1.1);
  });

  it('una canción sin pistas es silencio, no un error', () => {
    const { left, right } = renderSong(song([]), RATE);
    expect(peakOf(left)).toBe(0);
    expect(peakOf(right)).toBe(0);
  });

  it('la lista de problemas de los tests encuentra lo que busca', () => {
    // Dos tonos, uno a cada lado, y el segundo entra más tarde y dura hasta el final.
    const fine = song(
      [
        track({ pan: -0.6, room: -6 }, 'A4:8 .:8'),
        track({ pan: 0.6, room: -6, db: -8 }, '.:4 E5:2 E5 E5 E5 E5 E5', 660),
      ],
      { master: { lufs: -18, mixLufs: 0 } },
    );
    const audio = renderSong(fine, RATE);
    expect(renderProblems(fine, audio, RATE)).toEqual([]);
    const broken = (change: (x: number, i: number) => number, only = false) => ({
      left: audio.left.map(change),
      right: only ? audio.right : audio.right.map(change),
    });
    const found = (copy: Stereo) => renderProblems(fine, copy, RATE).join('; ');
    expect(found(broken((x) => 2 * x))).toMatch(/suena a -1[12].+LUFS/);
    expect(found(broken((x, i) => (i === 50_000 ? 0.95 : x)))).toContain('el pico llega a');
    expect(found(broken((x) => x + 0.01))).toContain('lleva continua');
    expect(found(broken((x, i) => (i > 40_000 && i < 60_000 ? 0 : x)))).toContain('hay un hueco');
    expect(found(broken((x, i) => (i === 2 ? 0.1 : x)))).toContain('empieza con un salto');
    expect(found(broken((x, i) => (i === audio.left.length - 1 ? 0.1 : x)))).toContain('acaba con');
    expect(found({ left: audio.left, right: audio.left })).toContain('es casi mono');
    expect(found({ left: audio.left, right: audio.left.map((x) => -x) })).toContain('se perdería');
    expect(found(broken((x, i) => (i === 9 ? NaN : x), true))).toBe(
      'hay muestras que no son números',
    );
  });

  it('la huella de los tests aguanta un último decimal y nota una centésima de dB', () => {
    const audio = renderSong(busy, RATE);
    const print = fingerprint(audio, RATE);
    const scaled = (gain: number) => ({
      left: audio.left.map((x) => x * gain),
      right: audio.right.map((x) => x * gain),
    });
    expect(print).toMatch(/^[0-9a-f]{8}$/);
    expect(fingerprint(scaled(1 + 1e-9), RATE)).toBe(print);
    expect(fingerprint(scaled(10 ** (0.01 / 20)), RATE)).not.toBe(print);
    // Una nota un poco más corta, en una sola pista.
    const [first, second] = busy.tracks;
    const changed = { ...second!, notes: [{ ...second!.notes[0]!, beats: 15.99 }] };
    const other = renderSong({ ...busy, tracks: [first!, changed] }, RATE);
    expect(fingerprint(other, RATE)).not.toBe(print);
  });

  it('el informe dice dónde empieza cada parte y cuánto suena', () => {
    const report = measureSong(busy, renderSong(busy, RATE), RATE);
    expect(report.seconds).toBeCloseTo(9.5);
    expect(report.sections.map(({ name, at }) => [name, at])).toEqual([
      ['con nota', 0],
      ['sin nota', 4.5],
    ]);
    expect(report.sections[0]!.lufs).toBeGreaterThan(report.sections[1]!.lufs);
    expect(report.correlation).toBeGreaterThan(0.5);
    expect(report.correlation).toBeLessThan(1);
  });
});
