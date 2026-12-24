/**
 * Un archivo de audio del equipo, convertido en canción (PLAN fase 12, 12.d). Todo pasa en la
 * página, con lo que ya está cargado: el archivo no sale del dispositivo y no se pide nada a la red.
 *
 * Decodificar es lo que más memoria gasta: antes se mira cuánto dura, y si se puede se hace por
 * partes (docs/AUDIO.md §9.6).
 */
import { MAX_SONG_SECONDS } from '../core/constants';
import { songBytes } from '../core/song';
import { openAudioFile } from '../files/media';
import { SongImporter } from '../files/song-import';
import { decodeInParts, LEAD_SECONDS, PART_SECONDS, type Channels } from '../files/song-parts';
import { SongError, type ReadySong } from './song-deck';

export interface SongFileHost {
  /** ¿Sigue haciendo falta? */
  alive(): boolean;
  /**
   * ¿Caben esos bytes un momento? Con `insist`, hace sitio: se va la canción que suena y, si no
   * basta, el deshacer más antiguo.
   */
  reserve(bytes: number, insist: boolean): Promise<boolean>;
}

/** Lo que puede pasarse una canción de los seis minutos: el relleno que añaden los códecs. */
const EXTRA_SECONDS = 0.25;
/** Copias de la música en coma flotante que llega a hacer un navegador al decodificar. */
const DECODER_COPIES = 3;
/** Muestras que se convierten sin mirar el reloj, y lo que se trabaja seguido (ms). */
const SLICE_FRAMES = 16_384;
const SLICE_MS = 8;

/** Lee un archivo y lo deja listo para el núcleo. Falla con un `SongError`. */
export async function readSongFile(
  file: Blob,
  sampleRate: number,
  host: SongFileHost,
): Promise<ReadySong> {
  const source = {
    size: file.size,
    read: async (offset: number, length: number) =>
      new Uint8Array(await file.slice(offset, offset + length).arrayBuffer()),
  };
  const longest = MAX_SONG_SECONDS + EXTRA_SECONDS;
  const info = await openAudioFile(source, longest);
  if (typeof info === 'string') throw new SongError(`song-${info}`);
  if (info.seconds > longest) throw new SongError('song-too-long');

  const frames = Math.ceil(info.seconds * sampleRate);
  /** Un segundo decodificado, con las copias del navegador: unas a la frecuencia del archivo. */
  const secondFrames = info.channels * Math.max(info.sampleRate, sampleRate);
  const secondBytes = DECODER_COPIES * Float32Array.BYTES_PER_ELEMENT * secondFrames;
  // Por un archivo que quizá no se pueda leer no se quita nada de lo que hay.
  const known = canPlay(info.mime);
  let broken = false;
  if (info.parts) {
    // Una parte que hay que recortar puede llevar otro tanto de más, y se decodifica dos veces.
    const partSeconds = (PART_SECONDS + LEAD_SECONDS) * (info.parts.exact ? 1 : 2);
    const bytes = songBytes(frames) + partSeconds * secondBytes;
    if (!(await host.reserve(bytes, known))) throw new SongError('song-memory');
    const song = new SongImporter(sampleRate, MAX_SONG_SECONDS * sampleRate);
    const done = await decodeInParts({
      parts: info.parts,
      fileRate: info.sampleRate,
      sampleRate,
      decode: ({ buffer }, rate) => decodeAudio(buffer, info.mime, rate),
      push: (channels, from, to) => convert(song, channels, from, to, host),
    }).catch((error: unknown) => {
      // Una parte que no se entiende sola aún puede entenderse con el archivo entero.
      if (error instanceof SongError && error.code !== 'song-damaged') throw error;
      broken = song.frames > 0;
      return false;
    });
    if (done) return finish(song);
  }
  if (!(await host.reserve(file.size + info.seconds * secondBytes, known && !broken))) {
    throw new SongError(broken ? 'song-damaged' : known ? 'song-too-big' : 'song-format');
  }
  const channels = await decodeAudio(await file.arrayBuffer(), info.mime, sampleRate);
  if (channels[0]!.length > longest * sampleRate) throw new SongError('song-too-long');
  const song = new SongImporter(sampleRate, MAX_SONG_SECONDS * sampleRate);
  await convert(song, channels, 0, channels[0]!.length, host);
  return finish(song);
}

/** Sin tempo ni compás: los pone quien toca (`set-song-tempo` y `mark-bar`). */
function finish(song: SongImporter): ReadySong {
  if (song.frames === 0) throw new SongError('song-damaged');
  return { ...song.finish(), bpm: 0, barFrame: 0 };
}

/** Guarda unas muestras, a ratos: la página sigue atendiendo a los gestos y pintando. */
async function convert(
  song: SongImporter,
  channels: Channels,
  from: number,
  to: number,
  host: SongFileHost,
): Promise<void> {
  let until = performance.now() + SLICE_MS;
  for (let at = from; at < to; at += SLICE_FRAMES) {
    if (performance.now() >= until) {
      await nextTask();
      until = performance.now() + SLICE_MS;
    }
    if (!host.alive()) throw new SongError('song-failed');
    song.push(channels, at, Math.min(to, at + SLICE_FRAMES));
  }
}

async function decodeAudio(
  bytes: ArrayBuffer,
  mime: string,
  sampleRate: number,
): Promise<Channels> {
  try {
    const audio = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(bytes);
    return Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  } catch {
    // El navegador no dice por qué: si conoce el formato, es que el archivo no está bien.
    throw new SongError(canPlay(mime) ? 'song-damaged' : 'song-format');
  }
}

/** ¿Dice el navegador que conoce ese formato? Si dice que no, aún puede que lo lea. */
const canPlay = (mime: string) => document.createElement('audio').canPlayType(mime) !== '';

/** Deja pasar lo que esté esperando. A diferencia de `setTimeout`, no se frena con la pestaña oculta. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}
