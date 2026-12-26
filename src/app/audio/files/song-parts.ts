/**
 * Decodifica un archivo por partes y las une sin que se note (PLAN fase 12, 12.d). De una vez, seis
 * minutos ocupan medio giga un momento en Chromium: el navegador hace varias copias de la música en
 * coma flotante. Así solo hay unos segundos a la vez.
 *
 * Cada parte empieza un segundo antes de donde toca, para que el decodificador llegue ya lanzado, y
 * acaba un poco después: en la junta, las dos dicen lo mismo. Se comprueba siempre, pero solo en los
 * graves: en muchos AAC, los agudos son un ruido que el decodificador inventa cada vez. Si no casan,
 * se renuncia y el archivo se decodifica entero.
 *
 * Los cuadros estropeados se los salta el navegador, y lo de detrás llega antes. Los que caen en las
 * dos partes no estorban, porque faltan en las dos; los que solo están en la anterior dejan la junta
 * tantos cuadros más allá.
 */
import type { AudioPart, AudioParts } from './media';
import { encodeFloatWav } from './wav';

/** Los canales de una parte, ya a la frecuencia del contexto. */
export type Channels = readonly Float32Array[];

export interface PartsJob {
  readonly parts: AudioParts;
  /** Frecuencia del archivo y la del contexto, a la que decodifica el navegador. */
  readonly fileRate: number;
  readonly sampleRate: number;
  /** Decodifica un archivo a una de las dos. */
  readonly decode: (bytes: Uint8Array<ArrayBuffer>, sampleRate: number) => Promise<Channels>;
  /** Recibe la música por orden, sin huecos: las muestras de `from` a `to`. */
  readonly push: (channels: Channels, from: number, to: number) => Promise<void>;
}

/** Lo que dura una parte y lo que lleva de más por delante y por detrás. */
export const PART_SECONDS = 15;
export const LEAD_SECONDS = 1;
const TAIL_SECONDS = 0.06;
/** Muestras de una junta: donde se comprueba que las dos partes casan, y se funden. */
const JOIN_FRAMES = 1024;
/** Los graves: lo que queda al hacer, dos veces, la media de lo que dura una onda de estos hercios. */
const BASS_HZ = 1500;
/**
 * Cuánto pueden diferir, sobre toda la energía. El ruido inventado da cien veces menos; media
 * muestra de desfase, la que puede quedar si faltan cuadros, la mitad, y cuatro, en una canción
 * corriente, ya lo pasan.
 */
const MAX_JOIN_ERROR = 1e-3;
/** Por debajo de esto (−90 dB) es silencio, y siempre casa. */
const SILENCE_ENERGY = 1e-9;

/** `false` si las partes no casan, y falla si el archivo está dañado: lo de `push` no vale. */
export async function decodeInParts(job: PartsJob): Promise<boolean> {
  const { parts, fileRate, sampleRate, push } = job;
  const { unit } = parts;
  // Cada parte se remuestrea por su cuenta: para que las muestras de todas caigan en los mismos
  // instantes, empiezan cada tantas unidades, las que duran un número entero de muestras de salida.
  const grid = fileRate / gcd(fileRate, unit * sampleRate);
  if (grid * unit > (PART_SECONDS / 2) * fileRate) return false;
  const unitsIn = (seconds: number) => Math.ceil((seconds * fileRate) / unit / grid) * grid;
  const framesOf = (units: number) => Math.round((units * unit * sampleRate) / fileRate);
  const lead = unitsIn(LEAD_SECONDS);
  const body = unitsIn(PART_SECONDS);
  const tail = Math.ceil((TAIL_SECONDS * fileRate) / unit);
  /** La música, en muestras de salida: lo de antes y lo de después lo mete el codificador. */
  const first = Math.round((parts.skip * sampleRate) / fileRate);
  const last = first + Math.round((parts.frames * sampleRate) / fileRate);
  const span = Math.round(sampleRate / BASS_HZ);

  /** Si las anteriores estaban bien, lo que está mal es el archivo; si no, no se sabe. */
  const giveUp = (damaged: boolean) => {
    if (damaged) throw new Error('El archivo está dañado');
    return false;
  };

  let before: Channels = [];
  /** La unidad en la que tenía que acabar la parte anterior, y las que se saltó el navegador. */
  let joint = 0;
  let missing = 0;
  for (let from = 0; ; from += body) {
    const start = Math.max(0, from - lead);
    const to = from + body + tail;
    const part = await parts.read(start, to);
    if (part.units === 0) return false;
    const channels = await decodePart(job, part);
    const length = channels[0]!.length;
    // Dónde cae el principio de esta parte en la canción.
    const offset = framesOf(start) - first;
    /** Lo que se usa de ella: desde la junta con la anterior hasta la siguiente. */
    let until = from + body;
    const ended = part.units < to - start || offset + framesOf(until - start) >= last - first;
    // Si faltan cuadros, hay que acabar antes; como mucho, lo que repite la parte siguiente.
    while (!ended && framesOf(until - start) + JOIN_FRAMES > length) until--;
    if (until < from + body - lead) return giveUp(from > 0);
    let begin = 0;
    if (from > 0) {
      // Cuadros sueltos solo faltan en los MP3 y los M4A. A un OGG le faltan páginas enteras: son
      // miles de muestras, y ni probando en todas saldría la buena.
      const skipped = unit > 1 ? missing : 0;
      const places = Array.from({ length: skipped + 1 }, (_, i) => framesOf(joint - start + i));
      begin = findJoin(before, channels, places, span);
      // Si a la anterior no le faltaba nada, no es cosa del archivo.
      if (begin < 0) return giveUp(from > body && missing > 0);
      blend(before, channels, begin);
    }
    const end = ended ? length : framesOf(until - start);
    await push(channels, Math.max(begin, -offset), Math.min(end, last - framesOf(start)));
    if (ended) return true;
    before = channels.map((data) => data.slice(end, end + JOIN_FRAMES));
    joint = until;
    missing = Math.max(0, Math.round(part.units - (length * fileRate) / (unit * sampleRate)));
  }
}

/**
 * Las partes de un OGG empiezan y acaban donde sus páginas: se decodifican a la frecuencia del
 * archivo, se recortan, y lo que se remuestrea es un WAV con las muestras justas.
 */
async function decodePart(
  { parts, fileRate, sampleRate, decode }: PartsJob,
  { bytes, units, early }: AudioPart,
): Promise<Channels> {
  if (parts.exact) return decode(bytes, sampleRate);
  const whole = await decode(bytes, fileRate);
  const cut = whole.map((data) => data.subarray(early, early + units * parts.unit));
  return fileRate === sampleRate ? cut : decode(encodeFloatWav(cut, fileRate), sampleRate);
}

/** En cuál de esos sitios está el final de la parte anterior: donde mejor case. −1 si en ninguno. */
function findJoin(before: Channels, after: Channels, places: number[], span: number): number {
  let best = -1;
  let least = MAX_JOIN_ERROR;
  for (const at of places) {
    const error = mismatch(before, after, at, span);
    if (error < least) [best, least] = [at, error];
  }
  return best;
}

/** Cuánto difieren los graves, sobre toda la energía que hay. */
function mismatch(before: Channels, after: Channels, at: number, span: number): number {
  if (before.length !== after.length || at + JOIN_FRAMES > after[0]!.length) return Infinity;
  let error = 0;
  let energy = (SILENCE_ENERGY * JOIN_FRAMES * before.length) / MAX_JOIN_ERROR;
  before.forEach((old, channel) => {
    const data = after[channel]!;
    const apart = old.map((x, i) => x - data[at + i]!);
    // Al principio, las medias aún no están completas y se cuela algún agudo.
    const bass = average(average(apart, span), span).subarray(2 * span);
    for (const x of bass) error += x ** 2;
    for (const x of old) energy += x ** 2;
  });
  return error / energy;
}

/** En cada muestra, la media de las `span` que acaban en ella. */
function average(data: Float32Array, span: number): Float32Array {
  let sum = 0;
  return data.map((x, i) => (sum += x - (data[i - span] ?? 0)) / span);
}

/** Funde el final de una parte con el sitio de la siguiente en el que cae. */
function blend(before: Channels, after: Channels, at: number): void {
  before.forEach((old, channel) => {
    const data = after[channel]!;
    for (let i = 0; i < JOIN_FRAMES; i++) {
      const mix = (i + 0.5) / JOIN_FRAMES;
      data[at + i] = old[i]! + mix * (data[at + i]! - old[i]!);
    }
  });
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
