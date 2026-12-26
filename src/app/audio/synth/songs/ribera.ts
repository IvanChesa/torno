/**
 * RIBERA: canción de camino, junto a un río. Mi menor, 101 BPM.
 *
 * Una guitarra de nailon en arpegios, una ocarina que canta, percusión de cántaro y, en medio, una
 * marimba y una kalimba que se reparten las notas de un mismo dibujo. El tema vuelve a dos voces y se
 * despide la guitarra sola.
 */
import { stream } from './ambience';
import { bars as struckBars, KALIMBA, MARIMBA } from './bars';
import type { Curve } from './curve';
import { ensemble, STRINGS } from './ensemble';
import { drummer, hitAt, kit, type DrumBar } from './percussion';
import { pedalEvery } from './performance';
import { HARP, NYLON, plucked, UPRIGHT } from './plucked';
import type { Song } from './render';
import { read, reader, shape } from './score';
import { FLUTE, OCARINA, wind } from './winds';

const BAR = 4;
const THEME = 4;
const CHORUS = 12;
const DANCE = 20;
const RETURN = 28;
const TAG = 36;
const OUTRO = 40;
const BARS = 44;

const play = reader(BAR);
/** Las melodías van escritas en corcheas. */
const EIGHTHS = { unit: 0.5 };

/** La guitarra: el pulgar en el bajo y los dedos en las tres cuerdas agudas. */
const GUITAR = {
  // Mi m9 · Do maj9 | La m9 · Si 7
  a1: 'E2:1 G3 B3 F#4 E3 B3 G3 B3 C3 G3 B3 E4 G3 D4 B3 G3',
  a2: 'A2:1 G3 C4 E4 E3 C4 B3 G3 B2 A3 E4 F#4 F#3 D#4 A3 F#3',
  a3: 'E2:1 B3 E4 G4 B2 F#4 E4 B3 C3 E3 B3 E4 G3 G4 E4 B3',
  a4: 'A2:1 E3 C4 E4 G3 B3 C4 E4 B2 F#3 A3 D#4 F#3 A3 D#4 F#4',
  // Sol · Re/Fa♯ | Mi m7 · Do | Sol/Si · Do | La m7 · Re 7
  b1: 'G2:1 B3 D4 G4 D3 B3 D4 B3 F#2 A3 D4 F#4 D3 A3 D4 A3',
  b2: 'E2:1 G3 B3 E4 B2 G3 D4 B3 C3 G3 C4 E4 G3 E4 C4 G3',
  b3: 'B2:1 G3 D4 G4 G3 D4 B3 G3 C3 G3 C4 G4 E3 C4 E4 C4',
  b4: 'A2:1 G3 C4 E4 E3 C4 G3 C4 D3 A3 C4 F#4 A3 D4 C4 A3',
  b7: 'A2:1 G3 C4 E4 E3 C4 G3 C4 B2 A3 D#4 F#4 F#3 D#4 A3 F#3',
  b8: 'E2:1 G3 B3 E4 G4 E4 B3 G3 E2 B3 F#4 B3 G3 B3 D4 B3',
  // En la danza, rasgueos cortos.
  d1: '[E3 G3 B3 F#4]:2 .:4 [E3 G3 B3]:2 [C3 G3 B3 E4]:2 .:4 [G3 B3 E4]:2',
  d2: '[A2 G3 C4 E4]:2 .:4 [G3 C4 E4]:2 [B2 A3 D#4 F#4]:2 .:4 [A3 D#4 F#4]:2',
  o3: 'C3:2 G3 B3 E4 B2 A3 D#4 F#4',
  // El último acorde se queda sonando: dos compases.
  end: '[E2 B2 G3 B3 F#4 B4]:32',
};

/** El tema de la ocarina (en corcheas). Al acabar cada frase respira: un silencio de corchea. */
const THEME_A = {
  m1: 'E5:3 F#5:1 G5:2 E5:2',
  m2: 'A5:3 G5:1 F#5:2 D#5:2,',
  m3: 'E5:2, B4:1 E5:1 G5:2 B5:2',
  m4: 'A5:1 G5:1 F#5:1 G5:1 F#5:3 .:1',
  m5: 'E5:3 F#5:1 G5:2 B5:2,',
  m6: 'C6:3 B5:1 A5:2 F#5:2,',
  m7: 'G5:1 F#5:1 E5:1 F#5:1 G5:2, E5:2',
  m8: 'A5:1 G5:1 F#5:1 E5:1 D#5:2 .:1 B4:1',
  // Con mordentes, como los hace un dedo que aletea en el agujero.
  n1: 'E5:0.25 F#5:0.25 E5:2.5 F#5:1 G5:0.25 A5:0.25 G5:1.5 E5:2',
  n2: 'A5:3 G5:0.5 A5:0.5 F#5:2 D#5:2,',
  n3: 'E5:2, B4:1 E5:1 G5:1 A5:1 B5:2',
  n5: 'E5:3 F#5:1 G5:1 A5:1 B5:2,',
  n6: 'C6:0.25 D6:0.25 C6:2.5 B5:1 A5:2 F#5:2,',
  // Llamadas durante la danza.
  no: '.:8',
  c1: '.:4 B5:1 A5:1 G5:1 F#5:1',
  c2: 'E5:0.25 F#5:0.25 E5:3.5 .:4',
  c3: '.:4 E5:1 F#5:1 G5:1 A5:1',
  c4: 'B5:4 A5:1 G5:1 F#5:1 D#5:1',
  // Anacrusa y despedida.
  up: '.:6 B4:1 D#5:1',
  o1: 'E5:3 F#5:1 G5:2 E5:2',
  o2: 'F#5:6 .:2',
  o3: 'G5:2 F#5:2 E5:2 D#5:2',
  end: 'E5:5 .:3',
};

/**
 * La segunda voz del tema: la flauta, en terceras y sextas por debajo. Por encima se llevaría la
 * melodía.
 */
const SECOND_VOICE = {
  m1: 'B4:3 D5:1 E5:2 B4:2',
  m2: 'C5:3 E5:1 D#5:2 B4:2,',
  m3: 'G4:2, G4:1 B4:1 E5:2 G5:2',
  m4: 'C5:1 B4:1 A4:1 B4:1 A4:3 .:1',
  m5: 'B4:3 D5:1 E5:1 F#5:1 G5:2,',
  m6: 'E5:3 D5:1 D#5:4,',
  m7: 'E5:1 D5:1 B4:1 D5:1 E5:2, B4:2',
  m8: 'C5:1 B4:1 A4:1 G4:1 F#4:2 .:2',
};

/** El estribillo, en sol mayor: más alto y más largo. */
const THEME_B = {
  b1: 'B5:3 A5:1, A5:2 F#5:2',
  b2: 'G5:3 F#5:1 E5:3 .:1',
  b3: 'D5:2 G5:2, G5:1 E5:1 G5:2',
  b4: 'A5:3 G5:1 F#5:2 A5:2,',
  b5: 'B5:3 C6:1 D6:2 A5:2',
  b6: 'B5:3 G5:1 E5:3 .:1',
  b7: 'C6:2 B5:1 A5:1 B5:2, D#5:2',
  b8: 'E5:6 .:2',
};
/** Y su voz de abajo, en sextas y terceras. */
const LOWER_B = {
  b1: 'D5:4, D5:4',
  b2: 'B4:4 C5:3 .:1',
  b3: 'B4:4 C5:4',
  b4: 'C5:4 D5:2 C5:2,',
  b5: 'D5:3 E5:1 F#5:2 D5:2',
  b6: 'E5:4 C5:3 .:1',
  b7: 'E5:2 D5:1 C5:1 D#5:2 B4:2',
  b8: 'B4:6 .:2',
};

const BASS = {
  a1: 'E2:6 B1:2 C2:6 G1:2',
  a2: 'A1:6 E2:2 B1:6 D#2:2',
  a3: 'E2:3 E2?:1 .:2 G2:2 C2:3 C2?:1 .:2 E2:2',
  a4: 'A1:3 A1?:1 .:2 C2:2 B1:4 F#1:2 B1:2',
  b1: 'G1:6 D2:2 F#1:6 A1:2',
  b2: 'E1:6 B1:2 C2:6 B1:2',
  b3: 'B1:6 D2:2 C2:6 G1:2',
  b4: 'A1:6 E2:2 D2:6 F#1:2',
  b7: 'A1:6 C2:2 B1:6 D#2:2',
  b8: 'E2:8 E1:4 .:4',
  end: 'E1:32',
};

/**
 * Marimba y kalimba: donde una calla, toca la otra. En `a` y `b` la marimba solo marca el acorde; en
 * `c` y `d` canta por arriba, y en `e` y `f` lo hace en terceras.
 */
const MARIMBA_PART = {
  a: 'E3:1 . B3 E4 . B3 . G3 C3 . G3 E4 . G3 . B3',
  b: 'A3:1 . C4 E4 . C4 . E3 B3 . D#4 F#4 . D#4 . A3',
  c: 'E3:1 . G4 F#4 . E4 . B3 C3 . G4 E4 . D4 . G3',
  d: 'A3:1 . C5 B4 . A4 . E4 B3 . A4 F#4 . D#4 . B3',
  e: 'E3:1 . [G4 B4] [F#4 A4] . [E4 G4] . B3 C3 . [E4 G4] [C4 E4] . [D4 G4] . G3',
  f: 'A3:1 . [A4 C5] [G4 B4] . [E4 A4] . E4 B3 . [F#4 A4] [D#4 F#4] . [B3 D#4] . A3',
};
const KALIMBA_PART = {
  a: '. B4 . . E5 . G4 . . B4 . . E5 . D5 .',
  b: '. C5 . . E5 . G4 . . A4 . . F#5 . D#5 .',
  c: '. B4 . . E5 . F#5 . . B4 . . E5 . G5 .',
  d: '. C5 . . E5 . B4 . . A4 . . F#5 . B5 .',
};

const STRING_PARTS = {
  a1: '[E4 B4 E5]:8 [G4 B4 D5]:8',
  a2: '[G4 C5 E5]:8 [F#4 A4 D#5]:8',
  b1: '[G4 B4 D5]:8 [F#4 A4 D5]:8',
  b2: '[G4 B4 E5]:8 [G4 C5 E5]:8',
  b3: '[G4 B4 D5]:8 [G4 C5 E5]:8',
  b4: '[G4 C5 E5]:8 [F#4 C5 D5]:8',
  b7: '[G4 C5 E5]:8 [F#4 B4 D#5]:8',
  b8: '[E4 B4 E5]:16',
};

const HARP_PART = {
  b1: 'G3:2 D4 G4 B4 F#3 D4 F#4 A4',
  b2: 'E3:2 B3 E4 G4 C3 G3 C4 E4',
  b3: 'B3:2 D4 G4 B4 C4 E4 G4 C5',
  b4: 'A3:2 C4 E4 G4 D4 F#4 A4 C5',
  b7: 'A3:2 C4 E4 G4 B3 D#4 F#4 A4',
  b8: 'E3:2 B3 E4 G4 B4 E5 G5 B5',
};

const GROOVES: Readonly<Record<string, DrumBar>> = {
  // Solo la maraca y un toque de pandero.
  a: { shaker: 'o---o---o---o---', frameDrum: 'o...............' },
  b: { shaker: 'o---o---o---o---', frameDrum: 'o.........-.....' },
  // Con el cántaro.
  c: {
    shaker: 'x-o-x-o-x-o-x-o-',
    frameDrum: 'x.........o.....',
    uduLow: '......o.......o.',
    uduHigh: '....o..-....o.-.',
  },
  d: {
    shaker: 'x-o-x-o-x-o-x-o-',
    frameDrum: 'x.......o.o.....',
    uduLow: '......o.........',
    uduHigh: '....o..o-...o-o-',
  },
  // La danza: el cántaro manda.
  e: {
    shaker: 'x-oox-oox-oox-oo',
    frameDrum: 'x.....x...x.....',
    uduLow: '...o..x....o..x.',
    uduHigh: '..-.x..-o.-.x.o-',
    rim: '....-.......-..-',
  },
  g: {
    shaker: 'x-oox-oox-oox-oo',
    frameDrum: 'x.....x...x.....',
    uduLow: '...o..x...o..x..',
    uduHigh: '..-.x..-o.oox.xo',
    rim: '....-.......-..-',
  },
  f: {
    shaker: 'x-o-x-o-x-o-x-xx',
    frameDrum: 'x.....x.........',
    uduLow: '......o...x..x..',
    uduHigh: '....x..o.o.oxoxx',
  },
  z: { frameDrum: 'o...............' },
};

const groove = drummer(GROOVES, BAR);

const drums = [
  ...groove('..ababab', THEME, -0.05),
  ...groove('cdcdcdcf', CHORUS),
  ...shape(groove('egegegef', DANCE), [
    [DANCE * BAR, -0.08],
    [RETURN * BAR, 0.02],
  ]),
  ...groove('cdcdcdcf', RETURN, 0.06),
  ...groove('cdc.', TAG, -0.02),
  ...groove('z', TAG + 3),
  hitAt('crash', CHORUS * BAR, 0.4),
  hitAt('crash', DANCE * BAR, 0.44),
  hitAt('crash', RETURN * BAR, 0.52),
  hitAt('crash', TAG * BAR, 0.4),
];

const arc = (from: number, amount: number): Curve => [
  [from * BAR, -0.4 * amount],
  [(from + 2.5) * BAR, 0.3 * amount],
  [(from + 4) * BAR, -0.3 * amount],
  [(from + 5.6) * BAR, amount],
  [(from + 8) * BAR, -0.5 * amount],
];

/** Las cuerdas suenan hasta que cambia el acorde; el mi del Si 7 se calla cuando resuelve en el re♯. */
const RESOLVES = [1, 5, 9, 29, 33, 41];
const pedal = [
  ...pedalEvery(BAR / 2, 0, (BARS - 1) * BAR),
  ...RESOLVES.map((bar) => bar * BAR + 3),
].sort((a, b) => a - b);
const WEIGHTS = [0.12, -0.02, 0, 0.03, 0.05, -0.02, -0.03, -0.04];

export const RIBERA: Song = {
  id: 'ribera',
  title: 'RIBERA',
  bpm: 101,
  beatsPerBar: BAR,
  key: 'Mi menor',
  bars: BARS,
  sections: [
    { name: 'guitarra sola', bar: 0 },
    { name: 'tema', bar: THEME },
    { name: 'estribillo', bar: CHORUS },
    { name: 'danza', bar: DANCE },
    { name: 'tema a dos voces', bar: RETURN },
    { name: 'coda', bar: TAG },
    { name: 'guitarra sola, final', bar: OUTRO },
  ],
  lead: 0.8,
  ending: [BARS - 2.5, 1.8],
  tail: 5,
  room: {
    size: 1,
    seconds: 1.9,
    secondsHigh: 0.85,
    predelay: 0.018,
    lowCut: 200,
    early: 1,
    db: -5,
  },
  master: {
    lufs: -16,
    mixLufs: -17.808316995823787,
    eq: [
      ['lowshelf', 110, -2],
      ['peak', 240, -1.5, 0.9],
      ['peak', 2800, 3.5, 0.6],
    ],
    compressor: { threshold: -18, ratio: 1.8, attack: 0.025, release: 0.2, knee: 8 },
    drive: 0.9,
  },
  tracks: [
    {
      name: 'guitarra',
      instrument: plucked(NYLON),
      notes: [
        ...play(GUITAR, 'a1 a2 a3 a4', 0, 0.56),
        ...play(GUITAR, 'a1 a2 a3 a4 a1 a2 a3 a4', THEME, 0.52),
        ...play(GUITAR, 'b1 b2 b3 b4 b1 b2 b7 b8', CHORUS, 0.56),
        ...play(GUITAR, 'd1 d2 d1 d2 d1 d2 d1 a4', DANCE, 0.52),
        ...play(GUITAR, 'a1 a2 a3 a4 a1 a2 a3 a4', RETURN, 0.58),
        ...play(GUITAR, 'b1 b2 b7 b8', TAG, 0.52),
        ...play(GUITAR, 'a1 a2 o3 end', OUTRO, 0.5),
      ],
      style: { loose: 0.005, uneven: 0.05, spread: 0.014, meter: WEIGHTS, pedal },
      channel: { db: 3, pan: -0.2, room: -13 },
    },
    {
      name: 'ocarina',
      instrument: wind(OCARINA),
      notes: [
        ...play(THEME_A, 'up', THEME - 1, 0.5, EIGHTHS),
        ...shape(play(THEME_A, 'm1 m2 m3 m4 m5 m6 m7 m8', THEME, 0.58, EIGHTHS), arc(THEME, 0.09)),
        ...shape(
          play(THEME_B, 'b1 b2 b3 b4 b5 b6 b7 b8', CHORUS, 0.62, EIGHTHS),
          arc(CHORUS, 0.09),
        ),
        ...play(THEME_A, 'no no c1 c2 no no c3 c4', DANCE, 0.58, EIGHTHS),
        ...shape(
          play(THEME_A, 'n1 n2 n3 m4 n5 n6 m7 m8', RETURN, 0.64, EIGHTHS),
          arc(RETURN, 0.09),
        ),
        ...shape(play(THEME_B, 'b5 b6 b7 b8', TAG, 0.58, EIGHTHS), [
          [TAG * BAR, 0.04],
          [OUTRO * BAR, -0.08],
        ]),
        ...play(THEME_A, 'o1 o2 o3 end', OUTRO, 0.48, EIGHTHS),
      ],
      style: { loose: 0.009, uneven: 0.025, late: 0.01, meter: [0.04, 0, 0.02, 0], sing: 0.14 },
      channel: {
        db: -5,
        pan: 0.08,
        room: -5,
        echo: { db: -20, beats: 0.75, feedback: 0.3 },
        // Cuando vuelve el tema hay más gente tocando.
        fader: [
          [RETURN * BAR - 1, 0],
          [RETURN * BAR, 1.5],
        ],
      },
    },
    {
      name: 'flauta',
      instrument: wind(FLUTE),
      notes: [
        ...shape(
          play(LOWER_B, 'b1 b2 b3 b4 b5 b6 b7 b8', CHORUS, 0.48, EIGHTHS),
          arc(CHORUS, 0.08),
        ),
        ...shape(
          play(SECOND_VOICE, 'm1 m2 m3 m4 m5 m6 m7 m8', RETURN, 0.52, EIGHTHS),
          arc(RETURN, 0.08),
        ),
      ],
      style: { loose: 0.01, uneven: 0.025, late: 0.016, sing: 0.12 },
      channel: {
        db: -5,
        pan: -0.3,
        room: -5,
        // Canta por debajo de la ocarina: necesita algo más, sobre todo en el estribillo.
        fader: [
          [DANCE * BAR, 3],
          [RETURN * BAR, 2],
        ],
      },
    },
    {
      name: 'contrabajo',
      instrument: plucked(UPRIGHT),
      notes: [
        ...play(BASS, 'a1 a2 a1 a2', THEME + 4, 0.6),
        ...play(BASS, 'b1 b2 b3 b4 b1 b2 b7 b8', CHORUS, 0.68),
        ...play(BASS, 'a3 a4 a3 a4 a3 a4 a3 a4', DANCE, 0.7),
        ...play(BASS, 'a1 a2 a3 a4 a1 a2 a3 a4', RETURN, 0.72),
        ...play(BASS, 'b1 b2 b7 b8', TAG, 0.64),
        ...play(BASS, 'end', BARS - 1, 0.56),
      ],
      style: { loose: 0.006, uneven: 0.04, late: 0.004, length: 0.96 },
      channel: { db: 6, room: -22 },
    },
    {
      name: 'percusión',
      instrument: kit({
        shaker: { pan: 0.35, db: -7 },
        frameDrum: { pan: -0.08, db: 0 },
        uduLow: { pan: 0.12, db: 0 },
        uduHigh: { pan: 0.2, db: 1 },
        rim: { pan: -0.3, db: -4 },
        crash: { pan: -0.3, db: -9 },
      }),
      notes: drums,
      style: { loose: 0.006, uneven: 0.06, late: 0.004 },
      channel: { db: 2, room: -13 },
    },
    {
      name: 'marimba',
      instrument: struckBars(MARIMBA),
      notes: [
        ...shape(play(MARIMBA_PART, 'a b c d c d e f', DANCE, 0.6), [
          [DANCE * BAR, 0],
          [RETURN * BAR, 0.05],
        ]),
        ...play(MARIMBA_PART, 'a b a b c d a b', RETURN, 0.46),
      ],
      style: { loose: 0.005, uneven: 0.05, meter: [0.08, 0, 0.02, 0, 0.04, 0, 0.02, 0] },
      channel: { db: 4.5, pan: -0.32, room: -9 },
    },
    {
      name: 'kalimba',
      instrument: struckBars(KALIMBA),
      notes: [
        ...play(KALIMBA_PART, 'a b c d c d', DANCE + 2, 0.56),
        ...play(KALIMBA_PART, 'a b a b', RETURN + 4, 0.46),
      ],
      style: { loose: 0.006, uneven: 0.05 },
      channel: { db: 2, pan: 0.38, room: -8, echo: { db: -16, beats: 0.75, feedback: 0.35 } },
    },
    {
      name: 'cuerda',
      instrument: ensemble(STRINGS),
      notes: [
        ...shape(play(STRING_PARTS, 'b1 b2 b3 b4 b1 b2 b7 b8', CHORUS, 0.44), arc(CHORUS, 0.12)),
        ...shape(play(STRING_PARTS, 'a1 a2 a1 a2 a1 a2 a1 a2', RETURN, 0.5), arc(RETURN, 0.12)),
        ...play(STRING_PARTS, 'b1 b2 b7 b8', TAG, 0.4),
      ],
      style: { loose: 0, uneven: 0.02, length: 1.06 },
      channel: { db: -8, room: -4, eq: [['highpass', 240]] },
    },
    {
      name: 'arpa',
      instrument: plucked(HARP),
      notes: [
        ...play(HARP_PART, 'b1 b2 b3 b4 b1 b2 b7 b8', CHORUS, 0.48),
        ...play(HARP_PART, 'b1 b2 b7 b8', TAG, 0.44),
        ...read('[E3 B3 E4 B4 E5 B5]:32 |', {
          unit: 0.25,
          bar: BAR,
          from: (BARS - 1) * BAR,
          velocity: 0.42,
        }),
      ],
      style: { loose: 0.006, uneven: 0.04, spread: 0.06, pedal },
      channel: { db: 3, pan: 0.32, room: -7 },
    },
    {
      name: 'río',
      instrument: stream(),
      notes: [
        { beat: -1, beats: (THEME + 3) * BAR, midi: 60, velocity: 0.72 },
        { beat: (OUTRO - 1.5) * BAR, beats: (BARS - OUTRO + 3) * BAR, midi: 60, velocity: 0.72 },
      ],
      style: { loose: 0, uneven: 0 },
      // Se oye entre las notas de la guitarra sola, y cuando calla se queda él.
      channel: {
        db: -11,
        fader: [
          [(BARS - 1) * BAR, 0],
          [(BARS + 1) * BAR, 4],
        ],
      },
    },
  ],
};
