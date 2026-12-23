// Las páginas de 16 bits de una canción: el reparto, el redondeo y el recorte.
import { describe, expect, it } from 'vitest';
import { SONG_PAGE_FRAMES } from './constants';
import {
  createSongPage,
  SongPacker,
  songPageCount,
  songPageFrames,
  writeSongPage,
} from './song-pages';

const ramp = (frames: number, sign = 1) =>
  Float32Array.from({ length: frames }, (_, i) => (sign * (i % 1000)) / 1000);

describe('las páginas de una canción', () => {
  it('van llenas menos la última', () => {
    const frames = 2 * SONG_PAGE_FRAMES + 10;
    expect(songPageCount(frames)).toBe(3);
    expect([0, 1, 2].map((page) => songPageFrames(frames, page))).toEqual([
      SONG_PAGE_FRAMES,
      SONG_PAGE_FRAMES,
      10,
    ]);
    expect(songPageCount(SONG_PAGE_FRAMES)).toBe(1);
    expect(createSongPage(frames, 2)).toHaveLength(20);
  });

  it('se redondea a 16 bits, con su escala, y lo que se pasa se recorta', () => {
    const page = new Int16Array(10);
    const left = Float32Array.of(9, 0, 1, -1, 0.5);
    const right = Float32Array.of(9, 1.7, -1.7, NaN, -0.5);
    writeSongPage(page, 1, left, right, 1, 4);
    expect([...page]).toEqual([0, 0, 0, 32_767, 32_767, -32_767, -32_767, 0, 16_384, -16_383]);
    writeSongPage(page, 0, left, right, 1, 1, 0.5);
    expect([...page.slice(0, 2)]).toEqual([0, Math.round(0.85 * 32_767)]);
  });

  it('en trozos de cualquier tamaño salen las mismas, y cada una en cuanto se llena', () => {
    const frames = 2 * SONG_PAGE_FRAMES + 777;
    const [left, right] = [ramp(frames), ramp(frames, -1)];
    const whole = [...new SongPacker(frames).pack(left, right)];
    expect(whole.map((page) => page.length / 2)).toEqual([SONG_PAGE_FRAMES, SONG_PAGE_FRAMES, 777]);
    expect(whole[2]![2 * 3]).toBe(Math.round(32_767 * left[2 * SONG_PAGE_FRAMES + 3]!));
    const packer = new SongPacker(frames);
    const pages: Int16Array[] = [];
    const when: number[] = [];
    for (let at = 0; at < frames; at += 4096) {
      for (const page of packer.pack(left.subarray(at, at + 4096), right.subarray(at, at + 4096))) {
        pages.push(page);
        when.push(at);
      }
    }
    expect(pages).toEqual(whole);
    expect(when).toEqual([15 * 4096, 31 * 4096, 32 * 4096]);
    // Lo que llegue de más, se ignora.
    expect([...packer.pack(left, right)]).toEqual([]);
  });
});
