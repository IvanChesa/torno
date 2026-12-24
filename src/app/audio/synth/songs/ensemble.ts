/**
 * Sección de cuerda, coro y colchones: muchas voces casi iguales que nunca coinciden del todo. Cada
 * voz lee la misma tabla de onda (los armónicos ya pasados por la caja del instrumento o por la
 * vocal) con su desafinado, su deriva lenta y su vibrato, desde su sitio en el estéreo. Con más
 * fuerza no solo suena más alto: también más brillante.
 */
import { dbToGain } from '../effects';
import { midiToFrequency } from '../music';
import { SINE_SIZE, SINE_TABLE } from '../oscillators';
import { createRandom, jitter, type Random } from '../random';
import { hiss } from './hiss';
import { velocityGain, type Instrument, type PlayedNote } from './instrument';
import type { NoteBuffer } from './stereo';

/** Una resonancia: [Hz, anchura en Hz, dB que suma en el centro]. */
type Resonance = readonly [hz: number, width: number, db: number];

export interface EnsembleSpec {
  /** Pendiente de los armónicos: 1 = sierra (cuerda), 2 = cuerdas vocales. */
  readonly slope: number;
  readonly resonances: readonly Resonance[];
  /** Hasta dónde llega el brillo en lo más suave y en lo más fuerte, en Hz. */
  readonly dark: number;
  readonly bright: number;
  readonly voices: number;
  /** Desafinado máximo de cada voz, deriva lenta y vibrato, en cents. */
  readonly detune: number;
  readonly drift: number;
  readonly vibrato: number;
  /** Hz del vibrato (cada voz, un poco distinto) y segundos que tarda en aparecer. */
  readonly vibratoHz: number;
  readonly vibratoDelay: number;
  readonly attack: number;
  readonly release: number;
  readonly width: number;
  /** Roce de los arcos o soplo de las voces, en dB respecto a la nota (sin él, nada). */
  readonly air?: number;
}

export const STRINGS: EnsembleSpec = {
  slope: 0.9,
  resonances: [
    [285, 90, 4],
    [470, 130, 3],
    [1050, 380, 3],
    [2700, 900, 8],
  ],
  dark: 2000,
  bright: 10_000,
  voices: 7,
  detune: 9,
  drift: 4,
  vibrato: 9,
  vibratoHz: 5.4,
  vibratoDelay: 0.5,
  attack: 0.32,
  release: 0.7,
  width: 0.85,
  air: -33,
};

/** Un coro con la boca en «o». */
export const CHOIR: EnsembleSpec = {
  slope: 1.25,
  resonances: [
    [430, 110, 12],
    [830, 150, 9],
    [2700, 400, 9],
    [3300, 500, 6],
  ],
  dark: 1800,
  bright: 5000,
  voices: 6,
  detune: 11,
  drift: 7,
  vibrato: 17,
  vibratoHz: 5.1,
  vibratoDelay: 0.7,
  attack: 0.5,
  release: 0.9,
  width: 0.8,
  air: -35,
};

/** Colchón cálido, más quieto que la cuerda: para quedarse debajo. */
export const WARM_PAD: EnsembleSpec = {
  slope: 1.25,
  resonances: [
    [240, 160, 3],
    [900, 700, -2],
  ],
  dark: 420,
  bright: 1500,
  voices: 6,
  detune: 7,
  drift: 5,
  vibrato: 2,
  vibratoHz: 4.2,
  vibratoDelay: 1,
  attack: 0.9,
  release: 1.4,
  width: 0.9,
};

const TABLE_SIZE = 2048;
/** El paso de fase de las voces se recalcula cada tantas muestras. */
const CONTROL = 64;
const TAU = 2 * Math.PI;

/** Un ciclo con los armónicos que caben, ya con la caja o la vocal. */
function cycle(spec: EnsembleSpec, hz: number, cutoff: number, sampleRate: number): Float64Array {
  const table = new Float64Array(TABLE_SIZE + 1);
  const top = Math.min(9000, sampleRate * 0.42);
  const step = SINE_SIZE / TABLE_SIZE;
  let power = 0;
  for (let n = 1; n * hz < top; n++) {
    const at = n * hz;
    let db = 0;
    for (const [center, width, boost] of spec.resonances) {
      db += boost / (1 + ((at - center) / width) ** 2);
    }
    const gain = (dbToGain(db) / n ** spec.slope) * (1 + (at / cutoff) ** 2) ** -1;
    if (gain < 1e-5) continue;
    power += gain * gain;
    // Fases repartidas (Schroeder): sin el pico de una sierra, la suma de voces es más lisa.
    const phase = (n * n * 0.37) % 1;
    for (let i = 0; i < TABLE_SIZE; i++) {
      const p = (n * i * step + phase * SINE_SIZE) % SINE_SIZE;
      table[i] = table[i]! + gain * SINE_TABLE[p | 0]!;
    }
  }
  const scale = power > 0 ? 1 / Math.sqrt(power) : 0;
  for (let i = 0; i < TABLE_SIZE; i++) table[i] = table[i]! * scale;
  table[TABLE_SIZE] = table[0]!;
  return table;
}

/** Entrada y salida de una nota, en segundos: en las cortas, los arcos van más deprisa. */
const attackOf = (spec: EnsembleSpec, note: PlayedNote) =>
  Math.min(spec.attack, Math.max(0.03, 0.4 * note.seconds));
const releaseOf = (spec: EnsembleSpec, note: PlayedNote) =>
  Math.min(spec.release, Math.max(0.1, 0.7 * note.seconds));

/** Una sección tarda en llenar la nota: entra esta parte del ataque antes, para oírse a tiempo. */
const ANTICIPATION = 0.3;

/** Envolvente de la sección: entra y sale en curva, y respira un poco mientras dura. */
function swell(
  spec: EnsembleSpec,
  note: PlayedNote,
  length: number,
  gate: number,
  sampleRate: number,
): Float64Array {
  const out = new Float64Array(length);
  const attack = attackOf(spec, note) * sampleRate;
  const release = Math.max(1, length - gate);
  let breath = 0;
  for (let i = 0; i < length; i++) {
    if (i % CONTROL === 0)
      breath = 0.95 + 0.05 * Math.sin(TAU * 0.13 * (i / sampleRate + note.time));
    let level = breath;
    if (i < attack) level *= 0.5 - 0.5 * Math.cos((Math.PI * i) / attack);
    if (i >= gate) level *= (0.5 + 0.5 * Math.cos((Math.PI * (i - gate)) / release)) ** 2;
    out[i] = level;
  }
  return out;
}

/** El roce de los arcos (o el soplo): ruido entre 2,5 y 8 kHz, distinto en cada canal. */
function addAir(
  out: NoteBuffer,
  envelope: Float64Array,
  gain: number,
  sampleRate: number,
  random: Random,
): void {
  const white = hiss(random, sampleRate);
  const top = 1 - Math.exp((-TAU * 8000) / sampleRate);
  const bottom = 1 - Math.exp((-TAU * 2500) / sampleRate);
  for (const channel of [out.left, out.right]) {
    let high = 0;
    let low = 0;
    for (let i = 0; i < out.length; i++) {
      high += top * (white() - high);
      low += bottom * (high - low);
      channel[i] = channel[i]! + gain * envelope[i]! * (high - low);
    }
  }
}

/** Una voz: su tono (desafinado, deriva y vibrato) y su sitio. */
function addVoice(
  out: NoteBuffer,
  spec: EnsembleSpec,
  table: Float64Array,
  hz: number,
  index: number,
  sampleRate: number,
  random: Random,
): void {
  const seat = spec.voices === 1 ? 0 : (2 * index) / (spec.voices - 1) - 1;
  const cents = seat * spec.detune * (index % 2 === 0 ? 1 : -1) * 0.8 + jitter(random, 2);
  const pan = seat * spec.width;
  const gainLeft = Math.sqrt((1 - pan) / spec.voices);
  const gainRight = Math.sqrt((1 + pan) / spec.voices);
  const driftHz = [0.11 + 0.2 * random(), 0.37 + 0.3 * random()] as const;
  const driftPhase = [TAU * random(), TAU * random()] as const;
  const vibratoHz = spec.vibratoHz * (1 + jitter(random, 0.08));
  const vibratoPhase = TAU * random();
  const vibratoDelay = spec.vibratoDelay * (0.7 + 0.6 * random());
  const length = out.length;
  let phase = TABLE_SIZE * random();
  const { left, right } = out;
  for (let start = 0; start < length; start += CONTROL) {
    const t = start / sampleRate;
    const wobble =
      spec.drift *
        (0.6 * Math.sin(TAU * driftHz[0] * t + driftPhase[0]) +
          0.4 * Math.sin(TAU * driftHz[1] * t + driftPhase[1])) +
      spec.vibrato *
        Math.min(1, Math.max(0, (t - vibratoDelay) / 0.6)) *
        Math.sin(TAU * vibratoHz * t + vibratoPhase);
    const step = ((hz * 2 ** ((cents + wobble) / 1200)) / sampleRate) * TABLE_SIZE;
    const end = Math.min(length, start + CONTROL);
    for (let i = start; i < end; i++) {
      const at = phase | 0;
      const a = table[at]!;
      const x = a + (table[at + 1]! - a) * (phase - at);
      left[i] = left[i]! + gainLeft * x;
      right[i] = right[i]! + gainRight * x;
      phase += step;
      if (phase >= TABLE_SIZE) phase -= TABLE_SIZE;
    }
  }
}

/**
 * La envolvente de la nota y su brillo: al crecer, el filtro se abre (un arco con más presión da más
 * armónicos, no solo más volumen).
 */
function bow(
  out: NoteBuffer,
  spec: EnsembleSpec,
  envelope: Float64Array,
  hz: number,
  sampleRate: number,
): void {
  const { left, right } = out;
  let low = 0;
  let lowRight = 0;
  let k = 0;
  for (let i = 0; i < out.length; i++) {
    const level = envelope[i]!;
    if (i % 32 === 0) {
      const cutoff = Math.max(1.5 * hz, spec.dark) + level * level * spec.bright;
      k = 1 - Math.exp((-TAU * cutoff) / sampleRate);
    }
    low += k * (left[i]! - low);
    lowRight += k * (right[i]! - lowRight);
    left[i] = level * low;
    right[i] = level * lowRight;
  }
}

/** Una sección que toca notas largas (los acordes, como varias notas a la vez). */
export function ensemble(spec: EnsembleSpec): Instrument {
  return function* (stage, notes) {
    const { sampleRate } = stage;
    const tables = new Map<string, Float64Array>();
    for (const [index, note] of notes.entries()) {
      const early = ANTICIPATION * attackOf(spec, note);
      yield note.time - early;
      const hz = midiToFrequency(note.midi);
      // Con más fuerza, la tabla es más brillante (en pasos, para reutilizarlas).
      const force = Math.round(note.velocity * 8) / 8;
      const key = `${note.midi}/${force}`;
      let table = tables.get(key);
      if (!table) {
        table = cycle(spec, hz, spec.dark * (spec.bright / spec.dark) ** force, sampleRate);
        tables.set(key, table);
      }
      const gate = Math.round((note.seconds + early) * sampleRate);
      const length = gate + Math.round(releaseOf(spec, note) * sampleRate);
      stage.note.reset(length);
      const random = createRandom(0xc0a1 + index * 31 + Math.round(note.midi) * 1009);
      for (let voice = 0; voice < spec.voices; voice++) {
        addVoice(stage.note, spec, table, hz, voice, sampleRate, random);
      }
      const envelope = swell(spec, note, length, gate, sampleRate);
      bow(stage.note, spec, envelope, hz, sampleRate);
      if (spec.air !== undefined) {
        // Al tocar flojo, el roce se oye más respecto a la nota.
        const air = 1.7 * dbToGain(spec.air) * (1.3 - 0.6 * note.velocity);
        addAir(stage.note, envelope, air, sampleRate, random);
      }
      const gain = 0.32 * velocityGain(note.velocity);
      const start = Math.round((note.time - early) * sampleRate);
      stage.note.mixInto(stage.bus, start, gain, gain);
    }
  };
}
