/**
 * «Para Elisa», WoO 59, de Ludwig van Beethoven (1810), con arreglo propio: empieza una caja de
 * música, el piano le quita la melodía y se le van sumando el contrabajo y la cuerda; en el episodio
 * en fa entran el arpa, la celesta y las escobillas; el tema vuelve con una voz nueva por encima
 * (escrita para este arreglo), y en la última vuelta se le suma la caja de música, que sigue cuando
 * el piano calla y se va parando.
 *
 * Son el tema, su segunda parte y el primer episodio; falta el segundo, el de las notas repetidas en
 * el bajo. La edición consultada, en docs/FUENTES.md.
 */
import { bars as struckBars, CELESTA, MUSIC_BOX } from './bars';
import type { Curve } from './curve';
import { ensemble, STRINGS, WARM_PAD } from './ensemble';
import { drummer, kit, type DrumBar } from './percussion';
import { piano } from './piano';
import { HARP, PIZZICATO, plucked, UPRIGHT } from './plucked';
import type { Song } from './render';
import { pitch, read, reader, shape, tie } from './score';
import { FLUTE, wind } from './winds';

/** Un compás de 3/8: negra y media, seis semicorcheas. */
const BAR = 1.5;
/** Compás en el que empieza cada parte. */
const BOX = 0;
const PIANO = 8;
const SECOND = 16;
const EPISODE = 30;
const RETURN = 45;
const CODA = 67;
/** Donde el tema suena por última vez. */
const LAST_TURN = CODA - 4;
const BARS = 70;

const play = reader(BAR);
/** La caja de música y la celesta tocan una octava por encima de lo escrito. */
const OCTAVE = { transpose: 12 };

/** La mano derecha del original: `a`, el tema; `b`, el episodio. */
const RIGHT = {
  a1: 'E5:1 D#5 E5 B4 D5 C5',
  a2: 'A4:2 .:1 C4 E4 A4',
  a3: 'B4:2 .:1 E4 G#4 B4',
  a4: 'C5:2 .:1 E4 E5 D#5',
  a7: 'B4:2 .:1 E4 C5 B4',
  a8: 'A4:4 E5:1 D#5',
  a8b: 'A4:2 .:1 B4 C5 D5',
  a9: 'E5:3 G4:1 F5 E5',
  a10: 'D5:3 F4:1 E5 D5',
  a11: 'C5:3 E4:1 D5 C5',
  a12: 'B4:2 .:1 E4 E5 .',
  a13: '.:1 E5 E6 . . D#5',
  a14: 'E5:2 .:1 D#5 E5 D#5',
  a22: 'A4:2 .:1 [E4 C5] [F4 C5] [E4 G4 C5]',
  end: 'A4:6',
  b1: 'C5:4 F5:1.5 E5:0.5',
  b2: 'E5:2 D5 Bb5:1.5 A5:0.5',
  b3: 'A5:1 G5 F5 E5 D5 C5',
  b4: 'Bb4:2 A4:2 A4:0.5 G4 A4 Bb4',
  b5: 'C5:4 D5:1 D#5',
  b6: 'E5:3 E5:1 F5 A4',
  b7: 'C5:4 D5:1.5 B4:0.5',
  b8: 'C5:0.5 G5 G4 G5 A4 G5 B4 G5 C5 G5 D5 G5',
  b9: 'E5:0.5 G5 C6 B5 A5 G5 F5 E5 D5 G5 F5 D5',
  b12: 'E5:0.5 F5 E5 D#5 E5 B4 E5 D#5 E5 B4 E5 D#5',
  b13: 'E5:3 B4:1 E5 D#5',
  b15: 'E5:1 D#5 E5 D#5 E5 D#5',
};

/** La mano izquierda. */
const LEFT = {
  no: '.:6',
  am: 'A2:1 E3 A3:4',
  e: 'E2:1 E3 G#3:4',
  c: 'C3:1 G3 C4:4',
  g: 'G2:1 G3 B3:4',
  a12: 'E2:1 E3 E4 . . E4',
  a13: 'E5:1 . . D#5 E5 .',
  a14: '.:1 D#5 E5 . . .',
  a22: 'A2:1 E3 A3 [Bb3 C4] [A3 C4] [G3 Bb3 C4]',
  end: '[A1 A2]:6',
  b1: 'F3:1 A3 C4 A3 C4 A3',
  b2: 'F3:1 Bb3 D4 Bb3 D4 Bb3',
  b3: 'F3:1 E4 [F3 G3 Bb3] E4 [F3 G3 Bb3] E4',
  b6: 'E3:1 A3 C4 A3 [D3 D4] F3',
  b7: 'G3:1 E4 G3 E4 G3 F4',
  b8: '[C4 E4]:2 .:1 [F4 G4] [E4 G4] [D4 F4 G4]',
  b9: '[C4 E4 G4]:2 [F3 A3] [G3 B3]',
  b10: 'C4:2 .:1 [F4 G4] [E4 G4] [D4 F4 G4]',
  b12: '[G#3 B3]:2 .:4',
};

const THEME = 'a1 a2 a3 a4 a1 a2 a7';
const THEME_LEFT = 'no am e am no am e am';
const SECOND_PART = 'a9 a10 a11 a12 a13 a14 a1 a2 a3 a4 a1 a2 a7';
const SECOND_LEFT = 'c g am a12 a13 a14 no am e am no am e';
const EPISODE_RIGHT = 'b1 b2 b3 b4 b5 b6 b7 b8 b9 b8 b9 b12 b13 b13 b15';
const EPISODE_LEFT = 'b1 b2 b3 b1 b1 b6 b7 b8 b9 b10 b9 b12 no no no';

/** La anacrusa del tema, en la caja de música. */
const pickup = (velocity: number, bar: number) =>
  read('E5:1 D#5', { unit: 0.25, bar: BAR, from: bar * BAR - 0.5, velocity, ...OCTAVE });

/** Cómo respira el tema: hacia el la, un descanso y otra vez, y se recoge al cerrar. */
const breathe = (bar: number, amount: number): Curve => [
  [(bar - 0.4) * BAR, -0.5 * amount],
  [(bar + 1) * BAR, 0.5 * amount],
  [(bar + 3) * BAR, amount],
  [(bar + 4) * BAR, -0.4 * amount],
  [(bar + 5.5) * BAR, 0.7 * amount],
  [(bar + 7) * BAR, -0.6 * amount],
];

/** La segunda parte sube hasta el mi agudo y se queda sola antes de que vuelva el tema. */
const climb = (bar: number, amount: number): Curve => [
  [bar * BAR, 0],
  [(bar + 2.5) * BAR, amount],
  [(bar + 4) * BAR, 0.4 * amount],
  [(bar + 6) * BAR, -amount],
  [(bar + 9) * BAR, 0.4 * amount],
  [(bar + 13) * BAR, -0.6 * amount],
];

const EPISODE_ARC: Curve = [
  [EPISODE * BAR, 0],
  [(EPISODE + 2) * BAR, 0.07],
  [(EPISODE + 4) * BAR, -0.02],
  [(EPISODE + 7) * BAR, -0.03],
  [(EPISODE + 10.5) * BAR, 0.08],
  [(EPISODE + 12) * BAR, 0.02],
  [(EPISODE + 14) * BAR, -0.12],
];

const melody = [
  ...shape(play(RIGHT, `${THEME} a8b`, PIANO, 0.55), breathe(PIANO, 0.1)),
  ...shape(play(RIGHT, `${SECOND_PART} a22`, SECOND, 0.57), climb(SECOND, 0.14)),
  // Las dos notas de adorno con las que entra el episodio.
  { beat: EPISODE * BAR - 0.14, beats: 0.14, midi: pitch('F4'), velocity: 0.42 },
  { beat: EPISODE * BAR - 0.07, beats: 0.12, midi: pitch('A4'), velocity: 0.46 },
  ...shape(play(RIGHT, EPISODE_RIGHT, EPISODE, 0.6), EPISODE_ARC),
  ...shape(play(RIGHT, `${THEME} a8b`, RETURN, 0.6), breathe(RETURN, 0.11)),
  ...shape(play(RIGHT, `${SECOND_PART} end`, RETURN + 8, 0.62), climb(RETURN + 8, 0.15)),
];

const accompaniment = [
  ...play(LEFT, THEME_LEFT, PIANO, 0.38),
  ...play(LEFT, `${SECOND_LEFT} a22`, SECOND, 0.4),
  ...shape(play(LEFT, EPISODE_LEFT, EPISODE, 0.38), EPISODE_ARC),
  ...play(LEFT, THEME_LEFT, RETURN, 0.42),
  ...shape(play(LEFT, `${SECOND_LEFT} end`, RETURN + 8, 0.42), climb(RETURN + 8, 0.06)),
];

/**
 * Pedales: en qué pulsos de cada compás se levanta. Si no se dice nada, al acabar el compás; donde la
 * melodía va por semitonos, en cada semicorchea (o sea, sin pedal), y en las carreras, en cada corchea.
 */
const DRY = [0.25, 0.5, 0.75, 1, 1.25, 1.5];
const EIGHTHS = [0.5, 1, 1.5];
const RIGHT_LIFTS: Readonly<Record<string, readonly number[]>> = {
  a1: DRY,
  a9: [1, 1.25, 1.5],
  a10: [1, 1.25, 1.5],
  a11: [1, 1.25, 1.5],
  a12: DRY,
  a13: DRY,
  a14: DRY,
  a22: [0.75, 1, 1.25, 1.5],
  b1: [1, 1.5],
  b2: EIGHTHS,
  b3: EIGHTHS,
  b4: [0.5, 1, 1.25, 1.5],
  b5: [1, 1.25, 1.5],
  b6: [0.75, 1, 1.25, 1.5],
  b7: [1, 1.5],
  b8: EIGHTHS,
  b9: EIGHTHS,
  b12: DRY,
  b13: DRY,
  b15: DRY,
};
const LEFT_LIFTS: Readonly<Record<string, readonly number[]>> = {
  a12: DRY,
  a13: DRY,
  a14: DRY,
  a22: [0.75, 1, 1.25, 1.5],
  b6: [1, 1.5],
  b7: [1, 1.5],
  b8: [0.5, 1, 1.25, 1.5],
  b9: EIGHTHS,
  b10: [0.5, 1, 1.25, 1.5],
};

function lifts(table: Readonly<Record<string, readonly number[]>>, order: string): number[] {
  const names = order.trim().split(/\s+/);
  const pedal = names.flatMap((name, index) =>
    (table[name] ?? [BAR]).map((beat) => (PIANO + index) * BAR + beat),
  );
  // El último compás se queda sonando debajo de la caja de música.
  return [...pedal.filter((beat) => beat < CODA * BAR), (BARS + 2) * BAR];
}

const pedalRight = lifts(
  RIGHT_LIFTS,
  `${THEME} a8b ${SECOND_PART} a22 ${EPISODE_RIGHT} ${THEME} a8b ${SECOND_PART} end`,
);
const pedalLeft = lifts(
  LEFT_LIFTS,
  `${THEME_LEFT} ${SECOND_LEFT} a22 ${EPISODE_LEFT} ${THEME_LEFT} ${SECOND_LEFT} end`,
);

/**
 * La caja de música: las dos manos, una octava por encima. En la última vuelta del tema vuelve a
 * sonar, bajito, encima del piano: cuando él calla, ella sigue.
 */
const musicBox = [
  ...pickup(0.5, BOX),
  ...shape(play(RIGHT, `${THEME} a8`, BOX, 0.55, OCTAVE), breathe(BOX, 0.05)),
  ...play(LEFT, THEME_LEFT, BOX, 0.36, OCTAVE),
  ...pickup(0.36, LAST_TURN),
  ...play(RIGHT, 'a1 a2 a7', LAST_TURN, 0.42, OCTAVE),
  ...pickup(0.42, CODA),
  ...play(RIGHT, 'a1', CODA, 0.4, OCTAVE),
  { beat: (CODA + 1) * BAR, beats: 3, midi: pitch('A5'), velocity: 0.36 },
];

const BASS = {
  no: '.:6',
  am: 'A1:4 E2:2',
  a: 'A1:6',
  e: 'E1:4 B1:2',
  e1: 'E1:6',
  c: 'C2:4 G1:2',
  g: 'G1:4 D2:2',
  tof: 'A1:2 C2 E1',
  f: 'F1:4 C2:2',
  f2: 'F1:4 A1:2',
  b6: 'E1:4 D2:2',
  b7: 'G1:4 G1:2',
  c1: 'C2:6',
  b9: 'C2:2 F1 G1',
};

const upright = [
  ...play(BASS, 'no am e a no am e a', PIANO, 0.5),
  ...play(BASS, 'c g am e1 no no no am e a no am e tof', SECOND, 0.56),
  ...play(BASS, 'f f f f2 f b6 b7 c1 b9 c1 b9 e1 no no no', EPISODE, 0.58),
  ...play(BASS, 'no am e a no am e a c g am e1 no no no am e a no am e a', RETURN, 0.62),
];

const PIZZ = {
  no: '.:6',
  am: '.:2 [A3 C4] [C4 E4]?',
  e: '.:2 [G#3 B3] [B3 D4]?',
  c: '.:2 [G3 C4] [C4 E4]?',
  g: '.:2 [G3 B3] [B3 D4]?',
};

const pizzicato = [
  ...play(PIZZ, 'no am e am no am e am', PIANO, 0.4),
  ...play(PIZZ, 'c g am e no no no am e am no am e am', SECOND, 0.46),
  ...play(PIZZ, 'no am e am no am e am c g am e no no no am e am no am e no', RETURN, 0.5),
];

const CHORDS = {
  no: '.:6',
  am: '[A3 C4 E4]:6',
  e: '[G#3 B3 D4]:6',
  e1: '[G#3 B3 E4]:6',
  hold: '-:6',
  c: '[G3 C4 E4]:6',
  g: '[G3 B3 D4]:6',
  tof: '[A3 C4 E4]:2 [Bb3 C4 E4]:4',
  f: '[A3 C4 F4]:6',
  bb: '[Bb3 D4 F4]:6',
  c7: '[Bb3 C4 E4]:6',
  b6: '[A3 C4 E4]:4 [A3 D4 F4]:2',
  b7: '[G3 C4 E4]:4 [G3 B3 F4]:2',
  b9: '[G3 C4 E4]:2 [A3 C4 F4] [B3 D4 G4]',
};

const strings = [
  ...shape(
    play(CHORDS, 'c g am e1 hold no no am e am hold am e tof', SECOND, 0.4),
    climb(SECOND, 0.1),
  ),
  ...shape(
    play(CHORDS, 'f bb c7 f f b6 b7 c b9 c b9 e1 hold hold hold', EPISODE, 0.46),
    EPISODE_ARC,
  ),
  ...play(CHORDS, 'no am e am hold am e am', RETURN, 0.5),
  ...shape(
    play(CHORDS, 'c g am e1 hold no no am e am hold am e am hold am hold', RETURN + 8, 0.52),
    climb(RETURN + 8, 0.14),
  ),
];

/** La voz nueva: contesta al tema desde arriba, en los huecos que deja, y la última vez sube más. */
const DESCANT = `
  .:6 | .:2 C6:4 | B5:4 G#5:2 | A5:6 | .:6 | .:2 C6:4 | D6:4 B5:2 | C6:4 .:2 |
  .:3 C6:3 | .:3 B5:3 | .:3 A5:3 | G#5:6 | .:6 | .:6 | .:6 |
  .:2 E6:4 | D6:4 B5:2 | C6:6 | .:6 | .:2 E6:4 | D6:3 C6:2 B5:1 | A5:6 |`;

/** Un vals lento: `k`, el compás del bombo; `t`, el de la escobilla, y `s`, el que cierra la frase. */
const GROOVES: Readonly<Record<string, DrumBar>> = {
  k: { kick: 'x.....', brushSweep: 'o...-.', ride: '..-.-.' },
  t: { brushTap: 'x...-.', brushSweep: '..o...', ride: '-.-.-.' },
  s: { brushTap: 'x..-o-', brushSweep: '..o...', ride: '-.-...', kick: '....-.' },
};
const groove = drummer(GROOVES, BAR);

// Callan cuando vuelve el tema y entran otra vez con la segunda parte: así, la vuelta crece.
const drums = [
  ...groove('ktksktsktksk...', EPISODE, -0.03),
  ...groove('........ktks...ktsktsk', RETURN),
];

/** El arpa sube en escala hasta la primera nota del episodio. */
const GLISSANDO = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'];
const harp = [
  ...GLISSANDO.map((name, index) => ({
    beat: EPISODE * BAR - 0.72 + index * 0.055,
    beats: 0.6,
    midi: pitch(name),
    velocity: 0.3 + 0.012 * index,
  })),
  ...shape(play(LEFT, 'b1 b2 b3 b1 b1 b6 b7', EPISODE, 0.46), EPISODE_ARC),
  ...play({ c: '[C4 E4 G4 C5]:6' }, 'c', EPISODE + 7, 0.44),
  ...play({ c: '[C4 E4 G4 C5]:6' }, 'c', EPISODE + 9, 0.44),
  ...play({ a: '[A2 E3 A3 C4 E4 A4]:12' }, 'a', CODA + 1, 0.42),
];

/** La celesta dobla las carreras del episodio y los ecos del mi. */
const celesta = [
  ...shape(play(RIGHT, 'b8 b9 b8 b9', EPISODE + 7, 0.42, OCTAVE), EPISODE_ARC),
  ...play({ e: '.:3 E5:1 E6 .', f: '.:1 E6:1 E7 . . .' }, 'e f', SECOND + 3, 0.36),
  ...play({ e: '.:3 E5:1 E6 .', f: '.:1 E6:1 E7 . . .' }, 'e f', RETURN + 11, 0.42),
];

export const ELISE: Song = {
  id: 'elise',
  title: 'Para Elisa',
  composer: 'Ludwig van Beethoven',
  bpm: 67.5,
  beatsPerBar: BAR,
  key: 'La menor',
  bars: BARS,
  sections: [
    { name: 'caja de música', bar: BOX },
    { name: 'piano', bar: PIANO },
    { name: 'segunda parte', bar: SECOND },
    { name: 'episodio en fa', bar: EPISODE },
    { name: 'vuelve el tema', bar: RETURN },
    { name: 'coda', bar: CODA },
  ],
  lead: 0.65,
  ending: [CODA - 0.5, 6],
  rubato: [8, 0.028],
  tail: 4.5,
  room: {
    size: 1.1,
    seconds: 2.3,
    secondsHigh: 0.9,
    predelay: 0.02,
    lowCut: 190,
    early: 0.8,
    db: -5,
  },
  master: {
    lufs: -17,
    mixLufs: -21.878696384050894,
    compressor: { threshold: -20, ratio: 1.7, attack: 0.025, release: 0.22, knee: 8 },
  },
  tracks: [
    {
      name: 'caja de música',
      instrument: struckBars(MUSIC_BOX),
      notes: musicBox,
      style: { loose: 0.007, uneven: 0.04 },
      channel: { db: -4, room: -5 },
    },
    {
      name: 'piano, mano derecha',
      instrument: piano({ hammer: 780 }),
      notes: melody,
      style: {
        loose: 0.006,
        uneven: 0.03,
        spread: 0.01,
        late: -0.006,
        sing: 0.1,
        pedal: pedalRight,
      },
      channel: { db: 0, room: -9 },
    },
    {
      name: 'piano, mano izquierda',
      instrument: piano(),
      notes: accompaniment,
      style: {
        loose: 0.006,
        uneven: 0.03,
        spread: 0.008,
        meter: [0.06, 0, 0, 0, 0, 0],
        pedal: pedalLeft,
      },
      channel: { db: 1, room: -10 },
    },
    {
      name: 'contrabajo',
      instrument: plucked(UPRIGHT),
      notes: upright,
      style: { loose: 0.006, uneven: 0.04, late: 0.004, length: 0.95 },
      channel: { db: 3, room: -20 },
    },
    {
      name: 'pizzicato',
      instrument: plucked(PIZZICATO),
      notes: pizzicato,
      style: { loose: 0.007, uneven: 0.05 },
      channel: { db: 5, pan: 0.3, room: -5 },
    },
    {
      name: 'cuerda',
      instrument: ensemble(STRINGS),
      notes: strings,
      style: { loose: 0, uneven: 0.02, length: 1.06 },
      channel: {
        db: -9,
        room: -4,
        eq: [['highpass', 170]],
        // Al final se queda debajo de la caja de música y se apaga con el último acorde.
        fader: [
          [(CODA - 2) * BAR, 0],
          [CODA * BAR, -4],
          [(CODA + 1) * BAR, -4],
          [(BARS + 1) * BAR, -28],
        ],
      },
    },
    {
      name: 'colchón',
      instrument: ensemble(WARM_PAD),
      notes: tie(strings.filter((note) => note.beat >= EPISODE * BAR)),
      style: { loose: 0, uneven: 0.01, length: 1.05 },
      channel: {
        db: -13,
        room: -5,
        fader: [
          [(CODA + 1) * BAR, 0],
          [(BARS + 1) * BAR, -24],
        ],
      },
    },
    {
      name: 'flauta',
      instrument: wind(FLUTE),
      notes: shape(read(DESCANT, { unit: 0.25, bar: BAR, from: RETURN * BAR, velocity: 0.5 }), [
        [RETURN * BAR, -0.04],
        [(RETURN + 10) * BAR, 0.1],
        [(RETURN + 14) * BAR, 0],
        [(RETURN + 16) * BAR, 0.12],
        [(RETURN + 19.5) * BAR, 0.1],
        [(RETURN + 21.5) * BAR, -0.08],
      ]),
      style: { loose: 0.009, uneven: 0.02, late: 0.008, sing: 0.12 },
      channel: { db: -8, pan: -0.18, room: -4, echo: { db: -20, beats: 0.75, feedback: 0.3 } },
    },
    {
      name: 'arpa',
      instrument: plucked(HARP),
      notes: harp,
      style: { loose: 0.006, uneven: 0.04, spread: 0.03, pedal: pedalLeft },
      channel: { db: 0, pan: -0.28, room: -6 },
    },
    {
      name: 'celesta',
      instrument: struckBars(CELESTA),
      notes: celesta,
      style: { loose: 0.006, uneven: 0.04 },
      channel: { db: -2, pan: 0.25, room: -4 },
    },
    {
      name: 'batería',
      instrument: kit({
        kick: { pan: 0, db: 0 },
        brushTap: { pan: 0.1, db: -2 },
        brushSweep: { pan: 0.18, db: -5 },
        ride: { pan: -0.25, db: -8 },
      }),
      notes: drums,
      style: { loose: 0.006, uneven: 0.06, late: 0.008 },
      channel: { db: -5, room: -11, eq: [['highshelf', 7000, -3]] },
    },
  ],
};
