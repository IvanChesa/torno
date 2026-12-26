/**
 * Un archivo de audio, visto por fuera (PLAN fase 12, 12.d): qué es, cuánto dura y cómo se parte,
 * sin decodificarlo. Una hora de música decodificada llenaría la memoria, así que la duración se
 * mira antes, en las cabeceras, y se leen solo los trozos que hacen falta.
 */

export type AudioFormat = 'mp3' | 'wav' | 'm4a' | 'ogg';

export interface AudioFile {
  readonly format: AudioFormat;
  /** Su tipo con su códec, para preguntarle al navegador si lo lee. */
  readonly mime: string;
  readonly seconds: number;
  readonly sampleRate: number;
  readonly channels: number;
  /** Para decodificarlo por partes; `null` si solo se puede entero. */
  readonly parts: AudioParts | null;
}

export type AudioFileError =
  /** No es de ninguno de esos formatos, o va protegido. */
  | 'format'
  /** Parece de uno de ellos, pero está cortado o sus cabeceras no cuadran. */
  | 'damaged';

/**
 * Un archivo por partes: cada una es, a su vez, un archivo que se decodifica solo. Así no hace falta
 * tener toda la música en coma flotante a la vez.
 */
export interface AudioParts {
  /** Muestras de cada unidad: un cuadro en los MP3 y los M4A, una muestra en los WAV y los OGG. */
  readonly unit: number;
  /** Muestras del principio que no son música: las mete el codificador. */
  readonly skip: number;
  /** Las que sí lo son (`Infinity`: hasta el final). */
  readonly frames: number;
  /** ¿Empieza y acaba cada parte justo donde se pide? Si no, hay que recortarla. */
  readonly exact: boolean;
  /** Un archivo con las unidades de `from` a `to`; menos, si se acaban antes. */
  read(from: number, to: number): Promise<AudioPart>;
}

export interface AudioPart {
  readonly bytes: Uint8Array<ArrayBuffer>;
  /** Unidades que lleva de las que se han pedido. */
  readonly units: number;
  /** Muestras que le sobran por delante. Por detrás también puede llevar de más. */
  readonly early: number;
}

/** Las muestras que son música, sin las que mete el codificador delante y detrás. */
export type Music = Pick<AudioParts, 'skip' | 'frames'>;

/** Lo que se devuelve cuando no hay nada, o no se entiende. */
export const NO_PART: AudioPart = { bytes: new Uint8Array(0), units: 0, early: 0 };

/** De dónde salen los bytes (en el navegador, de un `Blob`). */
export interface ByteSource {
  readonly size: number;
  /** Los bytes desde `offset`: menos de `length` si el archivo se acaba antes. */
  read(offset: number, length: number): Promise<Uint8Array>;
}

/** Se lee por ventanas: lo que se busca son campos de pocos bytes, casi siempre seguidos. */
export const WINDOW_BYTES = 65_536;
/** Trozos, cajas o páginas que se recorren como mucho: un archivo roto no puede dar vueltas aquí. */
export const MAX_PARTS = 4096;
export const TWO_32 = 2 ** 32;

export class Reader {
  readonly #source: ByteSource;
  #start = 0;
  #bytes: Uint8Array = new Uint8Array(0);

  constructor(source: ByteSource) {
    this.#source = source;
  }

  get size(): number {
    return this.#source.size;
  }

  /** `length` bytes desde `at`, o `null` si el archivo se acaba antes. */
  async view(at: number, length: number): Promise<DataView | null> {
    if (at + length > this.size) return null;
    if (at < this.#start || at + length > this.#start + this.#bytes.length) {
      this.#bytes = await this.#source.read(at, Math.max(length, WINDOW_BYTES));
      this.#start = at;
      if (this.#bytes.length < length) return null;
    }
    const { buffer, byteOffset } = this.#bytes;
    return new DataView(buffer, byteOffset + at - this.#start, length);
  }

  /** Copia en `target`, desde `to`, `length` bytes del archivo. */
  async copy(at: number, length: number, target: Uint8Array, to: number): Promise<boolean> {
    const view = await this.view(at, length);
    if (view) target.set(new Uint8Array(view.buffer, view.byteOffset, length), to);
    return view !== null;
  }
}

/** `length` bytes como texto ASCII: las marcas de los formatos son de cuatro letras. */
export function text(view: DataView, at: number, length = 4): string {
  let out = '';
  for (let i = at; i < at + length && i < view.byteLength; i++) {
    out += String.fromCharCode(view.getUint8(i));
  }
  return out;
}

/** Los programas de Apple apuntan en una etiqueta, tras unos ceros, lo de delante, lo de detrás y la música. */
const APPLE_TAG = /iTunSMPB.{0,16}? [\dA-F]{8} ([\dA-F]{8}) ([\dA-F]{8}) ([\dA-F]{16})/is;

/** Lo que dice esa etiqueta, si está en ese texto. `after`: las muestras que sobran por detrás. */
export function appleMusic(tags: string): (Music & { readonly after: number }) | null {
  const found = APPLE_TAG.exec(tags);
  if (!found) return null;
  const [skip = 0, after = 0, frames = 0] = found.slice(1).map((digits) => parseInt(digits, 16));
  return { skip, after, frames };
}

export const uint64 = (view: DataView, at: number, littleEndian = false) =>
  littleEndian
    ? view.getUint32(at, true) + view.getUint32(at + 4, true) * TWO_32
    : view.getUint32(at) * TWO_32 + view.getUint32(at + 4);
