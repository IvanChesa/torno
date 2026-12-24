/** Los M4A: la música va en paquetes, y un índice dice dónde está cada uno. */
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

interface Box {
  readonly type: string;
  /** Dónde empieza su contenido y dónde acaba. */
  readonly start: number;
  readonly end: number;
}

/** Los códecs que puede llevar, con el nombre que les da el navegador. */
const CODECS = new Map([
  ['mp4a', 'mp4a.40.2'],
  ['alac', 'alac'],
  ['Opus', 'opus'],
  ['fLaC', 'flac'],
  ['.mp3', 'mp3'],
  ['ac-3', 'ac-3'],
  ['ec-3', 'ec-3'],
]);

async function* boxesIn(reader: Reader, from: number, to: number): AsyncGenerator<Box> {
  let at = from;
  for (let part = 0; part < MAX_PARTS && at + 8 <= to; part++) {
    const head = await reader.view(at, 8);
    if (!head) return;
    let size = head.getUint32(0);
    let start = at + 8;
    if (size === 0) {
      size = to - at;
    } else if (size === 1) {
      const long = await reader.view(start, 8);
      if (!long) return;
      size = uint64(long, 0);
      start += 8;
    }
    const end = at + size;
    if (end < start) return;
    yield { type: text(head, 4), start, end: Math.min(end, to) };
    at = end;
  }
}

/** La primera caja de ese camino (`mdia/minf/stbl`, por ejemplo) dentro de otra. */
async function boxAt(reader: Reader, parent: Box, path: string): Promise<Box | null> {
  let found = parent;
  for (const type of path.split('/')) {
    let next: Box | null = null;
    for await (const box of boxesIn(reader, found.start, found.end)) {
      if (box.type === type) {
        next = box;
        break;
      }
    }
    if (!next) return null;
    found = next;
  }
  return found;
}

/** El contenido entero de una caja de ese camino, si está y mide al menos `atLeast` bytes. */
async function contentAt(
  reader: Reader,
  parent: Box,
  path: string,
  atLeast: number,
): Promise<DataView | null> {
  const box = await boxAt(reader, parent, path);
  if (!box || box.end - box.start < atLeast) return null;
  return reader.view(box.start, box.end - box.start);
}

/** `enoughSeconds`: si dura más, no hace falta leer su índice, porque ya se sabe que no cabe. */
export async function openMp4(
  reader: Reader,
  enoughSeconds: number,
): Promise<AudioFile | AudioFileError> {
  const file: Box = { type: '', start: 0, end: reader.size };
  // El índice puede ir al final. Sin él, la descarga se cortó.
  const movie = await boxAt(reader, file, 'moov');
  if (!movie) return 'damaged';
  for await (const track of boxesIn(reader, movie.start, movie.end)) {
    if (track.type !== 'trak') continue;
    const kind = await contentAt(reader, track, 'mdia/hdlr', 12);
    if (!kind || text(kind, 8) !== 'soun') continue;
    const header = await contentAt(reader, track, 'mdia/mdhd', 20);
    const about = await contentAt(reader, track, 'mdia/minf/stbl/stsd', 8 + 36);
    if (!header || !about) return 'damaged';
    // Las descripciones: 8 bytes de la caja y la primera entrada.
    const codec = CODECS.get(text(about, 12));
    if (!codec) return 'format';
    const told = readDuration(header);
    const length = told || (await fragmentedSeconds(reader, file, movie));
    if (!(length > 0)) return 'damaged';
    const edits = await readEdits(reader, movie, track, timescale(header), length);
    const indexed = told > 0 && told <= enoughSeconds && edits.length < 2;
    return {
      format: 'm4a',
      mime: `audio/mp4; codecs="${codec}"`,
      seconds: edits.length > 0 ? edits.reduce((sum, edit) => sum + edit.seconds, 0) : length,
      sampleRate: about.getUint16(8 + 32),
      channels: about.getUint16(8 + 24),
      parts: indexed ? await openAac(reader, movie, track, about, told, edits[0]) : null,
    };
  }
  return 'format';
}

/** Los segundos que dice la cabecera de una pista (`mdhd`): 0 si no lo dice. */
function readDuration(view: DataView): number {
  const long = view.getUint8(0) === 1;
  if (long && view.byteLength < 32) return 0;
  const scale = timescale(view);
  const duration = long ? uint64(view, 24) : view.getUint32(16);
  const unknown = long ? duration >= TWO_32 * TWO_32 - 1 : duration === TWO_32 - 1;
  return scale > 0 && !unknown ? duration / scale : 0;
}

/** Las partes de un segundo en las que cuentan `mdhd` y `mvhd`. */
const timescale = (view: DataView) => view.getUint32(view.getUint8(0) === 1 ? 20 : 12);

/** Los que van en trozos (como los que bajan algunos programas) dicen su duración en otro sitio. */
async function fragmentedSeconds(reader: Reader, file: Box, movie: Box): Promise<number> {
  const told = await contentAt(reader, movie, 'mvex/mehd', 8);
  const header = await contentAt(reader, movie, 'mvhd', 24);
  if (told && header && timescale(header) > 0) {
    const long = told.getUint8(0) === 1 && told.byteLength >= 12;
    return (long ? uint64(told, 4) : told.getUint32(4)) / timescale(header);
  }
  const index = await contentAt(reader, file, 'sidx', 24);
  if (!index) return 0;
  const refs = index.getUint8(0) === 0 ? 20 : 28;
  const scale = index.getUint32(8);
  let total = 0;
  for (let at = refs + 4; at + 12 <= index.byteLength; at += 12) total += index.getUint32(at + 4);
  return scale > 0 ? total / scale : 0;
}

// --- AAC por partes --------------------------------------------------------------------------------

const AAC_FRAME = 1024;
/** Lo que puede apartarse lo que dura la pista de lo que suman sus paquetes, en segundos. */
const LENGTH_TOLERANCE = 0.25;
const AAC_RATES = [96, 88.2, 64, 48, 44.1, 32, 24, 22.05, 16, 12, 11.025, 8, 7.35];
/** La cabecera que lleva delante cada paquete cuando va suelto (ADTS), y lo que cabe detrás. */
const ADTS_BYTES = 7;
const MAX_PACKET_BYTES = 8191 - ADTS_BYTES;

interface AacConfig {
  readonly rateIndex: number;
  readonly channels: number;
}

/** Las partes de una pista AAC corriente, o `null` si no lo es o su índice no cuadra. */
async function openAac(
  reader: Reader,
  movie: Box,
  track: Box,
  about: DataView,
  seconds: number,
  edit: Edit | undefined,
): Promise<AudioParts | null> {
  const config = aacConfig(about);
  if (!config) return null;
  const sampleRate = 1000 * AAC_RATES[config.rateIndex]!;
  // Con otra cuenta (la mitad de paquetes, por ejemplo), es un AAC de los que se estiran.
  const packetsIn = (time: number) => (time * sampleRate) / AAC_FRAME;
  const packets = await readPackets(
    reader,
    track,
    packetsIn(seconds - LENGTH_TOLERANCE),
    packetsIn(seconds + LENGTH_TOLERANCE),
  );
  if (!packets) return null;
  const music = edit
    ? {
        skip: Math.round(edit.start * sampleRate),
        frames: Math.round(edit.seconds * sampleRate),
      }
    : await readAppleTag(reader, movie);
  return {
    unit: AAC_FRAME,
    skip: music?.skip ?? 0,
    frames: music?.frames ?? Infinity,
    exact: true,
    read: (from, to) => readAdts(reader, config, packets, from, to),
  };
}

/** Cómo va codificado (`esds`, con el `AudioSpecificConfig` dentro): solo vale el AAC corriente. */
function aacConfig(about: DataView): AacConfig | null {
  if (text(about, 12) !== 'mp4a') return null;
  let at = 8;
  while (at + 4 <= about.byteLength && text(about, at) !== 'esds') at++;
  at += 8;
  // Descripciones metidas unas dentro de otras, cada una con su marca y lo que mide.
  while (at + 2 <= about.byteLength) {
    const tag = about.getUint8(at++);
    while (at < about.byteLength && about.getUint8(at) & 128) at++;
    at++;
    if (tag === 3) {
      at += 3;
    } else if (tag === 4) {
      at += 13;
    } else if (tag === 5 && at + 2 <= about.byteLength) {
      const bits = about.getUint16(at);
      const rateIndex = (bits >>> 7) & 15;
      const channels = (bits >>> 3) & 15;
      // Perfil LC (2), con una frecuencia y unos canales de las tablas, y paquetes de 1024 muestras.
      const plain = bits >>> 11 === 2 && ((bits >>> 2) & 1) === 0;
      const known = rateIndex < AAC_RATES.length && channels > 0 && channels < 8;
      return plain && known ? { rateIndex, channels } : null;
    } else {
      return null;
    }
  }
  return null;
}

interface Packets {
  readonly offsets: Float64Array;
  readonly sizes: Uint32Array;
}

/**
 * Dónde está cada paquete y cuánto mide: van en grupos, y hay una tabla para cada cosa. `null` si no
 * cuadran, o si los paquetes no son entre `least` y `most`: se mira antes de reservar nada.
 */
async function readPackets(
  reader: Reader,
  track: Box,
  least: number,
  most: number,
): Promise<Packets | null> {
  const table = 'mdia/minf/stbl';
  const sizesView = await contentAt(reader, track, `${table}/stsz`, 12);
  const groupsView = await contentAt(reader, track, `${table}/stsc`, 8);
  const long = await contentAt(reader, track, `${table}/co64`, 8);
  const placesView = long ?? (await contentAt(reader, track, `${table}/stco`, 8));
  if (!sizesView || !groupsView || !placesView) return null;
  const same = sizesView.getUint32(4);
  const count = sizesView.getUint32(8);
  if (count < least || count > most) return null;
  const groups = groupsView.getUint32(4);
  const places = placesView.getUint32(4);
  if (same === 0 && 12 + 4 * count > sizesView.byteLength) return null;
  if (8 + 12 * groups > groupsView.byteLength) return null;
  if (8 + (long ? 8 : 4) * places > placesView.byteLength) return null;
  const offsets = new Float64Array(count);
  const sizes = new Uint32Array(count);
  let packet = 0;
  for (let group = 0; group < groups; group++) {
    const entry = 8 + 12 * group;
    const last = group + 1 < groups ? groupsView.getUint32(entry + 12) - 1 : places;
    const inside = groupsView.getUint32(entry + 4);
    if (inside === 0) return null;
    for (let place = groupsView.getUint32(entry); place <= last && packet < count; place++) {
      if (place < 1 || place > places) return null;
      let at = long ? uint64(long, 8 * place) : placesView.getUint32(4 + 4 * place);
      for (let i = 0; i < inside && packet < count; i++, packet++) {
        const size = same || sizesView.getUint32(12 + 4 * packet);
        if (size > MAX_PACKET_BYTES) return null;
        offsets[packet] = at;
        sizes[packet] = size;
        at += size;
      }
    }
  }
  return packet === count && count > 0 ? { offsets, sizes } : null;
}

/** Un tramo de la pista, en segundos. */
interface Edit {
  readonly start: number;
  readonly seconds: number;
}

/**
 * El montaje de la pista (`elst`): los tramos que suenan. Lo normal es que haya uno y que solo quite
 * lo que mete el codificador, pero también es la forma de recortar un archivo sin recodificarlo.
 */
async function readEdits(
  reader: Reader,
  movie: Box,
  track: Box,
  scale: number,
  length: number,
): Promise<readonly Edit[]> {
  const view = await contentAt(reader, track, 'edts/elst', 8);
  const header = await contentAt(reader, movie, 'mvhd', 24);
  const edits: Edit[] = [];
  if (!view || !header) return edits;
  const long = view.getUint8(0) === 1;
  const size = long ? 20 : 12;
  const count = Math.min(view.getUint32(4), MAX_PARTS, Math.floor((view.byteLength - 8) / size));
  for (let i = 0; i < count; i++) {
    const at = 8 + i * size;
    // Los tramos vacíos dicen que empiezan en −1: aquí, mucho después del final.
    const start = (long ? uint64(view, at + 8) : view.getUint32(at + 4)) / scale;
    const told = (long ? uint64(view, at) : view.getUint32(at)) / timescale(header);
    const seconds = Math.min(told || Infinity, length - start);
    if (seconds > 0) edits.push({ start, seconds });
  }
  return edits;
}

/** Las muestras que son música, sin lo que mete el codificador delante y detrás. */
interface Music {
  readonly skip: number;
  readonly frames: number;
}

/** Los programas de Apple lo apuntan en una etiqueta: tras unos ceros, lo de delante y la música. */
const APPLE_TAG = /iTunSMPB.*?data.{8} [\dA-F]{8} ([\dA-F]{8}) [\dA-F]{8} ([\dA-F]{16})/is;
const MAX_TAG_BYTES = 1024;

async function readAppleTag(reader: Reader, movie: Box): Promise<Music | null> {
  const meta = await boxAt(reader, movie, 'udta/meta');
  // Esta caja lleva cuatro bytes antes de las que tiene dentro.
  const list = meta && (await boxAt(reader, { ...meta, start: meta.start + 4 }, 'ilst'));
  if (!list) return null;
  for await (const { type, start, end } of boxesIn(reader, list.start, list.end)) {
    const small = type === '----' && end - start <= MAX_TAG_BYTES;
    const view = small ? await reader.view(start, end - start) : null;
    const found = view && APPLE_TAG.exec(text(view, 0, view.byteLength));
    if (found) return { skip: parseInt(found[1]!, 16), frames: parseInt(found[2]!, 16) };
  }
  return null;
}

/** Unos cuantos paquetes seguidos, cada uno con su cabecera. */
async function readAdts(
  reader: Reader,
  { rateIndex, channels }: AacConfig,
  { offsets, sizes }: Packets,
  from: number,
  to: number,
): Promise<AudioPart> {
  const end = Math.min(to, sizes.length);
  let length = 0;
  for (let i = from; i < end; i++) length += ADTS_BYTES + sizes[i]!;
  const bytes = new Uint8Array(length);
  let at = 0;
  for (let i = from; i < end; i++) {
    const size = ADTS_BYTES + sizes[i]!;
    bytes[at] = 0xff;
    bytes[at + 1] = 0xf1; // MPEG-4, sin suma de control
    bytes[at + 2] = (1 << 6) | (rateIndex << 2) | (channels >> 2); // perfil LC
    bytes[at + 3] = ((channels & 3) << 6) | (size >> 11);
    bytes[at + 4] = (size >> 3) & 0xff;
    bytes[at + 5] = ((size & 7) << 5) | 0x1f;
    bytes[at + 6] = 0xfc;
    if (!(await reader.copy(offsets[i]!, sizes[i]!, bytes, at + ADTS_BYTES))) break;
    at += size;
  }
  return { bytes, units: Math.max(0, end - from), early: 0 };
}
