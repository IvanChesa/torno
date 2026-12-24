// La pista de la canción en LoopCore: suena exacta a su velocidad, entra en compás, sigue al tempo sin
// separarse de los bucles, se arrastra con el disco, llega a su final y se deja grabar encima.
import { describe, expect, it } from 'vitest';
import { SONG_PAGE_FRAMES, SONG_TRACK } from './constants';
import {
  BLOCK,
  constantSound,
  Harness,
  loopFrames,
  maxJump,
  peak,
  rms,
  songData,
  songPages,
  sound,
  type CommandBody,
  type Rendered,
} from './test-harness';

const RATE = 48_000;
/** Criterio de clics de §5: el salto de un cambio no pasa del de la propia señal + 0,01. */
const CLICK_TOLERANCE = 0.01;

/** Un seno distinto en cada canal, sin junta en los extremos. */
const tone =
  (hz: number, amplitude: number, rate = RATE) =>
  (frame: number, channel: 0 | 1) =>
    amplitude * Math.sin((2 * Math.PI * (channel === 0 ? hz : hz * 1.5) * frame) / rate);

/**
 * El tono de los tests «sin clic»: no da ciclos enteros por segundo. Con 220 Hz, en el segundo 1 la
 * onda pasa por cero, y un corte seco no se vería.
 */
const HZ = 197.3;

/** Un tono que entra y sale en 10 ms, como las canciones de verdad. */
const edged =
  (frames: number, amplitude = 0.3) =>
  (frame: number): number =>
    tone(HZ, amplitude)(frame, 0) * Math.min(1, frame / 480, (frames - frame) / 480);

/** El mayor salto de los dos canales. */
const jumpOf = (part: Rendered, from = 0): number =>
  Math.max(maxJump(part.left, from), maxJump(part.right, from));

/** Lo que queda sin los agudos (tres medias móviles de 16 muestras): ahí se ve un chasquido. */
function lows(signal: Float32Array): Float32Array {
  let out = signal;
  for (let pass = 0; pass < 3; pass++) {
    const from = out;
    let sum = 0;
    out = from.map((x, i) => (sum += x - (from[i - 16] ?? 0)) / 16);
  }
  return out.subarray(48);
}

/** Un impulso cada `every` muestras. */
const pulses =
  (every: number, height = 0.5) =>
  (frame: number) =>
    frame % every === 0 ? height : 0;

/** Muestras en las que `signal` pasa de `level` (los impulsos de la prueba). */
function onsets(signal: Float32Array, level: number, gap = 100): number[] {
  const found: number[] = [];
  for (let i = 0; i < signal.length; i++) {
    if (Math.abs(signal[i]!) > level && i - (found.at(-1) ?? -gap) >= gap) found.push(i);
  }
  return found;
}

/** Un bucle con un impulso al principio de cada pulso. */
const beatLoop = (rate: number, beats = 8, bpm = 90, height = 0.5) => {
  const frames = loopFrames(beats, rate, bpm);
  const every = frames / beats;
  return sound('pulsos', frames, beats, (i) => (i % every === 0 ? height : 0));
};

describe('poner una canción', () => {
  it('a su velocidad y sin tocar nada, sale tal cual, bit a bit', () => {
    const h = new Harness({ sampleRate: RATE });
    const frames = 2 * SONG_PAGE_FRAMES + 1234;
    const song = songData(frames, tone(440, 0.4), { bpm: 101 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    const { left, right } = h.render(frames);
    const latency = h.core.outputLatency;
    const fade = RATE / 100;
    let different = 0;
    for (let i = fade; i < frames - latency; i++) {
      const page = song.pages[Math.floor(i / SONG_PAGE_FRAMES)]!;
      const at = 2 * (i % SONG_PAGE_FRAMES);
      if (left[i + latency] !== page[at]! / 32_768) different++;
      if (right[i + latency] !== page[at + 1]! / 32_768) different++;
    }
    expect(different).toBe(0);
  });

  it('sin bucles, el transporte toma su tempo y su primer compás es el pulso 0', () => {
    const h = new Harness({ sampleRate: RATE });
    const lead = 0.6 * RATE;
    h.send({
      type: 'set-song',
      song: songData(20 * RATE, tone(200, 0.3), { bpm: 101, barFrame: lead }),
    });
    expect(h.core.bpm).toBe(101);
    expect(h.core.beat).toBeCloseTo((-0.6 * 101) / 60, 12);
    const { song } = h.status();
    expect(song).toMatchObject({
      present: true,
      id: 'prueba',
      duration: 20,
      position: 0,
      pending: false,
    });
    h.send({ type: 'play' });
    h.render(lead);
    expect(h.core.beat).toBeCloseTo(0, 9);
    expect(h.status().song.position).toBeCloseTo(0.6, 9);
    expect(h.noticesOf('song-started')).toHaveLength(1);
  });

  it('nada suena hasta que se reproduce', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(RATE, tone(200, 0.5)) });
    expect(peak(h.render(RATE / 2).left)).toBe(0);
  });

  it('con bucles sonando, se adapta a su tempo y su primer compás cae con la vuelta de los bucles', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) });
    h.send({ type: 'set-tempo', bpm: 120 }).send({ type: 'play' });
    // A 120 BPM, un bucle de 8 pulsos dura 4 s. Se pide a los 5 s: entra con la vuelta de los 8 s.
    h.render(5 * RATE);
    const lead = 0.4 * RATE;
    const song = songData(20 * RATE, (frame) => (frame === lead ? 0.9 : 0), {
      bpm: 60,
      barFrame: lead,
    });
    h.send({ type: 'set-song', song });
    expect(h.core.bpm).toBe(120);
    expect(h.status().song).toMatchObject({ pending: true, position: 0 });
    const { left } = h.render(5 * RATE);
    const at = 5 * RATE + left.findIndex((x) => x > 0.2) - h.core.outputLatency;
    expect(Math.abs(at - 8 * RATE)).toBeLessThanOrEqual(1);
    const status = h.status().song;
    expect(status).toMatchObject({ pending: false });
    // Al doble de velocidad: a los 10 s ha sonado lo de antes del compás y 4 s de canción.
    expect(status.speed).toBeCloseTo(2, 9);
    expect(status.position).toBeCloseTo(0.4 + 4, 3);
  });

  it('con un bucle de cuatro compases no espera más de dos', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0, 16) }).send({
      type: 'play',
    });
    h.render(RATE);
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(200, 0.3), { bpm: 90 }) });
    // A 90 BPM, dos compases son 5,33 s.
    h.render(Math.ceil((8 * 60 * RATE) / 90) - RATE + 128);
    expect(h.status().song.pending).toBe(false);
  });

  it('mientras espera, va con los bucles que haya: con otro más largo, a su vuelta; sin ninguno, ya', () => {
    const waiting = (): Harness => {
      const h = new Harness({ sampleRate: RATE });
      h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0, 4) }).send({
        type: 'play',
      });
      h.render(RATE);
      h.send({ type: 'set-song', song: songData(20 * RATE, tone(200, 0.3), { bpm: 120 }) });
      expect(h.status().song.pending).toBe(true);
      return h;
    };
    const longer = waiting();
    longer.send({ type: 'set-sound', layer: 1, sound: constantSound(RATE, 0, 8) });
    longer.render(8 * 32_000);
    expect(longer.status().song).toMatchObject({ pending: false, startBeat: 8 });
    const alone = waiting();
    alone.send({ type: 'clear-layer', layer: 0 });
    alone.render(RATE);
    // Sin bucles, como si se pusiera entonces: por el principio y a su tempo.
    expect(alone.status().song).toMatchObject({ pending: false, position: 1 });
    expect(alone.core.bpm).toBe(120);
  });

  it('si en ese mismo compás entra otro bucle, no lo pierde: tampoco al repetirse', () => {
    const h = new Harness({ sampleRate: RATE });
    const loop = (layer: number, beats: number) =>
      h.send({ type: 'set-sound', layer, sound: constantSound(RATE, 0, beats) });
    loop(0, 4).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'set-song', song: songData(12 * 32_000, () => 0, { bpm: 90, repeat: true }) });
    loop(1, 4);
    h.renderUntil(5 * 32_000);
    expect(h.noticesOf('sound-applied').at(-1)?.value).toBe(4 * 32_000);
    expect(h.status().song).toMatchObject({ pending: false, startBeat: 4 });
    h.renderUntil(15 * 32_000);
    loop(2, 4);
    h.renderUntil(17 * 32_000);
    expect(h.noticesOf('sound-applied').at(-1)?.value).toBe(16 * 32_000);
    expect(h.status().song.startBeat).toBe(16);
  });

  it('una orden que llega justo en la muestra en la que toca entrar no la retrasa una vuelta', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0, 4) });
    h.send({ type: 'play' }).render(RATE);
    h.send({ type: 'set-song', song: songData(12 * 32_000, () => 0, { bpm: 90, repeat: true }) });
    // A 90 BPM, el pulso 4 es la muestra 128 000: la primera de un bloque.
    h.renderUntil(4 * 32_000);
    expect(h.status().song.pending).toBe(true);
    h.send({ type: 'set-tempo', bpm: 90.5 }).render(BLOCK);
    expect(h.status().song).toMatchObject({ pending: false, startBeat: 4 });
    // Y al repetirse, igual: acaba en el pulso 16.
    h.send({ type: 'set-tempo', bpm: 90 });
    while (h.core.beat < 16 - 1e-6) h.render(1);
    h.send({ type: 'set-tempo', bpm: 91 }).render(BLOCK);
    expect(h.status().song.startBeat).toBe(16);
  });

  it('con bucles parados, empieza con ellos por el principio', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: beatLoop(RATE) }).send({ type: 'play' });
    h.render(3 * RATE);
    h.send({ type: 'pause' });
    h.render(RATE / 10);
    h.send({ type: 'set-song', song: songData(20 * RATE, pulses(32_000, 0.25), { bpm: 90 }) });
    expect(h.core.beat).toBe(0);
    h.send({ type: 'play' });
    const { left } = h.render(4 * RATE);
    // El bucle (0,35 por el panorama central) y la canción (0,25) suenan a la vez en cada pulso.
    const latency = h.core.outputLatency;
    for (let beat = 1; beat < 5; beat++) {
      expect(left[beat * 32_000 + latency]!).toBeCloseTo(0.25 + 0.5 * Math.SQRT1_2, 3);
    }
  });

  it('cambiar de canción mientras suena es un cruce, sin clic', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(HZ, 0.4), { bpm: 90 }) });
    h.send({ type: 'play' });
    const before = h.render(RATE);
    h.send({
      type: 'set-song',
      song: songData(20 * RATE, tone(330, 0.4), { bpm: 120, id: 'otra' }),
    });
    const after = h.render(RATE / 2);
    expect(h.status().song.id).toBe('otra');
    expect(h.core.bpm).toBe(120);
    // La nueva entra ya a su volumen (parte de cero): durante el cruce suenan las dos.
    const own = jumpOf(before) + jumpOf(after, RATE / 4);
    expect(jumpOf(after)).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
    // La que se quita se apaga del todo: en régimen, solo queda la nueva.
    expect(rms(after.left, RATE / 4)).toBeCloseTo(0.4 * Math.SQRT1_2, 2);
  });

  it('quitarla la apaga sin clic; sin nada más, el transporte se para', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(HZ, 0.4), { bpm: 90 }) });
    h.send({ type: 'play' });
    const before = h.render(RATE);
    h.send({ type: 'set-song', song: null });
    const after = h.render(RATE / 2);
    expect(jumpOf(after)).toBeLessThanOrEqual(jumpOf(before) + CLICK_TOLERANCE);
    expect(peak(after.left, RATE / 20)).toBe(0);
    expect(h.core.transportState).toBe('stopped');
    expect(h.core.beat).toBe(0);
    expect(h.status().song).toMatchObject({ present: false, id: '', duration: 0 });
  });

  it('quitarla con bucles sonando no los para ni los mueve', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0.2) });
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(220, 0.4), { bpm: 90 }) });
    h.send({ type: 'play' });
    h.render(RATE);
    const beat = h.core.beat;
    h.send({ type: 'set-song', song: null });
    const after = h.render(RATE);
    expect(h.core.transportState).toBe('playing');
    expect(h.core.beat).toBeCloseTo(beat + 1.5, 9);
    expect(after.left[RATE - 1]).toBeCloseTo(0.2 * Math.SQRT1_2, 6);
  });

  it('lo que no vale se rechaza y no cambia nada', () => {
    const h = new Harness({ sampleRate: RATE });
    const good = songData(RATE, tone(220, 0.4));
    const bad = [
      { ...good, frames: 0 },
      { ...good, frames: 361 * RATE },
      { ...good, frames: 1.5 },
      { ...good, bpm: 20 },
      { ...good, bpm: Number.NaN },
      { ...good, barFrame: -1 },
      { ...good, barFrame: RATE + 1 },
      { ...good, gain: 9 },
      { ...good, level: 2 },
      { ...good, filter: -1 },
      { ...good, source: 'web' as 'file' },
      { ...good, id: 'x'.repeat(256) },
      { ...good, repeat: 1 as unknown as boolean },
      { ...good, startBeat: Number.NaN },
      { ...good, serial: 0.5 },
      { ...good, pages: null as unknown as Int16Array[] },
      { ...good, pages: [new Int16Array(10)] },
      { ...good, pages: [new Float32Array(2 * RATE) as unknown as Int16Array] },
      { ...good, pages: [...good.pages, ...good.pages] },
      3 as unknown as typeof good,
    ];
    for (const song of bad) {
      h.send({ type: 'set-song', song });
      expect(h.noticesOf('rejected').at(-1)).toMatchObject({ command: 'set-song' });
    }
    expect(h.noticesOf('rejected')).toHaveLength(bad.length);
    expect(h.status().song.present).toBe(false);
  });
});

describe('la canción y el tempo', () => {
  it('con tempo propio, el dial cambia su velocidad; sin él, ni se entera', () => {
    const cycles = (signal: Float32Array): number => {
      let crossings = 0;
      for (let i = 1; i < signal.length; i++)
        if (signal[i - 1]! < 0 && signal[i]! >= 0) crossings++;
      return crossings;
    };
    for (const bpm of [90, 0]) {
      const h = new Harness({ sampleRate: RATE });
      h.send({ type: 'set-song', song: songData(60 * RATE, tone(200, 0.4), { bpm }) });
      h.send({ type: 'play' });
      expect(cycles(h.render(RATE).left)).toBeCloseTo(200, -1);
      h.send({ type: 'set-tempo', bpm: 135 });
      // Y ninguna de las dos se mueve de donde iba.
      expect(h.status().song.position).toBeCloseTo(1, 6);
      h.render(RATE / 10);
      expect(cycles(h.render(RATE).left)).toBeCloseTo(bpm > 0 ? 300 : 200, -1);
      expect(h.status().song.speed).toBeCloseTo(bpm > 0 ? 1.5 : 1, 9);
    }
  });

  it('girar el tempo no hace clics, tampoco al encender y apagar el filtro contra el aliasing', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(60 * RATE, tone(220, 0.4), { bpm: 90 }) });
    h.send({ type: 'play' });
    h.render(RATE / 2);
    const tempos = [92, 97, 104, 110, 125, 150, 240, 180, 107, 90, 70, 40, 90];
    for (const bpm of tempos) {
      h.send({ type: 'set-tempo', bpm });
      const { right } = h.render(RATE / 5);
      // El salto del propio seno (330 Hz) a esa velocidad, o a la de antes.
      const own = (speed: number): number => (2 * Math.PI * 330 * speed * 0.4) / RATE;
      expect(maxJump(right)).toBeLessThanOrEqual(own(240 / 90) + CLICK_TOLERANCE);
      expect(maxJump(right, RATE / 10)).toBeLessThanOrEqual(own(bpm / 90) + CLICK_TOLERANCE);
    }
  });

  it('lo que quita ese filtro se va y vuelve con un fundido, sin un chasquido', () => {
    const h = new Harness({ sampleRate: RATE });
    // A 1,2 veces su velocidad, 21 kHz ya no caben: el filtro los quita. A 1,16, todavía suenan.
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(21_000, 0.5), { bpm: 90 }) });
    h.send({ type: 'play' }).send({ type: 'set-tempo', bpm: 104 });
    h.render(RATE);
    const clicks = [108, 104, 108, 104, 108, 104, 108, 104].map((bpm) => {
      const before = h.render(3 * BLOCK).left;
      h.send({ type: 'set-tempo', bpm });
      return peak(lows(Float32Array.of(...before, ...h.render(RATE / 20).left)));
    });
    // Medido: con el fundido no llega a 0,004; en seco, pasa de 0,013.
    expect(Math.max(...clicks)).toBeLessThan(0.007);
  });

  it('por encima de su velocidad, lo que se plegaría en la banda audible queda 60 dB abajo', () => {
    const h = new Harness({ sampleRate: RATE });
    // 15 kHz al doble de velocidad son 30 kHz: sin filtro se oirían 18 kHz.
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(15_000, 0.5), { bpm: 90 }) });
    h.send({ type: 'play' });
    h.send({ type: 'set-tempo', bpm: 180 });
    h.render(RATE);
    const { left } = h.render(RATE);
    expect(20 * Math.log10(rms(left) / (0.5 * Math.SQRT1_2))).toBeLessThan(-60);
  });

  it('en diez minutos, girando el tempo, no se separa de los bucles ni una muestra', () => {
    const rate = 16_000;
    const h = new Harness({ sampleRate: rate });
    // Un impulso en cada pulso, en el bucle y en la canción (a otro tempo propio, que se repite).
    h.send({ type: 'set-sound', layer: 0, sound: beatLoop(rate, 8, 96, 0.4) });
    h.send({ type: 'set-pan', layer: 0, pan: -1 });
    const every = (60 * rate) / 80;
    const song = songData(
      160 * every,
      (frame, channel) => (channel === 1 ? pulses(every)(frame) : 0),
      {
        bpm: 80,
        repeat: true,
      },
    );
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    const tempos = [96, 101, 87.3, 120, 80, 133.7, 60, 90];
    let worst = 0;
    let compared = 0;
    for (let round = 0; round < 40; round++) {
      h.send({ type: 'set-tempo', bpm: tempos[round % tempos.length]! });
      const { left, right } = h.render(15 * rate);
      const loop = onsets(left, 0.05);
      const track = onsets(right, 0.05);
      expect(track.length).toBeGreaterThan(10);
      for (const at of track) {
        const nearest = loop.reduce((best, x) =>
          Math.abs(x - at) < Math.abs(best - at) ? x : best,
        );
        // En los bordes del trozo puede faltar la pareja.
        if (at < 100 || at > left.length - 100) continue;
        worst = Math.max(worst, Math.abs(nearest - at));
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(700);
    // Los dos impulsos se interpolan aparte: una muestra de diferencia es redondeo, no deriva.
    expect(worst).toBeLessThanOrEqual(1);
  });

  it('al volver a su tempo, vuelve a salir tal cual', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(60 * RATE, tone(440, 0.4), { bpm: 90 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'set-tempo', bpm: 93.7 });
    h.render(12_345);
    h.send({ type: 'set-tempo', bpm: 90 });
    h.render(2 * RATE);
    const position = Math.round(h.status().song.position * RATE);
    const { left } = h.render(1000);
    const latency = h.core.outputLatency;
    const at = position - latency;
    const page = song.pages[Math.floor(at / SONG_PAGE_FRAMES)]!;
    for (let i = 0; i < 1000; i++) {
      expect(left[i]).toBe(page[2 * ((at + i) % SONG_PAGE_FRAMES)]! / 32_768);
    }
  });
});

describe('el final', () => {
  const beat = 32_000;

  it('sin bucles, el transporte se para y vuelve al principio; al reproducir, suena otra vez', () => {
    const h = new Harness({ sampleRate: RATE });
    const lead = 9000;
    const song = songData(2 * RATE, tone(220, 0.4), { bpm: 90, barFrame: lead });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(2.1 * RATE);
    expect(h.noticesOf('song-ended')).toHaveLength(1);
    expect(h.core.transportState).toBe('stopped');
    expect(h.core.beat).toBeCloseTo(-lead / beat, 12);
    expect(h.status().song).toMatchObject({ ended: false, position: 0 });
    h.send({ type: 'play' });
    expect(rms(h.render(RATE).left)).toBeCloseTo(0.4 * Math.SQRT1_2, 2);
  });

  it('con bucles, siguen sonando; ponerla otra vez la trae en su compás', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: beatLoop(RATE) });
    const song = songData(3 * beat + 777, (frame) => (frame === 0 ? 0.9 : 0), { bpm: 90 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(4 * beat);
    expect(h.core.transportState).toBe('playing');
    expect(h.status().song).toMatchObject({ ended: true, position: song.frames / RATE });
    h.send({ type: 'restart-song' });
    expect(h.status().song.pending).toBe(true);
    const { left } = h.render(5 * beat);
    // Con la vuelta del bucle, en el pulso 8.
    const at = left.findIndex((x) => x > 0.8) - h.core.outputLatency;
    expect(at).toBe(4 * beat);
    expect(h.status().song.ended).toBe(false);
  });

  it('al repetirse, vuelve a empezar en el compás siguiente; si dura compases justos, sin hueco', () => {
    for (const [frames, expected] of [
      [8 * beat, 8 * beat],
      [8 * beat + 300, 8 * beat],
      [8 * beat + 3000, 12 * beat],
      [6 * beat, 8 * beat],
    ] as const) {
      const h = new Harness({ sampleRate: RATE });
      const song = songData(frames, (frame) => (frame === 0 ? 0.9 : 0), { bpm: 90, repeat: true });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      const { left } = h.render(25 * beat);
      const starts = onsets(left, 0.5).map((at) => at - h.core.outputLatency);
      expect(starts.slice(0, 2)).toEqual([expected, 2 * expected]);
      expect(h.noticesOf('song-ended')).toHaveLength(0);
    }
  });

  it('los bucles que llegan o se van mientras suena cuentan para cuándo vuelve', () => {
    const loop: CommandBody = { type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) };
    const clear: CommandBody = { type: 'clear-layer', layer: 0 };
    const undo: CommandBody = { type: 'undo', layer: 0 };
    const redo: CommandBody = { type: 'redo', layer: 0 };
    const take: CommandBody = { type: 'record', layer: 0, bars: 2, countIn: false, fitTempo: true };
    // Lo que se hace, con su pulso, y dónde vuelve. Dura tres compases: sin bucles, vuelve sin hueco;
    // con uno de dos compases, cuando este da la vuelta.
    const stories: readonly [readonly (readonly [number, CommandBody])[], number][] = [
      [[], 12],
      [[[1, loop]], 16],
      [
        [
          [1, loop],
          [5, clear],
        ],
        12,
      ],
      [
        [
          [1, loop],
          [5, clear],
          [6, undo],
        ],
        16,
      ],
      [
        [
          [1, loop],
          [5, clear],
          [6, undo],
          [7, redo],
        ],
        12,
      ],
      [[[0, take]], 16],
    ];
    for (const [actions, expected] of stories) {
      const h = new Harness({ sampleRate: RATE });
      const first = (frame: number): number => (frame === 0 ? 0.9 : 0);
      const song = songData(12 * beat, first, { bpm: 90, repeat: true });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      for (const [at, command] of actions) {
        h.renderUntil(at * beat);
        h.send(command);
      }
      h.renderUntil(8 * beat);
      const [again] = onsets(h.render(12 * beat).left, 0.5);
      expect(8 * beat + again! - h.core.outputLatency).toBe(expected * beat);
    }
  });

  it('soltar el disco en el final, con un bucle: vuelve entera, en su compás y sin clic', () => {
    const frames = 20 * beat;
    for (const bpm of [90, 0]) {
      for (let step = 0; step < 8; step++) {
        const h = new Harness({ sampleRate: RATE });
        h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) });
        h.send({ type: 'set-song', song: songData(frames, edged(frames), { bpm, repeat: true }) });
        h.send({ type: 'play' });
        const own = jumpOf(h.render(Math.round((4 + 0.97 * step) * beat)));
        h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns: 100 });
        h.render(RATE);
        const released = h.core.beat;
        h.send({ type: 'disc-release' });
        const after = h.render(14 * beat);
        const { startBeat } = h.status().song;
        expect(startBeat).toBeGreaterThan(released - 1e-3);
        if (bpm > 0) expect(startBeat % 8).toBeCloseTo(0, 9);
        expect(jumpOf(after)).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
      }
    }
  });

  it('si se va el bucle al que esperaba para repetirse, vuelve en el compás siguiente, entera', () => {
    // Dura 17,45 pulsos: con el bucle de 8 volvería en el 24.
    const frames = Math.round(17.45 * beat);
    for (const next of [
      { type: 'set-tempo', bpm: 91 },
      { type: 'set-song-repeat', repeat: true },
      { type: 'clear-layer', layer: 1 },
    ] as const) {
      const h = new Harness({ sampleRate: RATE });
      h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) });
      h.send({
        type: 'set-song',
        song: songData(frames, edged(frames), { bpm: 90, repeat: true }),
      });
      h.send({ type: 'play' });
      const own = jumpOf(h.render(4 * beat));
      h.renderUntil(Math.round(21.3 * beat));
      h.send({ type: 'clear-layer', layer: 0 });
      h.render(2400);
      h.send(next);
      const after = h.render(4 * beat);
      expect(h.status().song.startBeat).toBeCloseTo(24, 9);
      expect(jumpOf(after)).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
    }
  });

  it('un archivo sin tempo se repite en cuanto acaba', () => {
    const h = new Harness({ sampleRate: RATE });
    const frames = 54_321;
    const song = songData(frames, (frame) => (frame === 0 ? 0.9 : 0), { repeat: true });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    const { left } = h.render(4 * frames + 1000);
    const starts = onsets(left, 0.5).map((at) => at - h.core.outputLatency);
    expect(starts).toEqual([frames, 2 * frames, 3 * frames, 4 * frames]);
  });

  it('quitar «repetir» la deja acabar, y ponerlo cuando ya ha acabado la trae de vuelta', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: beatLoop(RATE) });
    const song = songData(4 * beat, tone(220, 0.3), { bpm: 90, repeat: true });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(9 * beat);
    expect(h.status().song.ended).toBe(false);
    h.send({ type: 'set-song-repeat', repeat: false });
    h.render(8 * beat);
    expect(h.status().song.ended).toBe(true);
    h.send({ type: 'set-song-repeat', repeat: true });
    h.render(8 * beat);
    expect(h.status().song).toMatchObject({ ended: false, pending: false, repeat: true });
  });
});

describe('reproducir, pausar y parar', () => {
  it('pausar y seguir no pierde el sitio, y parar vuelve al principio', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(20 * RATE, tone(220, 0.4), { bpm: 90, barFrame: 4800 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    const playing = h.render(RATE);
    h.send({ type: 'pause' });
    const pausing = h.render(RATE);
    const position = h.status().song.position;
    // El fundido de 10 ms avanza; después, quieta.
    expect(position).toBeCloseTo(1.01, 6);
    expect(peak(pausing.left, RATE / 10)).toBe(0);
    h.send({ type: 'play' });
    const again = h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(position + 1, 6);
    for (const part of [pausing, again]) {
      expect(maxJump(part.right)).toBeLessThanOrEqual(maxJump(playing.right) + CLICK_TOLERANCE);
    }
    h.send({ type: 'stop' });
    h.render(RATE / 10);
    expect(h.status().song.position).toBe(0);
    expect(h.core.beat).toBeCloseTo(-0.15, 12);
  });

  it('una canción que se pide mientras se apaga la salida entra al apagarse', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0.2) }).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'pause' });
    h.send({ type: 'set-song', song: songData(5 * RATE, tone(220, 0.4), { bpm: 120 }) });
    expect(h.status().song.pending).toBe(true);
    h.render(RATE / 10);
    expect(h.status().song).toMatchObject({ pending: false, position: 0 });
    expect(h.core.beat).toBe(0);
  });

  it('y si antes de apagarse se vuelve a reproducir, entra en su compás', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0.2) }).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'pause' });
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(220, 0.4), { bpm: 120 }) });
    h.send({ type: 'play' });
    h.render(RATE);
    expect(h.status().song.pending).toBe(true);
    h.render(5 * RATE);
    expect(h.status().song.pending).toBe(false);
  });
});

describe('el disco', () => {
  it('la congela donde está; al soltarla sin bucles, sigue desde ahí', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(60 * RATE, tone(HZ, 0.4), { bpm: 90 }) });
    h.send({ type: 'play' });
    const before = h.render(RATE);
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    const held = h.render(RATE);
    expect(h.status().song).toMatchObject({ discHeld: true });
    expect(h.status().song.position).toBeCloseTo(1, 6);
    expect(peak(held.left, RATE / 2)).toBeLessThan(1e-3);
    h.send({ type: 'disc-release' });
    const after = h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(2, 4);
    for (const part of [held, after]) {
      expect(jumpOf(part)).toBeLessThanOrEqual(jumpOf(before) + CLICK_TOLERANCE);
    }
    // El compás va con ella: el pulso es el de esa muestra de la canción.
    expect(h.core.beat).toBeCloseTo(h.status().song.position * 1.5, 6);
  });

  it('una vuelta es un compás de la canción, adelante o atrás', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(60 * RATE, tone(220, 0.4), { bpm: 120 }) });
    h.send({ type: 'play' });
    h.render(10 * RATE);
    h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns: 1.5 });
    h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(13, 3);
    h.send({ type: 'disc-move', turns: -2 });
    h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(6, 3);
    // No se sale por los extremos.
    h.send({ type: 'disc-move', turns: -100 });
    h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(0, 3);
    h.send({ type: 'disc-move', turns: 1000 });
    h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(60, 3);
  });

  it('con bucles sonando, salta vueltas enteras: sigue en compás y cerca de donde se deja', () => {
    const beat = 32_000;
    const song = songData(200 * beat, (f, channel) => (channel === 1 ? pulses(beat)(f) : 0), {
      bpm: 90,
    });
    // Más de cuatro vueltas del bucle, y menos de cinco: cerca de unas y de otras.
    for (const turns of [8.9, 9.6]) {
      const h = new Harness({ sampleRate: RATE });
      h.send({ type: 'set-sound', layer: 0, sound: beatLoop(RATE) });
      h.send({ type: 'set-pan', layer: 0, pan: -1 });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      h.render(10 * beat);
      h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns });
      h.render(RATE);
      const dropped = h.status().song.position;
      h.send({ type: 'disc-release' });
      const { left, right } = h.render(6 * beat);
      const loop = onsets(left, 0.2);
      const track = onsets(right, 0.2, 1000).filter((at) => at > 2000);
      expect(track.length).toBeGreaterThan(3);
      for (const at of track) expect(loop.some((x) => Math.abs(x - at) <= 1)).toBe(true);
      // Lo más lejos que puede quedar: media vuelta del bucle, 4 pulsos.
      const moved = h.status().song.position - 6 * (60 / 90) - dropped;
      expect(Math.abs(moved)).toBeLessThanOrEqual(4 * (60 / 90) + 0.05);
    }
  });

  it('con un bucle de cuatro compases y otro de dos, no se queda a contrapié de ninguno', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: beatLoop(RATE) });
    h.send({ type: 'set-sound', layer: 1, sound: beatLoop(RATE, 16) });
    h.send({ type: 'set-song', song: songData(130 * RATE, tone(HZ, 0.1), { bpm: 90 }) });
    h.send({ type: 'play' });
    for (const turns of [1, 2, 3.2, -0.8]) {
      h.render(RATE);
      h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns });
      h.render(RATE);
      h.send({ type: 'disc-release' });
      h.render(RATE / 10);
      // Empezó con la vuelta del corto: siempre se mueve en vueltas suyas.
      const { startBeat } = h.status().song;
      expect(startBeat).toBeCloseTo(8 * Math.round(startBeat / 8), 9);
    }
  });

  it('a un archivo sin tempo, agarrado, el dial no lo mueve', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(60 * RATE, tone(HZ, 0.4), { source: 'file' }) });
    h.send({ type: 'play' });
    h.render(5 * RATE);
    h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns: 2 });
    h.render(RATE);
    const held = h.status().song.position;
    expect(held).toBeCloseTo(5 + (8 * 60) / 90, 2);
    h.send({ type: 'set-tempo', bpm: 120 }).send({ type: 'disc-move', turns: 2 });
    h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(held, 3);
  });

  it('con el transporte parado también se arrastra, y al reproducir suena desde donde se deja', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(60 * RATE, tone(220, 0.4), { bpm: 90 }) });
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    let heard = 0;
    for (let i = 1; i <= 100; i++) {
      h.send({ type: 'disc-move', turns: i / 100 });
      heard = Math.max(heard, peak(h.render(480).left));
    }
    expect(heard).toBeGreaterThan(0.2);
    h.send({ type: 'disc-release' });
    h.render(RATE / 10);
    // La cabeza va unos milisegundos por detrás de la mano: sigue desde lo último que se oyó.
    const dropped = h.status().song.position;
    expect(Math.abs(dropped - (4 * 60) / 90)).toBeLessThan(0.03);
    h.send({ type: 'play' });
    h.render(RATE);
    expect(h.status().song.position).toBeCloseTo(dropped + 1, 6);
  });

  it('dejarla en el final, en pausa: «Reproducir» y «Grabar» la traen desde el principio', () => {
    const start: readonly [CommandBody, number][] = [
      [{ type: 'play' }, 0],
      [{ type: 'record', layer: 0, bars: 0, countIn: false, fitTempo: true }, 0],
      // Con cuenta previa: cuatro pulsos a 90 BPM, y desde el primer compás.
      [{ type: 'record', layer: 0, bars: 0, countIn: true, fitTempo: true }, (4 * 60) / 90],
    ];
    for (const [command, wait] of start) {
      const h = new Harness({ sampleRate: RATE });
      const song = songData(10 * RATE, tone(HZ, 0.4), { bpm: 90 });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      h.render(RATE);
      h.send({ type: 'pause' });
      h.render(RATE / 10);
      h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns: 100 });
      h.render(RATE);
      h.send({ type: 'disc-release' });
      h.render(RATE / 10);
      expect(h.status().song.position).toBeCloseTo(10, 3);
      h.send(command);
      // Vuelve al principio al pulsar, sin esperar a que acabe la cuenta.
      expect(h.status().song.position).toBeLessThan(0.01);
      h.render((wait + 0.5) * RATE);
      expect(h.core.transportState).toBe('playing');
      expect(h.status().song.position).toBeCloseTo(0.5, 3);
      expect(h.noticesOf('song-ended')).toHaveLength(0);
    }
  });

  it('otra canción mientras se arrastra la de antes, en pausa y con el brazo movido: sin clic', () => {
    const h = new Harness({ sampleRate: RATE });
    const loud = (id: string) => songData(20 * RATE, tone(1000, 0.6), { bpm: 90, filter: 0.8, id });
    h.send({ type: 'set-song', song: loud('una') }).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'pause' });
    h.render(RATE / 10);
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    let turns = 0;
    let own = 0;
    for (let i = 0; i < 40; i++) {
      h.send({ type: 'disc-move', turns: (turns += 0.0075) });
      own = Math.max(own, jumpOf(h.render(960)));
    }
    h.send({ type: 'set-song', song: loud('otra') });
    expect(jumpOf(h.render(RATE / 10))).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
  });

  it('agarrarla sin canción se rechaza, y ponerla o quitarla con el disco agarrado lo suelta', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    expect(h.noticesOf('rejected')[0]).toMatchObject({ command: 'disc-hold', reason: 'empty' });
    const song = songData(20 * RATE, tone(220, 0.4), { bpm: 90 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    h.render(RATE);
    h.send({
      type: 'set-song',
      song: songData(20 * RATE, tone(220, 0.4), { bpm: 90, id: 'otra' }),
    });
    h.render(RATE);
    expect(h.status().song).toMatchObject({ id: 'otra', discHeld: false });
    expect(h.status().song.position).toBeCloseTo(1, 6);
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    h.send({ type: 'set-song', song: null });
    h.render(RATE);
    h.send({ type: 'disc-release' });
    expect(h.core.transportState).toBe('stopped');
  });

  it('pasar el disco de la canción a una capa suelta la canción', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 1, sound: constantSound(RATE, 0.2) });
    h.send({ type: 'set-song', song: songData(20 * RATE, tone(220, 0.4), { bpm: 90 }) });
    h.send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'disc-hold', layer: SONG_TRACK });
    h.render(RATE);
    h.send({ type: 'disc-hold', layer: 1 });
    h.render(RATE);
    expect(h.status().song.discHeld).toBe(false);
    expect(h.status().layers[1]!.discHeld).toBe(true);
  });
});

describe('volumen y filtro', () => {
  it('los dos actúan sobre la canción, suavizados y sin tocar los bucles', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({
      type: 'set-song',
      song: songData(60 * RATE, tone(4000, 0.4), { bpm: 90, level: 0.5 }),
    });
    h.send({ type: 'play' });
    h.render(RATE / 2);
    const full = h.render(RATE / 2 + 700);
    expect(rms(full.left)).toBeCloseTo(0.2 * Math.SQRT1_2, 3);
    expect(h.status().song.rms).toBeCloseTo(0.2 * Math.SQRT1_2, 2);
    h.send({ type: 'set-level', layer: SONG_TRACK, level: 0 });
    const fading = h.render(RATE / 2);
    expect(maxJump(fading.left)).toBeLessThanOrEqual(maxJump(full.left) + CLICK_TOLERANCE);
    expect(peak(fading.left, RATE / 4)).toBe(0);
    h.send({ type: 'set-level', layer: SONG_TRACK, level: 1 });
    h.render(RATE / 2);
    h.send({ type: 'set-filter', layer: SONG_TRACK, amount: 1 });
    const closing = h.render(RATE / 2);
    expect(jumpOf(closing)).toBeLessThanOrEqual(2 * jumpOf(full) + CLICK_TOLERANCE);
    // 4 kHz por un paso bajo de 150 Hz y 2 polos: 57 dB menos. El canal derecho, a 6 kHz, más aún.
    for (const channel of [closing.left, closing.right]) {
      expect(20 * Math.log10(rms(channel, RATE / 4) / (0.4 * Math.SQRT1_2))).toBeLessThan(-50);
    }
    expect(h.status().song.filter).toBe(1);
    expect(h.status().layers.every((layer) => layer.filter === 0 && layer.level === 1)).toBe(true);
    // Al quitarla, la siguiente entra sin el filtro de esta.
    h.send({ type: 'set-song', song: null });
    h.render(RATE / 2);
    expect(h.status().song.filter).toBe(0);
  });

  it('lo que se cambia mientras espera su compás es también para ella', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) }).send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'set-song', song: songData(9 * RATE, tone(200, 0.3), { bpm: 90 }) });
    h.send({ type: 'set-level', layer: SONG_TRACK, level: 0.25 });
    h.send({ type: 'set-filter', layer: SONG_TRACK, amount: 0.4 });
    h.send({ type: 'set-song-repeat', repeat: true });
    expect(h.status().song.pending).toBe(true);
    h.render(6 * RATE);
    expect(h.status().song).toMatchObject({
      pending: false,
      level: 0.25,
      filter: 0.4,
      repeat: true,
    });
  });

  it('valores fuera de rango se rechazan', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-level', layer: SONG_TRACK, level: 1.5 });
    h.send({ type: 'set-filter', layer: SONG_TRACK, amount: -1 });
    h.send({ type: 'set-mute', layer: SONG_TRACK, muted: true });
    h.send({ type: 'set-song-repeat', repeat: 1 as unknown as boolean });
    expect(h.noticesOf('rejected')).toHaveLength(4);
  });
});

describe('una canción que llega a trozos', () => {
  const frames = 6 * SONG_PAGE_FRAMES + 500;
  const whole = songPages(frames, tone(220, 0.4));

  it('suena igual que si hubiera llegado entera', () => {
    const [once, apart] = [true, false].map((complete) => {
      const h = new Harness({ sampleRate: RATE });
      const pages = complete ? whole : whole.slice(0, 2);
      const song = songData(frames, tone(220, 0.4), { bpm: 90, pages });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      const parts: Float32Array[] = [];
      for (let p = 2; p < whole.length; p++) {
        parts.push(h.render(48_000).left);
        if (!complete) h.send({ type: 'append-song', serial: song.serial, pages: [whole[p]!] });
      }
      parts.push(h.render(48_000).left);
      expect(h.status().song.loaded).toBeCloseTo(frames / RATE, 9);
      return parts;
    });
    expect(apart).toEqual(once);
  });

  it('si no llega a tiempo, se apaga sin clic y vuelve en su sitio cuando hay música', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(frames, tone(220, 0.4), { bpm: 90, pages: whole.slice(0, 1) });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    const own = maxJump(h.render(RATE).right);
    const starved = h.render(RATE);
    expect(maxJump(starved.right)).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
    expect(peak(starved.left, RATE / 2)).toBe(0);
    // Con menos de un segundo por delante, espera; con más, vuelve.
    h.send({ type: 'append-song', serial: song.serial, pages: [whole[1]!] });
    expect(peak(h.render(RATE / 10).left)).toBe(0);
    h.send({ type: 'append-song', serial: song.serial, pages: whole.slice(2) });
    const back = h.render(RATE);
    expect(maxJump(back.right)).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
    expect(rms(back.left, RATE / 2)).toBeCloseTo(0.4 * Math.SQRT1_2, 2);
    expect(h.status().song.position).toBeCloseTo(3.1, 6);
  });

  it('unas páginas que no cuadran se rechazan, y las de una canción que ya no está se ignoran', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(frames, tone(220, 0.4), { pages: whole.slice(0, 1) });
    h.send({ type: 'set-song', song });
    h.send({ type: 'append-song', serial: song.serial, pages: [new Int16Array(7)] });
    h.send({ type: 'append-song', serial: song.serial, pages: 3 as unknown as Int16Array[] });
    expect(h.noticesOf('rejected')).toHaveLength(2);
    h.send({ type: 'append-song', serial: song.serial + 1000, pages: [whole[1]!] });
    expect(h.noticesOf('rejected')).toHaveLength(2);
    expect(h.status().song.loaded).toBeCloseTo(SONG_PAGE_FRAMES / RATE, 9);
  });
});
