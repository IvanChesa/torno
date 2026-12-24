/** Los WAV: de 8 a 32 bits, en coma flotante, comprimidos y de más de 4 GB (RF64). */
import {
  MAX_PARTS,
  text,
  TWO_32,
  uint64,
  type AudioFile,
  type AudioFileError,
  type AudioPart,
  type AudioParts,
  type Reader,
} from './audio-file';

/** Etiquetas de los que no van comprimidos: enteros, coma flotante, ley A y ley µ. */
const UNCOMPRESSED = new Set([1, 3, 6, 7]);
const EXTENSIBLE = 0xfffe;
const MAX_FORMAT_BYTES = 64;

interface WavFormat {
  readonly tag: number;
  readonly channels: number;
  readonly sampleRate: number;
  readonly bytesPerSecond: number;
  /** Bytes de una muestra de todos los canales, o 0 si va comprimido. */
  readonly frameBytes: number;
  /** El trozo `fmt ` tal cual: las partes lo repiten. */
  readonly raw: Uint8Array<ArrayBuffer>;
}

export async function openWav(reader: Reader): Promise<AudioFile | AudioFileError> {
  let format: WavFormat | null = null;
  /** En los de más de 4 GB, el tamaño de verdad va aparte. */
  let longSize = 0;
  let at = 12;
  for (let part = 0; part < MAX_PARTS; part++) {
    const head = await reader.view(at, 8);
    if (!head) return 'damaged';
    const id = text(head, 0);
    const size = head.getUint32(4, true);
    at += 8;
    if (id === 'ds64') {
      const sizes = await reader.view(at, 16);
      if (sizes) longSize = uint64(sizes, 8, true);
    } else if (id === 'fmt ') {
      format = await readFormat(reader, at, size);
      if (!format) return 'damaged';
    } else if (id === 'data') {
      if (!format) return 'damaged';
      // Una grabación que se cortó no llegó a escribir su tamaño: es lo que quede de archivo.
      const left = reader.size - at;
      const told = size === TWO_32 - 1 && longSize > 0 ? longSize : size;
      const bytes = told > 0 && told <= left ? told : left;
      if (bytes === 0) return 'damaged';
      const { tag, channels, sampleRate, bytesPerSecond, frameBytes } = format;
      return {
        format: 'wav',
        // Enteros y coma flotante los leen todos, pero Chrome no lo dice si se le pregunta por el
        // segundo.
        mime: tag === 1 || tag === 3 ? 'audio/wav' : `audio/wav; codecs="${tag}"`,
        seconds: bytes / bytesPerSecond,
        sampleRate,
        channels,
        parts: frameBytes > 0 ? new WavParts(reader, format, at, bytes) : null,
      };
    }
    // Los trozos de tamaño impar llevan un byte de relleno.
    at += size + (size & 1);
  }
  return 'damaged';
}

async function readFormat(reader: Reader, at: number, size: number): Promise<WavFormat | null> {
  const view = size >= 16 ? await reader.view(at, Math.min(size, MAX_FORMAT_BYTES)) : null;
  if (!view) return null;
  let tag = view.getUint16(0, true);
  if (tag === EXTENSIBLE && view.byteLength >= 26) tag = view.getUint16(24, true);
  const channels = view.getUint16(2, true);
  const sampleRate = view.getUint32(4, true);
  const frameBytes = UNCOMPRESSED.has(tag) ? view.getUint16(12, true) : 0;
  const bytesPerSecond = UNCOMPRESSED.has(tag) ? sampleRate * frameBytes : view.getUint32(8, true);
  if (channels === 0 || sampleRate === 0 || bytesPerSecond === 0) return null;
  const raw = new Uint8Array(view.byteLength);
  raw.set(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
  return { tag, channels, sampleRate, bytesPerSecond, frameBytes, raw };
}

/** Cada parte, un WAV con el mismo formato y un tramo de las muestras. */
class WavParts implements AudioParts {
  readonly unit = 1;
  readonly skip = 0;
  readonly exact = true;
  readonly frames: number;
  readonly #reader: Reader;
  readonly #format: WavFormat;
  readonly #start: number;

  constructor(reader: Reader, format: WavFormat, start: number, bytes: number) {
    this.#reader = reader;
    this.#format = format;
    this.#start = start;
    this.frames = Math.floor(bytes / format.frameBytes);
  }

  async read(from: number, to: number): Promise<AudioPart> {
    const { raw, frameBytes } = this.#format;
    const units = Math.max(0, Math.min(to, this.frames) - from);
    const dataBytes = units * frameBytes;
    const head = 12 + 8 + raw.length + 8;
    const bytes = new Uint8Array(head + dataBytes);
    const view = new DataView(bytes.buffer);
    mark(bytes, 0, 'RIFF');
    view.setUint32(4, bytes.length - 8, true);
    mark(bytes, 8, 'WAVEfmt ');
    view.setUint32(16, raw.length, true);
    bytes.set(raw, 20);
    mark(bytes, head - 8, 'data');
    view.setUint32(head - 4, dataBytes, true);
    await this.#reader.copy(this.#start + from * frameBytes, dataBytes, bytes, head);
    return { bytes, units, early: 0 };
  }
}

function mark(bytes: Uint8Array, at: number, letters: string): void {
  for (let i = 0; i < letters.length; i++) bytes[at + i] = letters.charCodeAt(i);
}
