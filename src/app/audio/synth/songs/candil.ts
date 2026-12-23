/**
 * CANDIL: jazz de madrugada, a la luz de una llama. Re menor, 90 BPM.
 *
 * El piano eléctrico presenta el motivo solo, entre grillos; el vibráfono canta el tema con el
 * contrabajo y las escobillas, y en la segunda vuelta lo adorna; la parte central se va a fa mayor y
 * la lleva una ocarina; el tema vuelve en ella, con el contrabajo caminando y el vibráfono
 * contestando, y se despide como empezó.
 */
import { crickets, embers } from './ambience';
import { bars as struckBars, VIBRAPHONE } from './bars';
import { electricPiano } from './electric';
import { ensemble, STRINGS } from './ensemble';
import { drummer, hitAt, kit, type DrumBar } from './percussion';
import { piano } from './piano';
import { plucked, UPRIGHT } from './plucked';
import type { Song } from './render';
import { pitch, read, reader, shape, type ScoreNote } from './score';
import { OCARINA, wind } from './winds';

const BAR = 4;
const THEME = 4;
const THEME_2 = 12;
const BRIDGE = 20;
const RETURN = 28;
const OUTRO = 36;
const BARS = 40;

const play = reader(BAR);

/** Acordes del piano eléctrico, siempre entre el re3 y el mi4, moviéndose lo menos posible. */
const CHORDS: Readonly<Record<string, string>> = {
  Dm9: '[F3 A3 C4 E4]',
  Bb9: '[D3 F3 A3 C4]',
  Gm9: '[F3 A3 Bb3 D4]',
  Asus: '[E3 G3 A3 D4]',
  A7: '[E3 G3 A3 C#4]',
  A7b9: '[E3 G3 Bb3 C#4]',
  C13: '[E3 A3 Bb3 D4]',
  F9: '[E3 G3 A3 C4]',
  Em7: '[D3 G3 Bb3 E4]',
  D7b9: '[F#3 A3 C4 Eb4]',
};

/** «Dm9:6 Dm9?:2» → los acordes escritos con sus notas. */
const chords = (text: string) =>
  text.replace(/[A-G][^\s:?!]*/g, (name) => CHORDS[name] ?? `«${name}»`);

const COMP = {
  a1: chords('Dm9:6 Dm9?:2 Bb9:5 .:1 Bb9?:2'),
  a2: chords('Gm9:3 .:1 Gm9?:4 Asus:4 A7:4'),
  a3: chords('Dm9:3 .:3 Dm9?:2 Bb9:7 Bb9?:1'),
  a4: chords('Gm9:6 Gm9?:2 Asus:3 .:1 A7:4'),
  a8: chords('Gm9:6 Gm9?:2 A7b9:5 .:1 A7b9?:2'),
  b1: chords('Gm9:6 Gm9?:2 C13:5 .:1 C13?:2'),
  b2: chords('F9:3 .:1 F9?:4 Bb9:6 Bb9?:2'),
  b3: chords('Em7:6 Em7?:2 A7b9:5 .:1 A7b9?:2'),
  b4: chords('Dm9:3 .:1 Dm9?:4 D7b9:6 D7b9?:2'),
  b7: chords('Em7:6 Em7?:2 Em7:8'),
  b8: chords('Asus:11 A7b9:5'),
  i1: chords('Dm9:8 Bb9:8'),
  i2: chords('Gm9:8 Asus:4 A7:4'),
  o3: chords('Bb9:8 A7b9:8'),
  // En la vuelta con todos, muchos acordes llegan una corchea antes que el bajo.
  p1: chords('Dm9:4 .:2 Bb9:6 .:2 Gm9:2'),
  p2: chords('-:4 .:2 Asus:5 .:1 A7:4'),
  p3: chords('Dm9:3 .:3 Bb9:6 .:2 Gm9:2'),
  p4: chords('-:4 .:4 Asus:3 .:1 A7:4'),
  p6: chords('-:6 .:2 Asus:4 A7b9:4'),
  p7: chords('Dm9:3 .:1 Dm9?:4 Bb9:5 .:1 Gm9:2'),
  // El último acorde se queda sonando: dos compases.
  end: chords('Dm9:32'),
};

/**
 * El tema: un salto de quinta hasta la novena del acorde y una caída con síncopa (`t1`). Vuelve
 * varias veces, pero nunca dos seguidas igual: cambia de sitio, cruza la barra o deja un hueco.
 */
const MELODY = {
  // Entrada: el motivo, un suspiro, el motivo del revés y otro suspiro.
  i1: '.:2 A4:2 E5!:3 D5:1 C5:2 D5:2 A4:4',
  i2: '-:4 .:4 D5:2 C5:2 A4:4',
  i3: '.:2 A4:2 D5:3 E5:1 F5!:2 E5:2 C5:4',
  i4: '-:4 Bb4:2 A4:2 G4:4 .:4',
  t1: '.:2 A4:2 E5!:3 D5:1 C5:2 D5:2 A4:4',
  t2: '.:2 A4:2 D5:3 C5:1 Bb4:1 A4:1 G4:6',
  t3: '.:2 A4:2 E5:3 D5:1 C5:2 D5:2 F5:4',
  t4: '-:2 E5:2 F5:2 D5:6 C#5:4',
  t6: '.:2 A4:1 C5:1 D5:3 F5:1 E5:3 D5:1 Bb4:4',
  t7: '.:2 A4:2 A5!:5 G5:1 F5:1 E5:1 F5:2 C5:2',
  t8: 'Bb4:2 D5:2 F5:2 E5:3 D5:1 C#5:2 A4:4',
  // Segunda vuelta: con adornos, y más corto donde contesta la ocarina.
  u1: '.:1 G4:1 A4:2 E5!:3 D5:1 C5:1 D5:1 F5:1 D5:1 A4:4',
  u2: '-:2 .:2 D5:3 C5:1 Bb4:1 A4:3 G4:4',
  u3: '.:6 A4:1 C5:1 D5:3 C5:1 F5:4',
  u4: '-:2 E5:2 F5:2 A5!:4 G5:2 E5:2 C#5:2',
  u5: 'A4:1 C5:1 E5!:5 D5:1 C5:2 D5:2 A4:4',
  u6: '-:2 .:1 A4:1 D5:3 F5:1 E5:3 D5:1 C#5:4',
  u7: '.:3 A4:1 A5!:5 G5:1 F5:1 G5:1 E5:1 D5:1 C5:2',
  u8: '.:2 D5:2 F5:2 A5:3 G5:1 E5:2 C#5:4',
  // Con todos: la segunda mitad canta el motivo una cuarta más arriba.
  r5: '.:2 D5:2 A5!:3 G5:1 F5:2 G5:2 D5:4',
  r6: '-:2 .:1 C5:1 Bb5!:3 A5:1 G5:2 E5:2 C#5:4',
  r8: 'Bb4:2 D5:2 F5:2 E5:3 D5:1 C#5:2 E5:4',
  // Despedida.
  o1: 'D5:6 .:10',
  o3: '.:2 A4:2 E5:3 D5:1 C#5:8',
};

/** Con todos, la ocarina canta y el vibráfono contesta: dos notas de acorde y un arpegio al final. */
const VIBES = {
  v1: '[C5 E5]:2 .:10 D5:1 F5:1 A5:2',
  v2: '[F4 Bb4]:2 .:6 [E5 A5]:4 [E5 G5]:4',
  v3: '[C5 E5]:2 .:6 [D4 A4]:6 .:2',
  v4: '[Bb4 D5]:4 .:4 [G4 D5]:4 [E4 G4]:4',
  v5: '[C5 E5]:2 .:10 F5:1 A5:1 C6:2',
  v6: '[D5 F5]:3 .:13',
  v8: '.:8 [G4 Bb4]:6 .:2',
  o1: '[A4 C5]:6 .:10',
};

/** La parte central: arpegios que suben hasta una nota larga, común a los dos acordes. */
const SONG = {
  b1: '.:2 D5:2 F5:2 A5:6 G5:2 E5:2,',
  b2: 'G5:4 E5:2 C5:2 D5:6 .:2',
  b3: '.:2 Bb4:2 D5:2 G5:6, F5:2 C#5:2',
  b4: 'E5:4 D5:2 A4:2, Eb5:4 C5:2 A4:2,',
  b5: '.:2 D5:2 F5:2 Bb5:6 A5:2 G5:2,',
  b6: 'A5:4 G5:2 E5:2 F5:6 .:2',
  b7: '.:2 E5:2 G5:2 Bb5:6 A5:2 G5:2,',
  b8: 'F5:3 E5:5, D5:3 C#5:5,',
  // Respuestas en la segunda vuelta del tema, donde el vibráfono descansa.
  r2: '.:12 .:1 C5:1 D5:1 F5:1',
  r3: 'E5:3 .:13',
  r6: '.:12 .:1 E5:1 F5:1 G5:1',
  r7: 'A5:3 .:13',
  no: '.:16',
};

const BASS = {
  a1: 'D2:3 D2?:1 .:2 F2:2 Bb1:3 .:1 D2:2 F2:2',
  a2: 'G1:3 G1?:1 .:2 Bb1:2 A1:3 .:1 E2:2 C#2:2',
  a3: 'D2:3 .:3 C2:2 Bb1:3 Bb1?:1 .:2 F1:2',
  a4: 'G1:3 .:1 D2:2 F2:2 A1:4 .:1 A1?:1 C#2:2',
  a8: 'G1:3 G1?:1 D2:2 Bb1:2 A1:3 A1?:1 C#2:2 E2:2',
  b1: 'G1:3 G1?:1 .:2 Bb1:2 C2:3 C2?:1 .:2 E2:2',
  b2: 'F2:3 .:1 C2:2 A1:2 Bb1:3 Bb1?:1 .:2 D2:2',
  b3: 'E2:3 .:1 Bb1:2 G1:2 A1:3 A1?:1 .:2 C#2:2',
  b4: 'D2:3 D2?:1 .:2 A1:2 F#1:4 A1:2 D2:2',
  b5: 'G1:3 .:3 D2:2 C2:3 .:3 Bb1:2',
  b6: 'A1:3 .:1 C2:2 F2:2 Bb1:4 A1:2 F1:2',
  b7: 'E1:4 .:2 G1:2 Bb1:4 .:2 E2:2',
  b8: 'A1:14 C#2:2',
  pick: '.:12 A1:2 C#2:2',
  // En la vuelta con todos, camina: una negra tras otra y, a veces, un empujón.
  w1: 'D2:4 F2:4 Bb1:4 A1:4',
  w2: 'G1:4 Bb1:4 A1:4 C#2:3 A1?:1',
  w3: 'D2:4 C2:4 Bb1:4 F1:3 F#1?:1',
  w4: 'G1:4 D2:4 A1:4 E2:3 C#2?:1',
  w5: 'D2:4 A2:4 Bb2:4 F2:4',
  w6: 'G2:4 F2:3 E2?:1 A1:4 C#2:4',
  w7: 'D2:4 F2:3 A1?:1 Bb1:4 D2:4',
  w8: 'G1:4 Bb1:4 A1:4 E2:3 C#2?:1',
  o1: 'D2:6 .:2 Bb1:6 .:2',
  o2: 'G1:6 .:2 A1:8',
  o3: 'Bb1:8 A1:8',
  end: 'D2:32',
};

/** Las cuerdas llevan los acordes una octava por encima del piano, sin moverse apenas. */
const STRING_PARTS = {
  a1: '[A4 C5 E5]:8 [A4 C5 D5]:8',
  a2: '[F4 A4 D5]:8 [E4 A4 D5]:4 [E4 A4 C#5]:4',
  a8: '[F4 A4 D5]:8 [G4 Bb4 C#5]:8',
  b1: '[F4 A4 D5]:8 [E4 A4 D5]:8',
  b2: '[A4 C5 E5]:8 [A4 D5 F5]:8',
  b3: '[Bb4 D5 E5]:8 [Bb4 C#5 G5]:8',
  b4: '[A4 C5 D5]:8 [A4 C5 F#5]:8',
  b7: '[Bb4 E5 G5]:16',
  b8: '[A4 D5 G5]:11 [Bb4 C#5 G5]:5',
  // Con todos: la voz aguda se mueve por encima del tema.
  c1: '[A4 C5 A5]:8 [A4 D5 A5]:8',
  c2: '[A4 D5 A5]:8 [G4 D5 A5]:4 [G4 C#5 G5]:4',
  c3: '[A4 C5 A5]:8 [A4 D5 C6]:8',
  c4: '[A4 D5 G5]:8 [G4 D5 A5]:4 [G4 C#5 A5]:4',
  c6: '[Bb4 D5 F5]:8 [A4 D5 E5]:4 [G4 C#5 E5]:4',
  o1: '[A4 C5 D5]:8 [F4 A4 D5]:8',
  o2: '[F4 A4 D5]:8 [E4 G4 C#5]:8',
};

const GROOVES: Readonly<Record<string, DrumBar>> = {
  a: {
    kick: 'x......o..x.....',
    brushTap: '....x..-....x.-.',
    hat: 'o.-.o.-.o.-.o.-.',
  },
  b: {
    kick: 'x.....o...x..o..',
    brushTap: '....x..-.-..x..-',
    hat: 'o.-.o.-.o.-.o---',
  },
  // Segunda vuelta: con una maraca por debajo.
  c: {
    kick: 'x......o..x.....',
    brushTap: '....x..-....x.-.',
    hat: 'o.-.o.-.o.-.o...',
    openHat: '..............-.',
    shaker: '-.-.-.-.-.-.-.-.',
  },
  d: {
    kick: 'x..o..o...x..o..',
    brushTap: '....x..-.-..x..-',
    hat: 'o.-.o.-.o.-.o.--',
    shaker: '-.-.-.-.-.-.-.-.',
  },
  // Parte central: el plato grande y el aro.
  r: {
    kick: 'x.........o.....',
    rim: '....o.......o...',
    ride: 'x...o.-.o...o.-.',
    brushSweep: '..-.....-.......',
  },
  s: {
    kick: 'x......-..o..-..',
    rim: '....o.......o..-',
    ride: 'x...o.-.o...o-o.',
    brushSweep: '..-.....-.......',
  },
  // Con todos: la escobilla y, encima, el plato grande.
  e: {
    kick: 'x......o..x.....',
    brushTap: '....x..-....x.-.',
    ride: 'x...o.-.o...o.-.',
    hat: '....o.......o...',
    shaker: '-.-.-.-.-.-.-.-.',
  },
  h: {
    kick: 'x..o..o...x..o..',
    brushTap: '....x..-.-..x..-',
    ride: 'x...o.-.o...o-o.',
    hat: '....o.......o...',
    shaker: '-.-.-.-.-.-.-.-.',
  },
  // Redobles que llevan de una parte a otra.
  f: {
    kick: 'x......o..x.....',
    brushTap: '....x..-..o-x-xx',
    hat: 'o.-.o.-.o.......',
  },
  g: { kick: 'x...............', ride: 'x...............', brushTap: '...........---oo' },
  i: { brushTap: '............--oo', hat: '........-...-...' },
  z: { kick: 'o...............', ride: 'o...............' },
};

const groove = drummer(GROOVES, BAR);

const drums = [
  ...groove('i', THEME - 1),
  ...groove('abababaf', THEME, -0.03),
  ...groove('cdcdcdcf', THEME_2),
  ...groove('rsrsrsrg', BRIDGE),
  ...groove('ehehehef', RETURN, 0.05),
  ...groove('z', OUTRO),
  hitAt('crash', BRIDGE * BAR, 0.36),
  hitAt('crash', RETURN * BAR, 0.5),
  hitAt('crash', OUTRO * BAR, 0.34),
];

const arc = (from: number, amount: number) =>
  [
    [from * BAR, -0.5 * amount],
    [(from + 3.5) * BAR, 0],
    [(from + 6.4) * BAR, amount],
    [(from + 8) * BAR, -0.4 * amount],
  ] as const;

const SWING = { unit: 0.25, amount: 0.17 };
const ambienceNote = (bar: number, until: number, velocity: number): ScoreNote => ({
  beat: bar * BAR,
  beats: (until - bar) * BAR,
  midi: 60,
  velocity,
});

export const CANDIL: Song = {
  id: 'candil',
  title: 'CANDIL',
  bpm: 90,
  beatsPerBar: BAR,
  key: 'Re menor',
  bars: BARS,
  sections: [
    { name: 'entrada', bar: 0 },
    { name: 'tema', bar: THEME },
    { name: 'tema, segunda vuelta', bar: THEME_2 },
    { name: 'parte central', bar: BRIDGE },
    { name: 'tema con todos', bar: RETURN },
    { name: 'despedida', bar: OUTRO },
  ],
  lead: 0.6,
  ending: [OUTRO + 1.5, 1.8],
  tail: 4.5,
  room: {
    size: 0.9,
    seconds: 1.7,
    secondsHigh: 0.7,
    predelay: 0.014,
    lowCut: 210,
    early: 1,
    db: -5,
  },
  master: {
    lufs: -16,
    mixLufs: -19.985974027862685,
    eq: [
      ['lowshelf', 95, -2],
      ['peak', 260, -1.5, 0.9],
      ['peak', 2200, 3, 0.6],
    ],
    compressor: { threshold: -18, ratio: 2, attack: 0.02, release: 0.18, knee: 8 },
    drive: 1,
  },
  tracks: [
    {
      name: 'piano eléctrico',
      instrument: electricPiano(),
      notes: [
        ...play(COMP, 'i1 i2 i1 i2', 0, 0.5),
        ...play(COMP, 'a1 a2 a3 a4 a1 a2 a3 a8', THEME, 0.52),
        ...play(COMP, 'a1 a2 a3 a4 a1 a2 a3 a8', THEME_2, 0.54),
        ...play(COMP, 'b1 b2 b3 b4 b1 b2 b7 b8', BRIDGE, 0.54),
        ...play(COMP, 'p1 p2 p3 p4 p1 p6 p7 a8', RETURN, 0.58),
        ...play(COMP, 'i1 a8 o3 end', OUTRO, 0.48),
      ],
      style: { loose: 0.007, uneven: 0.05, spread: 0.006, late: 0.004, swing: SWING },
      channel: {
        db: 3,
        pan: -0.12,
        room: -13,
        chorus: 0.28,
        tremolo: [3.1, 0.22],
        eq: [['peak', 1500, 5, 0.7]],
      },
    },
    {
      name: 'piano eléctrico, motivo',
      instrument: electricPiano(),
      notes: [
        ...play(MELODY, 'i1 i2 i3 i4', 0, 0.56),
        ...play(MELODY, 't2 o3', OUTRO + 1, 0.5),
        ...read('.:2 A4:2 D5 E5 A5:16', {
          unit: 0.25,
          bar: BAR,
          from: (BARS - 1) * BAR,
          velocity: 0.44,
        }),
      ],
      style: { loose: 0.008, uneven: 0.04, late: 0.012, swing: SWING },
      channel: { db: 2, pan: 0.05, room: -9, chorus: 0.2, tremolo: [3.1, 0.18] },
    },
    {
      name: 'vibráfono',
      instrument: struckBars(VIBRAPHONE),
      notes: [
        ...shape(play(MELODY, 't1 t2 t3 t4 t1 t6 t7 t8', THEME, 0.6), arc(THEME, 0.08)),
        ...shape(play(MELODY, 'u1 u2 u3 u4 u5 u6 u7 u8', THEME_2, 0.62), arc(THEME_2, 0.08)),
        ...play(VIBES, 'v1 v2 v3 v4 v5 v6 v3 v8', RETURN, 0.6),
        ...play(VIBES, 'o1', OUTRO, 0.54),
      ],
      style: { loose: 0.007, uneven: 0.04, late: 0.014, swing: SWING, length: 1.1, sing: 0.1 },
      channel: {
        db: -3.5,
        pan: 0.16,
        room: -8,
        tremolo: [5.2, 0.35],
        echo: { db: -17, beats: 0.75, feedback: 0.32 },
      },
    },
    {
      name: 'ocarina',
      instrument: wind(OCARINA),
      notes: [
        ...play(SONG, 'no r2 r3 no no r6 r7 no', THEME_2, 0.5),
        ...shape(play(SONG, 'b1 b2 b3 b4 b5 b6 b7 b8', BRIDGE, 0.6), arc(BRIDGE, 0.08)),
        ...shape(play(MELODY, 't1 t2 t3 u4 r5 r6 t7 r8', RETURN, 0.66), arc(RETURN, 0.1)),
        ...play(MELODY, 'o1', OUTRO, 0.5),
      ],
      style: { loose: 0.009, uneven: 0.02, late: 0.02, swing: SWING, sing: 0.12 },
      channel: {
        db: -7.5,
        pan: -0.1,
        room: -6,
        echo: { db: -18, beats: 0.75, feedback: 0.35 },
      },
    },
    {
      name: 'contrabajo',
      instrument: plucked(UPRIGHT),
      notes: [
        ...play(BASS, 'pick', THEME - 1, 0.6),
        ...play(BASS, 'a1 a2 a3 a4 a1 a2 a3 a8', THEME, 0.68),
        ...play(BASS, 'a1 a2 a3 a4 a1 a2 a3 a8', THEME_2, 0.7),
        ...play(BASS, 'b1 b2 b3 b4 b5 b6 b7 b8', BRIDGE, 0.68),
        ...play(BASS, 'w1 w2 w3 w4 w5 w6 w7 w8', RETURN, 0.74),
        ...play(BASS, 'o1 o2 o3 end', OUTRO, 0.62),
      ],
      style: { loose: 0.006, uneven: 0.04, late: 0.006, swing: SWING, length: 0.96 },
      channel: {
        db: 4,
        room: -24,
        compressor: { threshold: -22, ratio: 2.5, attack: 0.02, release: 0.12, knee: 6 },
      },
    },
    {
      name: 'batería',
      instrument: kit({
        kick: { pan: 0, db: -3 },
        brushTap: { pan: 0.05, db: 0 },
        rim: { pan: 0.12, db: -4 },
        hat: { pan: 0.28, db: -5 },
        openHat: { pan: 0.28, db: -10 },
        ride: { pan: -0.32, db: -7 },
        brushSweep: { pan: 0.1, db: -5 },
        shaker: { pan: -0.4, db: -8 },
        crash: { pan: -0.35, db: -6 },
      }),
      notes: drums,
      style: { loose: 0.005, uneven: 0.05, late: 0.012, swing: SWING },
      channel: {
        db: 2,
        room: -17,
        eq: [['highshelf', 8000, -3]],
        compressor: { threshold: -20, ratio: 2.5, attack: 0.012, release: 0.1, knee: 6 },
      },
    },
    {
      name: 'cuerda',
      instrument: ensemble(STRINGS),
      notes: [
        ...play(STRING_PARTS, 'a1 a2 a1 a2 a1 a2 a1 a8', THEME_2, 0.36),
        ...shape(play(STRING_PARTS, 'b1 b2 b3 b4 b1 b2 b7 b8', BRIDGE, 0.42), arc(BRIDGE, 0.12)),
        ...play(STRING_PARTS, 'c1 c2 c3 c4 c1 c6 c3 a8', RETURN, 0.48),
        ...play(STRING_PARTS, 'o1 o2', OUTRO, 0.36),
      ],
      style: { loose: 0, uneven: 0.02, length: 1.08 },
      channel: { db: -9.5, room: -5, eq: [['highpass', 260]] },
    },
    {
      name: 'piano, adornos',
      instrument: piano({ hammer: 620 }),
      notes: [
        ...read('.:1 E5 G5 Bb5 C#6:3', {
          unit: 0.25,
          bar: 2,
          from: (RETURN - 0.5) * BAR,
          velocity: 0.42,
        }),
        ...[2, 6].flatMap((bar) =>
          read('.:12 .:1 A5 C6 D6 | E6:4 .:12 |', {
            unit: 0.25,
            bar: BAR,
            from: (RETURN + bar - 1) * BAR,
            velocity: 0.42,
          }),
        ),
        { beat: (BARS - 1) * BAR, beats: 12, midi: pitch('D2'), velocity: 0.42 },
        { beat: (BARS - 1) * BAR, beats: 12, midi: pitch('A2'), velocity: 0.36 },
      ],
      style: { loose: 0.007, uneven: 0.04, swing: SWING, length: 1.2 },
      channel: { db: 0, pan: 0.3, room: -6 },
    },
    {
      name: 'grillos',
      instrument: crickets(),
      notes: [ambienceNote(-0.2, 5, 0.6), ambienceNote(OUTRO - 0.5, BARS + 1.3, 0.6)],
      style: { loose: 0, uneven: 0 },
      // Se oyen entre los acordes de la entrada, y al final se quedan solos.
      channel: {
        db: -14,
        room: -8,
        fader: [
          [(BARS - 1) * BAR, 0],
          [(BARS + 1) * BAR, 4],
        ],
      },
    },
    {
      name: 'llama',
      instrument: embers(),
      notes: [ambienceNote(-0.2, BARS + 1.3, 0.7)],
      style: { loose: 0, uneven: 0 },
      channel: { db: -20 },
    },
  ],
};
