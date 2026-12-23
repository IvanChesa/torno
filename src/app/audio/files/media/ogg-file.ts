/** Los OGG, con Vorbis o con Opus: páginas con paquetes dentro, y en cada una, cuántas muestras van. */
import {
  MAX_PARTS,
  NO_PART,
  text,
  TWO_32,
  uint64,
  WINDOW_BYTES,
  type AudioFile,
  type AudioFileError,
  type AudioPart,
  type AudioParts,
  type Reader,
} from './audio-file';

const PAGE_MARK = 0x4f67_6753; // «OggS»
const HEADER_BYTES = 27;
/** Un paquete va en segmentos de este tamaño, y el que mide menos es el último. */
const SEGMENT_BYTES = 255;
/** Marcas de una página: empieza con lo que falta de un paquete, y es la primera de su pista. */
const CONTINUED = 1;
const FIRST = 2;
/** Ventanas que se buscan desde el final: la última página está siempre cerca. */
const TAIL_WINDOWS = 64;
/** Una parte puede llevar de más, como mucho, lo que se ha pedido. */
const MAX_STRETCH = 2;

/** Un sitio de una página, entre dos segmentos: los que quedan delante, y dónde siguen sus bytes. */
interface Place {
  readonly segment: number;
  readonly byte: number;
}

interface OggPage {
  readonly at: number;
  readonly segments: number;
  /** Lo que mide entera, con su cabecera. */
  readonly bytes: number;
  readonly flags: number;
  readonly serial: number;
  /** Muestras acabadas hasta ella, o −1 si en ella no acaba ningún paquete. */
  readonly granule: number;
  /** Paquetes que acaban en ella. */
  readonly packets: number;
  /** Dónde empieza el último de ellos (`null`: en otra página), y dónde acaba. */
  readonly last: Place | null;
  readonly rest: Place | null;
}

const bodyOf = (page: { readonly segments: number }): Place => ({
  segment: 0,
  byte: HEADER_BYTES + page.segments,
});

interface OggStream {
  readonly codec: 'vorbis' | 'opus';
  readonly channels: number;
  readonly sampleRate: number;
  /** Muestras del principio que no suenan. */
  readonly skip: number;
  /** Paquetes de cabecera que van delante de la música. */
  readonly headers: number;
}

async function readPage(reader: Reader, at: number): Promise<OggPage | null> {
  const view = await reader.view(at, HEADER_BYTES);
  if (!view || view.getUint32(0) !== PAGE_MARK) return null;
  const segments = view.getUint8(26);
  const sizes = await reader.view(at + HEADER_BYTES, segments);
  if (!sizes) return null;
  const flags = view.getUint8(5);
  let bytes = HEADER_BYTES + segments;
  let packets = 0;
  let last: Place | null = null;
  let rest = (flags & CONTINUED) === 0 ? bodyOf({ segments }) : null;
  for (let i = 0; i < segments; i++) {
    const size = sizes.getUint8(i);
    bytes += size;
    if (size === SEGMENT_BYTES) continue;
    packets++;
    last = rest;
    rest = { segment: i + 1, byte: bytes };
  }
  if (at + bytes > reader.size) return null;
  const granule = packets > 0 ? granuleAt(view, 6) : -1;
  return { at, segments, bytes, flags, serial: view.getUint32(14), granule, packets, last, rest };
}

/** La cuenta de muestras de una página. Todo a unos: en ella no acaba ningún paquete. */
const granuleAt = (view: DataView, at: number) =>
  view.getUint32(at + 4, true) < TWO_32 / 2 ? uint64(view, at, true) : -1;

/** Qué lleva una pista, por su primer paquete. */
function oggStream(packet: DataView): OggStream | null {
  if (packet.byteLength >= 16 && text(packet, 0, 7) === '\u0001vorbis') {
    const channels = packet.getUint8(11);
    const sampleRate = packet.getUint32(12, true);
    return { codec: 'vorbis', channels, sampleRate, skip: 0, headers: 3 };
  }
  if (packet.byteLength >= 12 && text(packet, 0, 8) === 'OpusHead') {
    // Opus cuenta siempre a 48 kHz, venga de donde venga.
    const channels = packet.getUint8(9);
    const skip = packet.getUint16(10, true);
    return { codec: 'opus', channels, sampleRate: 48_000, skip, headers: 2 };
  }
  return null;
}

export async function openOgg(reader: Reader): Promise<AudioFile | AudioFileError> {
  let at = 0;
  // Las pistas (una, salvo en los vídeos) se presentan en las primeras páginas.
  for (let part = 0; part < MAX_PARTS; part++) {
    const page = await readPage(reader, at);
    if (!page) return 'damaged';
    if ((page.flags & FIRST) === 0) return 'format';
    const { byte } = bodyOf(page);
    const packet = await reader.view(at + byte, page.bytes - byte);
    if (!packet) return 'damaged';
    const stream = oggStream(packet);
    if (stream) {
      const { codec, channels, sampleRate, skip } = stream;
      const frames = (await lastGranule(reader, page.serial)) - skip;
      if (!(frames > 0) || sampleRate === 0 || channels === 0) return 'damaged';
      const headers = await readHeaders(reader, stream, page.serial);
      return {
        format: 'ogg',
        mime: `audio/ogg; codecs="${codec}"`,
        seconds: frames / sampleRate,
        sampleRate,
        channels,
        parts: headers && new OggParts(reader, stream, headers, page.serial, frames),
      };
    }
    at += page.bytes;
  }
  return 'damaged';
}

/** La cuenta de muestras de la última página de una pista (0 si no la hay). */
async function lastGranule(reader: Reader, serial: number): Promise<number> {
  let end = reader.size;
  for (let i = 0; i < TAIL_WINDOWS && end >= HEADER_BYTES; i++) {
    const from = Math.max(0, end - WINDOW_BYTES);
    const view = await reader.view(from, end - from);
    if (!view) return 0;
    for (let at = view.byteLength - HEADER_BYTES; at >= 0; at--) {
      if (view.getUint8(at) !== 0x4f || view.getUint32(at) !== PAGE_MARK) continue;
      if (view.getUint8(at + 4) !== 0 || view.getUint32(at + 14) !== serial) continue;
      const granule = granuleAt(view, at + 6);
      if (granule >= 0) return granule;
    }
    if (from === 0) return 0;
    // Una cabecera puede haber quedado partida entre dos ventanas.
    end = from + HEADER_BYTES - 1;
  }
  return 0;
}

interface OggHeaders {
  readonly pages: number;
  readonly bytes: number;
}

/**
 * Lo que ocupan las cabeceras: la música empieza siempre en una página nueva. `null` si no están como
 * toca, o si por medio va otra pista: ese archivo solo se puede entero.
 */
async function readHeaders(
  reader: Reader,
  stream: OggStream,
  serial: number,
): Promise<OggHeaders | null> {
  let left = stream.headers;
  let bytes = 0;
  for (let pages = 1; pages < MAX_PARTS; pages++) {
    const page = await readPage(reader, bytes);
    if (page?.serial !== serial) return null;
    bytes += page.bytes;
    left -= page.packets;
    if (left <= 0) return left === 0 ? { pages, bytes } : null;
  }
  return null;
}

/**
 * Las cabeceras y unas páginas seguidas son otro OGG, con la cuenta de muestras empezada de cero. Pero
 * las páginas no empiezan donde se pide: cada parte dice cuántas muestras le sobran por delante.
 */
class OggParts implements AudioParts {
  readonly unit = 1;
  readonly skip = 0;
  readonly exact = false;
  readonly frames: number;
  readonly #reader: Reader;
  readonly #stream: OggStream;
  readonly #headers: OggHeaders;
  readonly #serial: number;
  /** Las páginas con música que se han encontrado, y dónde empieza la siguiente. */
  readonly #pages: OggPage[] = [];
  #next: number;

  constructor(
    reader: Reader,
    stream: OggStream,
    headers: OggHeaders,
    serial: number,
    frames: number,
  ) {
    this.#reader = reader;
    this.#stream = stream;
    this.#headers = headers;
    this.#serial = serial;
    this.#next = headers.bytes;
    this.frames = frames;
  }

  async read(from: number, to: number): Promise<AudioPart> {
    const units = Math.min(to, this.frames) - from;
    const last = units > 0 ? await this.#reach(from + units) : -1;
    if (last < 0) return NO_PART;
    let first = last;
    while (first > 0 && !this.#canCut(first, from)) first--;
    // Lo que suena detrás de una página empieza en su cuenta. En Opus también: lo que quita el
    // decodificador al empezar es justo lo que esa cuenta lleva de más.
    const start = first > 0 ? this.#pages[first - 1]!.granule : 0;
    if (this.#pages[last]!.granule - start > MAX_STRETCH * (to - from)) return NO_PART;
    return { bytes: await this.#cut(first, last, start), units, early: from - start };
  }

  /** La página en la que acaba esa muestra, o −1 si no se llega: algo está roto. */
  async #reach(frame: number): Promise<number> {
    for (let i = 0; ; i++) {
      if (i === this.#pages.length) {
        const page = await readPage(this.#reader, this.#next);
        if (page?.serial !== this.#serial) return -1;
        this.#pages.push(page);
        this.#next += page.bytes;
      }
      if (this.#pages[i]!.granule - this.#stream.skip >= frame) return i;
    }
  }

  /** ¿Se puede empezar en esta página? Hay que saber qué muestra es, y que no sea después de `from`. */
  #canCut(page: number, from: number): boolean {
    const before = this.#pages[page - 1]!;
    return before.granule >= 0 && before.granule <= from && this.#leadIn(before) !== null;
  }

  /**
   * Para empezar en una página hace falta el final de la de antes: lo que lleve del paquete que se
   * quedó a medias y, en Vorbis, el último entero, que sin él no suena el siguiente.
   */
  #leadIn({ last, rest }: OggPage): Place | null {
    return this.#stream.codec === 'vorbis' ? last : rest;
  }

  /** Un OGG con las cabeceras y las páginas de `first` a `last`, que empieza en la muestra `start`. */
  async #cut(first: number, last: number, start: number): Promise<Uint8Array<ArrayBuffer>> {
    const slices = this.#pages.slice(first, last + 1).map((page) => ({
      page,
      from: bodyOf(page),
      granule: page.granule < 0 ? -1 : page.granule - start,
    }));
    const before = first > 0 ? this.#pages[first - 1]! : null;
    const from = before && this.#leadIn(before);
    if (before && from && from.segment < before.segments) {
      const granule = this.#stream.codec === 'vorbis' ? 0 : -1;
      slices.unshift({ page: before, from, granule });
    }
    const { bytes: headerBytes, pages: headerPages } = this.#headers;
    const sizeOf = ({ page, from }: (typeof slices)[number]) =>
      HEADER_BYTES + (page.segments - from.segment) + (page.bytes - from.byte);
    const out = new Uint8Array(slices.reduce((sum, slice) => sum + sizeOf(slice), headerBytes));
    await this.#reader.copy(0, headerBytes, out, 0);
    let at = headerBytes;
    for (const [i, slice] of slices.entries()) {
      const { page, from, granule } = slice;
      const target = out.subarray(at, (at += sizeOf(slice)));
      const segments = page.segments - from.segment;
      const table = page.at + HEADER_BYTES + from.segment;
      await this.#reader.copy(page.at, HEADER_BYTES, target, 0);
      await this.#reader.copy(table, segments, target, HEADER_BYTES);
      const body = HEADER_BYTES + segments;
      await this.#reader.copy(page.at + from.byte, page.bytes - from.byte, target, body);
      if (from.segment > 0) target[5] = 0;
      target[HEADER_BYTES - 1] = segments;
      seal(target, headerPages + i, granule);
    }
    return out;
  }
}

/** El resto de cada byte en la suma de control de las páginas: un CRC-32 sin reflejar. */
const SUMS = Int32Array.from({ length: 256 }, (_, byte) => {
  let sum = byte << 24;
  for (let bit = 0; bit < 8; bit++) sum = (sum << 1) ^ (sum < 0 ? 0x04c1_1db7 : 0);
  return sum;
});

/** Pone a una página su cuenta de muestras, su número y la suma de control que le toca. */
function seal(page: Uint8Array<ArrayBuffer>, number: number, granule: number): void {
  const view = new DataView(page.buffer, page.byteOffset);
  view.setBigInt64(6, BigInt(granule), true);
  view.setUint32(18, number, true);
  view.setUint32(22, 0);
  let sum = 0;
  for (const byte of page) sum = (sum << 8) ^ SUMS[(sum >>> 24) ^ byte]!;
  view.setInt32(22, sum, true);
}
