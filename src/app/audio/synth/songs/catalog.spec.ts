// El catálogo (PLAN fase 12): seis canciones con principio, desarrollo y final, y con el tempo y el
// tono emparejados para que los bucles de la colección suenen afinados encima.
import { describe, expect, it } from 'vitest';
import { LIBRARY_BPM } from '../music';
import { findSong, SONG_IDS, SONGS } from './catalog';
import { songSeconds, type Song } from './render';

/** Tónica menor de cada tono (la de su relativo, si es mayor), en semitonos desde Do. */
const MINOR_TONIC: Readonly<Record<string, number>> = {
  'Re menor': 2,
  'Mi menor': 4,
  'Sol menor': 7,
  'La menor': 9,
  'Do mayor': 9,
  'Re mayor': 11,
};
const D = 2;

const notesOf = (song: Song) => song.tracks.flatMap((track) => track.notes);

describe('el catálogo', () => {
  it('tiene tres originales y tres clásicos, y se buscan por su nombre', () => {
    expect(SONG_IDS).toEqual(['candil', 'ronda', 'ribera', 'prelude', 'elise', 'gymnopedie']);
    expect(SONGS.map((song) => song.composer)).toEqual([
      undefined,
      undefined,
      undefined,
      'Johann Sebastian Bach',
      'Ludwig van Beethoven',
      'Erik Satie',
    ]);
    for (const song of SONGS) expect(findSong(song.id)).toBe(song);
    expect(() => findSong('nada')).toThrow('No existe la canción «nada»');
  });

  it('duran entre uno y dos minutos; el Preludio, entero, doce segundos más', () => {
    const seconds = Object.fromEntries(SONGS.map((song) => [song.id, songSeconds(song)]));
    const { prelude, ...others } = seconds;
    expect(prelude).toBeCloseTo(131.8, 1);
    for (const [id, length] of Object.entries(others)) {
      expect(length, id).toBeGreaterThan(60);
      expect(length, id).toBeLessThan(120);
    }
  });
});

describe.each(SONGS)('$title', (song) => {
  it('a su tempo, los bucles de la colección quedan en su tono', () => {
    // Un bucle cambia de tono con el tempo, como un disco: de 90 BPM a este, tantos cents.
    const cents = 1200 * Math.log2(song.bpm / LIBRARY_BPM);
    const semitones = Math.round(cents / 100);
    expect((D + semitones + 12) % 12).toBe(MINOR_TONIC[song.key]);
    expect(Math.abs(cents - 100 * semitones)).toBeLessThan(2.5);
  });

  it('tiene principio, desarrollo y final, y no suenan las mismas pistas en todas las partes', () => {
    const { sections, bars, beatsPerBar, tracks } = song;
    expect(sections.length).toBeGreaterThanOrEqual(4);
    expect(sections[0]!.bar).toBe(0);
    const starts = [...sections.map(({ bar }) => bar), bars];
    for (let i = 1; i < starts.length; i++) expect(starts[i]).toBeGreaterThan(starts[i - 1]!);
    const playing = sections.map((_, index) => {
      const [from, until] = [starts[index]! * beatsPerBar, starts[index + 1]! * beatsPerBar];
      return tracks
        .filter(({ notes }) => notes.some(({ beat }) => beat >= from && beat < until))
        .map(({ name }) => name);
    });
    // Cada parte cambia de instrumentos respecto a la anterior, y la más llena tiene al menos la
    // mitad más que la más desnuda.
    for (let i = 1; i < playing.length; i++) expect(playing[i]).not.toEqual(playing[i - 1]);
    const counts = playing.map((names) => names.length);
    expect(Math.max(...counts)).toBeGreaterThanOrEqual(1.5 * Math.min(...counts));
  });

  it('no tiene notas repetidas, imposibles ni fuera de la canción', () => {
    const names = song.tracks.map((track) => track.name);
    expect(new Set(names).size).toBe(names.length);
    const end = song.bars * song.beatsPerBar;
    for (const { name, notes } of song.tracks) {
      expect(notes.length, name).toBeGreaterThan(0);
      const keys = notes.map(({ beat, midi }) => `${beat.toFixed(4)} ${midi}`);
      expect(new Set(keys).size, name).toBe(keys.length);
      for (const { beat, beats, velocity } of notes) {
        // La anacrusa cabe en el silencio inicial.
        expect(beat * (60 / song.bpm), name).toBeGreaterThanOrEqual(-song.lead);
        expect(beat, name).toBeLessThan(end);
        expect(beats, name).toBeGreaterThan(0);
        expect(velocity, name).toBeGreaterThan(0.2);
        expect(velocity, name).toBeLessThan(0.95);
      }
    }
  });

  it('acaba: lo último que se toca es más flojo que la parte más fuerte', () => {
    const average = (from: number, until: number) => {
      const some = notesOf(song).filter(({ beat }) => beat >= from && beat < until);
      return some.reduce((sum, note) => sum + note.velocity, 0) / some.length;
    };
    const starts = [...song.sections.map(({ bar }) => bar), song.bars];
    const strength = song.sections.map((_, index) =>
      average(starts[index]! * song.beatsPerBar, starts[index + 1]! * song.beatsPerBar),
    );
    expect(strength.at(-1)).toBeLessThan(Math.max(...strength));
  });
});
