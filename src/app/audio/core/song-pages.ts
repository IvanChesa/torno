/**
 * De coma flotante a las páginas de 16 bits en las que se guarda una canción (`SongData.pages`):
 * izquierda y derecha, alternadas, y todas de `SONG_PAGE_FRAMES` muestras menos la última.
 */
import { SONG_PAGE_FRAMES } from './constants';

/** Páginas de una canción de `frames` muestras. */
export function songPageCount(frames: number): number {
  return Math.ceil(frames / SONG_PAGE_FRAMES);
}

/** Muestras de la página `page` (todas van llenas menos la última). */
export function songPageFrames(frames: number, page: number): number {
  return Math.min(SONG_PAGE_FRAMES, frames - page * SONG_PAGE_FRAMES);
}

/** Una página vacía, la número `page` de una canción de `frames` muestras. */
export function createSongPage(frames: number, page: number): Int16Array<ArrayBuffer> {
  return new Int16Array(2 * songPageFrames(frames, page));
}

/**
 * Escribe en `page`, desde su muestra `at`, `count` muestras de los dos canales (desde `from`),
 * multiplicadas por `scale`. Lo que se pase de fondo de escala, se recorta.
 */
export function writeSongPage(
  page: Int16Array,
  at: number,
  left: Float32Array,
  right: Float32Array,
  from: number,
  count: number,
  scale = 1,
): void {
  for (let i = 0; i < count; i++) {
    page[2 * (at + i)] = toInt16(scale * left[from + i]!);
    page[2 * (at + i) + 1] = toInt16(scale * right[from + i]!);
  }
}

const toInt16 = (x: number) => Math.round(32_767 * (x > 1 ? 1 : x < -1 ? -1 : x));

/** Va llenando las páginas con una canción que llega por orden, en trozos de cualquier tamaño. */
export class SongPacker {
  readonly frames: number;
  #page: Int16Array<ArrayBuffer> | null = null;
  /** Páginas terminadas y muestras escritas en la que se está llenando. */
  #done = 0;
  #filled = 0;

  constructor(frames: number) {
    this.frames = frames;
  }

  /** Guarda un trozo y entrega las páginas que se terminan con él. */
  *pack(left: Float32Array, right: Float32Array): Generator<Int16Array<ArrayBuffer>> {
    let from = 0;
    while (from < left.length && this.#done < songPageCount(this.frames)) {
      const page = (this.#page ??= createSongPage(this.frames, this.#done));
      const count = Math.min(left.length - from, page.length / 2 - this.#filled);
      writeSongPage(page, this.#filled, left, right, from, count);
      from += count;
      this.#filled += count;
      if (2 * this.#filled < page.length) return;
      this.#page = null;
      this.#filled = 0;
      this.#done++;
      yield page;
    }
  }
}
