/** Los MP3 (capa III de MPEG 1, 2 y 2.5): una fila de cuadros que se decodifican casi solos. */
import {
  appleMusic,
  MAX_PARTS,
  text,
  WINDOW_BYTES,
  type AudioFile,
  type AudioFileError,
  type AudioPart,
  type AudioParts,
  type Music,
  type Reader,
} from './audio-file';

/** Lo que se lee de una vez al buscar un cuadro: el primero no puede estar más lejos. */
const SEARCH_BYTES = 262_144;
/** Cuadros seguidos que tienen que casar para creer que esto es un MP3, y lo que mide el mayor. */
const FRAMES_TO_TRUST = 3;
const MAX_FRAME_BYTES = 1441;
const SAMPLE_RATES = [44_100, 48_000, 32_000];
/** kbit/s de la capa III, en MPEG 1 y en MPEG 2 y 2.5. */
const BITRATES_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
/** Lo que no cambia de un cuadro a otro: la versión, la capa y la frecuencia. */
const SAME_STREAM = 0xfffe_0c00;
/** Cuánto puede apartarse el archivo de lo que dice medir: detrás suelen ir otras etiquetas. */
const SIZE_TOLERANCE = 1 / 16;
/** Lo que tarda en salir una muestra de cualquier decodificador de MP3. */
const DECODER_DELAY = 529;

interface Mp3Frame {
  readonly header: number;
  readonly bytes: number;
  readonly samples: number;
  readonly sampleRate: number;
  readonly channels: number;
  /** Lo que va entre la cabecera y la etiqueta de duración. */
  readonly sideInfo: number;
}

function mp3Frame(header: number): Mp3Frame | null {
  const version = (header >>> 19) & 3; // 3: MPEG 1; 2: MPEG 2; 0: MPEG 2.5
  const layer = (header >>> 17) & 3; // 1: capa III
  const bitrate = (header >>> 12) & 15;
  const rate = (header >>> 10) & 3;
  if (header >>> 21 !== 0x7ff || version === 1 || layer !== 1) return null;
  if (bitrate === 0 || bitrate === 15 || rate === 3) return null;
  const first = version === 3;
  const sampleRate = SAMPLE_RATES[rate]! / (first ? 1 : version === 2 ? 2 : 4);
  const samples = first ? 1152 : 576;
  const kbps = (first ? BITRATES_1 : BITRATES_2)[bitrate]!;
  const channels = ((header >>> 6) & 3) === 3 ? 1 : 2;
  return {
    header,
    bytes: Math.floor((samples * 125 * kbps) / sampleRate) + ((header >>> 9) & 1),
    samples,
    sampleRate,
    channels,
    sideInfo: first ? (channels === 1 ? 17 : 32) : channels === 1 ? 9 : 17,
  };
}

/**
 * `enoughSeconds`: hay MP3 que no dicen cuánto duran y hay que recorrerlos; al pasar de aquí se deja
 * de contar, porque ya se sabe que no cabe.
 */
export async function openMp3(
  reader: Reader,
  enoughSeconds: number,
): Promise<AudioFile | AudioFileError> {
  const tagsEnd = await skipTags(reader);
  const first = await findFrame(reader, tagsEnd);
  // Con sus etiquetas delante, quería ser un MP3; sin ellas, puede ser cualquier cosa.
  if (first < 0) return tagsEnd > 0 ? 'damaged' : 'format';
  const frame = mp3Frame((await reader.view(first, 4))!.getUint32(0))!;
  const { samples, sampleRate, channels } = frame;
  const told = await readCount(reader, first, frame);
  const parts = new Mp3Parts(reader, frame, told ? first + frame.bytes : first);
  // Si no dice cuántos cuadros hay, o no casa con el tamaño, se cuentan.
  const count =
    told?.count ?? (await parts.find(Math.ceil((enoughSeconds * sampleRate) / samples) + 1));
  const music = told?.music ?? (await readAppleTag(reader, tagsEnd, count * samples));
  if (music) ({ skip: parts.skip, frames: parts.frames } = music);
  return {
    format: 'mp3',
    mime: 'audio/mpeg',
    seconds: (count * samples) / sampleRate,
    sampleRate,
    channels,
    parts,
  };
}

/** Dónde acaban las etiquetas ID3v2 del principio: puede haber varias, con la carátula dentro. */
async function skipTags(reader: Reader): Promise<number> {
  let at = 0;
  for (let part = 0; part < MAX_PARTS; part++) {
    const head = await reader.view(at, 10);
    if (!head || text(head, 0, 3) !== 'ID3') break;
    let size = 0;
    for (let i = 6; i < 10; i++) size = size * 128 + (head.getUint8(i) & 127);
    const footer = head.getUint8(5) & 16 ? 10 : 0;
    at += 10 + size + footer;
  }
  return at;
}

/** De qué música es un cuadro. */
const streamOf = (header: number) => (header & SAME_STREAM) >>> 0;

/**
 * El primer cuadro desde `from`, en lo que se lee de una vez: el que va seguido de otros que casan
 * con él. −1 si no hay ninguno, o ninguno de esa música.
 */
async function findFrame(reader: Reader, from: number, stream?: number): Promise<number> {
  const length = Math.min(SEARCH_BYTES, reader.size - from);
  const view = length >= 4 ? await reader.view(from, length) : null;
  if (!view) return -1;
  for (let i = 0; i + 4 <= length; i++) {
    if (view.getUint8(i) !== 0xff) continue;
    let frame = mp3Frame(view.getUint32(i));
    if (!frame) continue;
    const found = streamOf(frame.header);
    if (stream !== undefined && found !== stream) continue;
    for (let at = i, count = 0; frame && count < FRAMES_TO_TRUST; count++) {
      at += frame.bytes;
      if (at + 4 > length) {
        // Si se acaba el archivo, con lo que ya casa basta. Si solo se acaba lo leído, no.
        if (from + length < reader.size) frame = null;
        break;
      }
      const next = view.getUint32(at);
      frame = streamOf(next) === found ? mp3Frame(next) : null;
    }
    if (frame) return from + i;
  }
  return -1;
}

/** Lo que dice el primer cuadro cuando no lleva música, sino la cuenta de los demás. */
interface Mp3Count {
  /**
   * Cuadros de música, o `null` si no lo dice o no casa con el tamaño del archivo: detrás hay otro
   * pegado, o se cortó al bajarlo.
   */
  readonly count: number | null;
  /** Lo que es música, si dice lo que mete el codificador. */
  readonly music: Music | null;
}

async function readCount(
  reader: Reader,
  first: number,
  { bytes, samples, sideInfo }: Mp3Frame,
): Promise<Mp3Count | null> {
  const size = reader.size - first;
  const view = await reader.view(first, Math.min(bytes, size));
  if (!view) return null;
  const at32 = (at: number) => (at + 4 <= view.byteLength ? view.getUint32(at) : 0);
  const countOf = (frames: number, told: number) => {
    const fits = Math.abs(size - told) <= SIZE_TOLERANCE * told;
    return fits && size <= MAX_FRAME_BYTES * frames ? frames : null;
  };
  // La etiqueta de Xing y LAME va detrás de la información lateral (y de la suma de control, si hay).
  for (const at of [4 + sideInfo, 6 + sideInfo]) {
    const mark = text(view, at);
    if (mark !== 'Xing' && mark !== 'Info') continue;
    const has = at32(at + 4);
    // Cuatro campos que pueden estar o no: cuadros, bytes, índice y calidad.
    let lame = at + 8;
    [4, 4, 100, 4].forEach((length, bit) => (lame += has & (1 << bit) ? length : 0));
    const count = (has & 3) === 3 ? countOf(at32(at + 8), at32(at + 12)) : null;
    if (!/^(LAME|Lav[cf])/.test(text(view, lame))) return { count, music: null };
    const gaps = at32(lame + 21) >>> 8;
    const delay = gaps >>> 12;
    const frames = count === null ? Infinity : count * samples - delay - (gaps & 0xfff);
    return { count, music: { skip: delay + DECODER_DELAY, frames: Math.max(1, frames) } };
  }
  if (text(view, 36) !== 'VBRI') return null;
  return { count: countOf(at32(36 + 14), at32(36 + 10)), music: null };
}

/** En los de Apple (Logic, iTunes) va con las etiquetas del principio. Si no cuadra, lo han cortado. */
async function readAppleTag(reader: Reader, end: number, samples: number): Promise<Music | null> {
  const length = Math.min(end, WINDOW_BYTES);
  const view = length > 0 ? await reader.view(0, length) : null;
  const music = view && appleMusic(text(view, 0, length));
  if (!music || music.skip + music.frames + music.after !== samples) return null;
  return { skip: music.skip + DECODER_DELAY, frames: music.frames };
}

/** Cada parte, unos cuantos cuadros seguidos. Se van buscando a medida que se piden. */
class Mp3Parts implements AudioParts {
  readonly unit: number;
  skip = 0;
  frames = Infinity;
  readonly exact = true;
  readonly #reader: Reader;
  readonly #stream: number;
  /** Dónde empieza cada cuadro encontrado, y lo que mide. */
  readonly #offsets: number[] = [];
  readonly #sizes: number[] = [];
  /** Dónde toca buscar el siguiente, o −1 si ya no hay más. */
  #next: number;

  constructor(reader: Reader, frame: Mp3Frame, start: number) {
    this.#reader = reader;
    this.unit = frame.samples;
    this.#stream = streamOf(frame.header);
    this.#next = start;
  }

  /** Busca cuadros hasta tener `count`, y dice cuántos hay. */
  async find(count: number): Promise<number> {
    while (this.#offsets.length < count && this.#next >= 0) {
      const at = this.#next;
      const size = await this.#sizeAt(at);
      if (size > 0) {
        this.#offsets.push(at);
        this.#sizes.push(size);
        this.#next = at + size;
      } else {
        // Un tramo roto, las etiquetas de otro archivo pegado (con su carátula) o lo que va detrás de
        // la música: si hay más cuadros como estos, se sigue.
        const step = SEARCH_BYTES - (FRAMES_TO_TRUST + 1) * MAX_FRAME_BYTES;
        let again = -1;
        for (let from = at + 1; again < 0 && from < this.#reader.size; from += step) {
          again = await findFrame(this.#reader, from, this.#stream);
        }
        this.#next = again >= 0 && (await this.#sizeAt(again)) > 0 ? again : -1;
      }
    }
    return this.#offsets.length;
  }

  /** Lo que mide el cuadro que empieza ahí: 0 si no hay ninguno entero, o es de otra música. */
  async #sizeAt(at: number): Promise<number> {
    const header = (await this.#reader.view(at, 4))?.getUint32(0) ?? 0;
    const frame = streamOf(header) === this.#stream ? mp3Frame(header) : null;
    return frame && at + frame.bytes <= this.#reader.size ? frame.bytes : 0;
  }

  async read(from: number, to: number): Promise<AudioPart> {
    const end = Math.min(to, await this.find(to));
    let length = 0;
    for (let i = from; i < end; i++) length += this.#sizes[i]!;
    const bytes = new Uint8Array(length);
    let at = 0;
    for (let i = from; i < end; i++) {
      await this.#reader.copy(this.#offsets[i]!, this.#sizes[i]!, bytes, at);
      at += this.#sizes[i]!;
    }
    return { bytes, units: Math.max(0, end - from), early: 0 };
  }
}
