// Los tres clásicos, sobre el papel: que el arreglo respeta las notas de la obra, comprobadas contra
// el análisis armónico y las melodías de las ediciones de docs/FUENTES.md. Cómo suenan se comprueba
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

  it('el piano toca la obra entera: 35 compases y 549 notas, con la armonía de Bach', () => {
    expect(piano).toHaveLength(34 * 16 + 5);
    ANALYSIS.forEach((symbol, index) => {
      const bar = between(PRELUDE, piano, index + 1, index + 1);
      const { tones, bass } = harmony(symbol);
      expect(classes(bar), `compás ${index + 1}: ${symbol}`).toEqual(tones);
      expect(bar[0]!.midi % 12, `bajo del compás ${index + 1}`).toBe(bass);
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
  });
});

describe('Para Elisa', () => {
  const right = track(ELISE, 'piano, mano derecha');
  const left = track(ELISE, 'piano, mano izquierda');
  const melody = (first: number, last: number) =>
    between(ELISE, right, first, last).map(({ midi }) => midi);
  const THEME = `
    E5 D#5 E5 B4 D5 C5 | A4 C4 E4 A4 | B4 E4 G#4 B4 | C5 E4 E5 D#5 |
    E5 D#5 E5 B4 D5 C5 | A4 C4 E4 A4 | B4 E4 C5 B4`;
  const SECOND = `
    E5 G4 F5 E5 | D5 F4 E5 D5 | C5 E4 D5 C5 | B4 E4 E5 | E5 E6 D#5 | E5 D#5 E5 D#5`;

  it('el tema suena entero en la caja de música y en el piano, y vuelve', () => {
    const box = track(ELISE, 'caja de música').map((note) => ({ ...note, midi: note.midi - 12 }));
    const highest = between(ELISE, box, 1, 7).filter(({ midi }) => midi >= pitch('C4'));
    // La caja toca las dos manos: quito el la y el sol♯ del acompañamiento, que se cruzan.
    const tune = highest.filter(({ beat, midi }) => !isAccompaniment(beat, midi, box));
    expect(tune.map(({ midi }) => midi)).toEqual(pitches(THEME));
    expect(melody(9, 15)).toEqual(pitches(THEME));
    expect(melody(46, 52)).toEqual(pitches(THEME));
    // Y empieza en la anacrusa.
    expect(box.filter(({ beat }) => beat < 0).map(({ midi }) => midi)).toEqual(pitches('E5 D#5'));
  });

  it('la segunda parte lleva otra vez al tema, las dos veces', () => {
    for (const bar of [17, 54]) {
      expect(melody(bar, bar + 5)).toEqual(pitches(SECOND));
      expect(melody(bar + 6, bar + 12)).toEqual(pitches(THEME));
    }
  });

  it('el episodio en fa es el de Beethoven, con sus dos notas de adorno', () => {
    const ornaments = right.filter(({ beat }) => beat < 45 && beat > 44.8);
    expect(ornaments.map(({ midi }) => midi)).toEqual(pitches('F4 A4'));
    expect(melody(31, 37)).toEqual(
      pitches(`C5 F5 E5 | E5 D5 Bb5 A5 | A5 G5 F5 E5 D5 C5 | Bb4 A4 A4 G4 A4 Bb4 |
        C5 D5 D#5 | E5 E5 F5 A4 | C5 D5 B4`),
    );
    expect(melody(38, 39)).toEqual(
      pitches('C5 G5 G4 G5 A4 G5 B4 G5 C5 G5 D5 G5 | E5 G5 C6 B5 A5 G5 F5 E5 D5 G5 F5 D5'),
    );
  });

  it('la mano izquierda lleva la armonía: la menor y mi, y do y sol en la segunda parte', () => {
    const roots = (first: number, last: number) =>
      Array.from({ length: last - first + 1 }, (_, index) => {
        const [bass] = between(ELISE, left, first + index, first + index);
        return bass ? bass.midi : null;
      });
    const [A, E, C, G] = pitches('A2 E2 C3 G2');
    expect(roots(9, 16)).toEqual([null, A, E, A, null, A, E, A]);
    expect(roots(17, 20)).toEqual([C, G, A, E]);
  });

  /** Una nota del acompañamiento: la tercera de su compás en la mano izquierda, a medio compás. */
  function isAccompaniment(beat: number, midi: number, notes: readonly ScoreNote[]): boolean {
    const bar = Math.floor(beat / ELISE.beatsPerBar);
    const low = notes.find((note) => note.beat === bar * ELISE.beatsPerBar && note.midi < 57);
    return low !== undefined && beat === low.beat + 0.5 && midi > low.midi && midi < pitch('A4');
  }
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
    const played = [
      ...between(GYMNOPEDIE, piano, 5, 12),
      ...between(GYMNOPEDIE, ocarina, 13, 31),
      ...between(GYMNOPEDIE, piano, 32, 39),
    ];
    expect(played.map(({ beat, midi }) => [beat, midi])).toEqual(written);
    // En la parte central, el piano y la ocarina van a la vez.
    const middle = (notes: readonly ScoreNote[]) =>
      between(GYMNOPEDIE, notes, 22, 31).map(({ beat, midi }) => [beat, midi]);
    expect(middle(piano)).toEqual(middle(ocarina));
  });

  it('el bajo se mece entre sol y re, y el acorde cae siempre en el segundo tiempo', () => {
    const hand = track(GYMNOPEDIE, 'piano, mano izquierda');
    const basses = Array.from({ length: 39 }, (_, bar) => {
      const [first, second] = between(GYMNOPEDIE, hand, bar + 1, bar + 1);
      expect(first!.beat).toBe(3 * bar);
      if (bar < 36) expect(second!.beat, `compás ${bar + 1}`).toBe(3 * bar + 1);
      return first!.midi;
    });
    expect(basses).toEqual(
      pitches(`${'G2 D2 '.repeat(8)} F#2 B1 E2 E2 D2 A1 D2 D2 D2 D2 D2 D2 D2 D2 D2
        E2 E2 E2 E2 E2 E2 A2 D2`),
    );
  });
});
