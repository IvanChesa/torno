/** Archivos de audio de mentira para los tests, hechos byte a byte: cabeceras de verdad y silencio. */
import type { ByteSource } from './audio-file';

/** Un archivo en memoria que apunta lo que se le lee. */
export class MemoryFile implements ByteSource {
  readBytes = 0;
  constructor(
    readonly bytes: Uint8Array,
    readonly size = bytes.length,
  ) {}

  read(offset: number, length: number): Promise<Uint8Array> {
    const part = this.bytes.slice(offset, offset + length);
    this.readBytes += part.length;
    return Promise.resolve(part);
  }
}

export const ascii = (value: string) => Uint8Array.from(value, (letter) => letter.charCodeAt(0));
export const be32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
};
export const be16 = (value: number) => be32(value).slice(2);
export const le32 = (value: number) => be32(value).reverse();
export const le16 = (value: number) => be16(value).reverse();
export const be64 = (value: number) =>
  join(be32(Math.floor(value / 2 ** 32)), be32(value % 2 ** 32));
export const le64 = (value: number) => be64(value).reverse();
export const zeros = (length: number) => new Uint8Array(length);

export function join(...parts: readonly (Uint8Array | string)[]): Uint8Array {
  const bytes = parts.map((part) => (typeof part === 'string' ? ascii(part) : part));
  const out = new Uint8Array(bytes.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of bytes) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

export const repeat = (part: Uint8Array, times: number) =>
  join(...Array.from({ length: times }, () => part));

// --- WAV -------------------------------------------------------------------------------------------

export const wavFormat = (
  tag: number,
  { channels = 2, rate = 44_100, align = 4, perSecond = 0 } = {},
) =>
  join(
    le16(tag),
    le16(channels),
    le32(rate),
    le32(perSecond || rate * align),
    le16(align),
    le16(16),
  );

export const wavChunk = (id: string, body: Uint8Array, size = body.length) =>
  join(id, le32(size), body, zeros(body.length % 2));

export const wavFile = (...chunks: readonly Uint8Array[]) =>
  join('RIFF', le32(0), 'WAVE', ...chunks);

// --- MP3 -------------------------------------------------------------------------------------------

/** Muestras de un cuadro de MPEG 1 y lo que dura a 44,1 kHz. */
export const MP3_SAMPLES = 1152;
export const MP3_SECONDS = MP3_SAMPLES / 44_100;

/**
 * Un cuadro en silencio: 128 kbit/s, 44,1 kHz, estéreo si no se dice otra cosa. `body` va detrás de
 * la información lateral, donde los codificadores apuntan la cuenta de cuadros.
 */
export function mp3Frame(header = 0xfffb_9000, body?: Uint8Array): Uint8Array {
  const mono = ((header >>> 6) & 3) === 3;
  const first = ((header >>> 19) & 3) === 3;
  const kbps = first
    ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
    : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
  const rate = [44_100, 48_000, 32_000][(header >>> 10) & 3]! / (first ? 1 : 2);
  const samples = first ? MP3_SAMPLES : MP3_SAMPLES / 2;
  const length = Math.floor(((samples / 8) * kbps[(header >>> 12) & 15]! * 1000) / rate);
  const frame = zeros(length + ((header >>> 9) & 1));
  frame.set(be32(header));
  if (body) frame.set(body, 4 + (first ? (mono ? 17 : 32) : mono ? 9 : 17));
  return frame;
}

/** Una etiqueta ID3v2 con `size` bytes dentro. */
export function id3(size: number, flags = 0): Uint8Array {
  const digits = [21, 14, 7, 0].map((shift) => (size >> shift) & 127);
  return join('ID3', Uint8Array.of(4, 0, flags, ...digits), zeros(size));
}

// --- M4A -------------------------------------------------------------------------------------------

export function box(type: string, ...parts: readonly (Uint8Array | string)[]): Uint8Array {
  const body = join(...parts);
  return join(be32(body.length + 8), type, body);
}

export const FTYP = box('ftyp', 'M4A ', be32(0), 'M4A mp42isom');

export const mdhd = (seconds: number, scale = 44_100) =>
  box('mdhd', be32(0), be32(0), be32(0), be32(scale), be32(seconds * scale), zeros(4));

export const mdhdLong = (seconds: number, scale = 44_100) =>
  box('mdhd', be32(1 << 24), be64(0), be64(0), be32(scale), be64(seconds * scale), zeros(4));

/** La descripción de una pista de audio; `extra` son las cajas del códec. */
export const audioEntry = (codec: string, ...extra: readonly Uint8Array[]) =>
  box(
    codec,
    zeros(6),
    be16(1),
    zeros(8),
    be16(2),
    be16(16),
    zeros(4),
    be16(44_100),
    be16(0),
    ...extra,
  );

export const mp4Track = (
  kind: string,
  header: Uint8Array,
  { entry = audioEntry('mp4a'), tables = [box('stts', zeros(8))], edit = box('free') } = {},
) =>
  box(
    'trak',
    box('tkhd', zeros(84)),
    edit,
    box(
      'mdia',
      header,
      box('hdlr', zeros(8), kind, zeros(12)),
      box('minf', box('stbl', box('stsd', be32(0), be32(1), entry), ...tables)),
    ),
  );

// --- OGG -------------------------------------------------------------------------------------------

/** Una página de OGG: `granule` son las muestras acabadas hasta ella (`null`: ninguna). */
export function oggPage(
  serial: number,
  granule: number | null,
  body: Uint8Array,
  flags = 0,
): Uint8Array {
  const segments: number[] = [];
  for (let left = body.length; left >= 0; left -= 255) segments.push(Math.min(255, left));
  return join(
    'OggS',
    Uint8Array.of(0, flags),
    granule === null ? new Uint8Array(8).fill(255) : le64(granule),
    le32(serial),
    le32(0),
    le32(0),
    Uint8Array.of(segments.length, ...segments),
    body,
  );
}
