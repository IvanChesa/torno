// CANDIL, RONDA y RIBERA, sobre el papel: que están en su tono, que su tema va sobre la progresión
// de la colección (y por eso ahí encajan también sus bucles de bajo y de acordes) y que no son un
// bucle largo. Cómo suenan se comprueba en originals.render.spec.ts.
import { describe, expect, it } from 'vitest';
import { chordAt, D_MINOR_PITCH_CLASSES, LIBRARY_BPM } from '../music';
import { CANDIL } from './candil';
import type { Song } from './render';
import { RIBERA } from './ribera';
import { RONDA } from './ronda';
import type { ScoreNote } from './score';

const ORIGINALS = [CANDIL, RONDA, RIBERA];
/** Pistas que no tocan notas: golpes, barridos y ambientes. */
const UNPITCHED = ['batería', 'percusión', 'subidas', 'caídas', 'grillos', 'llama', 'río'];

const pitched = (song: Song) => song.tracks.filter(({ name }) => !UNPITCHED.includes(name));
const track = (song: Song, name: string): readonly ScoreNote[] =>
  song.tracks.find((candidate) => candidate.name === name)!.notes;
/** Semitonos que sube la colección al ponerla al tempo de la canción. */
const shift = (song: Song) => Math.round(12 * Math.log2(song.bpm / LIBRARY_BPM));

describe.each(ORIGINALS)('$title', (song) => {
  it('está en su tono', () => {
    const scale = D_MINOR_PITCH_CLASSES.map((pitchClass) => (pitchClass + shift(song) + 12) % 12);
    let inside = 0;
    let all = 0;
    for (const { beats, midi } of pitched(song).flatMap(({ notes }) => notes)) {
      all += beats;
      if (scale.includes(midi % 12)) inside += beats;
    }
    // CANDIL se permite unos acordes de paso en la parte central.
    expect(inside / all).toBeGreaterThan(song === CANDIL ? 0.99 : 0.9999);
  });

  it('no es un bucle largo: ningún tramo de ocho compases vuelve igual', () => {
    const size = 8 * song.beatsPerBar;
    const blocks = Array.from({ length: Math.floor(song.bars / 8) }, (_, block) => {
      const notes = song.tracks.flatMap(({ name, notes }) =>
        notes
          .filter(({ beat }) => beat >= block * size && beat < (block + 1) * size)
          .map(({ beat, midi }) => `${name} ${(beat - block * size).toFixed(3)} ${midi}`),
      );
      return new Set(notes);
    });
    blocks.forEach((a, i) =>
      blocks.slice(i + 1).forEach((b, j) => {
        const shared = [...a].filter((note) => b.has(note)).length;
        const similarity = shared / (a.size + b.size - shared);
        expect(similarity, `tramos ${i + 1} y ${i + j + 2}`).toBeLessThan(0.65);
      }),
    );
  });
});

describe('la progresión de la colección', () => {
  it.each([
    { song: CANDIL, name: 'contrabajo', bar: 4, bars: 8 },
    { song: CANDIL, name: 'contrabajo', bar: 28, bars: 8 },
    { song: RONDA, name: 'fondo', bar: 16, bars: 8 },
    { song: RONDA, name: 'fondo', bar: 32, bars: 12 },
    { song: RIBERA, name: 'contrabajo', bar: 8, bars: 4 },
    { song: RIBERA, name: 'contrabajo', bar: 20, bars: 8 },
    { song: RIBERA, name: 'contrabajo', bar: 28, bars: 7 },
  ])('$song.title, compás $bar: el bajo pisa sus fundamentales', ({ song, name, bar, bars }) => {
    const bass = track(song, name);
    for (let beat = 0; beat < bars * 4; beat += 2) {
      const note = bass.find((candidate) => candidate.beat === bar * 4 + beat);
      const root = chordAt(beat % 8).root + shift(song);
      expect(note!.midi % 12, `pulso ${beat}`).toBe((root + 12) % 12);
    }
  });
});
