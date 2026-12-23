/**
 * Gymnopédie n.º 1, de Erik Satie (1888), con arreglo propio: un trío de madrugada. Empieza el piano
 * solo, como está escrita; la ocarina toma la melodía cuando se repite y entran el contrabajo y las
 * escobillas; en la parte central crece la cuerda, el piano pregunta y la ocarina llega a lo más
 * alto; y el piano cierra en menor.
 *
 * Son los compases 1 a 31 y el segundo final (71 a 78) de la edición original: la pieza entera
 * repite casi lo mismo dos veces. La edición consultada, en docs/FUENTES.md.
 */
import { bars, VIBRAPHONE } from './bars';
import { ensemble, STRINGS, WARM_PAD } from './ensemble';
import { drummer, kit } from './percussion';
import { pedalEvery } from './performance';
import { piano } from './piano';
import { plucked, UPRIGHT } from './plucked';
import type { Song } from './render';
import { read, shape, tie, type ScoreNote } from './score';
import { OCARINA, wind } from './winds';

const BAR = 3;
const BARS = 39;
const voice = (text: string, bar: number, velocity?: number): ScoreNote[] =>
  read(text, { unit: 1, bar: BAR, from: (bar - 1) * BAR, ...(velocity ? { velocity } : {}) });

/** La mano izquierda de Satie: el bajo en el primer tiempo y el acorde en el segundo. */
const BASS = `
  ${'G2:3 | D2 | '.repeat(8)}
  F#2 | B1 | E2 | E2 | D2 | A1 | D2 | D2 |
  D2 | D2 | D2 | D2 | D2 | D2 | D2 |
  E2 | E2 | E2 | E2 | E2 | E2 | A2 | D2:9 |`;
const CHORDS = `
  ${'.:1 [B3 D4 F#4]:2 | .:1 [A3 C#4 F#4]:2 | '.repeat(8)}
  .:1 [A3 C#4 F#4]:2 | .:1 [B3 D4 F#4]:2 | .:1 [G3 B3]:2 | .:1 [B3 D4 G4]:2 |
  .:1 [F3 A3 D4]:2 | .:1 [A3 C4 E4]:2 | .:1 [G3 B3 E4]:2 | .:1 [D3 G3 B3 E4]:2 |
  .:1 [C3 E3 A3 D4]:2 | .:1 [C3 F#3 A3 D4]:2 | .:1 [A3 C4 F4]:2 | .:1 [A3 C4 E4]:2 |
  .:1 [D3 G3 B3 E4]:2 | .:1 [C3 E3 A3 D4]:2 | .:1 [C3 F#3 A3 D4]:2 |
  .:1 [B3 E4 G4]:2 | .:1 [A3 D4 F4 A4]:2 | .:1 [A3 C4 F4]:2 | .:1 [C4 E4 A4]:2 |
  .:1 [A3 C4 F4 A4]:2 | .:1 [B2 A3 D4]:1 [E3 B3 D4 G4]:1 | [G3 C4 E4 A4]:3 | [A2 D3 D4 F4 A4]:9 |`;

/** La melodía, desde el compás 5. */
const FIRST = '.:1 F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4:2.5 .:0.5 |';
const HELD = 'F#4:3 | - | - | - |';
const RISING = 'C#5:3 | F#5 | E4 | - | - |';
const MIDDLE = 'A4:1 B4 C5 | E5 D5 B4 | D5 C5 B4, | D5:3 | -:2 .:1 |';
/** La misma frase, que ahora sube hasta el la: entra con una nota de anacrusa. */
const CLIMAX = '.:2 D5:1 | E5 F5 G5 | A5 C5 D5 | E5 D5 B4, | D5:3 | -:2, D5:1 |';
const LAST = 'G5:3 | F5 | B4:1 C5 F5 | E5 D5 C5 | E5 D5 C5 | F4:3 | C5 | D5:9 |';

/** Cada frase crece hacia su nota más alta y se recoge al acabar. */
const ARC = (bar: number): [number, number][] => [
  [(bar - 1) * BAR, -0.08],
  [(bar + 0.4) * BAR, 0.12],
  [(bar + 3) * BAR, -0.1],
];

const melodyPiano = [
  ...shape(voice(`${FIRST} ${HELD}`, 5, 0.62), ARC(5)),
  ...shape(voice(MIDDLE, 22, 0.64), [
    [21 * BAR, -0.08],
    [22 * BAR, 0.1],
    [24 * BAR, -0.08],
  ]),
  ...shape(voice(LAST, 32, 0.65), [
    [31 * BAR, 0.1],
    [33 * BAR, -0.04],
    [34 * BAR, 0.04],
    [36 * BAR, -0.08],
    [38 * BAR, -0.14],
  ]),
];

/**
 * En el punto más alto canta la ocarina y el piano la dobla una octava por encima, muy suave: al
 * unísono, casi un seno contra otro, se restarían.
 */
const OCTAVE = 12;
const melodyOctave = shape(voice(CLIMAX, 26, 0.44), [
  [25 * BAR, -0.04],
  [27 * BAR, 0.14],
  [29 * BAR, -0.08],
]).map((note) => ({ ...note, midi: note.midi + OCTAVE }));

const melodyOcarina = [
  ...shape(voice(FIRST, 13, 0.62), ARC(13)),
  ...shape(voice(RISING, 17, 0.64), [
    [16 * BAR, 0],
    [17.5 * BAR, 0.06],
    [20.5 * BAR, -0.1],
  ]),
  ...shape(voice(CLIMAX, 26, 0.62), [
    [25 * BAR, -0.04],
    [27 * BAR, 0.16],
    [29 * BAR, -0.1],
    // Las dos últimas notas llaman al piano.
    [30.6 * BAR, 0],
  ]),
];

/** El contrabajo entra con la ocarina: la nota grave de Satie y, a veces, un paso hacia la siguiente. */
const UPRIGHT_LINE = `
  G1:2 A1:1 | D2:3 | G1:2 B1:1 | D2:2 A1:1 |
  F#1:2 A1:1 | B1:3 | E1:2 G1:1 | E1:2 B1:1 | D2:3 |
  A1:2 C2:1 | D2:3 | D2:2 A1:1 | D2:3 | D2:2 A1:1 |
  D2:3 | D2:2 E2:1 | D2:3 | D2:2 A1:1 | D2:3 |
  E1:3 | E1:2 B1:1 | E1:3 | E1:2 G1:1 | E1:3 |`;

/** Colchón y cuerda: el acorde de la mano izquierda, sin el hueco del primer tiempo. */
const PAD = `
  [B3 D4 F#4]:3 | [A3 C#4 F#4] | [B3 D4 F#4] | [A3 C#4 F#4] |
  [B3 D4 F#4] | [A3 C#4 F#4] | [B3 D4 F#4] | [A3 C#4 F#4] |
  [A3 C#4 F#4] | [B3 D4 F#4] | [G3 B3 E4] | [B3 D4 G4] | [F3 A3 D4] |`;
const STRINGS_MIDDLE = `
  [A3 C4 E4]:3 | [B3 E4 G4] | [B3 E4 G4] | [A3 D4 E4] | [A3 D4 F#4] |
  [A3 C4 F4] | [A3 C4 E4 A4] | [B3 E4 G4] | [A3 D4 E4] | [A3 D4 F#4] |
  [B3 E4 G4] | [A3 D4 F4] | [A3 C4 F4] | [C4 E4 A4] | [A3 C4 F4] |`;

/** El vibráfono contesta en los compases en que la melodía se queda quieta. */
const VIBES = `
  .:1 [D5 F#5]:2 | .:1 [C#5 A5]:2 | .:1 [B4 F#5]:2 | .:1 [A4 E5]:2 |`;
const VIBES_LATE = `
  .:3 | .:3 | .:1 [G4 D5]:2 | .:1 [A4 D5]:2 |
  .:1 [G4 C5]:2 | .:3 | . | .:1 [E4 A4]:2 | .:1 [F#4 C5]:2 | .:3 | . |
  .:1 [G4 E5]:2 | .:1 [E4 A4]:2 | .:1 [F#4 C5]:2 |`;

/** Las escobillas, en dos compases que se turnan. */
const brushes = drummer(
  {
    a: { brushSweep: 'x... .... -...', brushTap: '.... o... -...' },
    b: { brushSweep: 'o... .... ..-.', brushTap: '.... .... o...' },
  },
  BAR,
)('ab'.repeat(9), 12);

/** El pedal, un compás cada vez; el último acorde se queda sonando. */
const pedal = pedalEvery(BAR, 0, (BARS - 1) * BAR);

export const GYMNOPEDIE: Song = {
  id: 'gymnopedie',
  title: 'Gymnopédie n.º 1',
  composer: 'Erik Satie',
  bpm: 75.7,
  beatsPerBar: BAR,
  key: 'Re mayor',
  bars: BARS,
  sections: [
    { name: 'piano', bar: 0 },
    { name: 'ocarina y trío', bar: 12 },
    { name: 'parte central', bar: 21 },
    { name: 'final en menor', bar: 31 },
  ],
  lead: 0.2,
  ending: [36, 1.6],
  rubato: [4, 0.028],
  tail: 4.5,
  room: {
    size: 1.15,
    seconds: 2.6,
    secondsHigh: 0.9,
    predelay: 0.022,
    lowCut: 190,
    early: 0.8,
    db: -5,
  },
  master: {
    lufs: -18,
    mixLufs: -23.52796161095356,
    compressor: { threshold: -20, ratio: 1.6, attack: 0.03, release: 0.25, knee: 8 },
  },
  tracks: [
    {
      name: 'piano, mano izquierda',
      instrument: piano(),
      notes: shape(
        [...voice(BASS, 1, 0.5), ...voice(CHORDS, 1, 0.4)],
        [
          [0, -0.02],
          [21 * BAR, 0],
          [27 * BAR, 0.08],
          [31 * BAR, 0],
          [35 * BAR, -0.03],
          [38 * BAR, -0.12],
        ],
      ),
      style: { loose: 0.007, uneven: 0.03, spread: 0.009, meter: [0.03, 0, -0.02], pedal },
      channel: { db: 1, room: -9 },
    },
    {
      name: 'piano, melodía',
      instrument: piano({ hammer: 760 }),
      notes: melodyPiano,
      style: { loose: 0.008, uneven: 0.03, late: -0.01, sing: 0.12, pedal },
      channel: { db: 1.5, room: -8 },
    },
    {
      name: 'piano, octava',
      instrument: piano({ hammer: 760 }),
      notes: melodyOctave,
      style: { loose: 0.008, uneven: 0.03, late: 0.004, pedal },
      channel: { db: 0, pan: 0.1, room: -6 },
    },
    {
      name: 'ocarina',
      instrument: wind(OCARINA),
      notes: melodyOcarina,
      style: { loose: 0.01, uneven: 0.02, late: 0.008, sing: 0.14 },
      channel: { db: -9, pan: 0.12, room: -4, echo: { db: -19, beats: 1.5, feedback: 0.3 } },
    },
    {
      name: 'vibráfono',
      instrument: bars(VIBRAPHONE),
      notes: [...voice(VIBES, 9, 0.42), ...voice(VIBES_LATE, 18, 0.4)],
      style: { loose: 0.009, spread: 0.028, pedal },
      channel: { db: 2, pan: -0.25, room: -5, tremolo: [4.6, 0.45] },
    },
    {
      name: 'contrabajo',
      instrument: plucked(UPRIGHT),
      notes: voice(UPRIGHT_LINE, 13, 0.58),
      style: { loose: 0.007, uneven: 0.04, late: 0.006, meter: [0.05, 0, -0.06], length: 0.97 },
      channel: { db: 2, room: -20 },
    },
    {
      name: 'escobillas',
      instrument: kit({
        brushSweep: { pan: 0.2, db: -4 },
        brushTap: { pan: 0.12, db: -2 },
      }),
      notes: brushes,
      style: { loose: 0.008, uneven: 0.07, late: 0.012 },
      channel: {
        db: -6,
        room: -10,
        eq: [['lowpass', 7500]],
        fader: [
          [12 * BAR, -12],
          [14 * BAR, 0],
          [28 * BAR, 0],
          [30 * BAR, -14],
        ],
      },
    },
    {
      name: 'colchón',
      instrument: ensemble(WARM_PAD),
      notes: tie(voice(PAD, 9, 0.5)),
      style: { loose: 0, uneven: 0.01, length: 1.05 },
      channel: { db: -9, room: -4 },
    },
    {
      name: 'cuerda',
      instrument: ensemble(STRINGS),
      notes: shape(voice(STRINGS_MIDDLE, 22, 0.46), [
        [21 * BAR, -0.08],
        [27 * BAR, 0.16],
        [31 * BAR, 0.02],
        [36 * BAR, -0.1],
      ]),
      style: { loose: 0, uneven: 0.02, length: 1.06 },
      channel: { db: -10, room: -3, eq: [['highpass', 180]] },
    },
  ],
};
