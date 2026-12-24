/** Los OGG, con Vorbis o con Opus: páginas con paquetes dentro, y en cada una, cuántas muestras van. */
import {
  NO_PART,
  text,
  TWO_32,
  uint64,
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
/** Las muestras que da un paquete, como mucho: 120 ms de Opus. En Vorbis son menos. */
const MAX_PACKET_FRAMES = 5760;
/** Una parte puede llevar de más, como mucho, lo que se ha pedido. */
const MAX_STRETCH = 2;
/**
 * En seis minutos, una cada 2,4 ms: menos de lo que dura el paquete más corto de Opus. Lo corriente
 * son de tres a cincuenta por segundo.
 */
const MAX_PAGES = 150_000;
/** Lo que se mira de una vez al buscar una página. Cabe en lo que ya se ha leído: no se relee. */
const SEARCH_BYTES = 4096;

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

/** Una música, con sus cabeceras. Los archivos que graba una radio llevan varias, una tras otra. */
interface OggLink {
  readonly stream: OggStream;
  readonly serial: number;
  /** Paquetes de cabecera que faltan por pasar. */
  headers: number;
  /** Donde empieza su cuenta de muestras y por dónde va (0: aún no ha empezado). */
  start: number;
  end: number;
  /** Los paquetes de su primera página con cuenta. */
  packets: number;
}

const secondsOf = ({ stream, start, end }: OggLink) =>
  Math.max(0, end - start - stream.skip) / stream.sampleRate;

/**
 * Recorre las páginas: es la única forma de saber cuánto dura y si se puede partir. Al pasar de
 * `enoughSeconds` lo deja, porque ya se sabe que no cabe.
 */
export async function openOgg(
  reader: Reader,
  enoughSeconds: number,
): Promise<AudioFile | AudioFileError> {
  const pages: OggPage[] = [];
  const headers = { pages: 0, bytes: 0 };
  /** ¿Es una sola música, entera, sin nada por medio y con la cuenta empezada de cero? */
  let plain = true;
  let first: OggLink | null = null;
  let link: OggLink | null = null;
  /** Lo que duran las músicas anteriores a la de ahora. */
  let before = 0;
  for (let at = 0; !link || before + secondsOf(link) <= enoughSeconds;) {
    const page = await readPage(reader, at);
    if (!page) {
      // Se acaba, o está roto. Si hay más páginas detrás, el navegador sabrá qué hacer con él.
      const next = at > 0 ? await findPage(reader, at + 1) : -1;
      if (next < 0) break;
      plain = false;
      at = next;
      continue;
    }
    at += page.bytes;
    if ((page.flags & FIRST) !== 0) {
      const stream = await readStream(reader, page);
      if (stream && (!link || link.end > 0)) {
        if (link) before += secondsOf(link);
        const { headers } = stream;
        link = { stream, serial: page.serial, headers, start: 0, end: 0, packets: 0 };
        first ??= link;
      }
      // Otra pista a la vez (la de un vídeo, por ejemplo), u otra música detrás.
      if (link !== first || !stream) plain = false;
    } else if (!link) {
      return 'format';
    }
    if (page.serial !== link?.serial) {
      plain = false;
      continue;
    }
    if (link.headers > 0) {
      link.headers -= page.packets;
      headers.pages++;
      headers.bytes = at;
      // La música empieza siempre en una página nueva.
      if (link.headers < 0 || page.granule > 0) plain = false;
    } else {
      if (pages.push(page) > MAX_PAGES) return 'damaged';
    }
    if (page.granule <= 0) continue;
    if (link.end === 0) {
      // Grabado a media emisión, la cuenta no empieza de cero sino, como mucho, esto antes.
      link.start = Math.max(0, page.granule - page.packets * MAX_PACKET_FRAMES);
      link.packets = page.packets;
    } else if (link.start > 0 && link.packets > 0) {
      // Con la segunda página ya se sabe cuánto da un paquete.
      const packet = Math.max(0, page.granule - link.end) / page.packets;
      link.start = Math.max(link.start, link.end - link.packets * packet);
      link.packets = 0;
    }
    if (link.start > 0) plain = false;
    link.end = page.granule;
  }
  const seconds = link ? before + secondsOf(link) : 0;
  if (!first || !(seconds > 0 && seconds < Infinity)) return 'damaged';
  const { stream, end } = first;
  return {
    format: 'ogg',
    mime: `audio/ogg; codecs="${stream.codec}"`,
    seconds,
    sampleRate: stream.sampleRate,
    channels: stream.channels,
    parts: plain ? new OggParts(reader, stream, headers, pages, end - stream.skip) : null,
  };
}

/** Lo que lleva una pista, si es de sonido y se entiende. */
async function readStream(reader: Reader, page: OggPage): Promise<OggStream | null> {
  const { byte } = bodyOf(page);
  const packet = await reader.view(page.at + byte, page.bytes - byte);
  return packet && oggStream(packet);
}

/** La primera página desde ahí, o −1. */
async function findPage(reader: Reader, from: number): Promise<number> {
  for (let start = from; start + HEADER_BYTES <= reader.size; start += SEARCH_BYTES - 3) {
    const view = await reader.view(start, Math.min(SEARCH_BYTES, reader.size - start));
    if (!view) return -1;
    for (let i = 0; i + 4 <= view.byteLength; i++) {
      if (view.getUint8(i) === 0x4f && view.getUint32(i) === PAGE_MARK) return start + i;
    }
  }
  return -1;
}

/** Lo que ocupan las cabeceras. */
interface OggHeaders {
  readonly pages: number;
  readonly bytes: number;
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
  /** Las que llevan música. */
  readonly #pages: readonly OggPage[];

  constructor(
    reader: Reader,
    stream: OggStream,
    headers: OggHeaders,
    pages: readonly OggPage[],
    frames: number,
  ) {
    this.#reader = reader;
    this.#stream = stream;
    this.#headers = headers;
    this.#pages = pages;
    this.frames = frames;
  }

  async read(from: number, to: number): Promise<AudioPart> {
    const units = Math.min(to, this.frames) - from;
    if (units <= 0) return NO_PART;
    const end = from + units + this.#stream.skip;
    const last = this.#pages.findIndex(({ granule }) => granule >= end);
    let first = last;
    while (first > 0 && !this.#canCut(first, from)) first--;
    // Lo que suena detrás de una página empieza en su cuenta. En Opus también: lo que quita el
    // decodificador al empezar es justo lo que esa cuenta lleva de más.
    const start = first > 0 ? this.#pages[first - 1]!.granule : 0;
    if (this.#pages[last]!.granule - start > MAX_STRETCH * (to - from)) return NO_PART;
    return { bytes: await this.#cut(first, last, start), units, early: from - start };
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
