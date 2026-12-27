// Tocar y grabar encima de una canción: las tomas se quedan en su compás, el tempo de un archivo se
// marca sin cambiar cómo suena, «Marcar el 1» coloca los bucles, y la sesión y la memoria la cuentan.
import { describe, expect, it } from 'vitest';
import { LAYER_COUNT, LIMITER_CEILING, SONG_TRACK } from './constants';
import { renderOffline } from './offline';
import {
  constantSound,
  exportState,
  Harness,
  loopFrames,
  maxJump,
  peak,
  seededRandom,
  songData,
  songPages,
  sound,
  type CommandBody,
} from './test-harness';

const RATE = 48_000;
const CLICK_TOLERANCE = 0.01;
const BEAT = 32_000;
const BAR = 4 * BEAT;

const tone =
  (hz: number, amplitude: number, rate = RATE) =>
  (frame: number): number =>
    amplitude * Math.sin((2 * Math.PI * hz * frame) / rate);

/** Una señal de entrada que dice en qué muestra se grabó: un diente de sierra muy lento. */
const clock = (frame: number): number => (frame % 480_000) / 480_000;

const record: CommandBody = { type: 'record', layer: 0, bars: 0, countIn: false, fitTempo: true };

/** Una canción a 90 BPM sonando, con el transporte a `beats` pulsos de su principio. */
function playing(beats: number, change: Parameters<typeof songData>[2] = {}): Harness {
  const h = new Harness({ sampleRate: RATE });
  h.send({ type: 'set-song', song: songData(100 * RATE, () => 0, { bpm: 90, ...change }) });
  h.send({ type: 'play' });
  h.render(beats * BEAT);
  return h;
}

describe('la primera toma libre sobre una canción con tempo', () => {
  it('se cierra en compases enteros, sin cambiar el tempo ni mover la canción', () => {
    for (const [pressed, bars] of [
      [1.1, 1],
      [1.9, 2],
      [2.4, 2],
      [0.3, 1],
    ] as const) {
      const h = playing(5.25);
      h.send(record);
      h.render(Math.round(pressed * BAR), clock);
      h.send(record);
      h.render(2 * BAR, clock);
      const [notice] = h.noticesOf('take-committed');
      expect(notice).toMatchObject({ layer: 0, value: bars * BAR });
      expect(h.noticesOf('tempo-fitted')).toHaveLength(0);
      const content = h.core.layerContent(0)!;
      expect(content.lengthBeats).toBe(4 * bars);
      // Empieza en el pulso en el que se pulsó, dentro de su vuelta.
      expect(content.offsetBeats).toBeCloseTo(5.25 % (4 * bars), 9);
      expect(h.core.bpm).toBe(90);
      const status = h.status();
      expect(status.song.position).toBeCloseTo((status.beat * 60) / 90, 6);
    }
  });

  it('cerrada tarde, queda igual que cerrada justo a tiempo', () => {
    const [exact, late] = [BAR, BAR + 40_000].map((length) => {
      const h = playing(4);
      h.send({ type: 'set-latency', frames: 960 }).send(record);
      h.render(length, clock);
      h.send(record);
      h.render(2 * BAR, clock);
      const content = h.core.layerContent(0)!;
      return content.data.slice(0, content.frames);
    });
    expect(late).toHaveLength(BAR);
    let worst = 0;
    for (let i = 0; i < BAR; i++) worst = Math.max(worst, Math.abs(late![i]! - exact![i]!));
    expect(worst).toBeLessThan(1e-6);
  });

  it('cerrada pronto, sigue grabando hasta el final del compás', () => {
    const h = playing(4);
    h.send(record);
    h.render(BAR - 40_000, clock);
    h.send(record);
    h.render(20_000, clock);
    expect(h.status().recording).toBe('recording');
    // Volver a pulsar mientras se completa no la corta.
    h.send(record);
    h.render(BAR, clock);
    const content = h.core.layerContent(0)!;
    expect(content.frames).toBe(BAR);
    // Hay sonido hasta el final: 4 pulsos después de empezar, en la muestra 8 × 32 000 de la entrada.
    const latency = h.core.outputLatency;
    expect(content.data[BAR - 1000]!).toBeCloseTo(clock(2 * BAR - 1000 + latency), 4);
  });

  it('al pausar se corta ahí y el resto del compás queda en silencio', () => {
    const h = playing(4);
    h.send(record);
    h.render(BAR - 50_000, () => 0.25);
    h.send({ type: 'pause' });
    h.render(RATE, () => 0.25);
    const content = h.core.layerContent(0)!;
    expect(content.frames).toBe(BAR);
    expect(content.data[BAR - 51_000]).toBeCloseTo(0.25, 6);
    expect(peak(content.data, BAR - 49_000, BAR)).toBe(0);
  });

  it('al pausar mientras completa su compás, acaba ahí: nada más entra en el bucle', () => {
    for (const type of ['pause', 'stop'] as const) {
      const h = playing(4);
      h.send(record);
      h.render(BAR - 50_000, () => 0.25);
      h.send(record);
      h.render(5000, () => 0.25);
      expect(h.status().recording).toBe('recording');
      h.send({ type });
      h.render(2000, () => 0.25);
      expect(h.status().recording).toBe('idle');
      h.send({ type: 'set-tempo', bpm: 100 });
      expect(h.core.bpm).toBe(100);
      const content = h.core.layerContent(0)!;
      expect(content.frames).toBe(BAR);
      expect(content.data[BAR - 46_000]).toBeCloseTo(0.25, 6);
      expect(peak(content.data, BAR - 44_000, BAR)).toBe(0);
    }
  });

  it('una doble pulsación no graba, y a los 60 s se cierra sola en el último compás que cabe', () => {
    for (const [bpm, beats] of [
      // A 90 BPM, 22 compases son 58,7 s; con 23 se pasaría.
      [90, 88],
      // A 101, un compás no son muestras enteras.
      [101, 100],
    ] as const) {
      const h = playing(4, { bpm });
      h.send(record);
      h.render(1000);
      h.send(record);
      h.render(1000);
      expect(h.noticesOf('take-cancelled')).toEqual([
        expect.objectContaining({ reason: 'too-short' }),
      ]);
      h.send(record);
      h.render(61 * RATE);
      expect(h.core.layerContent(0)!.lengthBeats).toBe(beats);
    }
  });

  it('con cuenta previa, empieza en un compás de la canción', () => {
    const h = playing(5.25);
    h.send({ ...record, countIn: true } as CommandBody);
    h.render(20 * BEAT, clock);
    h.send(record);
    h.render(4 * BAR, clock);
    expect(h.core.layerContent(0)!.offsetBeats).toBe(0);
  });

  it('parar a mitad vuelve al principio y el bucle conserva su sitio en la canción', () => {
    const h = playing(6, { barFrame: 0 });
    h.send(record);
    h.render(BAR, clock);
    h.send({ type: 'stop' });
    h.render(RATE, clock);
    expect(h.core.beat).toBe(0);
    expect(h.core.layerContent(0)!.offsetBeats).toBe(2);
  });
});

describe('grabar sobre un archivo sin tempo', () => {
  it('la toma pone el tempo, la canción sigue sonando igual y desde ahí van juntas', () => {
    const run = (take: boolean): { h: Harness; out: Float32Array } => {
      const h = new Harness({ sampleRate: RATE });
      const song = songData(100 * RATE, tone(220, 0.3), { source: 'file' });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      h.render(3 * RATE);
      if (take) h.send(record);
      const during = h.render(4 * RATE).left;
      if (take) h.send(record);
      const after = h.render(RATE).left;
      const out = new Float32Array(during.length + after.length);
      out.set(during);
      out.set(after, during.length);
      return { h, out };
    };
    const { h, out } = run(true);
    // Ni una muestra distinta de la canción sola: la toma (en silencio) no la ha tocado.
    expect(out).toEqual(run(false).out);
    // 4 s a 90 BPM son 1,5 compases: se ajusta a 2, a 120 BPM.
    const [fitted] = h.noticesOf('tempo-fitted');
    expect(fitted!.value).toBeCloseTo(120, 9);
    const status = h.status();
    expect(status.song.bpm).toBeCloseTo(120, 9);
    expect(status.song.position).toBeCloseTo(8, 6);
    expect(status.beat).toBeCloseTo(10, 6);
    // Su primer compás sale de donde empezó la toma: el segundo 3, con compases de 2 s.
    expect(status.song.barSeconds).toBeCloseTo(1, 6);
    // El dial mueve las dos a la vez.
    h.send({ type: 'set-tempo', bpm: 60 });
    h.render(RATE);
    expect(h.status().song.speed).toBeCloseTo(0.5, 9);
    expect(h.status().song.position).toBeCloseTo(8.5, 6);
  });

  it('si el archivo se acaba durante la toma, pausar y seguir antes de que llegue no lo rebobina', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(5 * RATE, tone(220, 0.3), { source: 'file' });
    h.send({ type: 'set-latency', frames: 14_400 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(3 * RATE);
    h.send(record);
    h.render(3 * RATE);
    expect(h.status().song.ended).toBe(true);
    const { beat } = h.core;
    h.send({ type: 'pause' });
    h.render(2000);
    h.send({ type: 'play' });
    h.render(2000);
    expect(h.status().recording).toBe('recording');
    expect(h.core.beat).toBeGreaterThan(beat);
    h.render(RATE);
    expect(h.noticesOf('take-committed')).toHaveLength(1);
  });

  it('y donde empezó la toma cuenta como un «1»: con otro más adelante, se afina el tempo', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(100 * RATE, () => 0, { source: 'file' }) });
    h.send({ type: 'play' });
    h.render(3 * RATE);
    h.send(record);
    h.render(4 * RATE);
    h.send(record);
    h.render(8 * RATE);
    expect(h.core.bpm).toBeCloseTo(120, 9);
    // Cuatro compases después, el 1 llega un pelo tarde: la canción iba más despacio.
    h.send({ type: 'mark-bar', beat: 16.2 });
    expect(h.core.bpm).toBeCloseTo((120 * 16) / 16.2, 6);
  });

  it('también si se para antes de que la toma acabe de entrar', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(100 * RATE, tone(220, 0.3), { source: 'file' });
    h.send({ type: 'set-latency', frames: 9600 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(3 * RATE);
    h.send(record);
    h.render(4 * RATE);
    h.send({ type: 'stop' });
    h.render(RATE);
    expect(h.noticesOf('take-committed')).toHaveLength(1);
    // La toma empezó en el segundo 3 de la canción: 6 pulsos a 120 BPM antes del pulso 0.
    expect(h.core.bpm).toBeCloseTo(120, 9);
    expect(h.status().song).toMatchObject({ position: 0 });
    expect(h.core.beat).toBeCloseTo(-6, 6);
  });

  it('y si se vuelve a reproducir antes de que entre, la canción sigue por donde va, sin clic', () => {
    const h = new Harness({ sampleRate: RATE });
    const song = songData(100 * RATE, tone(220, 0.3), { source: 'file' });
    h.send({ type: 'set-latency', frames: 14_400 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(3 * RATE);
    h.send(record);
    h.render(4 * RATE);
    h.send({ type: 'stop' });
    h.render(4800);
    h.send({ type: 'play' });
    const { left } = h.render(RATE);
    expect(h.noticesOf('take-committed')).toHaveLength(1);
    expect(h.core.bpm).toBeCloseTo(120, 9);
    // Un segundo desde el principio, con la toma ya dentro: 6 pulsos antes del 0, más los 2 que van.
    expect(h.status().song.position).toBeCloseTo(1, 6);
    expect(h.core.beat).toBeCloseTo(-4, 6);
    expect(maxJump(left)).toBeLessThan(CLICK_TOLERANCE);
  });
});

describe('durante una toma', () => {
  it('no se pone, quita, mueve ni marca otra canción; las páginas siguen llegando', () => {
    const h = new Harness({ sampleRate: RATE });
    const frames = 40 * RATE;
    const pages = songPages(frames, () => 0);
    const song = songData(frames, () => 0, { bpm: 90, pages: pages.slice(0, 5) });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(RATE);
    h.send(record);
    h.render(RATE);
    const locked: CommandBody[] = [
      { type: 'set-song', song: null },
      { type: 'set-song', song: songData(RATE, () => 0) },
      { type: 'restart-song' },
      { type: 'set-song-tempo', bpm: 100 },
      { type: 'mark-bar', beat: 1 },
      { type: 'disc-hold', layer: SONG_TRACK },
      { type: 'set-tempo', bpm: 100 },
    ];
    for (const command of locked) h.send(command);
    expect(h.noticesOf('locked').map((notice) => notice.command)).toEqual(
      locked.map((command) => command.type),
    );
    h.send({ type: 'append-song', serial: song.serial, pages: pages.slice(5) });
    h.send({ type: 'set-level', layer: SONG_TRACK, level: 0.5 });
    h.send({ type: 'set-filter', layer: SONG_TRACK, amount: 0.5 });
    expect(h.status().song).toMatchObject({ loaded: 40, level: 0.5, filter: 0.5 });
  });

  it('si ya ha acabado y se pone «repetir», vuelve en su compás: ni la línea ni el tempo se mueven', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(10 * BEAT, () => 0, { bpm: 90 }) });
    h.send({ type: 'play' });
    h.render(8 * BEAT);
    h.send(record);
    h.render(4.4 * BEAT, clock);
    expect(h.status().song.ended).toBe(true);
    h.send({ type: 'set-song-repeat', repeat: true });
    h.render(BEAT, clock);
    expect(h.core.beat).toBeCloseTo(13.4, 6);
    h.render(3 * BEAT, clock);
    expect(h.status().song).toMatchObject({ ended: false, pending: false, startBeat: 16 });
    h.send(record);
    h.render(BAR, clock);
    // Dos compases, y cada muestra donde se tocó.
    const content = h.core.layerContent(0)!;
    expect(content).toMatchObject({ frames: 2 * BAR, lengthBeats: 8, offsetBeats: 0 });
    const latency = h.core.outputLatency;
    expect(content.data[BAR]!).toBeCloseTo(clock(3 * BAR + latency), 4);
  });

  it('una canción que esperaba no se lleva la línea de tiempo ni cambia el tempo', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) }).send({ type: 'play' });
    h.render(BEAT);
    h.send({ type: 'set-song', song: songData(100 * RATE, () => 0, { bpm: 120 }) });
    h.render(BEAT / 2);
    // Se borra el bucle al que esperaba y se graba, sin dejar pasar ni un bloque.
    h.send({ type: 'clear-layer', layer: 0 }).send(record);
    h.render(3 * BEAT, clock);
    expect(h.core.bpm).toBe(90);
    expect(h.core.beat).toBeCloseTo(4.5, 6);
    // Ha entrado en su compás, al tempo que había.
    expect(h.status().song).toMatchObject({ pending: false, startBeat: 4 });
    // Y desde ahí manda ella: la toma se queda en compases enteros, también a los 60 s.
    h.render(61 * RATE, clock);
    expect(h.core.layerContent(0)!.lengthBeats).toBe(88);
    expect(h.core.layerContent(0)!.frames).toBe(22 * BAR);
  });

  it('la que esperaba no se cuela entre el cierre de la toma y su entrada: va detrás, en su compás', () => {
    // Lo que dura la toma, en segundos, y lo que tarda en llegar por la latencia.
    for (const [seconds, latency] of [
      [1.1, 0],
      [1.3, 4800],
      [2.2, 14_400],
    ] as const) {
      for (const type of ['record', 'pause', 'stop'] as const) {
        const h = new Harness({ sampleRate: RATE });
        h.send({ type: 'set-latency', frames: latency });
        h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) });
        h.send({ type: 'play' });
        h.render(BEAT / 2);
        h.send({ type: 'set-song', song: songData(100 * RATE, () => 0, { bpm: 120 }) });
        // Entraría en el pulso 8, justo después de cerrar.
        const take = Math.round(seconds * RATE);
        h.renderUntil(8 * BEAT - 128 - take);
        h.send({ type: 'clear-layer', layer: 0 }).send(record);
        h.render(take, () => 0.25);
        expect(h.status().song.pending).toBe(true);
        h.send(type === 'record' ? record : { type });
        h.render(latency + 1000, () => 0.25);
        const content = h.core.layerContent(0)!;
        // Manda la toma: dura lo que se ha tocado, y suena a su velocidad.
        expect(content.frames).toBe(take);
        expect(content.lengthBeats).toBeGreaterThanOrEqual(4);
        expect(h.core.bpm).toBeCloseTo((content.lengthBeats * 60) / seconds, 6);
        // La canción se queda con ese tempo y entra en su compás. Con todo parado, ya está puesta, y
        // «Reproducir» la empieza con el bucle.
        if (type === 'record') h.render(2 * content.lengthBeats * RATE);
        const { song } = h.status();
        expect(song).toMatchObject({ present: true, pending: false, bpm: 120 });
        expect(song.startBeat % 4).toBeCloseTo(0, 6);
        expect(song.speed).toBeCloseTo(h.core.bpm / 120, 6);
        if (type !== 'record') expect(h.core.beat).toBeCloseTo(song.startBeat, 9);
      }
    }
  });

  it('sobre un bucle, la que esperaba entra a su hora aunque la toma se acabe de cerrar', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-latency', frames: 14_400 });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) }).send({ type: 'play' });
    h.render(BEAT);
    h.send({ type: 'set-song', song: songData(100 * RATE, () => 0, { bpm: 120 }) });
    h.send({ ...record, layer: 1 });
    h.renderUntil(8 * BEAT - 1000);
    h.send({ ...record, layer: 1 });
    h.render(2000);
    expect(h.status().recording).toBe('recording');
    expect(h.status().song).toMatchObject({ pending: false, startBeat: 8 });
  });

  it('si la canción acaba antes, la toma sigue y el transporte no se para', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-song', song: songData(3 * RATE, tone(220, 0.3), { bpm: 90 }) });
    h.send({ type: 'play' });
    h.render(RATE);
    h.send(record);
    h.render(4 * RATE, clock);
    expect(h.status().song.ended).toBe(true);
    expect(h.core.transportState).toBe('playing');
    // Si se cancela y no queda nada que suene, se para.
    h.send({ type: 'cancel-recording' });
    h.render(RATE / 10);
    expect(h.core.transportState).toBe('stopped');
  });
});

describe('el tempo y el 1 de un archivo', () => {
  /** Un archivo con un impulso en cada pulso de `bpm`, que empieza `lead` muestras tarde. */
  const clicks = (bpm: number, lead: number) => {
    const every = (60 * RATE) / bpm;
    return (frame: number): number => {
      const beat = Math.round((frame - lead) / every);
      return Math.round(lead + beat * every) === frame ? 0.5 : 0;
    };
  };
  const loopOf = (bpm: number) => {
    const frames = loopFrames(8, RATE, bpm);
    return sound('pulsos', frames, 8, (i) =>
      (Math.round((i * 8) / frames) * frames) / 8 === i ? 0.4 : 0,
    );
  };
  const onsets = (signal: Float32Array, level: number): number[] => {
    const found: number[] = [];
    for (let i = 0; i < signal.length; i++) {
      if (Math.abs(signal[i]!) > level && i - (found.at(-1) ?? -1000) >= 1000) found.push(i);
    }
    return found;
  };

  it('marcar el tempo no cambia cómo suena; después, el dial la mueve', () => {
    const run = (tap: boolean): Float32Array => {
      const h = new Harness({ sampleRate: RATE });
      const song = songData(60 * RATE, tone(220, 0.3), { source: 'file' });
      h.send({ type: 'set-song', song }).send({ type: 'play' });
      h.render(2 * RATE);
      if (tap) h.send({ type: 'set-song-tempo', bpm: 104.3 });
      const { left } = h.render(2 * RATE);
      if (tap) {
        expect(h.core.bpm).toBe(104.3);
        expect(h.status().song).toMatchObject({ bpm: 104.3, speed: 1 });
        h.send({ type: 'set-tempo', bpm: 208.6 });
        h.render(RATE);
        expect(h.status().song.speed).toBeCloseTo(2, 9);
        // Marcar otra vez, ya al doble: el tempo que se oye es el del transporte.
        h.send({ type: 'set-song-tempo', bpm: 200 });
        expect(h.status().song.speed).toBeCloseTo(2, 9);
        expect(h.status().song.bpm).toBeCloseTo(100, 9);
      }
      return left;
    };
    expect(run(true)).toEqual(run(false));
  });

  it('marcar el 1 coloca los bucles sobre la canción, que no se mueve', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: loopOf(90) });
    h.send({ type: 'set-pan', layer: 0, pan: -1 }).send({ type: 'set-tempo', bpm: 100 });
    const lead = 20_000;
    const file = clicks(100, lead);
    const song = songData(60 * RATE, file, { source: 'file', level: 0.5 });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(5 * RATE);
    h.send({ type: 'set-song-tempo', bpm: 100 });
    // Se marca el pulso en el que sonó el impulso 8 de la canción.
    const { beat, song: status } = h.status();
    const every = (60 * RATE) / 100;
    const marked = beat + ((lead + 8 * every) / RATE - status.position) * (100 / 60);
    h.send({ type: 'mark-bar', beat: marked });
    const { left, right } = h.render(10 * RATE);
    const track = onsets(right, 0.1);
    const loop = onsets(left, 0.3);
    expect(track.length).toBeGreaterThan(12);
    for (const at of track) expect(loop.some((x) => Math.abs(x - at) <= 2)).toBe(true);
    // La canción sigue exactamente donde estaba.
    expect(h.status().song.position).toBeCloseTo(15, 6);
    expect(h.status().song.barSeconds).toBeCloseTo(lead / RATE, 4);
  });

  it('los bucles pasan a su sitio con un fundido, sin clic', () => {
    const h = new Harness({ sampleRate: RATE });
    const frames = loopFrames(8, RATE);
    const cycles = 1172;
    h.send({
      type: 'set-sound',
      layer: 0,
      sound: sound('seno', frames, 8, (i) => 0.5 * Math.sin((2 * Math.PI * cycles * i) / frames)),
    });
    h.send({ type: 'set-song', song: songData(60 * RATE, () => 0, { source: 'file', bpm: 90 }) });
    h.send({ type: 'play' });
    const own = maxJump(h.render(RATE).left);
    for (const beat of [1.37, 0.61, 2.9]) {
      h.send({ type: 'mark-bar', beat });
      expect(maxJump(h.render(RATE).left)).toBeLessThanOrEqual(own + CLICK_TOLERANCE);
    }
  });

  it('con un segundo 1 más adelante, afina el tempo de las pulsaciones', () => {
    const h = new Harness({ sampleRate: RATE });
    const file = clicks(123.4, 0);
    const song = songData(120 * RATE, file, { source: 'file' });
    h.send({ type: 'set-song', song }).send({ type: 'play' });
    h.render(10 * RATE);
    // Pulsaciones con un 1,2 % de error.
    h.send({ type: 'set-song-tempo', bpm: 124.9 });
    const every = 60 / 123.4;
    const mark = (index: number): void => {
      const { beat, bpm, song: status } = h.status();
      h.send({ type: 'mark-bar', beat: beat + (index * every - status.position) * (bpm / 60) });
    };
    mark(16);
    expect(h.core.bpm).toBeCloseTo(124.9, 9);
    h.render(20 * RATE);
    mark(56);
    expect(h.core.bpm).toBeCloseTo(123.4, 3);
    expect(h.status().song.bpm).toBeCloseTo(123.4, 3);
    expect(h.status().song.speed).toBeCloseTo(1, 9);
    expect(h.status().song.position).toBeCloseTo(30, 6);
    // Un compás de la canción más tarde, el pulso sigue siendo de compás.
    h.render(60 * RATE);
    const { beat, song: status } = h.status();
    const at = beat + (180 * every - status.position) * (123.4 / 60);
    expect(Math.abs(at / 4 - Math.round(at / 4))).toBeLessThan(1e-3);
    // Una marca que no cuadra (otro pulso del compás) no toca el tempo: solo recoloca.
    mark(181.5);
    expect(h.core.bpm).toBeCloseTo(123.4, 3);
  });

  it('en una canción incluida, elige uno de sus pulsos y no toca el tempo', () => {
    const h = playing(6, { barFrame: BEAT / 2 });
    const { beat } = h.status();
    expect(beat).toBeCloseTo(5.5, 9);
    // Se marca, con prisa, el tercer pulso del segundo compás.
    h.send({ type: 'mark-bar', beat: 5.2 });
    expect(h.status().beat).toBeCloseTo(4.5, 9);
    expect(h.status().song).toMatchObject({ position: 6 * (2 / 3), bpm: 90, speed: 1 });
    expect(h.status().song.barSeconds).toBeCloseTo((1.5 * 2) / 3, 9);
    h.render(40 * BEAT);
    // Y mucho después, otra vez el mismo, tarde; y una vez más, pronto.
    for (const beat of [44.3, 43.8]) {
      h.send({ type: 'mark-bar', beat });
      expect(h.status().beat).toBeCloseTo(44.5, 9);
    }
    expect(h.core.bpm).toBe(90);
  });

  it('sin canción, con el disco agarrado o fuera de ella, se rechaza', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'mark-bar', beat: 0 }).send({ type: 'set-song-tempo', bpm: 100 });
    h.send({ type: 'restart-song' });
    expect(h.noticesOf('rejected').map((notice) => notice.reason)).toEqual([
      'empty',
      'empty',
      'empty',
    ]);
    h.send({ type: 'set-song', song: songData(RATE, () => 0, { bpm: 90 }) });
    h.send({ type: 'mark-bar', beat: 100 }).send({ type: 'mark-bar', beat: Number.NaN });
    h.send({ type: 'set-song-tempo', bpm: 300 }).send({ type: 'set-song-tempo', bpm: Number.NaN });
    h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'mark-bar', beat: 0 });
    expect(
      h
        .noticesOf('rejected')
        .map((notice) => notice.reason)
        .slice(3),
    ).toEqual(['range', 'range', 'range', 'range', 'disc']);
  });
});

describe('sesiones y memoria', () => {
  it('cargar una sesión quita la canción, y la que llega detrás entra con ella, en su sitio', () => {
    const h = playing(4);
    const session = exportState(new Harness({ sampleRate: RATE }).core);
    h.send({ type: 'load-session', session: { ...session, bpm: 100 } });
    const song = songData(20 * RATE, () => 0, {
      bpm: 80,
      startBeat: -1.5,
      level: 0.3,
      repeat: true,
    });
    h.send({ type: 'set-song', song: { ...song, id: 'nueva', pages: song.pages.slice(0, 4) } });
    h.send({ type: 'append-song', serial: song.serial, pages: song.pages.slice(4) });
    h.render(RATE / 10);
    const status = h.status();
    expect(status.song).toMatchObject({ id: 'nueva', level: 0.3, repeat: true, startBeat: -1.5 });
    expect(status.song).toMatchObject({ position: 0, loaded: 20 });
    expect(h.core.beat).toBe(-1.5);
    h.send({ type: 'reset' });
    h.render(RATE / 10);
    // Todo vuelve a su punto de partida: también el volumen y «repetir», que se quedan al quitarla.
    expect(h.status().song).toMatchObject({ present: false, level: 0.8, repeat: false });
    expect(h.core.beat).toBe(0);
  });

  it('quitarla mientras la sesión espera también la quita', () => {
    const h = playing(4);
    h.send({ type: 'reset' });
    h.send({ type: 'set-song', song: songData(RATE, () => 0) });
    h.send({ type: 'set-song', song: null });
    h.render(RATE / 10);
    expect(h.status().song.present).toBe(false);
  });

  it('su memoria cuenta entera desde que se pone y se suelta al quitarla', () => {
    const h = new Harness({ sampleRate: RATE });
    const empty = h.core.memoryInUse;
    const frames = 60 * RATE;
    h.send({ type: 'set-song', song: songData(frames, () => 0, { pages: [] }) });
    expect(h.core.memoryInUse - empty).toBe(4 * frames);
    h.send({ type: 'play' });
    h.render(RATE);
    h.send({ type: 'set-song', song: songData(frames, () => 0, { pages: [], id: 'otra' }) });
    // Mientras se cruzan, las dos.
    expect(h.core.memoryInUse - empty).toBe(8 * frames);
    h.render(RATE);
    expect(h.core.memoryInUse - empty).toBe(4 * frames);
    h.send({ type: 'set-song', song: null });
    h.render(RATE);
    expect(h.core.memoryInUse).toBe(empty);
  });

  it('la que espera su compás también cuenta, además de la que suena', () => {
    const h = new Harness({ sampleRate: RATE });
    h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0) }).send({ type: 'play' });
    const empty = h.core.memoryInUse;
    const frames = 60 * RATE;
    h.send({ type: 'set-song', song: songData(frames, () => 0, { pages: [], bpm: 90 }) });
    h.render(9 * BEAT);
    expect(h.core.memoryInUse - empty).toBe(4 * frames);
    h.send({ type: 'set-song', song: songData(frames, () => 0, { pages: [], bpm: 90 }) });
    expect(h.status().song.pending).toBe(true);
    expect(h.core.memoryInUse - empty).toBe(8 * frames);
  });

  it('si no cabe, suelta el deshacer más antiguo; si ni así, se rechaza', () => {
    const h = new Harness({ sampleRate: RATE, memoryBudgetBytes: 20_000_000 });
    for (const value of [0.1, 0.2, 0.3]) {
      h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, value, 32) });
    }
    expect(h.status().layers[0]!.undo).toBe(3);
    h.send({ type: 'set-song', song: songData(80 * RATE, () => 0, { pages: [] }) });
    expect(h.status().song.present).toBe(true);
    expect(h.status().layers[0]!.undo).toBe(0);
    h.send({ type: 'set-song', song: songData(200 * RATE, () => 0, { pages: [] }) });
    expect(h.noticesOf('rejected')[0]).toMatchObject({ command: 'set-song', reason: 'no-memory' });
  });

  it('la sesión que se copia lleva la canción sin copiarla', () => {
    const h = playing(4, { barFrame: 3200, level: 0.7, filter: 0.2 });
    const { song } = h.core.snapshot();
    expect(song).toMatchObject({ startBeat: -0.1, level: 0.7, filter: 0.2 });
    expect(song!.content).toBe(h.core.songContent);
    h.send({ type: 'set-song', song: null });
    expect(h.core.snapshot().song).toBeNull();
    // La exportación de los bucles no la necesita.
    expect(() => renderOffline(exportState(h.core), 1000)).not.toThrow();
  });
});

describe('el resultado no depende del bloque y nada lo rompe', () => {
  it('con cualquier tamaño de bloque suena lo mismo', () => {
    const worst = (bpm: number): number => {
      const outputs = [128, 477, 31].map((block) => {
        const h = new Harness({ sampleRate: RATE });
        h.send({ type: 'set-sound', layer: 0, sound: constantSound(RATE, 0.1) });
        const song = songData(RATE, tone(500, 0.4), { bpm: 97, repeat: true, barFrame: 1234 });
        h.send({ type: 'set-song', song }).send({ type: 'set-tempo', bpm }).send({ type: 'play' });
        h.render(1.7 * RATE, undefined, block);
        h.send({ type: 'disc-hold', layer: SONG_TRACK }).send({ type: 'disc-move', turns: 0.1 });
        h.render(5001, undefined, block);
        h.send({ type: 'disc-release' }).send({ type: 'set-tempo', bpm: 97 });
        return h.render(2.3 * RATE, undefined, block).left;
      });
      let most = 0;
      for (const other of outputs.slice(1)) {
        for (let i = 0; i < other.length; i++) {
          most = Math.max(most, Math.abs(other[i]! - outputs[0]![i]!));
        }
      }
      return most;
    };
    expect(worst(101)).toBeLessThan(1e-6);
    // Al apagarse, el filtro contra el aliasing se rediseña a pasos, uno por bloque (como en las
    // capas): −80 dB durante 10 ms.
    expect(worst(125)).toBeLessThan(1e-4);
  });

  it('ninguna mezcla de comandos da un NaN, se pasa del techo o lanza un error', () => {
    const rate = 16_000;
    for (let seed = 1; seed <= 6; seed++) {
      const random = seededRandom(seed);
      const h = new Harness({ sampleRate: rate });
      const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
      let late: { serial: number; pages: readonly Int16Array[] } | null = null;
      const put = (): CommandBody => {
        const frames = Math.round((0.2 + 6 * random()) * rate);
        const song = songData(frames, tone(200 + 3000 * random(), 0.7, rate), {
          bpm: pick([0, 30, 67.5, 90, 200]),
          barFrame: Math.floor(random() * frames),
          repeat: random() < 0.5,
          filter: pick([0, 0, 0.4, 1]),
        });
        const some = Math.floor(random() * (song.pages.length + 1));
        late = { serial: song.serial, pages: song.pages.slice(some) };
        return { type: 'set-song', song: { ...song, pages: song.pages.slice(0, some) } };
      };
      const commands: (() => CommandBody)[] = [
        put,
        () => ({ type: 'set-song', song: null }),
        () => (late ? { type: 'append-song', ...late } : { type: 'play' }),
        () => ({ type: 'restart-song' }),
        () => ({ type: 'set-song-repeat', repeat: random() < 0.5 }),
        () => ({ type: 'set-song-tempo', bpm: 40 + 200 * random() }),
        () => ({ type: 'mark-bar', beat: h.core.beat - 2 * random() }),
        () => ({ type: 'play' }),
        () => ({ type: 'play' }),
        () => ({ type: 'pause' }),
        () => ({ type: 'stop' }),
        () => ({ type: 'set-tempo', bpm: 40 + 200 * random() }),
        () => ({ type: 'disc-hold', layer: pick([0, SONG_TRACK, SONG_TRACK]) }),
        () => ({ type: 'disc-move', turns: 6 * random() - 3 }),
        () => ({ type: 'disc-release' }),
        () => ({ type: 'set-level', layer: SONG_TRACK, level: random() }),
        () => ({ type: 'set-filter', layer: SONG_TRACK, amount: random() }),
        () => ({ type: 'set-sound', layer: pick([0, 1]), sound: constantSound(rate, 0.3) }),
        () => ({ type: 'clear-layer', layer: pick([0, 1]) }),
        () => ({ ...record, bars: pick([0, 0, 1, 2]), countIn: random() < 0.3 }) as CommandBody,
        () => record,
        () => ({ type: 'undo', layer: 0 }),
        () => ({ type: 'reset' }),
        () => ({ type: 'standby' }),
      ];
      for (let step = 0; step < 400; step++) {
        h.send(pick(commands)());
        const { left, right } = h.render(Math.floor(random() * 6000), () => random() - 0.5, 128);
        for (const out of [left, right]) {
          for (const x of out) {
            if (!(Math.abs(x) <= LIMITER_CEILING + 1e-6)) {
              throw new Error(`Muestra ${x} en el paso ${step} de la semilla ${seed}`);
            }
          }
        }
        const { song, layers } = h.status();
        expect(layers).toHaveLength(LAYER_COUNT);
        expect(Number.isFinite(song.position) && Number.isFinite(song.startBeat)).toBe(true);
        expect(song.position).toBeGreaterThanOrEqual(0);
        expect(song.position).toBeLessThanOrEqual(song.duration);
        expect(Number.isFinite(h.core.beat)).toBe(true);
      }
    }
  });
});
