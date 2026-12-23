/**
 * Piano de fieltro: el de un piano vertical con la sordina de fieltro puesta, grabado de cerca. Es
 * un modelo modal con lo que hace que un piano suene a piano:
 *
 * - las cuerdas son algo rígidas: sus parciales suben más de la cuenta (inarmonicidad);
 * - el martillo golpea a un octavo de la cuerda, y con más fuerza sale más brillo, no solo más nivel;
 * - cada nota son dos o tres cuerdas casi iguales: primero se apagan deprisa y luego despacio, con
 *   un batido lento;
 * - los parciales agudos se apagan antes;
 * - cada tecla tiene su propio timbre (siempre el mismo) y su sitio en el estéreo;
 * - debajo se oyen el golpe en la madera y el fieltro.
 */
import { dbToGain } from '../effects';
import { SynthFilter } from '../filter';
import { midiToFrequency } from '../music';
import { createRandom, jitter, type Random } from '../random';
import { curveAt, type Curve } from './curve';
import { hiss } from './hiss';
import { startFrame, velocityGain, type Instrument, type PlayedNote } from './instrument';
import { ring, type Mode } from './modal';
import type { NoteBuffer } from './stereo';

/** log₁₀ de la inarmonicidad B por nota: mínima hacia el Do3 y mucho mayor en el agudo. */
const INHARMONICITY: Curve = [
  [21, -3.45],
  [45, -3.95],
  [57, -3.65],
  [69, -3.2],
  [84, -2.55],
  [108, -1.9],
];

/** Afinación estirada, en cents: los graves algo bajos y los agudos algo altos, como se afina. */
const STRETCH: Curve = [
  [28, -4],
  [48, -1],
  [69, 0],
  [84, 3],
  [100, 8],
];

/** Segundos hasta −60 dB de la fundamental. */
const DECAY: Curve = [
  [28, 19],
  [48, 13],
  [60, 9.5],
  [72, 6.4],
  [84, 3.8],
  [96, 1.9],
];

export interface PianoOptions {
  /** Dureza del martillo en el Do central, en Hz: hasta dónde llega el brillo (fieltro ≈ 600). */
  readonly hammer: number;
  /** Nivel del golpe de la madera y del fieltro respecto a la nota, en dB. */
  readonly knock: number;
  /** Apertura estéreo del teclado (0–1). */
  readonly width: number;
}

const FELT: PianoOptions = { hammer: 620, knock: -22, width: 0.6 };

/** Los modos de una nota. La misma tecla da siempre el mismo timbre. */
export function pianoModes(
  midi: number,
  velocity: number,
  sampleRate: number,
  options: PianoOptions = FELT,
): Mode[] {
  const random = createRandom(0x9a11 + Math.round(midi) * 7919);
  const f0 = midiToFrequency(midi + curveAt(STRETCH, midi) / 100);
  const b = 10 ** curveAt(INHARMONICITY, midi);
  const hammer = options.hammer * 2 ** ((midi - 60) / 28) * (0.5 + 1.25 * velocity);
  const decay = curveAt(DECAY, midi);
  const limit = Math.min(9000, sampleRate * 0.45);
  const keyPan = Math.max(-1, Math.min(1, (midi - 62) / 34)) * options.width;
  const modes: Mode[] = [];
  let power = 0;
  for (let n = 1; n <= 36; n++) {
    const hz = n * f0 * Math.sqrt(1 + b * n * n);
    if (hz > limit) break;
    // Un punto muerto del martillo no llega a callar del todo un parcial.
    const strike = Math.max(0.14, Math.abs(Math.sin(Math.PI * n * 0.121)));
    const hammerLoss = (1 + (hz / hammer) ** 2) ** -1.55;
    const board = 1 / Math.sqrt(1 + (58 / hz) ** 2);
    const gain = strike * hammerLoss * board * dbToGain(jitter(random, 2.4));
    const t60 = 1 / ((1 + 0.3 * (n - 1)) / decay + (hz / 5200) ** 2 * 1.4);
    // Las cuerdas de una nota, sin afinar del todo: el batido, más rápido en los parciales altos.
    const beating = (0.1 + 0.28 * random()) * (1 + 0.16 * n);
    const pan = keyPan + jitter(random, 0.16);
    const left = gain * Math.sqrt(1 - pan);
    const right = gain * Math.sqrt(1 + pan);
    const phaseLeft = 2 * Math.PI * random();
    const opening = 0.35 + 1.3 * Math.min(1, hz / 1400);
    const phaseRight = phaseLeft + jitter(random, opening);
    power += gain * gain;
    if (n <= 10) {
      modes.push(
        {
          hz: hz - beating / 2,
          left: 0.78 * left,
          right: 0.78 * right,
          t60: t60 * 0.52,
          phaseLeft,
          phaseRight,
        },
        {
          hz: hz + beating / 2,
          left: 0.38 * left,
          right: 0.38 * right,
          t60: t60 * 1.4,
          phaseLeft: phaseLeft + 0.4,
          phaseRight: phaseRight + 0.4,
        },
      );
    } else {
      modes.push({ hz, left, right, t60: t60 * 0.7, phaseLeft, phaseRight });
    }
  }
  // Todas las teclas con la misma energía, salvo una pendiente suave: los graves, algo más.
  const level = (0.3 * dbToGain((60 - midi) * 0.03)) / Math.sqrt(power);
  return modes.map((mode) => ({ ...mode, left: mode.left * level, right: mode.right * level }));
}

/** El golpe de la tecla y del martillo en la madera: tres modos graves muy cortos. */
function boardModes(random: Random, gain: number): Mode[] {
  return (
    [
      [72, 0.34, 0.55],
      [128, 0.24, 0.38],
      [215, 0.15, 0.27],
    ] as const
  ).map(([hz, t60, level]) => ({
    hz: hz * (1 + jitter(random, 0.07)),
    left: gain * level,
    right: 0.92 * gain * level,
    t60,
    phaseLeft: 0,
    phaseRight: 0.3,
  }));
}

/** El soplo del fieltro al tocar la cuerda. */
function felt(out: NoteBuffer, sampleRate: number, random: Random, gain: number): void {
  const white = hiss(random, sampleRate);
  const filter = new SynthFilter(sampleRate);
  const frames = Math.min(out.length, Math.round(0.06 * sampleRate));
  const fade = Math.exp(-1 / (0.012 * sampleRate));
  let level = 0.9 * gain;
  for (let i = 0; i < frames; i++) {
    const x = level * Math.min(1, i / 70) * filter.step(white(), 750, 0.8, 'bandpass');
    out.left[i] = out.left[i]! + x;
    out.right[i] = out.right[i]! + 0.92 * x;
    level *= fade;
  }
}

function playPianoNote(
  note: PlayedNote,
  out: NoteBuffer,
  sampleRate: number,
  random: Random,
  options: PianoOptions,
): void {
  const knock = 0.3 * dbToGain(options.knock);
  const modes = [
    ...pianoModes(note.midi, note.velocity, sampleRate, options),
    ...boardModes(random, knock),
  ];
  // El apagador tarda más en callar las cuerdas graves.
  const release = curveAt(
    [
      [36, 0.55],
      [60, 0.32],
      [84, 0.2],
    ],
    note.midi,
  );
  const attack = 0.0014 + 0.0042 * (1 - note.velocity) ** 1.5;
  ring(out, modes, { attack, gate: note.seconds, release }, sampleRate);
  felt(out, sampleRate, random, knock);
}

export function piano(options: Partial<PianoOptions> = {}): Instrument {
  const settings = { ...FELT, ...options };
  return (stage, notes) => {
    for (const note of notes) {
      playPianoNote(note, stage.note, stage.sampleRate, stage.random, settings);
      const gain = velocityGain(note.velocity);
      stage.note.mixInto(stage.bus, startFrame(stage, note), gain, gain);
    }
  };
}
