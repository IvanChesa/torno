/**
 * De un archivo propio, ya decodificado, a una canción (PLAN fase 12, 12.d): en estéreo, en páginas
 * de 16 bits y con la ganancia que hace que suene tan fuerte como las incluidas. La música llega por
 * orden y en tramos de cualquier tamaño.
 */
import { SONG_PAGE_FRAMES } from '../core/constants';
import { LoudnessMeter } from '../core/loudness';
import { createSongPage, writeSongPage } from '../core/song-pages';

export interface ImportedSong {
  readonly frames: number;
  /** Por lo que hay que multiplicar las páginas para que suene a su volumen. */
  readonly gain: number;
  readonly pages: readonly Int16Array<ArrayBuffer>[];
}

/** La sonoridad de las canciones incluidas (docs/AUDIO.md §9.6). */
const TARGET_LUFS = -16;
/** Una grabación muy baja no se sube más que esto (6 dB): saldría su ruido. */
const MAX_BOOST = 2;
/** Si el archivo empieza o acaba de golpe, este fundido evita el clic. */
const EDGE_FADE_SECONDS = 0.002;
/** Al bajar la escala por un pico, se deja este margen: el siguiente será parecido. */
const PEAK_MARGIN = 1.05;

export class SongImporter {
  readonly #maxFrames: number;
  readonly #fade: number;
  readonly #meter: LoudnessMeter;
  readonly #left = new Float32Array(SONG_PAGE_FRAMES);
  readonly #right = new Float32Array(SONG_PAGE_FRAMES);
  readonly #pages: Int16Array<ArrayBuffer>[] = [];
  #frames = 0;
  #peak = 0;
  /** Por lo que se multiplica la música al guardarla: menos de 1 si se pasa de fondo de escala. */
  #scale = 1;

  constructor(sampleRate: number, maxFrames: number) {
    this.#maxFrames = maxFrames;
    this.#fade = Math.round(EDGE_FADE_SECONDS * sampleRate);
    this.#meter = new LoudnessMeter(sampleRate);
  }

  /** Muestras guardadas. */
  get frames(): number {
    return this.#frames;
  }

  /** Añade las muestras de `from` a `to`: hay al menos un canal, y todos miden lo mismo. */
  push(channels: readonly Float32Array[], from: number, to: number): void {
    const left = this.#left;
    const right = this.#right;
    for (let at = from; at < to && this.#frames < this.#maxFrames;) {
      const filled = this.#frames % SONG_PAGE_FRAMES;
      const count = Math.min(to - at, SONG_PAGE_FRAMES - filled, this.#maxFrames - this.#frames);
      toStereo(channels, at, count, left, right);
      this.#meter.push(left, right, 0, count);
      this.#measurePeak(count);
      for (let i = 0; i < count && this.#frames + i < this.#fade; i++) {
        const edge = (this.#frames + i + 0.5) / this.#fade;
        left[i] = left[i]! * edge;
        right[i] = right[i]! * edge;
      }
      // De qué tamaño será la última no se sabe hasta el final: se reservan todas enteras.
      if (filled === 0) this.#pages.push(createSongPage(SONG_PAGE_FRAMES, 0));
      writeSongPage(this.#pages.at(-1)!, filled, left, right, 0, count, this.#scale);
      this.#frames += count;
      at += count;
    }
  }

  /** La canción, terminada. */
  finish(): ImportedSong {
    const frames = this.#frames;
    const pages = this.#pages;
    const filled = frames % SONG_PAGE_FRAMES;
    if (filled > 0) pages.push(pages.pop()!.slice(0, 2 * filled));
    for (let i = 0; i < Math.min(this.#fade, frames); i++) {
      const frame = frames - 1 - i;
      const page = pages[Math.floor(frame / SONG_PAGE_FRAMES)]!;
      const at = 2 * (frame % SONG_PAGE_FRAMES);
      const edge = (i + 0.5) / this.#fade;
      page[at] = Math.round(page[at]! * edge);
      page[at + 1] = Math.round(page[at + 1]! * edge);
    }
    const lufs = this.#meter.lufs;
    const wanted = lufs > -Infinity ? 10 ** ((TARGET_LUFS - lufs) / 20) : 1;
    const gain = Math.min(wanted, MAX_BOOST, this.#peak > 0 ? 1 / this.#peak : 1);
    return { frames, gain: gain / this.#scale, pages };
  }

  /**
   * Al decodificar un MP3, los picos se pasan a menudo de fondo de escala. No se recortan: se guarda
   * toda la canción un poco más baja, también lo que ya estaba escrito.
   */
  #measurePeak(count: number): void {
    let peak = this.#peak;
    for (let i = 0; i < count; i++) {
      peak = Math.max(peak, Math.abs(this.#left[i]!), Math.abs(this.#right[i]!));
    }
    this.#peak = peak;
    if (peak * this.#scale <= 1) return;
    const scale = 1 / (PEAK_MARGIN * peak);
    const ratio = scale / this.#scale;
    for (const page of this.#pages) {
      for (let i = 0; i < page.length; i++) page[i] = Math.round(page[i]! * ratio);
    }
    this.#scale = scale;
  }
}

/** Los canales de un tramo, mezclados en dos como lo haría el navegador al reproducirlos. */
function toStereo(
  channels: readonly Float32Array[],
  from: number,
  length: number,
  left: Float32Array,
  right: Float32Array,
): void {
  const to = from + length;
  left.set(channels[0]!.subarray(from, to));
  right.set((channels[1] ?? channels[0]!).subarray(from, to));
  // En 5.1 (izquierda, derecha, centro, graves y dos de detrás), la voz suele ir en el del centro.
  if (channels.length !== 6) return;
  const [, , center, , backLeft, backRight] = channels;
  for (let i = 0; i < length; i++) {
    const middle = center![from + i]!;
    left[i] = left[i]! + Math.SQRT1_2 * (middle + backLeft![from + i]!);
    right[i] = right[i]! + Math.SQRT1_2 * (middle + backRight![from + i]!);
  }
}
