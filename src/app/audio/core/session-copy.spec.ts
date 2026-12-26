// Copia de la sesión por tramos (revisión de la fase 2, #6): se reserva entre dos bloques a partir
// de la instantánea del núcleo, se copia un tramo tras cada bloque y da exactamente lo mismo que la
// copia de golpe en el momento de pedirla, aunque la sesión cambie mientras tanto (el contenido
// confirmado no cambia nunca).
import { describe, expect, it } from 'vitest';
import { SONG_PAGE_FRAMES, SONG_TRACK } from './constants';
import { COPY_FIRST_SAMPLES, COPY_SAMPLES_PER_FRAME, SessionCopy } from './session-copy';
import type { SessionState } from './session';
import { createSongPage, songPageCount } from './song-pages';
import {
  BLOCK,
  constantSound,
  Harness,
  loopFrames,
  seededRandom,
  sineSound,
  songData,
  sound,
  exportState,
} from './test-harness';

const RATE = 48_000;

function sameSession(a: SessionState, b: SessionState): void {
  expect(a.sampleRate).toBe(b.sampleRate);
  expect(a.bpm).toBe(b.bpm);
  a.layers.forEach((layer, i) => {
    const { pcm, ...rest } = layer;
    const { pcm: other, ...otherRest } = b.layers[i]!;
    expect(rest).toEqual(otherRest);
    expect(pcm ? Buffer.from(pcm.buffer) : null).toEqual(other ? Buffer.from(other.buffer) : null);
  });
}

function session(): Harness {
  const h = new Harness({ sampleRate: RATE });
  const random = seededRandom(4);
  h.send({
    type: 'set-sound',
    layer: 0,
    sound: sound('ruido', loopFrames(4, RATE), 4, () => random() * 2 - 1),
  });
  h.send({ type: 'set-sound', layer: 2, sound: sineSound(RATE, 220, 0.5) });
  h.send({ type: 'set-level', layer: 2, level: 0.7 });
  h.send({ type: 'set-pan', layer: 2, pan: -0.25 });
  h.send({ type: 'set-filter', layer: 2, amount: 0.4 });
  h.send({ type: 'set-tempo', bpm: 97 });
  h.send({ type: 'play' });
  h.render(1000);
  return h;
}

/** Renderiza bloques y copia un tramo tras cada uno, como el worklet; devuelve cuántos. */
function pumpWhileRendering(
  h: Harness,
  copy: SessionCopy,
  during?: (block: number) => void,
): number {
  let blocks = 0;
  while (!copy.done) {
    h.render(BLOCK);
    copy.pump(BLOCK * COPY_SAMPLES_PER_FRAME);
    blocks++;
    during?.(blocks);
  }
  return blocks;
}

describe('copia de la sesión por tramos', () => {
  it('sale igual que la copia de golpe al pedirla, aunque la sesión cambie mientras se copia', () => {
    const h = session();
    const expected = exportState(h.core);
    const copy = new SessionCopy(7, h.core.snapshot());
    // Mientras se copia: otro sonido en la capa 0 (en cola), otro nivel y otro tempo.
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0.3) });
    h.send({ type: 'set-level', layer: 2, level: 0.2 });
    const blocks = pumpWhileRendering(h, copy, (block) => {
      if (block === 10) h.send({ type: 'set-tempo', bpm: 120 });
    });
    expect(copy.event.id).toBe(7);
    sameSession(copy.event.session, expected);
    // Tramos de 1024, 2048, 3072… muestras, hasta 128 × 256 por bloque.
    const samples = loopFrames(4, RATE) + loopFrames(8, RATE);
    let copied = 0;
    let expectedBlocks = 0;
    for (let ramp = COPY_FIRST_SAMPLES; copied < samples; ramp += COPY_FIRST_SAMPLES) {
      copied += Math.min(ramp, BLOCK * COPY_SAMPLES_PER_FRAME);
      expectedBlocks++;
    }
    expect(blocks).toBe(expectedBlocks);
    expect(copy.transfer).toEqual(
      copy.event.session.layers.filter((layer) => layer.pcm).map((layer) => layer.pcm!.buffer),
    );
  });

  it('una sesión vacía se copia de una vez; el calentamiento no deja nada', () => {
    SessionCopy.warmUp();
    const empty = new Harness({ sampleRate: RATE });
    const copy = new SessionCopy(3, empty.core.snapshot());
    expect(copy.done).toBe(true);
    expect(copy.transfer).toEqual([]);
    expect(copy.event.session.layers.every((layer) => !layer.pcm)).toBe(true);
    expect(copy.event.song).toBeNull();
  });
});

describe('la canción en la copia', () => {
  const FRAMES = 2 * SONG_PAGE_FRAMES + 777;
  const song = (change = {}) => {
    const random = seededRandom(8);
    return songData(FRAMES, () => random() * 2 - 1, { bpm: 101, barFrame: 4800, ...change });
  };
  /** Las páginas vacías que manda quien pide la copia con su audio. */
  const emptyPages = (frames = FRAMES) =>
    Array.from({ length: songPageCount(frames) }, (_, i) => createSongPage(frames, i));

  it('van sus datos, con su sitio y su mezcla de ahora, y el audio no', () => {
    const h = session();
    const data = song({ gain: 0.7, startBeat: -2.5 });
    h.send({ type: 'stop' });
    h.render(RATE);
    h.send({ type: 'set-song', song: data });
    h.send({ type: 'set-level', layer: SONG_TRACK, level: 0.4 });
    h.send({ type: 'set-filter', layer: SONG_TRACK, amount: 0.2 });
    h.send({ type: 'set-song-repeat', repeat: true });
    const copy = new SessionCopy(1, h.core.snapshot());
    const { gain, ...copied } = copy.event.song!;
    const { gain: expectedGain, ...expected } = data;
    expect(copied).toEqual({ ...expected, level: 0.4, filter: 0.2, repeat: true, pages: [] });
    expect(gain).toBeCloseTo(expectedGain, 12);
    // Solo se copian las capas.
    expect(copy.transfer).toHaveLength(2);
  });

  it('la que espera su compás también va, sin sitio todavía', () => {
    const h = session();
    const data = song({ startBeat: null, level: 0.3 });
    h.send({ type: 'set-song', song: data });
    expect(h.status().song.pending).toBe(true);
    const copy = new SessionCopy(1, h.core.snapshot());
    expect(copy.event.song).toMatchObject({ serial: data.serial, startBeat: null, level: 0.3 });
  });

  it('con páginas vacías, vuelven con su audio, aunque entretanto se quite', () => {
    const h = session();
    const data = song();
    h.send({ type: 'set-song', song: data });
    const pages = emptyPages();
    const copy = new SessionCopy(1, h.core.snapshot(), pages);
    pumpWhileRendering(h, copy, (block) => {
      if (block === 3) h.send({ type: 'set-song', song: null });
    });
    expect(copy.event.song!.pages).toEqual(data.pages);
    expect(copy.transfer.slice(2)).toEqual(pages.map((page) => page.buffer));
  });

  it('si no son a su medida o aún no ha llegado entera, va sin audio', () => {
    const h = new Harness({ sampleRate: RATE });
    const data = song();
    h.send({ type: 'set-song', song: data });
    for (const pages of [
      emptyPages(FRAMES + SONG_PAGE_FRAMES),
      emptyPages(FRAMES - 1),
      [...emptyPages().slice(0, 2), 'nada' as unknown as Int16Array],
    ]) {
      const copy = new SessionCopy(1, h.core.snapshot(), pages);
      expect(copy.done).toBe(true);
      expect(copy.event.song!.pages).toEqual([]);
      expect(copy.transfer).toEqual([]);
    }
    h.send({ type: 'set-song', song: { ...song(), pages: data.pages.slice(0, 1) } });
    expect(new SessionCopy(1, h.core.snapshot(), emptyPages()).event.song!.pages).toEqual([]);
  });
});
