/**
 * Los que llevan corriente: piano eléctrico de lengüetas y los sintetizadores de la canción
 * electrónica (bajo, púa, voz solista y acorde de sierras). El bajo de fondo, también.
 */
import { softClip } from '../effects';
import { adsr, adsrLength, type Adsr } from '../envelope';
import { SynthFilter } from '../filter';
import { midiToFrequency } from '../music';
import { polyBlep, sine } from '../oscillators';
import { jitter } from '../random';
import { curveAt } from './curve';
import { startFrame, velocityGain, type Instrument } from './instrument';

/**
 * Piano eléctrico: una lengüeta que vibra delante de una pastilla. La pastilla no es lineal (su
 * campo cae con la distancia), así que al tocar fuerte aparecen armónicos y al apagarse la nota se
 * redondea sola. Encima, la campanilla breve de la lengüeta.
 */
export function electricPiano(): Instrument {
  return (stage, notes) => {
    const { sampleRate, random, note: out } = stage;
    for (const note of notes) {
      const hz = midiToFrequency(note.midi);
      const decay = curveAt(
        [
          [36, 9],
          [55, 6.5],
          [72, 4],
          [88, 2],
        ],
        note.midi,
      );
      const release = 0.22;
      const length = Math.ceil((Math.min(note.seconds, decay) + release) * sampleRate);
      const gate = Math.round(note.seconds * sampleRate);
      out.reset(length);
      const slow = Math.exp(-6.9 / (decay * sampleRate));
      const quick = Math.exp(-1 / (0.16 * sampleRate));
      const damp = Math.exp(-6.9 / (release * sampleRate));
      const chime = Math.exp(-1 / (0.05 * sampleRate));
      const attack = Math.round((0.0012 + 0.0025 * (1 - note.velocity)) * sampleRate);
      // Cuánto se mueve la lengüeta y a qué altura de la pastilla está.
      const swing = 0.24 + 0.95 * note.velocity ** 1.5;
      const offset = 0.4;
      const norm =
        0.36 / Math.max(0.05, swing * ((2 * offset) / (1 + offset * offset) ** 2) * 1.15);
      const step = hz / sampleRate;
      const chimeStep = Math.min(0.45, (hz * 7.08) / sampleRate);
      const chimeGain = 0.1 * note.velocity;
      const pan = Math.max(-0.35, Math.min(0.35, (note.midi - 62) / 60));
      const gainLeft = Math.sqrt(1 - pan);
      const gainRight = Math.sqrt(1 + pan);
      let phase = 0;
      let chimePhase = random();
      let body = 0.72;
      let bloom = 0.28;
      let ringing = 1;
      let average = 0;
      for (let i = 0; i < length; i++) {
        if (i >= gate) body *= damp;
        const level = body + bloom;
        const s = sine(phase);
        const c = sine(phase + 0.25);
        const d = offset + swing * level * s;
        const field = 1 + d * d;
        let y = (norm * swing * level * c * 2 * d) / (field * field);
        // El previo redondea más por un lado que por el otro: segundo armónico, sin continua.
        y += 1.3 * y * y;
        average += 0.003 * (y - average);
        y -= average;
        if (ringing > 1e-4) {
          y += chimeGain * ringing * sine(chimePhase);
          chimePhase += chimeStep;
          if (chimePhase >= 1) chimePhase -= 1;
          ringing *= chime;
        }
        if (i < attack) y *= i / attack;
        out.left[i] = gainLeft * y;
        out.right[i] = gainRight * y;
        body *= slow;
        bloom *= i >= gate ? damp : quick;
        phase += step;
        if (phase >= 1) phase -= 1;
      }
      // La fuerza ya está en el movimiento de la lengüeta: aquí solo falta el nivel.
      const gain = velocityGain(note.velocity);
      stage.note.mixInto(stage.bus, startFrame(stage, note), gain, gain);
    }
  };
}

/** Un seno grave con un poco de segundo y tercer armónico, para que se oiga en altavoces pequeños. */
export function sub(): Instrument {
  const envelope: Adsr = { attack: 0.012, decay: 0.8, sustain: 0.8, release: 0.09 };
  return (stage, notes) => {
    const { sampleRate, note: out } = stage;
    for (const note of notes) {
      const length = adsrLength(envelope, note.seconds, sampleRate);
      const level = adsr(envelope, note.seconds, sampleRate);
      const step = midiToFrequency(note.midi) / sampleRate;
      out.reset(length);
      let phase = 0;
      for (let i = 0; i < length; i++) {
        const x = sine(phase) + 0.2 * sine(2 * phase) + 0.08 * sine(3 * phase);
        const y = 0.5 * level[i]! * softClip(1.3 * x);
        out.left[i] = y;
        out.right[i] = y;
        phase += step;
        if (phase >= 1) phase -= 1;
      }
      const gain = velocityGain(note.velocity);
      stage.note.mixInto(stage.bus, startFrame(stage, note), gain, gain);
    }
  };
}

export interface SynthSpec {
  /** Sierras (0) o pulsos (0–1, su ancho). */
  readonly pulse: number;
  /** Voces por nota y su desafinado, en cents. */
  readonly voices: number;
  readonly detune: number;
  /** Nivel de un seno una octava por debajo. */
  readonly sub: number;
  readonly envelope: Adsr;
  /** Corte del filtro: en reposo, cuánto se abre al atacar y en cuánto se cierra (segundos). */
  readonly cutoff: number;
  readonly sweep: number;
  readonly sweepDecay: number;
  readonly resonance: number;
  /** Cuánto sube el corte con la nota (0–1). */
  readonly tracking: number;
  readonly drive: number;
  readonly width: number;
}

export const SYNTH_BASS: SynthSpec = {
  pulse: 0,
  voices: 2,
  detune: 6,
  sub: 0.9,
  envelope: { attack: 0.003, decay: 0.3, sustain: 0.6, release: 0.05 },
  cutoff: 190,
  sweep: 1500,
  sweepDecay: 0.1,
  resonance: 1.3,
  tracking: 0.3,
  drive: 1.7,
  width: 0,
};

export const SYNTH_PLUCK: SynthSpec = {
  pulse: 0,
  voices: 3,
  detune: 9,
  sub: 0,
  envelope: { attack: 0.002, decay: 0.16, sustain: 0.12, release: 0.14 },
  cutoff: 420,
  sweep: 5200,
  sweepDecay: 0.075,
  resonance: 1.1,
  tracking: 0.5,
  drive: 1.1,
  width: 0.6,
};

export const SYNTH_LEAD: SynthSpec = {
  pulse: 0.42,
  voices: 3,
  detune: 7,
  sub: 0.25,
  envelope: { attack: 0.012, decay: 0.5, sustain: 0.7, release: 0.18 },
  cutoff: 1500,
  sweep: 2600,
  sweepDecay: 0.35,
  resonance: 0.9,
  tracking: 0.5,
  drive: 1.2,
  width: 0.4,
};

export const SAW_CHORD: SynthSpec = {
  pulse: 0,
  voices: 7,
  detune: 16,
  sub: 0,
  envelope: { attack: 0.01, decay: 0.7, sustain: 0.75, release: 0.25 },
  cutoff: 1300,
  sweep: 3600,
  sweepDecay: 0.4,
  resonance: 0.75,
  tracking: 0.3,
  drive: 1,
  width: 0.95,
};

/** `openness(t)`: cuánto multiplica el corte en el segundo `t` (los barridos largos del filtro). */
export type Openness = (time: number) => number;

/** Un sintetizador sustractivo: sierras o pulsos desafinados, filtro con envolvente y saturación. */
export function synth(spec: SynthSpec, openness: Openness = () => 1): Instrument {
  return (stage, notes) => {
    const { sampleRate, random, note: out } = stage;
    const phases = new Float64Array(spec.voices);
    const steps = new Float64Array(spec.voices);
    const gainsLeft = new Float64Array(spec.voices);
    const gainsRight = new Float64Array(spec.voices);
    // La media de un pulso que no es cuadrado: sin quitarla, cada nota entra con un golpe grave.
    const mean = 2 * spec.pulse - 1;
    for (const note of notes) {
      const length = adsrLength(spec.envelope, note.seconds, sampleRate);
      const level = adsr(spec.envelope, note.seconds, sampleRate);
      const hz = midiToFrequency(note.midi);
      out.reset(length);
      for (let v = 0; v < spec.voices; v++) {
        const seat = spec.voices === 1 ? 0 : (2 * v) / (spec.voices - 1) - 1;
        const cents = seat * spec.detune + jitter(random, 1);
        steps[v] = Math.min(0.45, (hz * 2 ** (cents / 1200)) / sampleRate);
        phases[v] = random();
        // Las voces de los lados, alternadas: ningún canal se queda con todas las agudas.
        const pan = (v % 2 === 0 ? seat : -seat) * spec.width;
        gainsLeft[v] = Math.sqrt((1 - pan) / spec.voices);
        gainsRight[v] = Math.sqrt((1 + pan) / spec.voices);
      }
      const low = new SynthFilter(sampleRate);
      const lowRight = new SynthFilter(sampleRate);
      const tracked = (hz / 262) ** spec.tracking;
      const sweep = spec.sweep * (0.35 + 0.9 * note.velocity);
      const close = Math.exp(-16 / (spec.sweepDecay * sampleRate));
      let opening = 1;
      let cutoff = 0;
      let subPhase = 0;
      const subStep = hz / 2 / sampleRate;
      for (let i = 0; i < length; i++) {
        if (i % 16 === 0) {
          const open = openness(note.time + i / sampleRate);
          cutoff = (spec.cutoff + sweep * opening) * tracked * open;
          opening *= close;
        }
        let x = 0;
        let y = 0;
        for (let v = 0; v < spec.voices; v++) {
          const p = phases[v]!;
          const dt = steps[v]!;
          let wave: number;
          if (spec.pulse > 0) {
            const shifted = p + 1 - spec.pulse >= 1 ? p - spec.pulse : p + 1 - spec.pulse;
            const square = (p < spec.pulse ? 1 : -1) + polyBlep(p, dt) - polyBlep(shifted, dt);
            wave = 0.8 * (square - mean);
          } else {
            wave = 2 * p - 1 - polyBlep(p, dt);
          }
          x += gainsLeft[v]! * wave;
          y += gainsRight[v]! * wave;
          const next = p + dt;
          phases[v] = next >= 1 ? next - 1 : next;
        }
        if (spec.sub > 0) {
          const s = spec.sub * sine(subPhase);
          x += s;
          y += s;
          subPhase += subStep;
          if (subPhase >= 1) subPhase -= 1;
        }
        const gain = 0.4 * level[i]!;
        const a = low.step(x, cutoff, spec.resonance, 'lowpass');
        const b = spec.width > 0 ? lowRight.step(y, cutoff, spec.resonance, 'lowpass') : a;
        out.left[i] = gain * softClip(spec.drive * a);
        out.right[i] = gain * softClip(spec.drive * b);
      }
      const gain = velocityGain(note.velocity);
      stage.note.mixInto(stage.bus, startFrame(stage, note), gain, gain);
    }
  };
}
