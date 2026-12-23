/**
 * La partitura: notas en pulsos (negras), sin nada de cómo suenan. Se escriben en una notación
 * corta, parecida a la de LilyPond, y el lector comprueba que cada compás cuadra:
 *
 *     read('E5:1 D#5 | E5 D#5 E5 B4 D5 C5 | A4:2 .:1 C4 E4 A4', { unit: 0.25, bar: 1.5, from: -0.5 })
 *
 * - `E5:2`: la nota y su duración en unidades (`unit`, en pulsos). La duración se queda puesta hasta
 *   la siguiente.
 * - `[C4 E4 G4]:4`: un acorde. `.`: silencio. `-`: la nota anterior sigue sonando.
 * - `!` detrás de la nota: acento; `?`: más floja.
 * - `,` al final: se respira después (la nota se acorta un poco y la siguiente vuelve a empezar).
 * - `pp`, `p`, `mp`, `mf`, `f`, `ff`: la fuerza desde ahí.
 * - `|`: final de compás. Si no cae donde toca, lanza un error con el número de compás.
 */
import { curveAt, type Curve } from './curve';

export interface ScoreNote {
  /** Pulso en el que empieza, desde el principio de la canción. */
  readonly beat: number;
  /** Pulsos que dura. */
  readonly beats: number;
  /** Nota MIDI (o, en una batería, el número del golpe). */
  readonly midi: number;
  /** Fuerza, de 0 a 1. */
  readonly velocity: number;
}

export interface ReadOptions {
  /** Pulsos de una unidad de duración (0,25 = semicorchea). */
  readonly unit: number;
  /** Pulsos por compás. */
  readonly bar: number;
  /** Pulso en el que empieza el texto (0). */
  readonly from?: number;
  /** Fuerza de partida (0,55). */
  readonly velocity?: number;
  /** Semitonos que se suman a todo (0). */
  readonly transpose?: number;
}

/** Las indicaciones de fuerza de siempre. */
export const DYNAMICS: Readonly<Record<string, number>> = {
  pp: 0.34,
  p: 0.44,
  mp: 0.54,
  mf: 0.64,
  f: 0.76,
  ff: 0.88,
};

const ACCENT = 0.12;
const GHOST = 0.16;
/** Lo que quita una respiración: una quinta parte de la nota, y nunca más de 0,16 pulsos. */
const BREATH = [0.2, 0.16] as const;

const STEPS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** «F#4» → 66. El Do central es C4. */
export function pitch(name: string): number {
  const match = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!match) throw new RangeError(`Nota no válida: «${name}»`);
  const [, letter, accidental, octave] = match;
  const shift = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0;
  return 12 * (Number(octave) + 1) + STEPS[letter!]! + shift;
}

const EPSILON = 1e-6;

/** Lee una voz. Las notas salen por orden de entrada. */
export function read(text: string, options: ReadOptions): ScoreNote[] {
  const { unit, bar, transpose = 0 } = options;
  const start = options.from ?? 0;
  const notes: ScoreNote[] = [];
  let beat = start;
  let units = 1;
  let level = options.velocity ?? 0.55;
  let measure = 1;
  let last = 0; // Primera nota del último acorde: lo que alarga un «-».
  for (const [token] of text.matchAll(/\[[^\]]*\]\S*|\S+/g)) {
    if (token === '|') {
      const position = beat / bar;
      if (Math.abs(position - Math.round(position)) > EPSILON) {
        throw new RangeError(`El compás ${measure} no cuadra: acaba en el pulso ${beat}`);
      }
      measure++;
      continue;
    }
    const dynamic = DYNAMICS[token];
    if (dynamic !== undefined) {
      level = dynamic;
      continue;
    }
    const match = /^(\[[^\]]*\]|[^:!?,]+)([!?])?(?::([\d.]+))?(,)?$/.exec(token);
    if (!match) throw new RangeError(`No se entiende «${token}» (compás ${measure})`);
    const [, body, mark, length, comma] = match;
    if (length !== undefined) units = Number(length);
    const beats = units * unit;
    if (body === '-') {
      for (let i = last; i < notes.length; i++) {
        const note = notes[i]!;
        notes[i] = { ...note, beats: note.beats + beats };
      }
    } else if (body !== '.') {
      const names = body!.startsWith('[') ? body!.slice(1, -1).trim().split(/\s+/) : [body!];
      const velocity = level + (mark === '!' ? ACCENT : mark === '?' ? -GHOST : 0);
      last = notes.length;
      for (const name of names) {
        notes.push({ beat, beats, midi: pitch(name) + transpose, velocity });
      }
    }
    if (comma) {
      const cut = Math.min(BREATH[0] * beats, BREATH[1]);
      for (let i = last; i < notes.length; i++) {
        const note = notes[i]!;
        notes[i] = { ...note, beats: note.beats - cut };
      }
    }
    beat += beats;
  }
  return notes;
}

/** El libro de una voz: sus compases, cada uno con un nombre. */
export type Book = Readonly<Record<string, string>>;

/**
 * Une compases escritos aparte, por su nombre y en el orden que se quiera: las piezas que repiten
 * compases (casi todas) se escriben una vez.
 */
export function arrange(book: Book, order: string): string {
  return order
    .trim()
    .split(/\s+/)
    .map((name) => {
      const bar = book[name];
      if (bar === undefined) throw new RangeError(`No existe el compás «${name}»`);
      return `${bar} |`;
    })
    .join(' ');
}

/** Lee compases de un libro: cuáles, en qué orden, desde qué compás y con qué fuerza. */
export type Reader = (
  book: Book,
  order: string,
  from: number,
  velocity: number,
  options?: Partial<Pick<ReadOptions, 'unit' | 'transpose'>>,
) => ScoreNote[];

/** El lector de una canción, que ya sabe cuántos pulsos tiene su compás (en semicorcheas). */
export const reader =
  (bar: number): Reader =>
  (book, order, from, velocity, options = {}) =>
    read(arrange(book, order), { unit: 0.25, bar, from: from * bar, velocity, ...options });

/** Fuerza de cada carácter de un patrón de percusión. */
const STRENGTH: Readonly<Record<string, number>> = { X: 0.86, x: 0.7, o: 0.54, '-': 0.36 };

/**
 * Un patrón de percusión: un carácter por paso (`unit` pulsos), «X» fuerte, «x» normal, «o» floja,
 * «-» fantasma y «.» nada. Los espacios y las barras solo están para leerlo.
 */
export function steps(pattern: string, hit: number, from: number, unit = 0.25): ScoreNote[] {
  const notes: ScoreNote[] = [];
  let step = 0;
  for (const char of pattern) {
    if (char === ' ' || char === '|') continue;
    const velocity = STRENGTH[char];
    if (velocity !== undefined) {
      notes.push({ beat: from + step * unit, beats: unit, midi: hit, velocity });
    } else if (char !== '.') {
      throw new RangeError(`Paso no válido: «${char}»`);
    }
    step++;
  }
  return notes;
}

/** Junta las notas iguales y seguidas: lo que no cambia de un acorde al siguiente se queda sonando. */
export function tie(notes: readonly ScoreNote[]): ScoreNote[] {
  const out: ScoreNote[] = [];
  const open = new Map<number, number>();
  for (const note of [...notes].sort((a, b) => a.beat - b.beat)) {
    const index = open.get(note.midi);
    const before = index === undefined ? undefined : out[index];
    if (before && Math.abs(before.beat + before.beats - note.beat) < EPSILON) {
      out[index!] = { ...before, beats: before.beats + note.beats };
    } else {
      open.set(note.midi, out.length);
      out.push(note);
    }
  }
  return out;
}

/** Sube o baja la fuerza de un trozo. */
export function louder(notes: readonly ScoreNote[], amount: number): ScoreNote[] {
  return notes.map((note) => ({ ...note, velocity: clamp(note.velocity + amount) }));
}

const clamp = (value: number) => Math.min(1, Math.max(0.05, value));

/** Crescendos y diminuendos: suma a la fuerza de cada nota lo que dice la curva en su pulso. */
export function shape(notes: readonly ScoreNote[], curve: Curve): ScoreNote[] {
  return notes.map((note) => ({
    ...note,
    velocity: clamp(note.velocity + curveAt(curve, note.beat)),
  }));
}
