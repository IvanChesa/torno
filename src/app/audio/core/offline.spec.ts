import { describe, expect, it } from 'vitest';
import { OfflineRenderer, renderOffline } from './offline';
import type { SongData } from './protocol';
import { EMPTY_LAYER, type SessionState } from './session';
import {
  constantSound,
  Harness,
  loopFrames,
  maxJump,
  rampSound,
  sineSound,
  songData,
  exportState,
} from './test-harness';

const RATE = 48_000;
const CENTER = Math.SQRT1_2;

/** `frames` muestras de la sesión con su canción. */
function render(state: SessionState, song: SongData | null, frames: number) {
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  new OfflineRenderer(state, song).render(left, right, frames);
  return { left, right };
}

describe('renderOffline', () => {
  it('empieza exactamente en el pulso 0, sin fundido y sin la latencia del limitador', () => {
    const ramp = rampSound(RATE);
    const state: SessionState = {
      sampleRate: RATE,
      bpm: 90,
      layers: [
        { ...EMPTY_LAYER, pcm: ramp.pcm, lengthBeats: 8, source: { kind: 'library', id: 'rampa' } },
        EMPTY_LAYER,
        EMPTY_LAYER,
        EMPTY_LAYER,
      ],
    };
    const { left, right } = renderOffline(state, 10_000);
    expect(left).toHaveLength(10_000);
    const frames = loopFrames(8, RATE);
    for (const n of [0, 1, 100, 9999]) {
      expect(left[n]).toBeCloseTo((n / frames) * CENTER, 6);
      expect(right[n]).toBeCloseTo((n / frames) * CENTER, 6);
    }
  });

  it('lo que se exporta es lo que suena en directo, salvo el metrónomo', () => {
    const setup = new Harness({ sampleRate: RATE });
    setup.send({ type: 'set-sound', layer: 0, sound: sineSound(RATE, 220, 0.4) });
    setup.send({ type: 'set-sound', layer: 1, sound: constantSound(RATE, 0.1, 4) });
    setup.send({ type: 'set-filter', layer: 0, amount: 0.5 });
    setup.send({ type: 'set-pan', layer: 1, pan: 0.7 });
    setup.send({ type: 'set-level', layer: 1, level: 0.6 });
    setup.send({ type: 'set-tempo', bpm: 113 });
    const state = exportState(setup.core);
    const offline = renderOffline(state, 3 * RATE);
    /** El núcleo en directo con la misma sesión, arrancado sin fundido, sin la latencia. */
    const live = (metronome: boolean) => {
      const h = new Harness({ sampleRate: RATE });
      h.send({ type: 'load-session', session: state });
      h.send({ type: 'set-metronome', enabled: metronome });
      h.core.playImmediately();
      h.render(h.core.outputLatency);
      return h.render(3 * RATE);
    };
    const quiet = live(false);
    expect(Buffer.from(offline.left.buffer)).toEqual(Buffer.from(quiet.left.buffer));
    expect(Buffer.from(offline.right.buffer)).toEqual(Buffer.from(quiet.right.buffer));
    // Con el metrónomo, el directo lleva clics; la exportación nunca.
    const clicks = live(true);
    expect(Buffer.from(offline.left.buffer)).not.toEqual(Buffer.from(clicks.left.buffer));
    expect(maxJump(offline.left)).toBeLessThan(0.05);
  });

  it('con la canción: desde su primera muestra, con los bucles en su sitio, como al reproducir', () => {
    const setup = new Harness({ sampleRate: RATE });
    setup.send({ type: 'set-sound', layer: 0, sound: sineSound(RATE, 220, 0.3) });
    setup.send({ type: 'set-tempo', bpm: 80 });
    const state = exportState(setup.core);
    const song = songData(10 * RATE, (i, c) => 0.3 * Math.sin((0.02 + 0.01 * c) * i), {
      bpm: 100,
      barFrame: 0.5 * RATE,
      startBeat: 3.4,
      repeat: true,
      level: 0.7,
      filter: 0.4,
    });
    const offline = render(state, song, 13 * RATE);
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'load-session', session: state });
    h.send({ type: 'set-song', song: { ...song, repeat: false } });
    h.send({ type: 'set-tempo', bpm: 80 });
    expect(h.core.beat).toBe(3.4);
    h.send({ type: 'play' });
    h.render(h.core.outputLatency);
    const live = h.render(13 * RATE);
    expect(Buffer.from(offline.left.buffer)).toEqual(Buffer.from(live.left.buffer));
    expect(Buffer.from(offline.right.buffer)).toEqual(Buffer.from(live.right.buffer));
    // La canción (a 0,8 de su velocidad) dura 12,5 s; después, solo el bucle: no se repite.
    const alone = render(state, null, 1).left;
    expect(alone).toHaveLength(1);
  });

  it('una sesión sin bucles, solo con la canción, a su velocidad: tal cual', () => {
    const empty: SessionState = {
      sampleRate: RATE,
      bpm: 101,
      layers: [EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER],
    };
    const song = songData(RATE, (i) => 0.4 * Math.sin(0.03 * i), { bpm: 101 });
    const { left } = render(empty, song, RATE);
    let different = 0;
    for (let i = RATE / 100; i < RATE; i++) {
      if (left[i] !== song.pages[0]![2 * i]! / 32_768) different++;
    }
    expect(different).toBe(0);
    // Y con el tempo de la sesión, aunque sin bucles mande el de la canción.
    const slow = render({ ...empty, bpm: 50.5 }, song, 2 * RATE).left;
    expect(slow[RATE]).toBeCloseTo(song.pages[0]![RATE]! / 32_768, 4);
  });

  it('una canción que no vale, tampoco', () => {
    const song = songData(RATE, () => 0, { level: 2 });
    const state = exportState(new Harness({ sampleRate: RATE }).core);
    expect(() => new OfflineRenderer(state, song)).toThrow('Canción no válida');
  });

  it('rechaza una sesión o una duración no válidas', () => {
    const state = { sampleRate: RATE, bpm: 90, layers: [] } as unknown as SessionState;
    expect(() => renderOffline(state, 100)).toThrow(RangeError);
    const empty: SessionState = {
      sampleRate: RATE,
      bpm: 90,
      layers: [EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER, EMPTY_LAYER],
    };
    expect(() => renderOffline(empty, -1)).toThrow(RangeError);
    expect(() => renderOffline(empty, 1.5)).toThrow(RangeError);
    expect(renderOffline(empty, 0).left).toHaveLength(0);
  });
});
