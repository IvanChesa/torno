/**
 * Utilidades de los tests de las canciones (solo las usan los `*.spec.ts`): tocar un instrumento
 * suelto, trocear por segundos y pasar lista a una canción ya renderizada.
 */
import { gainToDb, peakOf, rmsOf } from '../effects';
import { createRandom } from '../random';
import type { Instrument, PlayedNote } from './instrument';
import { measureSong } from './measure';
import { secondsAt } from './performance';
import { CEILING_DB, renderSong, songTiming, type Song } from './render';
import { Bus, createStereo, NoteBuffer, type Stereo } from './stereo';

/** Toca unas notas de una vez con un instrumento, en un bus vacío. */
export function play(
  instrument: Instrument,
  notes: readonly PlayedNote[],
  seconds: number,
  sampleRate: number,
): Stereo {
  const out = createStereo(Math.round(seconds * sampleRate));
  const bus = new Bus(out.left.length);
  const stage = { sampleRate, bus, note: new NoteBuffer(), random: createRandom(1), seed: 1 };
  Array.from(instrument(stage, notes));
  bus.take(out);
  return out;
}

/** Corta un estéreo en trozos de `size` muestras (el último, los que queden), copiándolos. */
export function* chop(audio: Stereo, size: number): Generator<Stereo> {
  for (let at = 0; at < audio.left.length; at += size) {
    yield { left: audio.left.slice(at, at + size), right: audio.right.slice(at, at + size) };
  }
}

/** De un segundo a otro de una señal. */
export const cut = (signal: Float32Array, sampleRate: number, from: number, to: number) =>
  signal.subarray(Math.round(from * sampleRate), Math.round(to * sampleRate));

/**
 * Huella de un estéreo: cuánto suena y cuánto brilla cada medio segundo de cada canal, en milésimas
 * de dB, pasado por FNV-1a. No es un hash de los bytes a propósito: `Math.pow` usa la biblioteca de
 * cada sistema y, entre Windows y Linux, a veces cambia el último decimal de una muestra. Eso no
 * mueve la huella; una nota distinta o una centésima de dB, sí.
 */
export function fingerprint({ left, right }: Stereo, sampleRate: number): string {
  const size = Math.round(sampleRate / 2);
  let h = 0x811c9dc5;
  const add = (power: number) => {
    const level = Math.round(10_000 * Math.log10(power / size + 1e-12));
    for (let shift = 0; shift < 32; shift += 8) {
      h = Math.imul(h ^ ((level >> shift) & 0xff), 0x01000193) >>> 0;
    }
  };
  for (const channel of [left, right]) {
    for (let start = 0; start < channel.length; start += size) {
      let power = 0;
      let slope = 0;
      let previous = 0;
      for (const x of channel.subarray(start, start + size)) {
        power += x * x;
        slope += (x - previous) * (x - previous);
        previous = x;
      }
      add(power);
      add(slope);
    }
  }
  return h.toString(16).padStart(8, '0');
}

/** Renderiza una canción a 24 kHz (la mitad que en el navegador, para que tarde menos) y la repasa. */
export function auditSong(song: Song): {
  summary: string;
  problems: string[];
  fingerprint: string;
} {
  const sampleRate = 24_000;
  const audio = renderSong(song, sampleRate);
  const { seconds, lufs, peakDb, sections } = measureSong(song, audio, sampleRate);
  const parts = sections.map((section) => section.lufs.toFixed(1)).join(', ');
  const print = fingerprint(audio, sampleRate);
  const problems = renderProblems(song, audio, sampleRate);
  // Lo apuntado está medido a 48 kHz, donde la mezcla suena unas décimas más.
  const { mixLufs } = song.master;
  if (Math.abs(audio.mixLufs - mixLufs) > 0.5) {
    problems.push(`la mezcla suena a ${audio.mixLufs} LUFS y su \`mixLufs\` dice ${mixLufs}`);
  }
  return {
    summary:
      `${song.title}: ${seconds.toFixed(1)} s, ${lufs.toFixed(1)} LUFS (por partes: ${parts}), ` +
      `pico ${peakDb.toFixed(1)} dBTP, huella ${print}`,
    problems,
    fingerprint: print,
  };
}

/** Lo que está mal en una canción renderizada, dicho en palabras. Si está bien, nada. */
export function renderProblems(song: Song, audio: Stereo, sampleRate: number): string[] {
  const problems: string[] = [];
  const check = (ok: boolean, problem: string) => {
    if (!ok) problems.push(problem);
  };
  const channels = [audio.left, audio.right];
  if (!channels.every((channel) => channel.every(Number.isFinite))) {
    return ['hay muestras que no son números'];
  }

  const { lufs, peakDb, correlation, sections, seconds } = measureSong(song, audio, sampleRate);
  check(
    Math.abs(lufs - song.master.lufs) < 0.5,
    `suena a ${lufs.toFixed(1)} LUFS y tenía que sonar a ${song.master.lufs}`,
  );
  check(peakDb <= CEILING_DB + 0.05, `el pico llega a ${peakDb.toFixed(2)} dBTP`);
  check(correlation < 0.98, 'es casi mono');
  check(correlation > 0.5, 'en un solo altavoz se perdería parte');
  const loudness = sections.map((section) => section.lufs);
  check(Math.max(...loudness) - Math.min(...loudness) > 3, 'todas las partes suenan igual');

  // Media (continua) por debajo de −75 dBFS, y los bordes en silencio.
  for (const channel of channels) {
    const mean = channel.reduce((sum, x) => sum + x, 0) / channel.length;
    check(gainToDb(Math.abs(mean)) < -75, 'lleva continua');
  }
  const edge = (from: number, to: number) =>
    gainToDb(Math.max(...channels.map((channel) => peakOf(cut(channel, sampleRate, from, to)))));
  check(edge(0, 0.01) < -90, 'empieza con un salto');
  check(edge(seconds - 0.01, seconds) < -90, 'acaba con un salto');

  // De la primera nota a la última, ningún medio segundo se queda vacío.
  const timing = songTiming(song);
  const onsets = song.tracks.flatMap((track) => track.notes.map(({ beat }) => beat));
  const last = secondsAt(Math.max(...onsets), timing);
  for (let at = secondsAt(0, timing); at < last; at += 0.5) {
    const level = gainToDb(
      Math.hypot(...channels.map((channel) => rmsOf(cut(channel, sampleRate, at, at + 0.5)))),
    );
    check(level > lufs - 25, `hay un hueco en el segundo ${at.toFixed(1)}`);
  }
  return problems;
}
