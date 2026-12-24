/**
 * Un OGG de verdad con un códec de mentira, para los tests: cada paquete dice qué muestras suenan al
 * decodificarlo. Su decodificador es estricto: si una página no lleva su número, su cuenta de
 * muestras o su suma de control, falla.
 */
import { ascii, join, le16, le32, le64, zeros } from './test-files';

export interface OggMusic {
  readonly codec: 'vorbis' | 'opus';
  readonly sampleRate?: number;
  /** Muestras que añade cada paquete. En Vorbis, el primero no añade ninguna. */
  readonly packets: readonly number[];
  readonly packetBytes?: number;
  /** Una página se cierra al llegar a estos bytes, aunque parta un paquete. */
  readonly pageBytes?: number;
  /** Muestras del final que son relleno. */
  readonly extra?: number;
  /** Lo que hay en vez de las cabeceras que siguen a la primera. */
  readonly headers?: readonly Uint8Array[];
  readonly serial?: number;
  /** Por dónde iba la cuenta de muestras: distinta de cero si se empezó a grabar a media emisión. */
  readonly origin?: number;
}

export interface OggPacket {
  readonly bytes: Uint8Array;
  /** Muestras acabadas al acabar él. */
  readonly granule: number;
}

/** Muestras que quita el decodificador al principio de un Opus. */
const OPUS_SKIP = 312;
const HEADERS = { vorbis: 3, opus: 2 };

export function oggFile(music: OggMusic): { bytes: Uint8Array; frames: number } {
  const { codec, sampleRate = 48_000, packetBytes = 100, extra = 0, origin = 0 } = music;
  const skip = codec === 'opus' ? OPUS_SKIP : 0;
  const first =
    codec === 'opus'
      ? join('OpusHead', Uint8Array.of(1, 2), le16(OPUS_SKIP), le32(sampleRate), zeros(3))
      : join('\u0001vorbis', le32(0), Uint8Array.of(2), le32(sampleRate), zeros(14));
  const others =
    music.headers ??
    (codec === 'opus'
      ? [join('OpusTags', zeros(600))]
      : [join('\u0003vorbis', zeros(70_000)), join('\u0005vorbis', zeros(3000))]);
  let granule = 0;
  const packets = music.packets.map((frames, index): OggPacket => {
    const about = join(le32(index), le32(granule), le32(frames));
    granule += frames;
    return { bytes: join(about, zeros(packetBytes - about.length)), granule: origin + granule };
  });
  const total = granule - extra;
  packets.push({ ...packets.pop()!, granule: origin + total });
  const bytes = packOgg([first, ...others], packets, music.pageBytes, music.serial);
  return { bytes, frames: total - skip };
}

/** Mete unos paquetes en un OGG, detrás de los de sus cabeceras. */
export function packOgg(
  headers: readonly Uint8Array[],
  packets: readonly OggPacket[],
  pageBytes = 4096,
  serial = 77,
): Uint8Array {
  const [first, ...others] = headers.map((bytes) => ({ bytes, granule: 0 }));
  const head = [...toPages(serial, [first!], 0, 1, 2), ...toPages(serial, others, 1, Infinity)];
  return join(...head, ...toPages(serial, packets, head.length, pageBytes, 0, 4));
}

/** Reparte unos paquetes en páginas, numeradas desde `number`. */
function toPages(
  serial: number,
  packets: readonly OggPacket[],
  number: number,
  pageBytes: number,
  firstFlags = 0,
  lastFlags = 0,
): Uint8Array[] {
  const pages: Uint8Array[] = [];
  let segments: Uint8Array[] = [];
  let size = 0;
  let flags = firstFlags;
  let granule = -1;
  const close = () => {
    if (segments.length === 0) return;
    const count = granule < 0 ? new Uint8Array(8).fill(255) : le64(granule);
    const sizes = segments.map((segment) => segment.length);
    const head = join('OggS', Uint8Array.of(0, flags), count, le32(serial), le32(number++));
    pages.push(join(head, le32(0), Uint8Array.of(sizes.length, ...sizes), ...segments));
    segments = [];
    size = 0;
    granule = -1;
  };
  for (const { bytes, granule: after } of packets) {
    for (let at = 0; at <= bytes.length; at += 255) {
      if (segments.length === 0) flags = pages.length === 0 ? firstFlags : at > 0 ? 1 : 0;
      segments.push(bytes.slice(at, at + 255));
      size += segments.at(-1)!.length;
      if (at + 255 > bytes.length) granule = after;
      if (size >= pageBytes || segments.length === 255) close();
    }
  }
  close();
  pages.at(-1)?.set([flags | lastFlags], 5);
  for (const page of pages) page.set(le32(checksum(page)), 22);
  return pages;
}

/** Un CRC-32 sin reflejar, bit a bit, con el sitio de la propia suma a cero. */
function checksum(page: Uint8Array): number {
  let sum = 0;
  page.forEach((byte, i) => {
    sum ^= (i >= 22 && i < 26 ? 0 : byte) << 24;
    for (let bit = 0; bit < 8; bit++) sum = sum < 0 ? (sum << 1) ^ 0x04c1_1db7 : sum << 1;
  });
  return sum >>> 0;
}

/** Los números de las muestras que suenan, por orden. `NaN`: algo que no sonaría bien. */
export function decodeOgg(file: Uint8Array): Float32Array {
  const opus = join(file.slice(28, 36)).every((byte, i) => byte === ascii('OpusHead')[i]);
  const heard: number[] = [];
  let headers = HEADERS[opus ? 'opus' : 'vorbis'];
  let before = NaN;
  const play = (packet: Uint8Array) => {
    if (headers-- > 0) return;
    const [index = 0, start = 0, frames = 0] = new Int32Array(packet.slice(0, 12).buffer);
    // En Vorbis, el primero no suena, y los demás necesitan el que va delante.
    const right = opus || index === before + 1;
    if (opus || before >= 0) {
      for (let i = 0; i < frames; i++) heard.push(right ? start + i : NaN);
    }
    before = index;
  };
  /** Lo que se lleva de un paquete, o `null` si le falta el principio. */
  let packet: Uint8Array[] | null = [];
  for (let at = 0, number = 0; at < file.length; number++) {
    const sizes = file.subarray(at + 27, at + 27 + file[at + 26]!);
    let next = at + 27 + sizes.length;
    const page = file.slice(at, next + sizes.reduce((sum, size) => sum + size, 0));
    const view = new DataView(page.buffer);
    const flags = page[5]!;
    if (view.getUint32(0) !== 0x4f67_6753 || view.getUint32(18, true) !== number) {
      throw new Error(`La página ${number} no está en su sitio`);
    }
    if (view.getUint32(22, true) !== checksum(page)) throw new Error('Una suma no cuadra');
    if ((flags & 1) === 0) packet = [];
    else if (packet?.length === 0) packet = null;
    for (const size of sizes) {
      packet?.push(file.slice(next, next + size));
      next += size;
      if (size === 255) continue;
      if (packet) play(join(...packet));
      packet = [];
    }
    const granule = Number(view.getBigInt64(6, true));
    if ((flags & 4) !== 0) heard.length = Math.min(heard.length, granule);
    if (granule >= 0 && granule !== heard.length) throw new Error('Una cuenta no cuadra');
    at = next;
  }
  // En Opus, la cuenta lleva de más lo que se quita al principio.
  return Float32Array.from(opus ? heard.slice(OPUS_SKIP).map((x) => x - OPUS_SKIP) : heard);
}

/** ¿Empieza ahí una página? */
export const isMark = (bytes: Uint8Array, at: number) =>
  String.fromCharCode(...bytes.subarray(at, at + 4)) === 'OggS';
