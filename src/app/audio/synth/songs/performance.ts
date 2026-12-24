/**
 * La interpretación: de la partitura (exacta) a lo que toca una persona. Nada se sale de la rejilla
 * más de unas centésimas, porque encima se tocan los bucles de Torno, salvo los últimos compases, que
 * se estiran para acabar. Pero nada cae clavado: los tiempos fuertes pesan más, los acordes se abren,
 * el *swing* retrasa las notas de paso y el pedal alarga lo que coge.
 */
import { createRandom, jitter } from '../random';
import type { PlayedNote } from './instrument';
import type { ScoreNote } from './score';

export interface PlayStyle {
  /** Variación al azar del tiempo (segundos) y de la fuerza. */
  readonly loose?: number;
  readonly uneven?: number;
  /** Segundos entre las notas de un acorde, de grave a aguda. */
  readonly spread?: number;
  /** Retraso fijo de la pista, en segundos: detrás del pulso (o delante, si es negativo). */
  readonly late?: number;
  /** *Swing*: las notas en las partes débiles de cada `unit` se retrasan `amount` × `unit`. */
  readonly swing?: { readonly unit: number; readonly amount: number };
  /** Cuánto pesa cada parte del compás: fuerza que se suma en cada fracción igual del compás. */
  readonly meter?: readonly number[];
  /** Pulsos en los que se levanta el pedal; entre dos, las notas siguen sonando. */
  readonly pedal?: readonly number[];
  /** Cuánto dura cada nota respecto a lo escrito (1 = ligado; 0,5 = picado). */
  readonly length?: number;
  /** Fuerza que gana una nota por cada octava que sube sobre la media de la voz: así se canta. */
  readonly sing?: number;
}

export interface Timing {
  readonly bpm: number;
  readonly beatsPerBar: number;
  /** Segundos de silencio antes del pulso 0 (cabe la anacrusa). */
  readonly lead: number;
  /** El final estirado: pulso en el que empieza, pulso en el que acaba y segundos que suma. */
  readonly ending?: readonly [beat: number, until: number, seconds: number];
  /**
   * *Rubato*: cada cuántos pulsos hay una frase y cuántos segundos se aparta como mucho de la rejilla.
   * La frase empieza sin prisa, corre un poco en el centro y se recoge; al acabar, vuelve a su sitio.
   */
  readonly rubato?: readonly [beats: number, seconds: number];
}

/** Segundo en el que cae un pulso, con el final estirado (el *ritardando* de los últimos compases). */
export function secondsAt(beat: number, timing: Timing): number {
  let straight = timing.lead + (beat * 60) / timing.bpm;
  if (timing.rubato && beat > 0) {
    const [every, amount] = timing.rubato;
    straight += amount * Math.sin((2 * Math.PI * beat) / every);
  }
  if (!timing.ending) return straight;
  const [from, until, extra] = timing.ending;
  const progress = Math.max(0, (beat - from) / (until - from));
  // Sigue estirándose igual más allá del último pulso.
  return straight + extra * progress * progress;
}

/** Toca una voz: de pulsos a segundos, con el estilo. */
export function perform(
  notes: readonly ScoreNote[],
  style: PlayStyle,
  timing: Timing,
  seed: number,
): PlayedNote[] {
  const random = createRandom(seed);
  const { loose = 0.004, uneven = 0.035, spread = 0, late = 0, length = 1 } = style;
  const meter = style.meter ?? [0];
  const played: PlayedNote[] = [];
  const sorted = [...notes].sort((a, b) => a.beat - b.beat || a.midi - b.midi);
  const middle = notes.reduce((sum, note) => sum + note.midi, 0) / Math.max(1, notes.length);
  // El *swing* mueve la rejilla, no solo las entradas: una nota ligada aguanta hasta que entra la
  // siguiente, aunque entre tarde.
  const onGrid = (beat: number): number => {
    const { unit, amount } = style.swing ?? { unit: 1, amount: 0 };
    const position = Math.round(beat / unit);
    const isOff = position % 2 !== 0 && Math.abs(beat / unit - position) < 1e-6;
    return secondsAt(isOff ? beat + amount * unit : beat, timing) + late;
  };
  let chordBeat = NaN;
  let chordIndex = 0;
  for (const note of sorted) {
    chordIndex = note.beat === chordBeat ? chordIndex + 1 : 0;
    chordBeat = note.beat;
    const bar =
      (((note.beat % timing.beatsPerBar) + timing.beatsPerBar) % timing.beatsPerBar) + 1e-9;
    const weight =
      (meter[Math.floor((bar / timing.beatsPerBar) * meter.length)] ?? 0) +
      ((style.sing ?? 0) * (note.midi - middle)) / 12;
    const start = onGrid(note.beat);
    const time = start + chordIndex * spread + jitter(random, loose);
    const written = note.beat + note.beats;
    const lift = style.pedal?.find((at) => at > note.beat + 1e-6);
    const held = onGrid(lift === undefined ? written : Math.max(written, lift)) - start;
    const seconds = lift === undefined ? held * length : held - 0.02;
    played.push({
      time: Math.max(0, time),
      seconds: Math.max(0.03, seconds - (time - start)),
      midi: note.midi,
      velocity: Math.min(1, Math.max(0.04, note.velocity + weight + jitter(random, uneven))),
    });
  }
  return played;
}

/** Los pulsos de un pedal que se levanta cada `every` pulsos. */
export function pedalEvery(every: number, from: number, to: number): number[] {
  const out: number[] = [];
  for (let beat = from + every; beat <= to + 1e-6; beat += every) out.push(beat);
  return out;
}
