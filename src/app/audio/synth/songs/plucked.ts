/**
 * Cuerdas pulsadas: arpa, guitarra de nailon, contrabajo y el *pizzicato* de una sección de cuerda.
 * Todas son la misma cuerda modal con otros números: dónde se pulsa, lo blando que es el dedo,
 * cuánto dura cada parcial y qué caja resuena debajo.
 */
import { dbToGain } from '../effects';
import { SynthFilter } from '../filter';
import { midiToFrequency } from '../music';
import { createRandom, jitter, type Random } from '../random';
import { curveAt, type Curve } from './curve';
import { hiss } from './hiss';
import { startFrame, velocityGain, type Instrument } from './instrument';
import { ring, type Mode } from './modal';
import type { NoteBuffer } from './stereo';

/** Un modo de la caja: [Hz, segundos hasta −60 dB, nivel en dB respecto a la nota]. */
type BodyMode = readonly [hz: number, t60: number, db: number];

export interface StringSpec {
  /** Dónde se pulsa, en fracción de la cuerda (la mitad deja solo los parciales impares). */
  readonly pluck: number;
  /** Hasta dónde llega el brillo con una pulsación media, en Hz. */
  readonly brightness: number;
  /** Inarmonicidad B de la cuerda. */
  readonly stiffness: number;
  /** Segundos hasta −60 dB de la fundamental, por nota. */
  readonly decay: Curve;
  /** Cuánto antes se apaga cada parcial que el anterior. */
  readonly damping: number;
  /** Segundos hasta que calla al soltarla. */
  readonly release: number;
  readonly attack: number;
  readonly body: readonly BodyMode[];
  /** Ruido del dedo: frecuencia central y nivel en dB. */
  readonly finger: readonly [hz: number, db: number];
  /** Apertura estéreo por alturas (0–1) y nota del centro. */
  readonly width: number;
  readonly center: number;
  /** Cuántos músicos la tocan a la vez (una sección, más ancha y menos exacta). */
  readonly players?: number;
}

export const HARP: StringSpec = {
  pluck: 0.38,
  brightness: 2300,
  stiffness: 3e-5,
  decay: [
    [36, 7.5],
    [48, 6.2],
    [60, 4.4],
    [72, 2.8],
    [84, 1.5],
    [96, 0.7],
  ],
  damping: 0.34,
  release: 0.5,
  attack: 0.0016,
  body: [
    [142, 0.16, -20],
    [238, 0.12, -22],
    [410, 0.08, -26],
  ],
  finger: [1800, -30],
  width: 0.5,
  center: 64,
};

export const NYLON: StringSpec = {
  pluck: 0.21,
  brightness: 2600,
  stiffness: 6e-5,
  decay: [
    [40, 7],
    [52, 4.8],
    [64, 3.1],
    [76, 1.7],
    [88, 0.8],
  ],
  damping: 0.36,
  release: 0.16,
  attack: 0.0013,
  body: [
    [99, 0.2, -14],
    [197, 0.16, -15],
    [268, 0.1, -20],
    [392, 0.08, -20],
    [560, 0.05, -24],
  ],
  finger: [2700, -24],
  width: 0.18,
  center: 60,
};

export const UPRIGHT: StringSpec = {
  pluck: 0.23,
  brightness: 900,
  stiffness: 1.2e-4,
  decay: [
    [28, 5],
    [36, 4.2],
    [43, 3.3],
    [52, 2.2],
    [64, 1.2],
  ],
  damping: 0.42,
  release: 0.13,
  attack: 0.0032,
  body: [
    [61, 0.18, -15],
    [103, 0.16, -14],
    [172, 0.09, -20],
    [330, 0.05, -26],
  ],
  finger: [700, -22],
  width: 0.05,
  center: 40,
};

export const PIZZICATO: StringSpec = {
  pluck: 0.16,
  brightness: 2100,
  stiffness: 8e-5,
  decay: [
    [36, 1.7],
    [48, 1.15],
    [60, 0.75],
    [72, 0.45],
    [84, 0.26],
  ],
  damping: 0.3,
  release: 0.18,
  attack: 0.0018,
  body: [
    [118, 0.12, -18],
    [284, 0.09, -16],
    [462, 0.07, -17],
    [690, 0.05, -21],
  ],
  finger: [1500, -28],
  width: 0.55,
  center: 58,
  players: 3,
};

/** Los modos de una cuerda pulsada, con su caja. Cada nota tiene su timbre, siempre el mismo. */
export function stringModes(
  spec: StringSpec,
  midi: number,
  velocity: number,
  sampleRate: number,
  player = 0,
): Mode[] {
  const random = createRandom(0x57a1 + Math.round(midi) * 6151 + player * 97);
  const f0 = midiToFrequency(midi);
  const brightness = spec.brightness * 2 ** ((midi - 60) / 40) * (0.45 + 1.2 * velocity);
  const decay = curveAt(spec.decay, midi);
  const limit = Math.min(10_000, sampleRate * 0.45);
  const place = Math.max(-1, Math.min(1, (midi - spec.center) / 26)) * spec.width;
  const modes: Mode[] = [];
  let power = 0;
  for (let n = 1; n <= 32; n++) {
    const hz = n * f0 * Math.sqrt(1 + spec.stiffness * n * n);
    if (hz > limit) break;
    const pluck = Math.max(0.08, Math.abs(Math.sin(Math.PI * n * spec.pluck))) / n ** 0.55;
    const finger = (1 + (hz / brightness) ** 2) ** -1.2;
    const gain = pluck * finger * dbToGain(jitter(random, 1.8));
    const t60 = 1 / ((1 + spec.damping * (n - 1)) / decay + (hz / 4600) ** 2 * 1.8);
    const beating = (0.05 + 0.16 * random()) * (1 + 0.1 * n);
    const pan = place + jitter(random, 0.12);
    const left = gain * Math.sqrt(1 - pan);
    const right = gain * Math.sqrt(1 + pan);
    const phaseLeft = 2 * Math.PI * random();
    const phaseRight = phaseLeft + jitter(random, 0.3 + 1.1 * Math.min(1, hz / 1600));
    power += gain * gain;
    modes.push({
      hz,
      left: 0.78 * left,
      right: 0.78 * right,
      t60: t60 * 0.55,
      phaseLeft,
      phaseRight,
    });
    if (n <= 7) {
      modes.push({
        hz: hz + beating,
        left: 0.36 * left,
        right: 0.36 * right,
        t60: t60 * 1.3,
        phaseLeft: phaseLeft + 0.3,
        phaseRight: phaseRight + 0.3,
      });
    }
  }
  const level = 0.3 / Math.sqrt(power);
  const string = modes.map((mode) => ({
    ...mode,
    left: mode.left * level,
    right: mode.right * level,
  }));
  const body = spec.body.map(([hz, t60, db]) => {
    const gain = 0.6 * dbToGain(db);
    const phase = 2 * Math.PI * random();
    return {
      hz: hz * (1 + jitter(random, 0.03)),
      left: gain,
      right: gain,
      t60,
      phaseLeft: phase,
      phaseRight: phase + 0.5,
    };
  });
  return [...string, ...body];
}

/** El roce del dedo al soltar la cuerda. */
function fingerNoise(
  out: NoteBuffer,
  spec: StringSpec,
  sampleRate: number,
  random: Random,
  velocity: number,
): void {
  const [hz, db] = spec.finger;
  const white = hiss(random, sampleRate);
  const filter = new SynthFilter(sampleRate);
  const gain = 0.6 * dbToGain(db) * (0.5 + velocity);
  const frames = Math.min(out.length, Math.round(0.03 * sampleRate));
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const x = filter.step(white(), hz, 0.9, 'bandpass') * Math.exp(-t / 0.005) * gain;
    out.left[i] = out.left[i]! + x;
    out.right[i] = out.right[i]! + x;
  }
}

/** Un instrumento de cuerda pulsada. */
export function plucked(spec: StringSpec): Instrument {
  const players = spec.players ?? 1;
  return (stage, notes) => {
    for (const note of notes) {
      const gain = velocityGain(note.velocity) / Math.sqrt(players);
      const strike = { attack: spec.attack, gate: note.seconds, release: spec.release };
      for (let player = 0; player < players; player++) {
        // Cada músico de la sección entra a su aire, algo desafinado y desde su silla.
        const alone = players === 1;
        const cents = alone ? 0 : jitter(stage.random, 7);
        const late = alone ? 0 : 0.02 * stage.random();
        const seat = alone ? 0 : (player / (players - 1) - 0.5) * 0.9;
        const modes = stringModes(
          spec,
          note.midi + cents / 100,
          note.velocity,
          stage.sampleRate,
          player,
        );
        ring(stage.note, modes, strike, stage.sampleRate);
        fingerNoise(stage.note, spec, stage.sampleRate, stage.random, note.velocity);
        const start = startFrame(stage, { ...note, time: note.time + late });
        stage.note.mixInto(
          stage.bus,
          start,
          gain * Math.sqrt(1 - seat),
          gain * Math.sqrt(1 + seat),
        );
      }
    }
  };
}
