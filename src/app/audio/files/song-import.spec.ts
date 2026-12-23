import { describe, expect, it } from 'vitest';
import { SONG_PAGE_FRAMES } from '../core/constants';
import { LoudnessMeter } from '../core/loudness';
import { SongImporter, type ImportedSong } from './song-import';

const RATE = 48_000;

const tone = (seconds: number, amplitude: number, hz = 997) =>
  Float32Array.from(
    { length: Math.round(seconds * RATE) },
    (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / RATE),
  );

/** Convierte unos canales, que llegan en tramos de `size` muestras. */
function run(channels: readonly Float32Array[], { size = 10_007, max = Infinity } = {}) {
  const importer = new SongImporter(RATE, max);
  const { length } = channels[0]!;
  for (let at = 0; at < length; at += size) {
    importer.push(channels, at, Math.min(length, at + size));
  }
  const frames = importer.frames;
  const song = importer.finish();
  expect(song.frames).toBe(frames);
  return song;
}

/** Lo que sonaría: las páginas, juntas y con su ganancia. */
function played({ frames, gain, pages }: ImportedSong) {
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const page = pages[Math.floor(i / SONG_PAGE_FRAMES)]!;
    const at = 2 * (i % SONG_PAGE_FRAMES);
    left[i] = (page[at]! / 32_767) * gain;
    right[i] = (page[at + 1]! / 32_767) * gain;
  }
  return { left, right };
}

function lufs({ left, right }: { left: Float32Array; right: Float32Array }): number {
  const meter = new LoudnessMeter(RATE);
  meter.push(left, right);
  return meter.lufs;
}

const peakOf = (data: Float32Array) => data.reduce((max, x) => Math.max(max, Math.abs(x)), 0);

describe('SongImporter', () => {
  it('deja lo más fuerte y lo más flojo a la sonoridad de las canciones incluidas', () => {
    for (const amplitude of [0.9, 0.12]) {
      const song = run([tone(4, amplitude), tone(4, amplitude)]);
      expect(lufs(played(song))).toBeCloseTo(-16, 2);
    }
  });

  it('no sube más de 6 dB lo que está muy bajo, ni nada por encima de fondo de escala', () => {
    const quiet = run([tone(4, 0.01), tone(4, 0.01)]);
    expect(quiet.gain).toBe(2);
    // Un golpe a fondo de escala en una grabación floja: su pico manda.
    const sharp = tone(4, 0.05);
    sharp[1000] = -0.8;
    const song = run([sharp, sharp]);
    expect(song.gain).toBeCloseTo(1.25, 6);
    expect(peakOf(played(song).left)).toBeCloseTo(1, 4);
  });

  it('los picos que se pasan de fondo de escala se bajan, no se recortan', () => {
    const loud = tone(4, 1.3);
    const song = run([loud, loud]);
    const { left } = played(song);
    expect(lufs({ left, right: left })).toBeCloseTo(-16, 2);
    // Sin recorte: la onda es la misma, más baja.
    const ratio = peakOf(left) / 1.3;
    let worst = 0;
    for (let i = 200; i < left.length - 200; i++) {
      worst = Math.max(worst, Math.abs(left[i]! - ratio * loud[i]!));
    }
    expect(worst).toBeLessThan(2 / 32_767);
  });

  it('una canción en mono suena por los dos lados', () => {
    const { left, right } = played(run([tone(1, 0.5)]));
    expect(right).toEqual(left);
  });

  it('en 5.1, el centro y los de detrás van a los dos lados', () => {
    const silent = new Float32Array(RATE);
    const center = tone(1, 0.4, 500);
    const back = tone(1, 0.3, 2000);
    const song = run([silent, silent, center, tone(1, 0.9, 40), back, silent]);
    const { left, right } = played(song);
    for (const i of [5000, 12_345, 30_001]) {
      const scale = song.gain * Math.SQRT1_2;
      expect(left[i]).toBeCloseTo(scale * (center[i]! + back[i]!), 3);
      expect(right[i]).toBeCloseTo(scale * center[i]!, 3);
    }
  });

  it('si empieza o acaba de golpe, entra y sale con un fundido de 2 ms', () => {
    const flat = new Float32Array(RATE).fill(0.5);
    const { left } = played(run([flat]));
    const level = left[RATE / 2]!;
    expect(Math.abs(left[0]!)).toBeLessThan(0.01 * level);
    expect(Math.abs(left[RATE - 1]!)).toBeLessThan(0.01 * level);
    expect(left[48]).toBeCloseTo(level / 2, 1);
    expect(left[96]).toBeCloseTo(level, 4);
    expect(left[RATE - 97]).toBeCloseTo(level, 4);
  });

  it('llena páginas enteras menos la última, lleguen como lleguen los tramos', () => {
    const frames = 2 * SONG_PAGE_FRAMES + 100;
    const data = tone(frames / RATE, 0.4);
    const songs = [frames, 1, 4096, SONG_PAGE_FRAMES].map((size) =>
      run([data.subarray(0, size === 1 ? 500 : frames)], { size }),
    );
    expect(songs[0]!.pages.map((page) => page.length)).toEqual([
      2 * SONG_PAGE_FRAMES,
      2 * SONG_PAGE_FRAMES,
      200,
    ]);
    expect(songs[2]).toEqual(songs[0]);
    expect(songs[3]).toEqual(songs[0]);
    expect(songs[1]!.frames).toBe(500);
    // Un número justo de páginas no deja otra vacía detrás.
    const exact = run([new Float32Array(2 * SONG_PAGE_FRAMES).fill(0.1)]);
    expect(exact.pages.map((page) => page.length)).toEqual([131_072, 131_072]);
  });

  it('si el pico más alto llega tarde, baja también lo que ya estaba guardado', () => {
    const data = tone(6, 0.9);
    // Los picos van subiendo por encima de fondo de escala, hasta el final.
    for (let i = 0; i < 5; i++) data[(i + 1) * RATE + 12] = 1.02 + 0.3 * i;
    const song = run([data]);
    const { left } = played(song);
    const ratio = left[5 * RATE + 12]! / data[5 * RATE + 12]!;
    let worst = 0;
    for (let i = 200; i < left.length - 200; i++) {
      worst = Math.max(worst, Math.abs(left[i]! - ratio * data[i]!));
    }
    // Reescribirla unas pocas veces cuesta unas milésimas de lo que se guarda: nada que se oiga.
    expect(worst).toBeLessThan(4 / 32_767);
    expect(song.pages[0]!.reduce((max, x) => Math.max(max, Math.abs(x)), 0)).toBeLessThan(20_000);
  });

  it('corta lo que sobre del máximo', () => {
    const song = run([tone(3, 0.5)], { max: RATE });
    expect(song.frames).toBe(RATE);
    expect(Math.abs(song.pages[0]!.at(-1)!)).toBeLessThan(200);
  });

  it('un archivo en silencio, o de unas pocas muestras, también vale', () => {
    const silent = run([new Float32Array(RATE)]);
    expect(silent.gain).toBe(1);
    expect(peakOf(played(silent).left)).toBe(0);
    const tiny = run([Float32Array.of(0.5, 0.5, 0.5)]);
    expect(tiny.frames).toBe(3);
    expect(tiny.pages[0]).toHaveLength(6);
    expect(run([Float32Array.of(0.5)]).pages[0]!.every(Number.isFinite)).toBe(true);
  });
});
