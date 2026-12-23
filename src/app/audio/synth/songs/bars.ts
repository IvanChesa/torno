/**
 * Láminas y púas: vibráfono, marimba, kalimba, caja de música, celesta y glockenspiel. Una lámina
 * vibra con pocos modos muy separados; la proporción entre ellos es lo que la distingue de una
 * cuerda (y lo que distingue una marimba de un vibráfono).
 */
import { dbToGain } from '../effects';
import { SynthFilter } from '../filter';
import { midiToFrequency } from '../music';
import { createRandom, jitter } from '../random';
import { curveAt, type Curve } from './curve';
import { hiss } from './hiss';
import { startFrame, velocityGain, type Instrument } from './instrument';
import { ring, type Mode } from './modal';

export interface BarSpec {
  /** [proporción con la fundamental, nivel en dB, caída respecto a la fundamental]. */
  readonly modes: readonly (readonly [ratio: number, db: number, decay: number])[];
  /** Segundos hasta −60 dB de la fundamental, por nota. */
  readonly decay: Curve;
  /** Cuánto suben los modos agudos con la fuerza, en dB (la maza, más dura al golpear fuerte). */
  readonly bite: number;
  readonly attack: number;
  /** Segundos hasta que calla al soltar la nota. */
  readonly release: number;
  /** Golpe de la maza: Hz, constante de tiempo y nivel en dB. */
  readonly mallet: readonly [hz: number, decay: number, db: number];
  readonly width: number;
  readonly center: number;
  /** Suena hasta el final aunque la nota se suelte (no hay apagador). */
  readonly rings: boolean;
}

export const VIBRAPHONE: BarSpec = {
  modes: [
    [1, 0, 1],
    [3.984, -14, 0.3],
    [9.94, -26, 0.08],
  ],
  decay: [
    [53, 9],
    [65, 7],
    [77, 4.6],
    [89, 2.8],
  ],
  bite: 9,
  attack: 0.0022,
  release: 0.45,
  mallet: [520, 0.006, -27],
  width: 0.35,
  center: 69,
  rings: false,
};

export const MARIMBA: BarSpec = {
  modes: [
    [1, 0, 1],
    [3.92, -14, 0.3],
    [9.24, -24, 0.12],
    [16.3, -36, 0.06],
  ],
  decay: [
    [45, 2.2],
    [57, 1.4],
    [69, 0.85],
    [81, 0.5],
    [93, 0.28],
  ],
  bite: 8,
  attack: 0.0011,
  release: 0.6,
  mallet: [900, 0.004, -20],
  width: 0.4,
  center: 66,
  rings: true,
};

export const KALIMBA: BarSpec = {
  modes: [
    [1, 0, 1],
    [2.01, -27, 0.5],
    [5.72, -19, 0.12],
    [14.6, -31, 0.05],
  ],
  decay: [
    [55, 2.8],
    [67, 2.1],
    [79, 1.4],
    [91, 0.8],
  ],
  bite: 8,
  attack: 0.0009,
  release: 0.5,
  mallet: [2100, 0.0025, -22],
  width: 0.45,
  center: 72,
  rings: true,
};

export const MUSIC_BOX: BarSpec = {
  modes: [
    [1, 0, 1],
    [2.0, -22, 0.6],
    [6.27, -13, 0.22],
    [17.5, -26, 0.08],
  ],
  decay: [
    [67, 3.4],
    [79, 2.6],
    [91, 1.7],
    [103, 0.9],
  ],
  bite: 5,
  attack: 0.0006,
  release: 0.6,
  mallet: [3200, 0.002, -24],
  width: 0.4,
  center: 82,
  rings: true,
};

export const CELESTA: BarSpec = {
  modes: [
    [1, 0, 1],
    [2.76, -25, 0.4],
    [4.05, -21, 0.3],
    [9.8, -36, 0.1],
  ],
  decay: [
    [60, 3.6],
    [72, 2.8],
    [84, 1.9],
    [96, 1.1],
  ],
  bite: 6,
  attack: 0.0018,
  release: 0.4,
  mallet: [800, 0.005, -26],
  width: 0.4,
  center: 78,
  rings: false,
};

export const GLOCKENSPIEL: BarSpec = {
  modes: [
    [1, 0, 1],
    [2.756, -9, 0.45],
    [5.404, -15, 0.25],
    [8.93, -24, 0.12],
  ],
  decay: [
    [72, 5],
    [84, 3.8],
    [96, 2.4],
    [108, 1.3],
  ],
  bite: 5,
  attack: 0.0007,
  release: 1,
  mallet: [4200, 0.002, -26],
  width: 0.4,
  center: 90,
  rings: true,
};

/** Los modos de una lámina, con un batido mínimo en la fundamental (ninguna es perfecta). */
export function barModes(spec: BarSpec, midi: number, velocity: number): Mode[] {
  const random = createRandom(0xba55 + Math.round(midi) * 4801);
  const f0 = midiToFrequency(midi);
  const decay = curveAt(spec.decay, midi);
  const pan = Math.max(-1, Math.min(1, (midi - spec.center) / 20)) * spec.width;
  const modes: Mode[] = [];
  spec.modes.forEach(([ratio, db, share], index) => {
    const bite = index === 0 ? 0 : spec.bite * (velocity - 0.6) * 2;
    const gain = 0.42 * dbToGain(db + bite + (index === 0 ? 0 : jitter(random, 2)));
    const hz = f0 * ratio * (index === 0 ? 1 : 1 + jitter(random, 0.006));
    const phaseLeft = index === 0 ? 0 : 2 * Math.PI * random();
    const phaseRight = phaseLeft + jitter(random, index === 0 ? 0.5 : 1.6);
    const left = gain * Math.sqrt(1 - pan);
    const right = gain * Math.sqrt(1 + pan);
    const t60 = decay * share;
    modes.push({ hz, left, right, t60, phaseLeft, phaseRight });
    if (index === 0) {
      const beat = 0.25 + 0.35 * random();
      modes.push({
        hz: hz + beat,
        left: 0.16 * right,
        right: 0.16 * left,
        t60: t60 * 1.2,
        phaseLeft: 1,
        phaseRight: 2.2,
      });
    }
  });
  return modes;
}

/** Un instrumento de láminas. */
export function bars(spec: BarSpec): Instrument {
  return (stage, notes) => {
    const { sampleRate, random } = stage;
    const white = hiss(random, sampleRate);
    const [malletHz, malletDecay, malletDb] = spec.mallet;
    for (const note of notes) {
      const gate = spec.rings ? 60 : note.seconds;
      ring(
        stage.note,
        barModes(spec, note.midi, note.velocity),
        { attack: spec.attack, gate, release: spec.release },
        sampleRate,
      );
      const filter = new SynthFilter(sampleRate);
      const level = 0.8 * dbToGain(malletDb) * (0.4 + note.velocity);
      const frames = Math.min(stage.note.length, Math.round(8 * malletDecay * sampleRate));
      for (let i = 0; i < frames; i++) {
        const w = Math.exp(-i / (malletDecay * sampleRate)) * Math.min(1, i / 12);
        const x = level * w * filter.step(white(), malletHz, 1.1, 'bandpass');
        stage.note.left[i] = stage.note.left[i]! + x;
        stage.note.right[i] = stage.note.right[i]! + x;
      }
      const gain = velocityGain(note.velocity);
      stage.note.mixInto(stage.bus, startFrame(stage, note), gain, gain);
    }
  };
}
