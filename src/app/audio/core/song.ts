/**
 * El audio de una canción (PLAN fase 12): estéreo de 16 bits, en páginas que llegan en orden. En 16
 * bits, seis minutos a 48 kHz ocupan 69 MB, la mitad que en coma flotante. Lo que aún no ha llegado,
 * y lo que cae fuera de la canción, se lee como silencio.
 */
import {
  MAX_SONG_BPM,
  MAX_SONG_GAIN,
  MAX_SONG_SECONDS,
  MIN_SONG_BPM,
  SONG_PAGE_FRAMES,
} from './constants';
import type { SongData, SongSource } from './protocol';

/** `muestra >> PAGE_SHIFT` es su página y `muestra & PAGE_MASK`, su sitio dentro de ella. */
const PAGE_SHIFT = Math.log2(SONG_PAGE_FRAMES);
const PAGE_MASK = SONG_PAGE_FRAMES - 1;
const BYTES_PER_FRAME = 2 * Int16Array.BYTES_PER_ELEMENT;

/** Páginas de una canción de `frames` muestras. */
export function songPageCount(frames: number): number {
  return Math.ceil(frames / SONG_PAGE_FRAMES);
}

/** Muestras de la página `page` (todas van llenas menos la última). */
export function songPageFrames(frames: number, page: number): number {
  return Math.min(SONG_PAGE_FRAMES, frames - page * SONG_PAGE_FRAMES);
}

/** Memoria que ocupa una canción de `frames` muestras. */
export function songBytes(frames: number): number {
  return frames * BYTES_PER_FRAME;
}

export class SongContent {
  readonly id: string;
  readonly source: SongSource;
  readonly serial: number;
  readonly frames: number;
  /** Su tempo; 0 si no se sabe. */
  bpm: number;
  /** Muestra en la que empieza su primer compás. */
  barFrame: number;
  /** Muestra del primer «1» que se marcó a mano (`NaN`: ninguno). Con otro más adelante, se afina el tempo. */
  markFrame = Number.NaN;
  /** Por lo que se multiplica una muestra de 16 bits: la escala y la ganancia de la canción. */
  readonly scale: number;
  readonly pages: (Int16Array | null)[];
  /** Muestras que han llegado, seguidas desde el principio. */
  loaded = 0;
  #loadedPages = 0;

  constructor(data: SongData) {
    this.id = data.id;
    this.source = data.source;
    this.serial = data.serial;
    this.frames = data.frames;
    this.bpm = data.bpm;
    this.barFrame = data.barFrame;
    this.scale = data.gain / 32_768;
    this.pages = new Array<Int16Array | null>(songPageCount(data.frames)).fill(null);
  }

  /** Toda la memoria que va a ocupar, aunque aún no haya llegado entera. */
  get bytes(): number {
    return songBytes(this.frames);
  }

  /** Guarda las páginas siguientes. `false` (y no guarda ninguna más) si una no mide lo que debe. */
  append(pages: readonly Int16Array[]): boolean {
    for (const page of pages) {
      const at = this.#loadedPages;
      if (!(page instanceof Int16Array) || at >= this.pages.length) return false;
      const frames = songPageFrames(this.frames, at);
      if (page.length !== 2 * frames) return false;
      this.pages[at] = page;
      this.#loadedPages++;
      this.loaded += frames;
    }
    return true;
  }
}

/** ¿Vale lo que ha llegado por el puerto? Las páginas las comprueba `append`. */
export function isValidSong(song: unknown, sampleRate: number): song is SongData {
  if (typeof song !== 'object' || song === null) return false;
  const data = song as Partial<SongData>;
  const { id, source, serial, frames, bpm, barFrame, startBeat } = data;
  return (
    typeof id === 'string' &&
    id.length <= 64 &&
    (source === 'library' || source === 'file') &&
    Number.isInteger(serial) &&
    Number.isInteger(frames) &&
    isNumberIn(frames, 1, Math.ceil(MAX_SONG_SECONDS * sampleRate)) &&
    (bpm === 0 || isNumberIn(bpm, MIN_SONG_BPM, MAX_SONG_BPM)) &&
    isNumberIn(barFrame, 0, frames) &&
    isNumberIn(data.gain, 0, MAX_SONG_GAIN) &&
    isNumberIn(data.level, 0, 1) &&
    isNumberIn(data.filter, 0, 1) &&
    typeof data.repeat === 'boolean' &&
    (startBeat === null || isNumberIn(startBeat, -1e6, 1e6)) &&
    Array.isArray(data.pages)
  );
}

/**
 * Copia `count` muestras de la canción, desde la muestra `from` (puede ser negativa), al principio
 * de `left` y `right`, ya con su escala.
 */
export function readSong(
  song: SongContent,
  from: number,
  count: number,
  left: Float32Array,
  right: Float32Array,
): void {
  const pages = song.pages;
  const scale = song.scale;
  const available = song.loaded - from;
  const end = available < count ? available : count;
  let at = 0;
  while (at < count && from + at < 0) {
    left[at] = 0;
    right[at] = 0;
    at++;
  }
  while (at < end) {
    const frame = from + at;
    const page = pages[frame >> PAGE_SHIFT]!;
    const first = frame & PAGE_MASK;
    let i = 2 * first;
    const left0 = SONG_PAGE_FRAMES - first;
    const stop = end - at < left0 ? end : at + left0;
    while (at < stop) {
      left[at] = page[i]! * scale;
      right[at] = page[i + 1]! * scale;
      i += 2;
      at++;
    }
  }
  while (at < count) {
    left[at] = 0;
    right[at] = 0;
    at++;
  }
}

function isNumberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}
