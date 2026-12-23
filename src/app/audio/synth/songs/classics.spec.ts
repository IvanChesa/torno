// Los tres clásicos, sobre el papel: que el arreglo respeta la obra nota a nota, comprobado contra una
// segunda transcripción escrita de otra manera (por voces, por casillas y de aguda a grave) para que
// una errata no pueda repetirse en las dos. Las ediciones, en docs/FUENTES.md. Cómo suenan se comprueba
// en classics.render.spec.ts.
import { describe, expect, it } from 'vitest';
import { ELISE } from './elise';
import { GYMNOPEDIE } from './gymnopedie';
import { PRELUDE } from './prelude';
import type { Song } from './render';
import { pitch, type ScoreNote } from './score';

const track = (song: Song, name: string): readonly ScoreNote[] =>
  song.tracks.find((candidate) => candidate.name === name)!.notes;
/** Las notas de un tramo de compases (el primero es el 1), de principio a fin y de grave a aguda. */
const between = (song: Song, notes: readonly ScoreNote[], first: number, last: number) =>
  notes
    .filter(({ beat }) => {
      const bar = Math.floor(beat / song.beatsPerBar + 1e-9) + 1;
      return bar >= first && bar <= last;
    })
    .sort((a, b) => a.beat - b.beat || a.midi - b.midi);
const pitches = (text: string) =>
  text
    .split(/[\s|]+/)
    .filter(Boolean)
    .map(pitch);
const classes = (notes: readonly ScoreNote[]) =>
  [...new Set(notes.map(({ midi }) => midi % 12))].sort((a, b) => a - b);

type Placed = readonly [beat: number, midi: number];
/** Lo que se toca y cuándo, por orden y de grave a aguda. */
const placed = (notes: readonly ScoreNote[]): Placed[] =>
  notes.map(({ beat, midi }): Placed => [beat, midi]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
/**
 * Lee compases escritos por casillas iguales: un nombre, la nota que entra; `/`, varias a la vez, de
 * aguda a grave; `.`, ninguna.
 */
const grid = (text: string, firstBar: number, beatsPerBar: number): Placed[] =>
  text
    .split('|')
    .flatMap((bar, index) => {
      const cells = bar.trim().split(/\s+/);
      return cells.flatMap((cell, place) =>
        cell === '.'
          ? []
          : cell.split('/').map((name): Placed => {
              const beat = (firstBar - 1 + index + place / cells.length) * beatsPerBar;
              return [beat, pitch(name)];
            }),
      );
    })
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

/**
 * Las notas del arreglo que no son de la obra: ni las toca el piano en ese compás ni son de la escala
 * (y una nota de la escala que la obra altera en ese compás tampoco vale).
 */
function strangers(song: Song, scaleText: string, original: readonly string[]): string[] {
  const scale = new Set(scaleText.split(' ').map((name) => pitch(`${name}4`) % 12));
  const work = original.flatMap((name) => track(song, name));
  return song.tracks
    .filter(({ name }) => !original.includes(name) && !/batería|platillo|escobillas/.test(name))
    .flatMap(({ name, notes }) =>
      notes.flatMap((note) => {
        const bar = Math.floor(note.beat / song.beatsPerBar + 1e-9) + 1;
        const played = new Set(classes(between(song, work, bar, bar)));
        const pitchClass = note.midi % 12;
        const altered = [1, 11].some((step) => {
          const neighbour = (pitchClass + step) % 12;
          return played.has(neighbour) && !scale.has(neighbour);
        });
        const fine = played.has(pitchClass) || (scale.has(pitchClass) && !altered);
        return fine ? [] : [`${name}, compás ${bar}: ${note.midi}`];
      }),
    );
}

describe('el Preludio en do mayor', () => {
  /** El análisis armónico de la obra: el acorde de cada compás y, tras la barra, su bajo. */
  const ANALYSIS = `
    C/C  Dm7/C  G7/B  C/C  Am/C  D7/C  G/B  Cmaj7/B  Am7/A  D7/D  G/G  C#dim7/G  Dm/F  Bdim7/F
    C/E  Fmaj7/E  Dm7/D  G7/G  C/C  C7/C  Fmaj7/F  F#dim7/F#  Dm7b5b6/Ab  G7/G  C/G  G7sus4/G
    G7/G  F#dim7+/G  C/G  G7sus4/G  G7/G  C7/C`
    .trim()
    .split(/\s+/);
  const QUALITIES: Readonly<Record<string, readonly number[]>> = {
    '': [0, 4, 7],
    m: [0, 3, 7],
    '7': [0, 4, 7, 10],
    m7: [0, 3, 7, 10],
    maj7: [0, 4, 7, 11],
    dim7: [0, 3, 6, 9],
    '7sus4': [0, 5, 7, 10],
    // Los dos acordes que se discuten desde hace siglos: si, re, fa y la♭ con el do de paso, y la
    // séptima disminuida de fa♯ sobre el pedal de sol.
    m7b5b6: [0, 3, 6, 9, 10],
    'dim7+': [0, 1, 3, 6, 9],
  };
  const NOTES: Readonly<Record<string, number>> = {
    C: 0,
    'C#': 1,
    D: 2,
    E: 4,
    F: 5,
    'F#': 6,
    G: 7,
    Ab: 8,
    A: 9,
    B: 11,
  };
  const harmony = (symbol: string) => {
    const [, root, quality, bass] = /^([A-G]#?)([^/]*)\/(.+)$/.exec(symbol)!;
    const tones = QUALITIES[quality!]!.map((tone) => (NOTES[root!]! + tone) % 12);
    return { tones: tones.sort((a, b) => a - b), bass: NOTES[bass!]! };
  };
  const piano = track(PRELUDE, 'piano');

  /** Las cinco voces de los compases 1 a 32, cada una de corrido, de la más grave a la más aguda. */
  const VOICES = [
    `C4 C4 B3 C4  C4 C4 B3 B3  A3 D3 G3 G3  F3 F3 E3 E3
     D3 G2 C3 C3  F2 F#2 Ab2 G2  G2 G2 G2 G2  G2 G2 G2 C2`,
    `E4 D4 D4 E4  E4 D4 D4 C4  C4 A3 B3 Bb3  A3 Ab3 G3 F3
     F3 D3 E3 G3  F3 C3 F3 F3  E3 D3 D3 Eb3  E3 D3 D3 C3`,
    `G4 A4 G4 G4  A4 F#4 G4 E4  E4 D4 D4 E4  D4 D4 C4 A3
     A3 G3 G3 Bb3  A3 A3 B3 G3  G3 G3 G3 A3  G3 G3 G3 G3`,
    `C5 D5 D5 C5  E5 A4 D5 G4  G4 F#4 G4 G4  A4 F4 G4 C4
     C4 B3 C4 C4  C4 C4 C4 B3  C4 C4 B3 C4  C4 C4 B3 Bb3`,
    `E5 F5 F5 E5  A5 D5 G5 C5  C5 C5 B4 C#5  D5 B4 C5 F4
     F4 F4 E4 E4  E4 Eb4 D4 D4  E4 F4 F4 F#4  G4 F4 F4 E4`,
  ].map(pitches);

  it('el piano toca la obra entera: 35 compases y 549 notas, voz por voz y con su armonía', () => {
    expect(piano).toHaveLength(34 * 16 + 5);
    ANALYSIS.forEach((symbol, index) => {
      const bar = between(PRELUDE, piano, index + 1, index + 1);
      const { tones, bass } = harmony(symbol);
      expect(classes(bar), `compás ${index + 1}: ${symbol}`).toEqual(tones);
      expect(bar[0]!.midi % 12, `bajo del compás ${index + 1}`).toBe(bass);
      expect(
        bar.slice(0, 5).map(({ midi }) => midi),
        `compás ${index + 1}`,
      ).toEqual(VOICES.map((voice) => voice[index]));
    });
  });

  it('cada compás es el mismo dibujo dos veces: bajo, tenor y tres notas arriba, repetidas', () => {
    for (let bar = 1; bar <= 32; bar++) {
      const midis = between(PRELUDE, piano, bar, bar).map(({ midi }) => midi);
      expect(midis.slice(8)).toEqual(midis.slice(0, 8));
      expect(midis.slice(5, 8)).toEqual(midis.slice(2, 5));
      // Siempre de grave a aguda.
      expect(midis.slice(0, 5)).toEqual([...midis.slice(0, 5)].sort((a, b) => a - b));
    }
    const start = between(PRELUDE, piano, 1, 1).map(({ midi }) => midi);
    expect(start.slice(0, 8)).toEqual(pitches('C4 E4 G4 C5 E5 G4 C5 E5'));
  });

  it('los tres últimos compases rompen el dibujo y descansan en do', () => {
    const text = (bar: number) => between(PRELUDE, piano, bar, bar).map(({ midi }) => midi);
    expect(text(33)).toEqual(pitches('C2 C3 F3 A3 C4 F4 C4 A3 C4 A3 F3 A3 F3 D3 F3 D3'));
    expect(text(34)).toEqual(pitches('C2 B2 G4 B4 D5 F5 D5 B4 D5 B4 G4 B4 D4 F4 E4 D4'));
    expect(text(35)).toEqual(pitches('C2 C3 E4 G4 C5'));
  });

  it('la orquesta no añade ninguna nota ajena a la armonía de cada compás', () => {
    for (const name of ['graves', 'colchón', 'cuerda', 'coro', 'arpa']) {
      const notes = track(PRELUDE, name);
      ANALYSIS.forEach((symbol, index) => {
        const { tones } = harmony(symbol);
        for (const { midi } of between(PRELUDE, notes, index + 1, index + 1)) {
          expect(tones, `${name}, compás ${index + 1}`).toContain(midi % 12);
        }
      });
    }
    // La contramelodía tiene notas de paso, pero siempre de la escala de ese compás.
    expect(strangers(PRELUDE, 'C D E F G A B', ['piano'])).toEqual([]);
  });
});

describe('Para Elisa', () => {
  // Las dos manos por casillas: seis semicorcheas por compás o, donde hace falta, doce fusas.
  const THEME = `
    E5 D#5 E5 B4 D5 C5 | A4 . . C4 E4 A4 | B4 . . E4 G#4 B4 | C5 . . E4 E5 D#5 |
    E5 D#5 E5 B4 D5 C5 | A4 . . C4 E4 A4 | B4 . . E4 C5 B4`;
  const THEME_LEFT = `
    . | A2 E3 A3 . . . | E2 E3 G#3 . . . | A2 E3 A3 . . . |
    . | A2 E3 A3 . . . | E2 E3 G#3 . . .`;
  const LINK = 'A4 . . B4 C5 D5';
  const REST = 'A2 E3 A3 . . .';
  const SECOND = `
    E5 . . G4 F5 E5 | D5 . . F4 E5 D5 | C5 . . E4 D5 C5 | B4 . . E4 E5 . |
    . E5 E6 . . D#5 | E5 . . D#5 E5 D#5`;
  const SECOND_LEFT = `
    C3 G3 C4 . . . | G2 G3 B3 . . . | A2 E3 A3 . . . | E2 E3 E4 . . E4 |
    E5 . . D#5 E5 . | . D#5 E5 . . .`;
  const RUN = 'C5 G5 G4 G5 A4 G5 B4 G5 C5 G5 D5 G5 | E5 G5 C6 B5 A5 G5 F5 E5 D5 G5 F5 D5';
  const EPISODE = `
    A4 . . C5/E4 C5/F4 C5/G4/E4 |
    C5 . . . . . . . F5 . . E5 | E5 . . . D5 . . . Bb5 . . A5 | A5 G5 F5 E5 D5 C5 |
    Bb4 . . . A4 . . . A4 G4 A4 Bb4 | C5 . . . D5 D#5 | E5 . . E5 F5 A4 |
    C5 . . . . . . . D5 . . B4 | ${RUN} | ${RUN} |
    E5 F5 E5 D#5 E5 B4 E5 D#5 E5 B4 E5 D#5 | E5 . . B4 E5 D#5 | E5 . . B4 E5 D#5 |
    E5 D#5 E5 D#5 E5 D#5`;
  const EPISODE_LEFT = `
    A2 E3 A3 C4/Bb3 C4/A3 C4/Bb3/G3 |
    F3 A3 C4 A3 C4 A3 | F3 Bb3 D4 Bb3 D4 Bb3 | F3 E4 Bb3/G3/F3 E4 Bb3/G3/F3 E4 |
    F3 A3 C4 A3 C4 A3 | F3 A3 C4 A3 C4 A3 | E3 A3 C4 A3 D4/D3 F3 |
    G3 E4 G3 E4 G3 F4 | E4/C4 . . G4/F4 G4/E4 G4/F4/D4 | G4/E4/C4 . A3/F3 . B3/G3 . |
    C4 . . G4/F4 G4/E4 G4/F4/D4 | G4/E4/C4 . A3/F3 . B3/G3 . |
    B3/G#3 . . . . . | . | . | .`;
  const RIGHT = [THEME, LINK, SECOND, THEME, EPISODE, THEME, LINK, SECOND, THEME, 'A4'];
  const LEFT = [
    ...[THEME_LEFT, REST, SECOND_LEFT, THEME_LEFT, EPISODE_LEFT],
    ...[THEME_LEFT, REST, SECOND_LEFT, THEME_LEFT, 'A2/A1'],
  ];

  it('el piano toca las dos manos de Beethoven, nota a nota, del compás 9 al 67', () => {
    const hands = { derecha: RIGHT, izquierda: LEFT };
    for (const [name, text] of Object.entries(hands)) {
      const written = grid(text.join(' | '), 9, ELISE.beatsPerBar);
      // Las dos notas de adorno, aparte.
      const notes = track(ELISE, `piano, mano ${name}`).filter(({ beats }) => beats > 0.12);
      const played = placed(notes).filter(([beat]) => beat < 45 - 0.2 || beat >= 45);
      for (let bar = 9; bar <= 67; bar++) {
        const inBar = ([beat]: Placed) => Math.floor(beat / ELISE.beatsPerBar + 1e-9) + 1 === bar;
        const [is, should] = [played, written].map((all) => all.filter(inBar));
        expect(
          is!.map(([, midi]) => midi),
          `mano ${name}, compás ${bar}`,
        ).toEqual(should!.map(([, midi]) => midi));
        is!.forEach(([beat], index) => expect(beat).toBeCloseTo(should![index]![0]));
      }
      expect(played).toHaveLength(written.length);
    }
    const ornaments = track(ELISE, 'piano, mano derecha').filter(
      ({ beat }) => beat < 45 && beat > 44.8,
    );
    expect(ornaments.map(({ midi }) => midi)).toEqual(pitches('F4 A4'));
  });

  it('la caja de música toca lo mismo una octava más arriba, y al final lo vuelve a empezar', () => {
    const box = track(ELISE, 'caja de música').map((note) => ({ ...note, midi: note.midi - 12 }));
    const written = [
      ...grid(`${THEME} | A4 . . . E5 D#5`, 1, ELISE.beatsPerBar),
      ...grid(`${THEME_LEFT} | ${REST}`, 1, ELISE.beatsPerBar),
    ].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    expect(placed(between(ELISE, box, 1, 8))).toEqual(written);
    // Y empieza en la anacrusa.
    expect(placed(box.filter(({ beat }) => beat < 0))).toEqual(
      pitches('E5 D#5').map((midi, index) => [-0.5 + 0.25 * index, midi]),
    );
    // En la última vuelta va con la mano derecha, nota a nota, y cuando el piano calla sigue sola.
    const right = track(ELISE, 'piano, mano derecha');
    expect(placed(between(ELISE, box, 64, 66))).toEqual(placed(between(ELISE, right, 64, 66)));
    expect(between(ELISE, box, 67, 70).map(({ midi }) => midi)).toEqual(
      pitches('E5 D#5 E5 D#5 E5 B4 D5 C5 A4'),
    );
  });

  it('lo que añade el arreglo es de la escala de cada compás', () => {
    const work = ['piano, mano derecha', 'piano, mano izquierda', 'caja de música'];
    expect(strangers(ELISE, 'A B C D E F G G#', work)).toEqual([]);
  });
});

describe('la Gymnopédie n.º 1', () => {
  it('la melodía es la de Satie, la toque quien la toque', () => {
    /** Una nota por tiempo: `-` sigue sonando la anterior y `.` es silencio. */
    const MELODY = `
      . F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4 - - | F#4 - - | - - - | - - - | - - - |
      . F#5 A5 | G5 F#5 C#5 | B4 C#5 D5 | A4 - - | C#5 - - | F#5 - - | E4 - - | - - - | - - - |
      A4 B4 C5 | E5 D5 B4 | D5 C5 B4 | D5 - - | - - D5 | E5 F5 G5 | A5 C5 D5 | E5 D5 B4 | D5 - - |
      - - D5 | G5 - - | F5 - - | B4 C5 F5 | E5 D5 C5 | E5 D5 C5 | F4 - - | C5 - - | D5 - -`;
    const written = MELODY.split(/[\s|]+/)
      .filter(Boolean)
      .flatMap((token, index) => (/[-.]/.test(token) ? [] : [[4 * 3 + index, pitch(token)]]));
    const piano = track(GYMNOPEDIE, 'piano, melodía');
    const ocarina = track(GYMNOPEDIE, 'ocarina');
    // Se la reparten: el piano, la ocarina, otra vez el piano, la ocarina en lo más alto y el piano.
    const turns = [
      { notes: piano, from: 0, until: 12 * 3 },
      { notes: ocarina, from: 12 * 3, until: 21 * 3 },
      { notes: piano, from: 21 * 3, until: 25 * 3 + 2 },
      { notes: ocarina, from: 25 * 3 + 2, until: 31 * 3 },
      { notes: piano, from: 31 * 3, until: 39 * 3 },
    ];
    const played = turns.flatMap(({ notes, from, until }) =>
      notes.filter(({ beat }) => beat >= from && beat < until),
    );
    expect(played.map(({ beat, midi }) => [beat, midi])).toEqual(written);
    // Y nadie más la toca, salvo el piano una octava por encima de la ocarina.
    expect(piano.length + ocarina.length).toBe(written.length);
    expect(placed(track(GYMNOPEDIE, 'piano, octava'))).toEqual(
      placed(ocarina.filter(({ beat }) => beat >= 25 * 3)).map(([beat, midi]) => [beat, midi + 12]),
    );
  });

  it('la mano izquierda es la de Satie: el bajo en el primer tiempo y el acorde en el segundo', () => {
    const HAND = `
      ${'G2 F#4/D4/B3 . | D2 F#4/C#4/A3 . | '.repeat(8)}
      F#2 F#4/C#4/A3 . | B1 F#4/D4/B3 . | E2 B3/G3 . | E2 G4/D4/B3 . |
      D2 D4/A3/F3 . | A1 E4/C4/A3 . | D2 E4/B3/G3 . | D2 E4/B3/G3/D3 . |
      D2 D4/A3/E3/C3 . | D2 D4/A3/F#3/C3 . | D2 F4/C4/A3 . | D2 E4/C4/A3 . |
      D2 E4/B3/G3/D3 . | D2 D4/A3/E3/C3 . | D2 D4/A3/F#3/C3 . |
      E2 G4/E4/B3 . | E2 A4/F4/D4/A3 . | E2 F4/C4/A3 . | E2 A4/E4/C4 . |
      E2 A4/F4/C4/A3 . | E2 D4/A3/B2 G4/D4/B3/E3 | A4/E4/C4/G3/A2 . . | A4/F4/D4/D3/A2/D2 . .`;
    expect(placed(track(GYMNOPEDIE, 'piano, mano izquierda'))).toEqual(grid(HAND, 1, 3));
  });

  it('lo que añade el arreglo es de la escala de cada compás', () => {
    const work = ['piano, melodía', 'piano, mano izquierda', 'ocarina', 'piano, octava'];
    expect(strangers(GYMNOPEDIE, 'D E F# G A B C#', work)).toEqual([]);
  });
});
