/**
 * Preludio en do mayor, BWV 846, de Johann Sebastian Bach (El clave bien temperado, libro I, 1722),
 * con arreglo propio: el piano toca la obra entera, sin cambiar una nota, y la orquesta va llegando
 * por debajo: los graves, la cuerda, una contramelodía propia (no es la de Gounod) y el arpa. Todo
 * crece sobre el pedal de dominante y se deshace en los cuatro últimos compases.
 *
 * La edición consultada, en docs/FUENTES.md.
 */
import { bars as struckBars, GLOCKENSPIEL } from './bars';
import type { Curve } from './curve';
import { CHOIR, ensemble, STRINGS, WARM_PAD } from './ensemble';
import { hitAt, kit } from './percussion';
import { pedalEvery } from './performance';
import { piano } from './piano';
import { HARP, plucked } from './plucked';
import type { Song } from './render';
import { pitch, read, shape, tie, type ScoreNote } from './score';
import { FLUTE, wind } from './winds';

const BAR = 4;
const BARS = 35;
const voice = (text: string, bar: number, velocity: number, unit = 1): ScoreNote[] =>
  read(text, { unit, bar: BAR, from: (bar - 1) * BAR, velocity });

/** Compases 1 a 32: las cinco notas de cada acorde, de grave a aguda. */
const CHORDS = `
  C4 E4 G4 C5 E5 | C4 D4 A4 D5 F5 | B3 D4 G4 D5 F5 | C4 E4 G4 C5 E5 |
  C4 E4 A4 E5 A5 | C4 D4 F#4 A4 D5 | B3 D4 G4 D5 G5 | B3 C4 E4 G4 C5 |
  A3 C4 E4 G4 C5 | D3 A3 D4 F#4 C5 | G3 B3 D4 G4 B4 | G3 Bb3 E4 G4 C#5 |
  F3 A3 D4 A4 D5 | F3 Ab3 D4 F4 B4 | E3 G3 C4 G4 C5 | E3 F3 A3 C4 F4 |
  D3 F3 A3 C4 F4 | G2 D3 G3 B3 F4 | C3 E3 G3 C4 E4 | C3 G3 Bb3 C4 E4 |
  F2 F3 A3 C4 E4 | F#2 C3 A3 C4 Eb4 | Ab2 F3 B3 C4 D4 | G2 F3 G3 B3 D4 |
  G2 E3 G3 C4 E4 | G2 D3 G3 C4 F4 | G2 D3 G3 B3 F4 | G2 Eb3 A3 C4 F#4 |
  G2 E3 G3 C4 G4 | G2 D3 G3 C4 F4 | G2 D3 G3 B3 F4 | C2 C3 G3 Bb3 E4`
  .split('|')
  .map((bar) => bar.trim().split(/\s+/).map(pitch));

/** El dibujo de Bach: el bajo, el tenor y las tres de arriba dos veces; y todo, dos veces por compás. */
const FIGURE = [0, 1, 2, 3, 4, 2, 3, 4] as const;

function figuration(velocity: number, octave = 0, only?: (step: number) => boolean): ScoreNote[] {
  const notes: ScoreNote[] = [];
  CHORDS.forEach((chord, bar) => {
    for (let step = 0; step < 16; step++) {
      if (only && !only(step % 8)) continue;
      const place = step % 8;
      // El bajo dura media nota y el tenor, hasta el final de esa mitad.
      const length = place === 0 ? 8 : place === 1 ? 7 : 1;
      notes.push({
        beat: bar * BAR + step / 4,
        beats: length / 4,
        midi: chord[FIGURE[place]!]! + octave,
        velocity,
      });
    }
  });
  return notes;
}

/** Compases 33 a 35: el dibujo se abre dos veces y descansa en el acorde final. */
const CODA = [
  ...voice(
    `.:2 F3:1 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3 |
     .:2 G4:1 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4 |`,
    33,
    0.5,
    0.25,
  ),
  ...voice('.:1 C3:15 | .:1 B2:15 |', 33, 0.46, 0.25),
  ...voice('C2:4 | C2:4 | [C2 C3 E4 G4 C5]:12 |', 33, 0.52),
];

/** La forma de la obra en el piano: sale de casi nada, sube en el pedal de sol y vuelve. */
const PIANO_ARC: Curve = [
  [0, -0.04],
  [4 * BAR, 0.02],
  [6 * BAR, 0.08],
  [10 * BAR, 0],
  [11 * BAR, 0.06],
  [15 * BAR, 0.02],
  [18 * BAR, -0.03],
  [21 * BAR, 0.1],
  [23 * BAR, 0.03],
  [28 * BAR, 0.17],
  [31 * BAR, 0.12],
  [32 * BAR, 0.03],
  [34 * BAR, -0.08],
];

/** Los graves de la cuerda: el bajo de Bach una octava más abajo o, donde él ya baja tanto, al unísono. */
const LOW_STRINGS = `
  C3:4 | C3 | B2 | B2 | A2 | D2 | G2 | G2 |
  F2 | F2 | E2 | E2 | D2 | G2 | C2 | C2 |
  F2 | F#2 | Ab2 | G1 | G1 | G1 | G1 | G1 | G1 | G1 | G1 |
  C2 | C2 | C2 | C2:6 .:2 |`;

/** El acorde de la cuerda: a tres voces, y a cuatro al final del pedal, moviéndose lo menos posible. */
const STRINGS_CHORDS = `
  [C4 E4 A4]:4 | [D4 F#4 A4] | [D4 G4 B4] | [C4 E4 G4] | [C4 E4 G4] | [C4 D4 F#4] | [B3 D4 G4] |
  [Bb3 E4 G4] | [A3 D4 F4] | [Ab3 D4 F4] | [G3 C4 E4] | [A3 C4 F4] | [A3 C4 F4] | [B3 D4 F4] | [G3 C4 E4] |
  [G3 Bb3 E4] | [A3 C4 E4] | [A3 C4 Eb4] | [B3 D4 F4] | [B3 D4 F4] |
  [C4 E4 G4] | [C4 F4 G4] | [B3 F4 G4 D5] | [C4 Eb4 A4 F#4] | [C4 E4 G4 C5] | [C4 F4 G4 D5] | [B3 F4 G4 D5] |
  [Bb3 E4 G4 C5] | [A3 C4 F4] | [G3 B3 F4] | [G3 C4 E4]:6 .:2 |`;

/**
 * La contramelodía: dos frases iguales un tono más abajo cada vez (como el bajo de Bach en esos
 * compases), un descanso y, sobre el pedal, una subida hasta el do agudo que baja por semitonos.
 */
const COUNTER_LOW = `
  .:2 D5:2 | E5:3 G5:1 | F5:2 E5:1 D5, | D5:3 F5:1 | E5:2 D5:1 C5, |
  C5:2 A5:2 | A5:1 G5 F5:2, | F5:1 E5 D5 B4 | C5:3 .:1 |`;
const COUNTER_HIGH = `
  G4:2 C5:2 | E5:3 A4:1, | Eb5:3 C5:1 | D5:4 | .:2 G4:1 B4 |
  C5:2 E5:2 | F5:3 D5:1, | G5:2 F5:1 D5 | A5:3 F#5:1, | G5:2 C6:2 | C6:4 | B5:3 .:1 |
  Bb5:3 G5:1 | A5:2 F5:2, | G5:1 F5 D5 B4 | E5:6 .:2 |`;

/** En el acorde final, lo que se sostiene se apaga con el piano en vez de aguantar hasta el corte. */
const FADE: Curve = [
  [34 * BAR + 1, 0],
  [34 * BAR + 10, -26],
];

const pedal = pedalEvery(BAR, 0, 34 * BAR);
/** Peso de cada semicorchea: el bajo, el tenor, y la segunda mitad del compás, algo más suave. */
const WEIGHTS = [
  0.1, 0.03, -0.05, -0.03, 0.01, -0.06, -0.04, -0.01, 0.05, 0, -0.08, -0.05, -0.02, -0.09, -0.06,
  -0.04,
];

export const PRELUDE: Song = {
  id: 'prelude',
  title: 'Preludio en do mayor',
  composer: 'Johann Sebastian Bach',
  bpm: 67.5,
  beatsPerBar: BAR,
  key: 'Do mayor',
  bars: BARS,
  sections: [
    { name: 'piano solo', bar: 0 },
    { name: 'entra la cuerda', bar: 4 },
    { name: 'contramelodía', bar: 11 },
    { name: 'descenso', bar: 19 },
    { name: 'pedal de dominante', bar: 23 },
    { name: 'coda', bar: 31 },
  ],
  lead: 0.2,
  ending: [32.5, 2.2],
  rubato: [4, 0.028],
  tail: 5,
  room: {
    size: 1.3,
    seconds: 3,
    secondsHigh: 1.1,
    predelay: 0.026,
    lowCut: 170,
    early: 0.7,
    db: -4,
  },
  master: {
    lufs: -18,
    mixLufs: -21.683136094312296,
    eq: [['highshelf', 4000, 3]],
    compressor: { threshold: -20, ratio: 1.6, attack: 0.03, release: 0.3, knee: 8 },
  },
  tracks: [
    {
      name: 'piano',
      instrument: piano({ hammer: 640 }),
      notes: shape([...figuration(0.47), ...CODA], PIANO_ARC),
      style: { loose: 0.005, uneven: 0.022, meter: WEIGHTS, pedal, spread: 0.016 },
      channel: { db: 0, room: -9 },
    },
    {
      name: 'graves',
      instrument: ensemble({ ...STRINGS, width: 0.35, detune: 6, voices: 5, attack: 0.4 }),
      notes: shape(voice(LOW_STRINGS, 5, 0.5), [
        [4 * BAR, -0.12],
        [10 * BAR, 0],
        [23 * BAR, 0.04],
        [29 * BAR, 0.2],
        [32 * BAR, 0],
        [35 * BAR, -0.14],
      ]),
      style: { loose: 0, uneven: 0.015, length: 1.04 },
      channel: { db: -9, room: -9, eq: [['lowpass', 1400]], fader: FADE },
    },
    {
      name: 'colchón',
      instrument: ensemble(WARM_PAD),
      notes: tie(voice(STRINGS_CHORDS, 5, 0.48)),
      style: { loose: 0, uneven: 0.01, length: 1.06 },
      channel: {
        db: -11,
        room: -4,
        fader: [
          [4 * BAR, -3],
          [8 * BAR, 0],
          [31 * BAR, 1],
          [34 * BAR + 1, -2],
          [34 * BAR + 10, -28],
        ],
      },
    },
    {
      name: 'cuerda',
      instrument: ensemble(STRINGS),
      notes: shape(
        voice(STRINGS_CHORDS, 5, 0.46).filter((note) => note.beat >= 11 * BAR),
        [
          [11 * BAR, -0.1],
          [15 * BAR, 0],
          [18 * BAR, -0.06],
          [22 * BAR, 0.06],
          [23 * BAR, 0],
          [28 * BAR, 0.2],
          [31 * BAR, 0.14],
          [35 * BAR, -0.16],
        ],
      ),
      style: { loose: 0, uneven: 0.02, length: 1.05 },
      channel: { db: -11, room: -3, eq: [['highpass', 170]], fader: FADE },
    },
    {
      name: 'contramelodía',
      instrument: wind(FLUTE),
      notes: [
        ...shape(voice(COUNTER_LOW, 11, 0.56), [
          [10 * BAR, -0.04],
          [15.5 * BAR, 0.08],
          [18 * BAR, -0.06],
        ]),
        ...shape(voice(COUNTER_HIGH, 20, 0.56), [
          [19 * BAR, -0.06],
          [23 * BAR, 0],
          [28.5 * BAR, 0.16],
          [31 * BAR, 0.08],
          [35 * BAR, -0.14],
        ]),
      ],
      style: { loose: 0.01, uneven: 0.015, late: 0.01, sing: 0.12 },
      channel: {
        db: -9,
        pan: 0.15,
        room: -3,
        echo: { db: -20, beats: 1, feedback: 0.3 },
        eq: [['highshelf', 3500, -3]],
        fader: FADE,
      },
    },
    {
      name: 'violines',
      instrument: ensemble({ ...STRINGS, attack: 0.16, release: 0.4, vibrato: 12 }),
      notes: shape(voice(COUNTER_HIGH, 20, 0.52), [
        [19 * BAR, -0.12],
        [23 * BAR, -0.04],
        [28.5 * BAR, 0.16],
        [31 * BAR, 0.08],
        [35 * BAR, -0.2],
      ]),
      style: { loose: 0.008, uneven: 0.02, length: 1.03 },
      channel: { db: -9, pan: -0.2, room: -4, eq: [['highpass', 260]], fader: FADE },
    },
    {
      name: 'coro',
      instrument: ensemble(CHOIR),
      notes: shape(
        voice(STRINGS_CHORDS, 5, 0.46).filter(
          (note) => note.beat >= 23 * BAR && note.beat < 33 * BAR,
        ),
        [
          [23 * BAR, -0.12],
          [28 * BAR, 0.16],
          [31 * BAR, 0.1],
          [33 * BAR, -0.1],
        ],
      ),
      style: { loose: 0, uneven: 0.02, length: 1.05 },
      channel: { db: -11, room: -2, eq: [['highpass', 220]] },
    },
    {
      name: 'arpa',
      instrument: plucked(HARP),
      notes: shape(
        figuration(0.42, 12, (step) => step >= 2).filter(
          (note) => note.beat >= 19 * BAR && note.beat < 32 * BAR,
        ),
        [
          [19 * BAR, -0.08],
          [28 * BAR, 0.14],
          [32 * BAR, 0],
        ],
      ),
      style: { loose: 0.007, uneven: 0.04, meter: WEIGHTS, pedal },
      channel: { db: -1, pan: -0.15, room: -6 },
    },
    {
      name: 'arpa final',
      instrument: plucked(HARP),
      notes: voice('[C3 G3 C4 E4 G4 C5 E5]:12 |', 35, 0.44),
      style: { spread: 0.085 },
      channel: { db: -1, room: -5 },
    },
    {
      name: 'campanillas',
      instrument: struckBars(GLOCKENSPIEL),
      notes: [
        ...voice('.:3 C6:1 | G6:4 | .:2 F6:1 G6 | B5:4 |', 28, 0.36),
        ...voice('.:2 C6:1 G6 |', 35, 0.3),
      ],
      style: { loose: 0.012 },
      channel: { db: -4, pan: 0.35, room: -2 },
    },
    {
      name: 'platillo',
      instrument: kit({ crash: { pan: -0.2, db: 0 } }),
      notes: [hitAt('crash', 28 * BAR, 0.42), hitAt('crash', 31 * BAR, 0.3)],
      channel: { db: -6, room: -4, eq: [['highshelf', 8000, -4]] },
    },
  ],
};
