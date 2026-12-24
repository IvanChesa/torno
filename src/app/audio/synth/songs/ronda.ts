/**
 * RONDA: electrónica de carretera de circunvalación, de noche. Sol menor, 120 BPM.
 *
 * Un arpegio que se va abriendo, un bombo a cuatro y un gancho de tres, tres y dos. A mitad de camino
 * todo se para: el piano y una ocarina tocan el mismo gancho al doble de lento, y desde ahí se vuelve
 * a subir.
 */
import { curveAt, type Curve } from './curve';
import { SAW_CHORD, sub, synth, SYNTH_BASS, SYNTH_LEAD, SYNTH_PLUCK } from './electric';
import { CHOIR, ensemble, STRINGS, WARM_PAD } from './ensemble';
import { drummer, hitAt, kit, riser, type DrumBar } from './percussion';
import { pedalEvery } from './performance';
import { piano } from './piano';
import type { Song } from './render';
import { pitch, read, reader, shape, tie, type ScoreNote } from './score';
import { OCARINA, wind } from './winds';

const BPM = 120;
const BAR = 4;
const LEAD = 0.3;
const GROOVE = 8;
const BUILD = 12;
const DROP = 16;
const BREAK = 24;
const BUILD_2 = 30;
const DROP_2 = 32;
const TAG = 40;
const OUTRO = 44;
const BARS = 48;

const play = reader(BAR);

/** Dos pulsos por acorde: Sol m9 · Mi♭ maj9 | Do m9 · Re 7 (con la cuarta que resuelve). */
const CHORDS = {
  a: '[Bb3 D4 F4 A4]:8 [G3 Bb3 D4 F4]:8',
  b: '[Bb3 Eb4 G4]:8 [A3 C4 D4 G4]:3 [A3 C4 D4 F#4]:5',
  // Con el gancho encima, sin la novena: chocaría con él.
  c: '[Bb3 D4 F4 G4]:8 [G3 Bb3 D4 F4]:8',
  // En la calma, un compás por acorde.
  k1: '[G3 Bb3 D4 F4]:16',
  k2: '[A3 C4 F4]:16',
  k3: '[Bb3 D4 F4 G4]:16',
  k4: '[Bb3 D4 F4]:16',
  k7: '[G3 Bb3 Eb4 G4]:16',
  k8: '[A3 C4 D4 G4]:8 [A3 C4 D4 F#4]:8',
  // El coro del último estribillo: abierto, sin terceras que rocen con el gancho.
  o1: '[G4 D5]:16',
  o2: '[G4 C5]:8 [A4 D5]:8',
  // El último acorde se queda sonando: dos compases.
  end: '[Bb3 D4 F4 A4]:32',
};

/** Golpes de acorde con el dibujo del gancho: tres, tres y dos. */
const STABS = {
  a: '[Bb3 D4 F4 A4]:3 [Bb3 D4 F4 A4]:3 [Bb3 D4 F4 A4]:2 [G3 Bb3 D4 F4]:3 [G3 Bb3 D4 F4]:3 [G3 Bb3 D4 F4]:2',
  b: '[Bb3 Eb4 G4]:3 [Bb3 Eb4 G4]:3 [Bb3 Eb4 G4]:2 [A3 C4 D4 G4]:3 [A3 C4 D4 F#4]:3 [A3 C4 D4 F#4]:2',
};

const HOOK = {
  h1: 'G5:3 Bb5:3 A5:2 G5:3 F5:3 D5:2',
  h2: 'Eb5:3 G5:3 F5:2 D5:6 .:2',
  h3: 'G5:3 Bb5:3 D6:2 C6:3 Bb5:3 G5:2',
  h4: 'C6:3 Bb5:3 A5:2 G5:3 F#5:3 .:2',
  h6: 'Eb5:3 G5:3 F5:2 D5:4 F#5:2 A5:2',
  h7: 'Bb5:3 D6:3 C6:2 Bb5:3 A5:3 G5:2',
  h8: 'Eb6:3 D6:3 C6:2 A5:3 F#5:3 D5:2',
  // Un anuncio del gancho, antes del estribillo.
  p1: '.:8 G5:3 F5:3 D5:2',
  p2: 'Eb5:3 .:13',
  p3: '.:8 C6:3 Bb5:3 G5:2',
  p4: 'A5:3 .:13',
  // Las dos notas que empujan hacia el estribillo.
  up: '.:14 D5:1 F#5:1',
  end: 'G5:16',
};

/** La segunda voz del gancho en el estribillo final: por debajo, en notas del acorde. */
const HARMONY = {
  h1: 'D5:3 G5:3 F5:2 D5:6 Bb4:2',
  h2: 'C5:3 Eb5:3 D5:2 A4:6 .:2',
  h3: 'D5:3 G5:3 Bb5:2 G5:6 D5:2',
  h4: 'Eb5:3 G5:3 F5:2 D5:6 .:2',
  h6: 'C5:3 Eb5:3 D5:2 A4:4 D5:2 F#5:2',
  h7: 'G5:3 Bb5:3 A5:2 G5:3 F5:3 D5:2',
  h8: 'G5:3 Bb5:3 G5:2 D5:6 A4:2',
};

/** Un pulso antes de cada estribillo se calla todo: solo quedan la sala, el eco y dos notas. */
const HUSH = [DROP, DROP_2].map((bar) => bar * BAR - 1);
const hush = (notes: readonly ScoreNote[]): ScoreNote[] =>
  notes.flatMap((note) => {
    const gap = HUSH.find((beat) => note.beat < beat + 1 && note.beat + note.beats > beat);
    if (gap === undefined) return [note];
    return note.beat < gap ? [{ ...note, beats: gap - note.beat }] : [];
  });

/** El gancho, al doble de lento, sobre otros acordes. */
const SLOW_HOOK = {
  s1: 'G5:6 Bb5:6 A5:4,',
  s2: 'A5:6 G5:6 F5:4,',
  s3: 'D5:6 F5:6 G5:4,',
  s4: 'F5:10 .:2 D5:2 F5:2',
  s5: 'G5:6 Bb5:6 D6:4,',
  s6: 'C6:6 A5:6 F5:4,',
  s7: 'G5:6 Eb5:10',
  s8: 'G5:8 F#5:8',
};

/** Contracanto de la cuerda en el estribillo final: notas largas que bajan mientras el gancho sube. */
const COUNTER = {
  c1: 'D6:8 C6:8',
  c2: 'Bb5:8 A5:8',
  c3: 'D6:8 F6:8',
  c4: 'C6:8 D6:8',
  // En los cuatro últimos compases canta por encima del gancho y se resuelve con el acorde.
  d1: 'F6:8 G6:8',
  d2: 'Eb6:8 D6:8',
  d3: 'G6:8 F6:8',
  d4: 'G6:11 F#6:5',
};

/** Raíces del bajo por medio compás. */
const ROOTS = { a: ['G1', 'Eb2'], b: ['C2', 'D2'] } as const;
const BREAK_ROOTS = ['Eb2', 'F2', 'G2', 'D2', 'Eb2', 'F2', 'C2', 'D2'];

/** Un bajo por pasos: `x`, la raíz; `o`, la octava; en minúscula y sobre dieciséis partes. */
function bassLine(pattern: string, from: number, bars: number, velocity: number): ScoreNote[] {
  const notes: ScoreNote[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const roots = ROOTS[bar % 2 === 0 ? 'a' : 'b'];
    [...pattern].forEach((char, step) => {
      if (char === '.') return;
      const root = pitch(roots[step < 8 ? 0 : 1]);
      notes.push({
        beat: (from + bar) * BAR + step / 4,
        beats: 0.25,
        midi: root + (char === 'o' ? 12 : 0),
        velocity: velocity + (char === 'o' ? -0.05 : 0),
      });
    });
  }
  return notes;
}

/** Notas del arpegio por acorde, de grave a aguda. */
const ARPEGGIO = {
  a: ['G4 Bb4 D5 F5 A5', 'G4 Bb4 D5 Eb5 G5'],
  b: ['G4 C5 D5 Eb5 G5', 'A4 C5 D5 F#5 A5'],
} as const;

/** Los dibujos del arpegio: qué nota del acorde suena en cada semicorchea (`.`, ninguna). */
const FIGURES = {
  // Entrada: tres notas por acorde; luego, cinco.
  few: '4..2..3.',
  more: '4.24.34.',
  roll: '02413243',
  // La nota más aguda, con el ritmo del gancho: tres, tres y dos.
  hook: '40241342',
  // De abajo arriba y vuelta.
  run: '01234321',
} as const;
type Figure = keyof typeof FIGURES;

/** Cuánto pesa cada semicorchea: a contratiempo en `roll`; en los demás, donde cae el gancho. */
const ROLL_WEIGHT = [0.1, -0.08, 0, -0.1, 0.06, -0.08, 0.02, -0.1];
const HOOK_WEIGHT = [0.1, -0.1, -0.05, 0.07, -0.1, -0.05, 0.07, -0.08];

function arpeggio(
  figure: Figure,
  from: number,
  bars: number,
  velocity: number,
  transpose = 0,
): ScoreNote[] {
  const weight = figure === 'roll' ? ROLL_WEIGHT : HOOK_WEIGHT;
  const notes: ScoreNote[] = [];
  for (let bar = 0; bar < bars; bar++) {
    const halves = ARPEGGIO[bar % 2 === 0 ? 'a' : 'b'].map((half) => half.split(' ').map(pitch));
    for (let step = 0; step < 16; step++) {
      const place = FIGURES[figure][step % 8]!;
      if (place === '.') continue;
      notes.push({
        beat: (from + bar) * BAR + step / 4,
        beats: 0.25,
        midi: halves[step < 8 ? 0 : 1]![Number(place)]! + transpose,
        velocity: velocity + weight[step % 8]!,
      });
    }
  }
  return notes;
}

const GROOVES: Readonly<Record<string, DrumBar>> = {
  // Entrada: solo un pulso de platillo.
  t: { hat: '..o...o...o...o.', shaker: '-.-.-.-.-.-.-.-.' },
  k: { clubKick: 'x...x...x...x...', hat: '..o...o...o...o.', shaker: '-.-.-.-.-.-.-.-.' },
  c: {
    clubKick: 'x...x...x...x...',
    clubSnare: '....x.......x...',
    openHat: '..o...o...o...o.',
    hat: '-..--..--..--..-',
  },
  d: {
    clubKick: 'x...x...x...x..-',
    clubSnare: '....x..-....x...',
    openHat: '..o...o...o...o.',
    hat: '-..--..--..--.o-',
  },
  // Estribillo: con maraca y todo un poco más fuerte.
  m: {
    clubKick: 'X...X...X...X...',
    clubSnare: '....X.......X...',
    openHat: '..x...x...x...x.',
    hat: 'o.-oo.-oo.-oo.-o',
    shaker: 'o--oo--oo--oo--o',
  },
  n: {
    clubKick: 'X...X...X...X..o',
    clubSnare: '....X..-.-..X..-',
    openHat: '..x...x...x...x.',
    hat: 'o.-oo.-oo.-oo.-o',
    shaker: 'o--oo--oo--oo--o',
  },
  // Estribillo final: el platillo a corcheas y la maraca sin parar.
  p: {
    clubKick: 'X...X...X...X...',
    clubSnare: '....X..-....X...',
    openHat: '..x...x...x...x.',
    ride: 'o.-.o.-.o.-.o.-.',
    shaker: 'o-xoo-xoo-xoo-xo',
  },
  q: {
    clubKick: 'X...X...X..oX...',
    clubSnare: '....X..-.-..X.-x',
    openHat: '..x...x...x...x.',
    ride: 'o.-.o.-.o.-.o.oo',
    shaker: 'o-xoo-xoo-xoo-xo',
  },
  f: {
    clubKick: 'X...X...X.......',
    clubSnare: '....X.......x.xX',
    openHat: '..x...x...x.....',
    shaker: 'o--oo--oo--oo--o',
  },
  // Subidas: la caja se va juntando.
  u: { clubKick: 'x...x...x...x...', clubSnare: 'o...o...o...o...', hat: '..o...o...o...o.' },
  v: { clubKick: 'x...x...x...x...', clubSnare: 'o.o.o.o.o.o.o.o.', hat: '..o...o...o...o.' },
  w: { clubSnare: 'oooooooooooooooo' },
  y: { clubSnare: 'xxxxxxxxxxxx....' },
  b: { shaker: '-.-.-.-.-.-.-.-.' },
};

const groove = drummer(GROOVES, BAR);

const drums = [
  ...groove('..tt', 0, -0.06),
  ...groove('kkkk', 4, -0.05),
  ...groove('cccd', GROOVE),
  ...shape(groove('uvwy', BUILD), [
    [BUILD * BAR, -0.14],
    [DROP * BAR, 0.06],
  ]),
  ...groove('mnmnmnmf', DROP),
  ...shape(groove('..bbbbwy', BREAK), [
    [BREAK * BAR, 0],
    [BUILD_2 * BAR - 0.1, 0],
    [BUILD_2 * BAR, -0.24],
    [DROP_2 * BAR, 0.08],
  ]),
  ...groove('pqpqpqpqpqpf', DROP_2),
  ...groove('kkt', OUTRO, -0.02),
  hitAt('crash', GROOVE * BAR, 0.55),
  hitAt('crash', DROP * BAR, 0.74),
  hitAt('crash', (DROP + 4) * BAR, 0.6),
  hitAt('boom', DROP * BAR, 0.72),
  hitAt('crash', BREAK * BAR, 0.6),
  hitAt('boom', BREAK * BAR, 0.66),
  hitAt('crash', DROP_2 * BAR, 0.78),
  hitAt('crash', (DROP_2 + 4) * BAR, 0.62),
  hitAt('crash', TAG * BAR, 0.74),
  hitAt('boom', DROP_2 * BAR, 0.74),
  hitAt('crash', OUTRO * BAR, 0.62),
  hitAt('boom', (BARS - 1) * BAR, 0.6),
  hitAt('crash', (BARS - 1) * BAR, 0.5),
];

/** Todos los bombos: con ellos se agacha lo demás. */
const { midi: CLUB_KICK } = hitAt('clubKick', 0, 1);
const kicks = drums.filter((note) => note.midi === CLUB_KICK).map((note) => note.beat);

/** Apertura del filtro del arpegio a lo largo de la canción (multiplica el corte). */
const OPEN: Curve = [
  [0, 0.3],
  [GROOVE * BAR, 0.75],
  [BUILD * BAR, 0.9],
  [DROP * BAR, 1.8],
  [BREAK * BAR, 1.4],
  [BREAK * BAR + 0.01, 0.4],
  [BUILD_2 * BAR, 0.6],
  [DROP_2 * BAR, 2],
  [OUTRO * BAR, 1.5],
  [BARS * BAR, 0.3],
];
const openness = (time: number) => curveAt(OPEN, ((time - LEAD) * BPM) / 60);

const everyOther = (order: string, times: number) => Array(times).fill(order).join(' ');

export const RONDA: Song = {
  id: 'ronda',
  title: 'RONDA',
  bpm: BPM,
  beatsPerBar: BAR,
  key: 'Sol menor',
  bars: BARS,
  sections: [
    { name: 'entrada', bar: 0 },
    { name: 'ronda', bar: GROOVE },
    { name: 'subida', bar: BUILD },
    { name: 'estribillo', bar: DROP },
    { name: 'calma', bar: BREAK },
    { name: 'estribillo final', bar: DROP_2 },
    { name: 'salida', bar: OUTRO },
  ],
  lead: LEAD,
  tail: 4,
  room: {
    size: 1.2,
    seconds: 2.2,
    secondsHigh: 1,
    predelay: 0.02,
    lowCut: 260,
    early: 0.5,
    db: -5,
  },
  pump: { beats: kicks, seconds: 0.34 },
  master: {
    lufs: -15,
    mixLufs: -16.807954379541943,
    eq: [
      ['peak', 280, -1.5, 0.9],
      ['highshelf', 2600, 2.5],
    ],
    compressor: { threshold: -18, ratio: 2, attack: 0.015, release: 0.12, knee: 6, lowCut: 180 },
    drive: 1.2,
  },
  tracks: [
    {
      name: 'batería',
      instrument: kit({
        clubKick: { pan: 0, db: -1.5 },
        clubSnare: { pan: 0, db: -3 },
        hat: { pan: 0.22, db: -7 },
        openHat: { pan: -0.16, db: -5 },
        ride: { pan: 0.28, db: -9 },
        shaker: { pan: -0.35, db: -7 },
        crash: { pan: 0.25, db: -7 },
        boom: { pan: 0, db: -3 },
      }),
      notes: drums,
      style: { loose: 0.0015, uneven: 0.03 },
      channel: {
        db: -1,
        room: -22,
        compressor: { threshold: -14, ratio: 2, attack: 0.02, release: 0.08, knee: 6 },
      },
    },
    {
      name: 'bajo',
      instrument: synth(SYNTH_BASS),
      notes: [
        ...bassLine('..x...x...x...x.', 4, 4, 0.6),
        ...bassLine('..xx..xo..xx..xo', GROOVE, 4, 0.72),
        ...bassLine('..x...x...x...x.', BUILD, 2, 0.68),
        ...bassLine('..xx..xo..xx..xo', DROP, 8, 0.8),
        // Y al final rueda: las tres semicorcheas que deja libres el bombo.
        ...bassLine('.xxo.xxo.xxo.xox', DROP_2, 12, 0.76),
        ...bassLine('..x...x...x...x.', OUTRO, 2, 0.68),
      ],
      style: { loose: 0.0015, uneven: 0.03, length: 0.9 },
      channel: { db: 2, duck: 4, drive: 0.8, room: -30 },
    },
    {
      name: 'fondo',
      instrument: sub(),
      notes: [
        ...[
          DROP,
          DROP + 2,
          DROP + 4,
          DROP + 6,
          ...[0, 2, 4, 6, 8, 10].map((k) => DROP_2 + k),
        ].flatMap((bar) =>
          read('G1:8 Eb1:8 | C2:8 D2:8 |', {
            unit: 0.25,
            bar: BAR,
            from: bar * BAR,
            velocity: 0.7,
          }),
        ),
        ...hush(
          BREAK_ROOTS.map((name, bar) => ({
            beat: (BREAK + bar) * BAR,
            beats: 4,
            midi: pitch(name),
            velocity: 0.56,
          })),
        ),
        { beat: (BARS - 1) * BAR, beats: 7, midi: pitch('G1'), velocity: 0.66 },
      ],
      style: { loose: 0, uneven: 0.01, length: 0.98 },
      channel: { db: -2, duck: 12 },
    },
    {
      name: 'arpegio',
      instrument: synth(SYNTH_PLUCK, openness),
      notes: hush([
        ...shape(
          [
            ...arpeggio('few', 0, 2, 0.6),
            ...arpeggio('more', 2, 2, 0.6),
            ...arpeggio('roll', 4, 4, 0.6),
            ...arpeggio('hook', GROOVE, DROP - GROOVE, 0.6),
            ...arpeggio('roll', DROP, 4, 0.6),
            ...arpeggio('hook', DROP + 4, 4, 0.6),
          ],
          [
            [0, -0.06],
            [4 * BAR, -0.08],
            [GROOVE * BAR, 0],
            [DROP * BAR, 0.04],
          ],
        ),
        ...arpeggio('more', BUILD_2, 2, 0.6),
        ...arpeggio('run', DROP_2, 8, 0.58),
        ...arpeggio('roll', TAG, 5, 0.6),
        // Y se vacía como se llenó.
        ...arpeggio('more', OUTRO + 1, 1, 0.58),
        ...arpeggio('few', OUTRO + 2, 1, 0.56),
      ]),
      style: { loose: 0.002, uneven: 0.04 },
      channel: {
        db: 0,
        pan: -0.12,
        room: -13,
        duck: 4,
        echo: { db: -11, beats: 0.75, feedback: 0.42 },
      },
    },
    {
      name: 'arpegio agudo',
      instrument: synth({ ...SYNTH_PLUCK, sweepDecay: 0.05 }, openness),
      // En el estribillo final los dos arpegios cambian de dibujo, y el agudo suena desde el principio.
      notes: [
        ...arpeggio('run', DROP + 4, 4, 0.5, 12),
        ...arpeggio('hook', DROP_2, 8, 0.52, 12),
        ...arpeggio('run', TAG, 4, 0.52, 12),
      ],
      style: { loose: 0.002, uneven: 0.05 },
      channel: {
        db: 1,
        pan: 0.35,
        room: -9,
        duck: 4,
        echo: { db: -12, beats: 0.75, feedback: 0.35 },
      },
    },
    {
      name: 'acordes',
      instrument: synth(SAW_CHORD),
      notes: hush([
        ...shape(play(STABS, everyOther('a b', 2), BUILD, 0.42), [
          [BUILD * BAR, -0.14],
          [DROP * BAR, 0.08],
        ]),
        ...play(CHORDS, everyOther('c b', 4), DROP, 0.64),
        ...play(CHORDS, everyOther('c b', 6), DROP_2, 0.68),
      ]),
      style: { loose: 0.001, uneven: 0.02, length: 0.92 },
      channel: { db: -1.5, room: -12, duck: 7, eq: [['highpass', 170]] },
    },
    {
      name: 'colchón',
      instrument: ensemble(WARM_PAD),
      notes: hush(
        tie([
          ...play(CHORDS, everyOther('a b', DROP / 2), 0, 0.5),
          ...play(CHORDS, 'k1 k2 k3 k4 k1 k2 k7 k8', BREAK, 0.56),
          ...play(CHORDS, everyOther('c b', 2), OUTRO - 4, 0.46),
          ...play(CHORDS, 'a b a end', OUTRO, 0.5),
        ]),
      ),
      style: { loose: 0, uneven: 0.01, length: 1.05 },
      channel: { db: -6, room: -7, duck: 7 },
    },
    {
      name: 'coro',
      instrument: ensemble(CHOIR),
      notes: hush([
        ...shape(play(CHORDS, 'k1 k2 k3 k4 k1 k2 k7 k8', BREAK, 0.44, { transpose: 12 }), [
          [BREAK * BAR, -0.12],
          [(BREAK + 4) * BAR, 0],
          [DROP_2 * BAR, 0.08],
        ]),
        // Y a mitad del último estribillo entra también el coro.
        ...tie(play(CHORDS, everyOther('o1 o2', 4), DROP_2 + 4, 0.66)),
      ]),
      style: { loose: 0, uneven: 0.02, length: 1.05 },
      channel: { db: -9, room: -3, eq: [['highpass', 300]] },
    },
    {
      name: 'solista',
      instrument: synth(SYNTH_LEAD),
      notes: [
        ...play(HOOK, 'p1 p2 p3 p4', GROOVE, 0.5),
        ...play(HOOK, 'up', DROP - 1, 0.56),
        ...play(HOOK, 'up', DROP_2 - 1, 0.6),
        ...play(HOOK, 'h1 h2 h3 h4 h1 h6 h7 h8', DROP, 0.62),
        ...play(HOOK, 'h1 h2 h3 h4 h1 h6 h7 h8 h3 h4 h7 h8', DROP_2, 0.64),
        ...play(HOOK, 'end', BARS - 1, 0.5),
      ],
      style: { loose: 0.003, uneven: 0.03, length: 0.9 },
      channel: {
        db: 0.5,
        room: -9,
        duck: 2,
        chorus: 0.25,
        echo: { db: -13, beats: 0.75, feedback: 0.4 },
      },
    },
    {
      name: 'segunda voz',
      instrument: synth({ ...SYNTH_LEAD, pulse: 0, cutoff: 900, sweep: 1800 }),
      notes: [
        // En el primer estribillo, la octava de abajo; en el último, otra melodía.
        ...play(HOOK, 'h1 h2 h3 h4 h1 h6 h7 h8', DROP, 0.54, { transpose: -12 }),
        ...play(HARMONY, 'h1 h2 h3 h4 h1 h6 h7 h8 h3 h4 h7 h8', DROP_2, 0.58),
      ],
      style: { loose: 0.003, uneven: 0.03, length: 0.9 },
      channel: { db: -1, room: -12, duck: 2 },
    },
    {
      name: 'piano',
      instrument: piano({ hammer: 640 }),
      notes: hush([
        ...play(
          {
            k1: 'G3:2 D4 F4 Bb4 D4 F4 D4 G3',
            k2: 'A3:2 C4 F4 A4 C4 F4 C4 A3',
            k3: 'Bb3:2 D4 F4 A4 D4 F4 D4 Bb3',
            k4: 'Bb3:2 D4 F4 Bb4 D4 F4 D4 Bb3',
            k7: 'Bb3:2 Eb4 G4 Bb4 Eb4 G4 Eb4 Bb3',
            k8: 'A3:2 C4 D4 G4 A3 C4 D4 F#4',
          },
          'k1 k2 k3 k4 k1 k2 k7 k8',
          BREAK,
          0.46,
        ),
        ...BREAK_ROOTS.map((name, bar) => ({
          beat: (BREAK + bar) * BAR,
          beats: 4,
          midi: pitch(name),
          velocity: 0.46,
        })),
      ]),
      style: {
        loose: 0.006,
        uneven: 0.04,
        meter: [0.05, -0.03, 0, -0.03],
        // El último se levanta un pulso antes, con el silencio.
        pedal: [...pedalEvery(BAR / 2, BREAK * BAR, DROP_2 * BAR - 2), DROP_2 * BAR - 1],
      },
      channel: { db: 3, room: -8 },
    },
    {
      name: 'ocarina',
      instrument: wind(OCARINA),
      notes: hush([
        ...shape(play(SLOW_HOOK, 's1 s2 s3 s4 s5 s6 s7 s8', BREAK, 0.62), [
          [BREAK * BAR, -0.04],
          [(BREAK + 5) * BAR, 0.08],
          [DROP_2 * BAR, 0.02],
        ]),
        // Y al final canta con la cuerda, por detrás del gancho, que lo lleva el solista.
        ...play(COUNTER, 'd1 d2 d3 d4', TAG, 0.46),
      ]),
      style: { loose: 0.007, uneven: 0.02, late: 0.01, sing: 0.12 },
      channel: { db: -5.5, pan: 0.08, room: -4, echo: { db: -14, beats: 0.75, feedback: 0.4 } },
    },
    {
      name: 'cuerda',
      instrument: ensemble({ ...STRINGS, attack: 0.18, release: 0.4 }),
      notes: hush([
        ...play(COUNTER, 'c1 c2 c3 c4 c1 c2 c3 c4 d1 d2 d3 d4', DROP_2, 0.54),
        ...play(CHORDS, 'k1 k2 k7 k8', BREAK + 4, 0.46),
      ]),
      style: { loose: 0.004, uneven: 0.02, length: 1.04 },
      channel: { db: -5, pan: -0.15, room: -5, duck: 3, eq: [['highpass', 240]] },
    },
    {
      name: 'subidas',
      instrument: riser('up'),
      notes: [
        { beat: (GROOVE - 2) * BAR, beats: 2 * BAR, midi: 60, velocity: 0.62 },
        { beat: BUILD * BAR, beats: 4 * BAR - 1, midi: 60, velocity: 0.74 },
        { beat: (DROP_2 - 3) * BAR, beats: 3 * BAR - 1, midi: 60, velocity: 0.76 },
        { beat: (OUTRO - 1) * BAR, beats: BAR, midi: 60, velocity: 0.55 },
      ],
      style: { loose: 0, uneven: 0 },
      channel: { db: -14, room: -10 },
    },
    {
      name: 'caídas',
      instrument: riser('down'),
      notes: [DROP, BREAK, DROP_2, TAG, OUTRO].map((bar) => ({
        beat: bar * BAR,
        beats: 1.5 * BAR,
        midi: 60,
        velocity: 0.66,
      })),
      style: { loose: 0, uneven: 0 },
      channel: { db: -15, room: -8 },
    },
  ],
};
