/**
 * Exportar a WAV (PLAN §4.8) con el mismo `LoopCore` que suena en directo, sin metrónomo:
 * - **mezcla** estéreo de 24 bits con N vueltas del bucle (1–8) y fundido final opcional o, si se
 *   pide con la canción, la canción entera con los bucles encima;
 * - **pistas**: un WAV mono de 24 bits por capa con sonido, una vuelta del bucle de la sesión.
 *   Cada pista es la capa sola, con su nivel, filtro y reverso, sin panorama y sin silenciar (quien
 *   exporta pistas quiere todas, también las que tenía en silencio).
 *
 * Se renderiza por tramos directamente en el archivo, y la mezcla sale además en trozos: puede durar
 * ocho minutos (138 MB a 48 kHz), y así no está nunca entera en la memoria de la página.
 */
import { MAX_SONG_MIX_SECONDS } from '../core/constants';
import { OfflineRenderer } from '../core/offline';
import type { SongData } from '../core/protocol';
import { EMPTY_LAYER, type SessionState } from '../core/session';
import { songFramesAt } from '../core/song';
import { wavHeader, WavWriter, writePcm24 } from './wav';

export const MAX_REPEATS = 8;
/** Duración del fundido final (o la de toda la exportación, si es más corta). */
export const FADE_OUT_SECONDS = 2;
/** Con la canción, los bucles se cortan a mitad de vuelta: sin el fundido, este evita el chasquido. */
const CUT_SECONDS = 0.02;
const CHUNK = 16_384;
/** Muestras de cada trozo de la mezcla: 22 s a 48 kHz, 6,3 MB. */
const PART_FRAMES = 64 * CHUNK;

export interface MixOptions {
  /** Vueltas del bucle, 1–8. Con la canción no cuentan. */
  readonly repeats: number;
  readonly fadeOut: boolean;
  /** La canción, si va en la mezcla: desde que empieza hasta que acaba. */
  readonly song?: SongData | null;
}

/** Muestras de una vuelta del bucle de la sesión (la capa más larga), o 0 si no hay sonido. */
export function sessionLoopFrames(session: SessionState): number {
  let beats = 0;
  for (const layer of session.layers)
    if (layer.pcm && layer.lengthBeats > beats) beats = layer.lengthBeats;
  return Math.round((beats * 60 * session.sampleRate) / session.bpm);
}

/**
 * Mezcla estéreo: el WAV, en trozos y por orden. Lanza `RangeError` antes del primero si la sesión no
 * vale, no tiene sonido o las vueltas no valen.
 */
export function* renderMixWav(
  session: SessionState,
  options: MixOptions,
): Generator<Uint8Array<ArrayBuffer>> {
  const { repeats, fadeOut, song = null } = options;
  if (!Number.isInteger(repeats) || repeats < 1 || repeats > MAX_REPEATS) {
    throw new RangeError(`Vueltas no válidas: ${repeats}`);
  }
  const total = song ? songFramesAt(song, session.bpm) : sessionLoopFrames(session) * repeats;
  if (total === 0) throw new RangeError('La sesión no tiene sonido');
  if (song && total > MAX_SONG_MIX_SECONDS * session.sampleRate) {
    throw new RangeError('Mezcla demasiado larga');
  }
  const renderer = new OfflineRenderer(session, song);
  yield wavHeader(2, session.sampleRate, total);
  const seconds = fadeOut ? FADE_OUT_SECONDS : song ? CUT_SECONDS : 0;
  const fade = Math.min(total, Math.round(seconds * session.sampleRate));
  const left = new Float32Array(CHUNK);
  const right = new Float32Array(CHUNK);
  const channels = [left, right];
  for (let done = 0; done < total;) {
    const part = new Uint8Array(6 * Math.min(PART_FRAMES, total - done));
    for (let at = 0; at < part.length;) {
      const n = Math.min(CHUNK, total - done);
      renderer.render(left, right, n);
      // Fundido de coseno alzado en las últimas `fade` muestras: la última queda casi en silencio.
      for (let i = Math.max(0, total - fade - done); i < n; i++) {
        const k = done + i - (total - fade);
        const gain = 0.5 + 0.5 * Math.cos((Math.PI * (k + 0.5)) / fade);
        left[i] = left[i]! * gain;
        right[i] = right[i]! * gain;
      }
      at = writePcm24(part, at, channels, n);
      done += n;
    }
    yield part;
  }
}

export interface Stem {
  readonly layer: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/** Una pista mono por capa con sonido. Lanza `RangeError` si la sesión no vale o está vacía. */
export function renderStemWavs(session: SessionState): Stem[] {
  const loop = sessionLoopFrames(session);
  if (loop === 0) throw new RangeError('La sesión no tiene sonido');
  const stems: Stem[] = [];
  session.layers.forEach((layer, index) => {
    if (!layer.pcm) return;
    // La capa sola y a la izquierda del todo: el canal izquierdo es la capa por su nivel, sin más.
    const alone: SessionState = {
      ...session,
      layers: session.layers.map((other, j) =>
        j === index ? { ...other, pan: -1, muted: false } : EMPTY_LAYER,
      ),
    };
    const renderer = new OfflineRenderer(alone);
    const writer = new WavWriter(1, session.sampleRate, loop);
    const left = new Float32Array(CHUNK);
    const right = new Float32Array(CHUNK);
    for (let done = 0; done < loop; done += CHUNK) {
      const n = Math.min(CHUNK, loop - done);
      renderer.render(left, right, n);
      writer.write([left], n);
    }
    stems.push({ layer: index, bytes: writer.bytes });
  });
  return stems;
}
