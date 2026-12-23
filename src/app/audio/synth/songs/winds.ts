/**
 * Ocarina y flauta: una sola voz que canta la melodía entera. Las notas ligadas no vuelven a
 * empezar: el tono resbala de una a otra y el aire no se corta. El vibrato llega tarde, crece en las
 * notas largas y mueve sobre todo el volumen, como al soplar de verdad.
 */
import { dbToGain } from '../effects';
import { SynthFilter } from '../filter';
import { midiToFrequency } from '../music';
import { sine } from '../oscillators';
import { jitter } from '../random';
import { hiss } from './hiss';
import { velocityGain, type Instrument, type PlayedNote, type Stage } from './instrument';

export interface WindSpec {
  /** Nivel de los armónicos 2 a 5 con una fuerza media, en dB. */
  readonly harmonics: readonly number[];
  /** Nivel del soplo respecto al tono, en dB. */
  readonly breath: number;
  readonly vibratoHz: number;
  /** Vibrato de tono (cents) y de volumen (0–1) en una nota larga. */
  readonly vibratoCents: number;
  readonly vibratoLevel: number;
  readonly attack: number;
  readonly release: number;
  /** Segundos que tarda en resbalar entre dos notas ligadas. */
  readonly slide: number;
}

/** De barro, como lo que sale de un torno: casi un seno, redonda. */
export const OCARINA: WindSpec = {
  harmonics: [-24, -21, -36, -41],
  breath: -27,
  vibratoHz: 5,
  vibratoCents: 11,
  vibratoLevel: 0.16,
  attack: 0.045,
  release: 0.11,
  slide: 0.035,
};

export const FLUTE: WindSpec = {
  harmonics: [-9, -15, -23, -29],
  breath: -26,
  vibratoHz: 5.2,
  vibratoCents: 8,
  vibratoLevel: 0.2,
  attack: 0.055,
  release: 0.12,
  slide: 0.028,
};

const CONTROL = 32;
const TAU = 2 * Math.PI;

/** Dos notas van ligadas si entre ellas no hay más de este silencio, en segundos. */
const LEGATO_GAP = 0.03;

/** Una frase: notas ligadas. Entre dos frases, el músico respira. */
function phrases(notes: readonly PlayedNote[]): PlayedNote[][] {
  const out: PlayedNote[][] = [];
  let last = -Infinity;
  for (const note of notes) {
    if (note.time - last > LEGATO_GAP) out.push([]);
    out.at(-1)!.push(note);
    last = note.time + note.seconds;
  }
  return out;
}

export function wind(spec: WindSpec): Instrument {
  return function* (stage, notes) {
    for (const phrase of phrases([...notes].sort((a, b) => a.time - b.time))) {
      // El aire sale un poco antes, para que la nota se oiga en su sitio.
      const start = Math.max(0, phrase[0]!.time - 0.35 * spec.attack);
      yield start;
      blowPhrase(spec, stage, phrase, start);
    }
  };
}

/** Una frase entera, de un solo aliento, desde el segundo `start` hasta que se apaga del todo. */
function blowPhrase(
  spec: WindSpec,
  stage: Stage,
  phrase: readonly PlayedNote[],
  start: number,
): void {
  const { sampleRate, bus, random } = stage;
  const last = phrase.at(-1)!;
  const end = last.time + last.seconds;
  const frames = Math.round((end - start + 2.5 * spec.release) * sampleRate);
  const origin = Math.round(start * sampleRate);
  const shift = bus.reserve(origin, Math.min(bus.frames, origin + frames));
  const { left, right } = bus;
  const breathNoise = hiss(random, sampleRate);
  const air = new SynthFilter(sampleRate);
  const top = new SynthFilter(sampleRate);
  const harmonics = spec.harmonics.map(dbToGain);
  let phase = 0;
  let index = 0;
  // Entra un poco por debajo de la nota y sube al coger aire.
  let midi = phrase[0]!.midi - 0.35;
  let level = 0;
  const vibratoStart = TAU * random();
  const slide = Math.exp(-CONTROL / (spec.slide * 0.4 * sampleRate));
  const rise = Math.exp(-CONTROL / (spec.attack * 0.45 * sampleRate));
  const fall = Math.exp(-CONTROL / (spec.release * 0.3 * sampleRate));
  const wander = [0.31 + jitter(random, 0.1), 0.83 + jitter(random, 0.2)] as const;
  let flutter = 0;
  let gain = 0;
  for (let block = 0; block < frames; block += CONTROL) {
    const t = start + block / sampleRate;
    while (index + 1 < phrase.length && t >= phrase[index + 1]!.time) index++;
    const note = phrase[index]!;
    const age = Math.max(0, t - note.time);
    const sounding = t < end;
    // Cada nota tiene su arco: crece y se recoge, y más cuanto más dura.
    const swell = Math.min(0.3, 0.06 + 0.14 * note.seconds);
    const progress = Math.min(1, age / Math.max(0.25, note.seconds));
    const arc = 1 - swell + swell * Math.sin(Math.PI * progress ** 0.8);
    // Al cambiar de nota ligada, la lengua o el dedo cortan el aire un instante.
    const tongue = index > 0 && age < 0.05 ? 0.72 + 0.28 * (age / 0.05) : 1;
    const target = sounding ? velocityGain(note.velocity) * arc * tongue : 0;
    level = target + (level - target) * (target > level ? rise : fall);
    midi = note.midi + (midi - note.midi) * slide;
    const depth = Math.min(1, Math.max(0, (age - 0.22) / 0.5));
    // Su velocidad va y viene un 4 %. Es la integral de Hz·(1 + 0,04·sen t): si se multiplicara la
    // velocidad por `t`, a los dos minutos iría cinco veces más rápido.
    const vibrato = Math.sin(TAU * spec.vibratoHz * (t - 0.04 * Math.cos(t)) + vibratoStart);
    const cents =
      depth * spec.vibratoCents * vibrato +
      2.5 * Math.sin(TAU * wander[0] * t) +
      1.5 * Math.sin(TAU * wander[1] * t);
    const hz = midiToFrequency(midi + cents / 100);
    const step = hz / sampleRate;
    // El aire no es una máquina: tiembla un poco, sin compás.
    flutter += 0.02 * (jitter(random, 1) - flutter);
    const steady = (1 + 0.9 * flutter) * (1 - spec.vibratoLevel * depth * (0.5 - 0.5 * vibrato));
    const next = block + CONTROL >= frames ? 0 : level * steady;
    // Con más aire, más armónicos.
    const blow = 0.35 + 1.1 * note.velocity * (0.8 + 0.2 * vibrato * depth);
    const chiff = age < 0.06 && index === 0 ? 1 + 5 * (1 - age / 0.06) : 1;
    const breath = dbToGain(spec.breath) * chiff;
    const stop = Math.min(frames, block + CONTROL);
    const slope = (next - gain) / CONTROL;
    for (let i = block; i < stop; i++) {
      gain += slope;
      let x = sine(phase);
      for (let h = 0; h < harmonics.length; h++) {
        const upper = hz * (h + 2);
        if (upper > sampleRate * 0.45) break;
        x += harmonics[h]! * blow * sine(phase * (h + 2) + 0.13 * h);
      }
      const white = breathNoise();
      x += breath * (3.2 * air.step(white, hz * 1.5, 1.2, 'bandpass'));
      x += 0.5 * breath * top.step(white, 4200, 0.7, 'bandpass');
      phase += step;
      if (phase >= 1) phase -= 1;
      if (origin + i >= bus.frames) break;
      const at = origin + i - shift;
      const y = 0.42 * gain * x;
      left[at] = left[at]! + y;
      right[at] = right[at]! + y;
    }
  }
}
