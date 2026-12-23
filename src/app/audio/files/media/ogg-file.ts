/** Los OGG, con Vorbis o con Opus. Se decodifican enteros. */
import {
  MAX_PARTS,
  text,
  TWO_32,
  uint64,
  WINDOW_BYTES,
  type AudioFile,
  type AudioFileError,
  type Reader,
} from './audio-file';

const PAGE_MARK = 0x4f67_6753; // «OggS»
const HEADER_BYTES = 27;
/** Ventanas que se buscan desde el final: la última página está siempre cerca. */
const TAIL_WINDOWS = 64;

interface OggStream {
  readonly codec: 'vorbis' | 'opus';
  readonly channels: number;
  readonly sampleRate: number;
  /** Muestras del principio que no suenan. */
  readonly skip: number;
}

/** Qué lleva una pista, por su primer paquete. */
function oggStream(packet: DataView): OggStream | null {
  if (packet.byteLength >= 16 && text(packet, 0, 7) === '\u0001vorbis') {
    const channels = packet.getUint8(11);
    const sampleRate = packet.getUint32(12, true);
    return { codec: 'vorbis', channels, sampleRate, skip: 0 };
  }
  if (packet.byteLength >= 12 && text(packet, 0, 8) === 'OpusHead') {
    // Opus cuenta siempre a 48 kHz, venga de donde venga.
    const skip = packet.getUint16(10, true);
    return { codec: 'opus', channels: packet.getUint8(9), sampleRate: 48_000, skip };
  }
  return null;
}

export async function openOgg(reader: Reader): Promise<AudioFile | AudioFileError> {
  let at = 0;
  // Las pistas (una, salvo en los vídeos) se presentan en las primeras páginas.
  for (let part = 0; part < MAX_PARTS; part++) {
    const page = await reader.view(at, HEADER_BYTES);
    if (!page || page.getUint32(0) !== PAGE_MARK) return 'damaged';
    if ((page.getUint8(5) & 2) === 0) return 'format';
    const serial = page.getUint32(14);
    const segments = page.getUint8(26);
    at += HEADER_BYTES + segments;
    const sizes = await reader.view(at - segments, segments);
    if (!sizes) return 'damaged';
    let length = 0;
    for (let i = 0; i < segments; i++) length += sizes.getUint8(i);
    const packet = await reader.view(at, length);
    if (!packet) return 'damaged';
    const stream = oggStream(packet);
    if (stream) {
      const { codec, channels, sampleRate, skip } = stream;
      const frames = (await lastGranule(reader, serial)) - skip;
      if (!(frames > 0) || sampleRate === 0 || channels === 0) return 'damaged';
      return {
        format: 'ogg',
        mime: `audio/ogg; codecs="${codec}"`,
        seconds: frames / sampleRate,
        sampleRate,
        channels,
        parts: null,
      };
    }
    at += length;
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
      // Todo a unos: en esa página no acaba ningún paquete.
      if (view.getUint32(at + 10, true) < TWO_32 / 2) return uint64(view, at + 6, true);
    }
    if (from === 0) return 0;
    // Una cabecera puede haber quedado partida entre dos ventanas.
    end = from + HEADER_BYTES - 1;
  }
  return 0;
}
