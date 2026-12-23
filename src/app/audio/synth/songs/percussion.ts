/**
 * Percusión de las canciones: batería de escobillas, percusión de barro y batería electrónica. Los
 * golpes se renderizan una vez por fuerza y variante y se reparten: dos iguales seguidos no suenan
 * idénticos. Los platillos son modales (docenas de senos sin relación entre sí que se apagan antes
 * cuanto más agudos), no ruido filtrado: por eso brillan sin raspar.
 */
import { dbToGain, softClip } from '../effects';
import { SynthFilter } from '../filter';
import { sine } from '../oscillators';
import { createRandom, jitter, type Random } from '../random';
import { hiss } from './hiss';
import {
  noteByNote,
  startFrame,
  velocityGain,
  type Instrument,
  type PlayedNote,
} from './instrument';
import { fadeOut, ring, type Mode } from './modal';
import { louder, steps, type ScoreNote } from './score';
import { NoteBuffer, panGains } from './stereo';

/** Un golpe: escribe su sonido entero en `out` (amplitud ≈ 1). `force`, de 0 a 1. */
type Hit = (out: NoteBuffer, sampleRate: number, random: Random, force: number) => void;

const frames = (seconds: number, sampleRate: number) => Math.round(seconds * sampleRate);

/** Escribe un sonido mono en los dos canales. */
function mono(
  out: NoteBuffer,
  sampleRate: number,
  seconds: number,
  render: (t: number, i: number) => number,
): void {
  out.reset(frames(seconds, sampleRate));
  for (let i = 0; i < out.length; i++) {
    const x = render(i / sampleRate, i);
    out.left[i] = x;
    out.right[i] = x;
  }
  fadeOut(out, frames(0.004, sampleRate));
}

export interface KickSpec {
  readonly from: number;
  readonly to: number;
  readonly sweep: number;
  readonly decay: number;
  readonly click: number;
  readonly clickHz: number;
  readonly drive: number;
}

/** Bombo blando, de maza de fieltro. */
export const SOFT_KICK: KickSpec = {
  from: 115,
  to: 49,
  sweep: 0.03,
  decay: 0.17,
  click: 0.25,
  clickHz: 1100,
  drive: 1.25,
};

/** Bombo de pista: más profundo, con pegada. */
export const CLUB_KICK: KickSpec = {
  from: 260,
  to: 48,
  sweep: 0.028,
  decay: 0.2,
  click: 0.5,
  clickHz: 3200,
  drive: 2,
};

const kick =
  (spec: KickSpec): Hit =>
  (out, sampleRate, random, force) => {
    const white = hiss(random, sampleRate);
    const click = new SynthFilter(sampleRate);
    let phase = 0.22;
    mono(out, sampleRate, spec.decay * 4.5, (t) => {
      const hz = spec.to + (spec.from - spec.to) * Math.exp(-t / spec.sweep);
      phase = (phase + hz / sampleRate) % 1;
      const body = sine(phase) * Math.exp(-t / spec.decay) * Math.min(1, t / 0.0012);
      const tick = click.step(white(), spec.clickHz, 0.7, 'bandpass');
      const beater = spec.click * (0.4 + 0.8 * force) * 1.6 * tick * Math.exp(-t / 0.0035);
      return (softClip(spec.drive * (body + beater)) / softClip(spec.drive)) * 0.9;
    });
  };

/** Caja con escobilla: un roce breve con algo de parche debajo. */
const brushTap: Hit = (out, sampleRate, random, force) => {
  const white = hiss(random, sampleRate);
  const low = new SynthFilter(sampleRate);
  const high = new SynthFilter(sampleRate);
  let phase = 0;
  mono(out, sampleRate, 0.32, (t) => {
    const hz = 178 + 60 * Math.exp(-t / 0.01);
    phase = (phase + hz / sampleRate) % 1;
    const skin = sine(phase) * Math.exp(-t / 0.055) * 0.34 * Math.min(1, t / 0.001);
    const x = white();
    const wires = 1.5 * low.step(x, 2300, 0.6, 'bandpass') * Math.exp(-t / 0.05);
    const air = 0.7 * high.step(x, 6200, 0.7, 'bandpass') * Math.exp(-t / 0.075);
    const spread = Math.min(1, t / (0.004 + 0.003 * (1 - force)));
    return skin + spread * (wires + air) * (0.55 + 0.45 * force);
  });
};

/** El arrastre de la escobilla en círculo sobre el parche. */
const brushSweep: Hit = (out, sampleRate, random) => {
  const white = hiss(random, sampleRate);
  const band = new SynthFilter(sampleRate);
  mono(out, sampleRate, 0.42, (t) => {
    const w = Math.sin(Math.PI * Math.min(1, t / 0.4)) ** 1.5;
    return 1.2 * w * band.step(white(), 2600 + 2200 * w, 0.6, 'bandpass');
  });
};

/** Aro de la caja. */
const rimClick: Hit = (out, sampleRate, random, force) => {
  const modes: Mode[] = [
    [418, -6, 0.05],
    [1080, 0, 0.045],
    [1715, -4, 0.04],
    [2890, -9, 0.025],
    [4400, -15, 0.015],
  ].map(([hz, db, t60]) => {
    const gain = 0.4 * dbToGain(db! + (hz! > 2000 ? 6 * (force - 0.6) : 0));
    const phase = 2 * Math.PI * random();
    return {
      hz: hz! * (1 + jitter(random, 0.01)),
      left: gain,
      right: gain,
      t60: t60! * 1.6,
      phaseLeft: phase,
      phaseRight: phase + 0.4,
    };
  });
  ring(out, modes, { attack: 0.0004, gate: 9, release: 0.1 }, sampleRate);
};

export interface CymbalSpec {
  readonly modes: number;
  readonly from: number;
  readonly to: number;
  /** Segundos hasta −60 dB en los graves y en los agudos. */
  readonly long: number;
  readonly short: number;
  /** Pendiente del espectro, en dB por octava desde 3 kHz. */
  readonly tilt: number;
  readonly attack: number;
  /** El toque de la baqueta en la campana: nivel de unos pocos modos claros. */
  readonly ping: number;
}

const RIDE: CymbalSpec = {
  modes: 84,
  from: 380,
  to: 12_500,
  long: 3.2,
  short: 0.5,
  tilt: -3.5,
  attack: 0.0012,
  ping: 1,
};

const HAT: CymbalSpec = {
  modes: 56,
  from: 2600,
  to: 14_500,
  long: 0.11,
  short: 0.055,
  tilt: -1.5,
  attack: 0.0006,
  ping: 0.2,
};

const OPEN_HAT: CymbalSpec = { ...HAT, long: 0.75, short: 0.3, attack: 0.001 };

const CRASH: CymbalSpec = {
  modes: 128,
  from: 300,
  to: 14_000,
  long: 4.8,
  short: 1.1,
  tilt: -3,
  attack: 0.003,
  ping: 0,
};

/** Un platillo: modos repartidos por igual en escala logarítmica, con fases al azar. */
const cymbal =
  (spec: CymbalSpec): Hit =>
  (out, sampleRate, random, force) => {
    const modes: Mode[] = [];
    const top = Math.min(spec.to, sampleRate * 0.45);
    const octaves = Math.log2(spec.to / spec.from);
    for (let k = 0; k < spec.modes; k++) {
      const place = (k + random()) / spec.modes;
      const hz = spec.from * 2 ** (octaves * place);
      if (hz > top) break;
      const above = Math.log2(hz / 3000);
      const tilt = spec.tilt * Math.abs(above) + (above > 0 ? 5 * (force - 0.6) * above : 0);
      const gain = (0.9 / Math.sqrt(spec.modes)) * dbToGain(tilt + jitter(random, 5));
      const pan = jitter(random, 0.5);
      modes.push({
        hz,
        left: gain * Math.sqrt(1 - pan),
        right: gain * Math.sqrt(1 + pan),
        t60: spec.long * (spec.short / spec.long) ** place * (0.7 + 0.6 * random()),
        phaseLeft: 2 * Math.PI * random(),
        phaseRight: 2 * Math.PI * random(),
      });
    }
    if (spec.ping > 0) {
      for (const [hz, db] of [
        [2460, -12],
        [3890, -9],
        [5370, -12],
      ] as const) {
        const gain = 0.5 * spec.ping * dbToGain(db);
        modes.push({
          hz: hz * (1 + jitter(random, 0.004)),
          left: gain,
          right: gain,
          t60: Math.min(spec.long, 0.35),
          phaseLeft: 1,
          phaseRight: 1.6,
        });
      }
    }
    ring(out, modes, { attack: spec.attack, gate: 30, release: 0.1 }, sampleRate);
  };

/** Caja electrónica con palmada: cuerpo corto, bordonera y tres roces muy juntos. */
const clubSnare: Hit = (out, sampleRate, random, force) => {
  const white = hiss(random, sampleRate);
  const band = new SynthFilter(sampleRate);
  const top = new SynthFilter(sampleRate);
  let phase = 0;
  mono(out, sampleRate, 0.34, (t) => {
    const hz = 188 + 130 * Math.exp(-t / 0.012);
    phase = (phase + hz / sampleRate) % 1;
    const body = sine(phase) * Math.exp(-t / 0.06) * 0.5;
    const x = white();
    let claps = 0;
    for (const at of [0, 0.0095, 0.02]) if (t >= at) claps = Math.exp(-(t - at) / 0.006);
    const tail = 0.5 * Math.exp(-t / 0.085);
    const wires = band.step(x, 1900, 0.8, 'bandpass') * (claps + tail);
    const air = top.step(x, 7000, 0.7, 'highpass') * Math.exp(-t / 0.05) * 0.35;
    return 0.9 * softClip(body + 1.35 * wires + air * (0.6 + 0.6 * force));
  });
};

/** Maraca de semillas; la de vuelta, más clara y más corta que la de ida. */
const shaker: Hit = (out, sampleRate, random, force) => {
  const white = hiss(random, sampleRate);
  const band = new SynthFilter(sampleRate);
  const back = force < 0.5;
  const center = back ? 7600 : 6300;
  const rise = back ? 0.014 : 0.02;
  mono(out, sampleRate, 0.13, (t) => {
    const w = t < rise ? (t / rise) ** 2 : Math.exp(-(t - rise) / 0.02);
    return 1.5 * w * band.step(white(), center, 1.1, 'bandpass');
  });
};

/** Udu: un cántaro de barro. El aire de dentro hace el grave, que sube al destapar el agujero. */
const uduLow: Hit = (out, sampleRate, random, force) => {
  const white = hiss(random, sampleRate);
  let phase = 0;
  const skin = new SynthFilter(sampleRate);
  mono(out, sampleRate, 0.75, (t) => {
    const hz = 74 + 34 * (1 - Math.exp(-t / 0.09)) + 26 * Math.exp(-t / 0.008);
    phase = (phase + hz / sampleRate) % 1;
    const air = sine(phase) * Math.exp(-t / 0.17) * Math.min(1, t / 0.004);
    const palm = skin.step(white(), 480, 0.9, 'bandpass') * Math.exp(-t / 0.012);
    return 0.85 * air + 0.5 * force * palm;
  });
};

/** El mismo cántaro, golpeado en la panza con los dedos. */
const uduHigh: Hit = (out, sampleRate, random, force) => {
  const modes: Mode[] = [
    [312, -5, 0.16],
    [655, 0, 0.13],
    [1190, -5, 0.1],
    [1870, -9, 0.07],
    [2960, -14, 0.05],
  ].map(([hz, db, t60]) => {
    const gain = 0.34 * dbToGain(db! + (hz! > 1000 ? 7 * (force - 0.6) : 0));
    const phase = 2 * Math.PI * random();
    return {
      hz: hz! * (1 + jitter(random, 0.012)),
      left: gain,
      right: gain,
      t60: t60!,
      phaseLeft: phase,
      phaseRight: phase + 0.6,
    };
  });
  ring(out, modes, { attack: 0.0008, gate: 9, release: 0.1 }, sampleRate);
};

/** Bombo de marco, tocado con la mano. */
const frameDrum: Hit = (out, sampleRate, random, force) => {
  const modes: Mode[] = [
    [82, 0, 0.6],
    [131, -7, 0.4],
    [176, -11, 0.3],
    [241, -14, 0.22],
    [388, -19, 0.12],
  ].map(([hz, db, t60]) => {
    const gain = 0.62 * dbToGain(db! + (hz! > 150 ? 8 * (force - 0.6) : 0));
    return {
      hz: hz! * (1 + jitter(random, 0.008)),
      left: gain,
      right: gain,
      t60: t60! * 1.3,
      phaseLeft: 0,
      phaseRight: hz! > 150 ? 0.4 : 0,
    };
  });
  ring(out, modes, { attack: 0.0018, gate: 9, release: 0.1 }, sampleRate);
  const white = hiss(random, sampleRate);
  const slap = new SynthFilter(sampleRate);
  for (let i = 0; i < Math.min(out.length, frames(0.05, sampleRate)); i++) {
    const t = i / sampleRate;
    const x = 0.5 * force * slap.step(white(), 1300, 0.8, 'bandpass') * Math.exp(-t / 0.007);
    out.left[i] = out.left[i]! + x;
    out.right[i] = out.right[i]! + x;
  }
};

/** Golpe grave de los cambios de sección. */
const boom: Hit = (out, sampleRate, random) => {
  const white = hiss(random, sampleRate);
  const low = new SynthFilter(sampleRate);
  let phase = 0;
  mono(out, sampleRate, 2.6, (t) => {
    const hz = 41 + 46 * Math.exp(-t / 0.07);
    phase = (phase + hz / sampleRate) % 1;
    const body = sine(phase) * Math.exp(-t / 0.6) * Math.min(1, t / 0.002);
    const rumble = low.step(white(), 170, 0.7, 'lowpass') * Math.exp(-t / 0.25);
    return softClip(1.3 * body + 1.6 * rumble) * 0.9;
  });
};

const HITS = {
  kick: kick(SOFT_KICK),
  clubKick: kick(CLUB_KICK),
  brushTap,
  brushSweep,
  rim: rimClick,
  ride: cymbal(RIDE),
  hat: cymbal(HAT),
  openHat: cymbal(OPEN_HAT),
  crash: cymbal(CRASH),
  clubSnare,
  shaker,
  uduLow,
  uduHigh,
  frameDrum,
  boom,
} satisfies Record<string, Hit>;

export type HitName = keyof typeof HITS;

/** Golpes de la batería por nota: la altura de la nota elige el golpe (así van en la partitura). */
export const HIT_NAMES = Object.keys(HITS) as readonly HitName[];

/** Un golpe suelto en la partitura. */
export const hitAt = (name: HitName, beat: number, velocity: number): ScoreNote => ({
  beat,
  beats: 1,
  midi: HIT_NAMES.indexOf(name),
  velocity,
});

/** Un compás de batería: el dibujo de cada golpe, con los caracteres de `steps`. */
export type DrumBar = Partial<Readonly<Record<HitName, string>>>;

/**
 * Una batería escrita por compases: cada letra del plan es un compás de `patterns` (y el punto, uno
 * en silencio). `amount` se suma a la fuerza de todo.
 */
export const drummer =
  (patterns: Readonly<Record<string, DrumBar>>, bar: number) =>
  (plan: string, from: number, amount = 0): ScoreNote[] =>
    [...plan].flatMap((letter, index) => {
      const pattern = letter === '.' ? {} : patterns[letter];
      if (!pattern) throw new RangeError(`No existe el compás de batería «${letter}»`);
      return Object.entries(pattern).flatMap(([name, dots]) =>
        louder(steps(dots, HIT_NAMES.indexOf(name as HitName), (from + index) * bar), amount),
      );
    });

/** Sitio y nivel de cada golpe en el estéreo, visto desde el público. */
export type KitLayout = Partial<Record<HitName, { readonly pan: number; readonly db: number }>>;

/** Fuerzas en las que se renderiza cada golpe y cuántas variantes de cada una. */
const FORCES = [0.35, 0.6, 0.85];
const VARIANTS = 3;
/**
 * Un golpe se guarda si vuelve a sonar antes de estos segundos; si no, se calcula otra vez cuando
 * toque. Un plato son varios megas, y casi todos suenan una vez por parte.
 */
const KEEP_SECONDS = 10;

/** Un golpe ya elegido: el sonido, su fuerza (de `FORCES`), su variante y cuándo se repite, igual. */
interface Take {
  readonly name: HitName;
  readonly key: string;
  readonly force: number;
  readonly seed: number;
  readonly next: number;
}

/** Elige la fuerza y la variante de cada golpe. */
function chooseTakes(notes: readonly PlayedNote[]): Take[] {
  const counts = new Map<number, number>();
  const takes = notes.map(({ midi, velocity }) => {
    const index = Math.round(midi);
    const name = HIT_NAMES[index];
    if (!name) throw new RangeError(`Golpe desconocido: ${midi}`);
    const count = counts.get(index) ?? 0;
    counts.set(index, count + 1);
    let nearest = 0;
    FORCES.forEach((value, k) => {
      if (Math.abs(value - velocity) < Math.abs(FORCES[nearest]! - velocity)) nearest = k;
    });
    const variant = count % VARIANTS;
    const seed = 0xd0 + index * 977 + nearest * 131 + variant * 17;
    return { name, key: `${name}/${nearest}/${variant}`, force: FORCES[nearest]!, seed };
  });
  const later = new Map<string, number>();
  return takes.reduceRight<Take[]>((out, take, k) => {
    out[k] = { ...take, next: later.get(take.key) ?? Infinity };
    later.set(take.key, notes[k]!.time);
    return out;
  }, []);
}

/** Una batería: cada nota de la pista lleva en `midi` el índice de su golpe en `HIT_NAMES`. */
export function kit(layout: KitLayout): Instrument {
  return function* (stage, notes) {
    const sounds = new Map<string, NoteBuffer>();
    const takes = chooseTakes(notes);
    for (const [k, note] of notes.entries()) {
      yield note.time;
      const { name, key, force, seed, next } = takes[k]!;
      let sound = sounds.get(key);
      if (!sound) {
        HITS[name](stage.note, stage.sampleRate, createRandom(seed), force);
        sound = stage.note;
      }
      const { pan, db } = layout[name] ?? { pan: 0, db: 0 };
      const [left, right] = panGains(pan);
      const gain = velocityGain(note.velocity) * dbToGain(db);
      sound.mixInto(stage.bus, startFrame(stage, note), gain * left, gain * right);
      if (next - note.time > KEEP_SECONDS) sounds.delete(key);
      else if (sound === stage.note) sounds.set(key, sound.clone());
    }
  };
}

/**
 * Subida de tensión: ruido que se abre y sube durante toda la nota y se corta al acabar (o, al
 * revés, una caída que se cierra). La altura de la nota no cuenta.
 */
export function riser(direction: 'up' | 'down'): Instrument {
  return noteByNote((stage, note) => {
    const { sampleRate, random, note: out } = stage;
    const white = hiss(random, sampleRate);
    const length = frames(note.seconds, sampleRate);
    out.reset(length);
    const left = new SynthFilter(sampleRate);
    const right = new SynthFilter(sampleRate);
    for (let i = 0; i < length; i++) {
      const progress = i / length;
      const x = direction === 'up' ? progress : 1 - progress;
      const hz = 300 * 2 ** (4.6 * x);
      const level = x ** 2.2;
      out.left[i] = 0.9 * level * left.step(white(), hz, 1.1, 'bandpass');
      out.right[i] = 0.9 * level * right.step(white(), hz * 1.04, 1.1, 'bandpass');
    }
    fadeOut(out, frames(0.012, sampleRate));
    const gain = velocityGain(note.velocity);
    out.mixInto(stage.bus, startFrame(stage, note), gain, gain);
  });
}
