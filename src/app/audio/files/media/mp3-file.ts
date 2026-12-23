/** Los MP3 (capa III de MPEG 1, 2 y 2.5): una fila de cuadros que se decodifican casi solos. */
import {
  MAX_PARTS,
  text,
  type AudioFile,
  type AudioFileError,
  type AudioPart,
  type AudioParts,
  type Reader,
} from './audio-file';

/** Hasta dónde se busca el primer cuadro después de las etiquetas. */
const SEARCH_BYTES = 262_144;
/** Cuadros seguidos que tienen que casar para creer que esto es un MP3. */
const FRAMES_TO_TRUST = 3;
const SAMPLE_RATES = [44_100, 48_000, 32_000];
/** kbit/s de la capa III, en MPEG 1 y en MPEG 2 y 2.5. */
const BITRATES_1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
/** Lo que no cambia de un cuadro a otro: la versión, la capa y la frecuencia. */
const SAME_STREAM = 0xfffe_0c00;
/** Un MP3 no pasa de 320 kbit/s: con su tamaño se sabe cuánto dura como poco. */
const MAX_BYTES_PER_SECOND = 40_000;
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
  const seconds = (count: number) => (count * samples) / sampleRate;
  const told = await readCount(reader, first, frame);
  const parts = new Mp3Parts(reader, frame, told ? first + frame.bytes : first, told);
  // Una cuenta que no cuadra con el tamaño (dos archivos pegados, por ejemplo) no vale.
  const atLeast = (reader.size - first) / MAX_BYTES_PER_SECOND;
  const trusted = told !== null && told.count > 0 && atLeast <= 1.25 * seconds(told.count);
  const count = trusted
    ? told.count
    : await parts.find(Math.ceil((enoughSeconds * sampleRate) / samples) + 1);
  return {
    format: 'mp3',
    mime: 'audio/mpeg',
    seconds: seconds(count),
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

/** El primer cuadro desde `from`, o −1: el que va seguido de otros que casan con él. */
async function findFrame(reader: Reader, from: number): Promise<number> {
  const length = Math.min(SEARCH_BYTES, reader.size - from);
  const view = length >= 4 ? await reader.view(from, length) : null;
  if (!view) return -1;
  for (let i = 0; i + 4 <= length; i++) {
    if (view.getUint8(i) !== 0xff) continue;
    const first = mp3Frame(view.getUint32(i));
    if (!first) continue;
    let at = i;
    let frame: Mp3Frame | null = first;
    for (let count = 0; frame && count < FRAMES_TO_TRUST; count++) {
      at += frame.bytes;
      // Se acaba el archivo (o lo leído): con lo que ya casa, basta.
      if (at + 4 > length) return from + i;
      const next = view.getUint32(at);
      frame = (next & SAME_STREAM) === (first.header & SAME_STREAM) ? mp3Frame(next) : null;
    }
    if (frame) return from + i;
  }
  return -1;
}

/** Lo que dice el primer cuadro cuando no lleva música, sino la cuenta de los demás. */
interface Mp3Count {
  /** Cuadros de música, o 0 si no lo dice. */
  readonly count: number;
  /** Muestras que mete el codificador delante y detrás, o −1 si no lo dice. */
  readonly delay: number;
  readonly padding: number;
}

async function readCount(
  reader: Reader,
  first: number,
  { bytes, sideInfo }: Mp3Frame,
): Promise<Mp3Count | null> {
  const view = await reader.view(first, Math.min(bytes, reader.size - first));
  if (!view) return null;
  const at32 = (at: number) => (at + 4 <= view.byteLength ? view.getUint32(at) : 0);
  // La etiqueta de Xing y LAME va detrás de la información lateral (y de la suma de control, si hay).
  for (const at of [4 + sideInfo, 6 + sideInfo]) {
    const mark = text(view, at);
    if (mark !== 'Xing' && mark !== 'Info') continue;
    const has = at32(at + 4);
    // Cuatro campos que pueden estar o no: cuadros, bytes, índice y calidad.
    let lame = at + 8;
    [4, 4, 100, 4].forEach((size, bit) => (lame += has & (1 << bit) ? size : 0));
    const gaps = /^(LAME|Lav[cf])/.test(text(view, lame)) ? at32(lame + 21) >>> 8 : -1;
    return {
      count: has & 1 ? at32(at + 8) : 0,
      delay: gaps < 0 ? -1 : gaps >>> 12,
      padding: gaps < 0 ? -1 : gaps & 0xfff,
    };
  }
  return text(view, 36) === 'VBRI' ? { count: at32(36 + 14), delay: -1, padding: -1 } : null;
}

/** Cada parte, unos cuantos cuadros seguidos. Se van buscando a medida que se piden. */
class Mp3Parts implements AudioParts {
  readonly unit: number;
  readonly skip: number;
  readonly frames: number;
  readonly exact = true;
  readonly #reader: Reader;
  readonly #stream: number;
  /** Dónde empieza cada cuadro encontrado, y lo que mide. */
  readonly #offsets: number[] = [];
  readonly #sizes: number[] = [];
  /** Dónde toca buscar el siguiente, o −1 si ya no hay más. */
  #next: number;

  constructor(reader: Reader, frame: Mp3Frame, start: number, told: Mp3Count | null) {
    this.#reader = reader;
    this.unit = frame.samples;
    this.#stream = (frame.header & SAME_STREAM) >>> 0;
    this.#next = start;
    const gapless = told !== null && told.count > 0 && told.delay >= 0;
    this.skip = gapless ? told.delay + DECODER_DELAY : 0;
    this.frames = gapless
      ? Math.max(1, told.count * frame.samples - told.delay - told.padding)
      : Infinity;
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
        // Un tramo roto, o lo que va detrás de la música: si hay más cuadros como estos, se sigue.
        const again = await findFrame(this.#reader, at + 1);
        this.#next = again >= 0 && (await this.#sizeAt(again)) > 0 ? again : -1;
      }
    }
    return this.#offsets.length;
  }

  /** Lo que mide el cuadro que empieza ahí: 0 si no hay ninguno entero, o es de otra música. */
  async #sizeAt(at: number): Promise<number> {
    const header = (await this.#reader.view(at, 4))?.getUint32(0) ?? 0;
    const frame = (header & SAME_STREAM) >>> 0 === this.#stream ? mp3Frame(header) : null;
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
