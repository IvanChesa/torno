// La platina: cuándo empieza a sonar una canción que se va renderizando, cómo le llegan las páginas
// al núcleo, y qué pasa al cambiar de idea, durante una toma o si algo falla.
import { SONG_PAGE_FRAMES, SONG_TRACK } from '../core/constants';
import {
  PROTOCOL_VERSION,
  type CoreCommandBody,
  type CoreStatus,
  type Notice,
  type SynthWorkerRequest,
} from '../core/protocol';
import type { SavedSong } from '../files/torno-format';
import {
  leadProgress,
  SongDeck,
  SongError,
  songName,
  type ReadySong,
  type SongLoading,
  type SongOptions,
} from './song-deck';

const RATE = 48_000;

describe('la ventaja para empezar a sonar', () => {
  it('si el render va más deprisa que la música, bastan dos segundos', () => {
    expect(leadProgress(120, 0, 0, 1)).toBe(0);
    expect(leadProgress(120, 1, 0.1, 1)).toBe(0.5);
    expect(leadProgress(120, 2, 0.2, 1)).toBe(1);
    // Al triple de velocidad, el render (a 10×) sigue yendo sobrado.
    expect(leadProgress(120, 2, 0.2, 3)).toBe(1);
  });

  it('si va más despacio, la ventaja dura hasta que el render acaba', () => {
    // A 0,5 s de música por segundo (se cuenta con 0,35), hacen falta 78 de los 120.
    expect(leadProgress(120, 39, 78, 1)).toBeCloseTo(0.5, 9);
    expect(leadProgress(120, 77.9, 155.8, 1)).toBeLessThan(1);
    expect(leadProgress(120, 78.1, 156.2, 1)).toBe(1);
    // Y con 78 le sobra: aunque el render se quede en 0,35, la música no lo alcanza.
    for (let t = 0; t <= 120; t++) expect(Math.min(120, 78 + 0.35 * t)).toBeGreaterThanOrEqual(t);
  });

  it('una canción entera está lista, dure lo que dure', () => {
    expect(leadProgress(1.5, 0.75, 0.1, 1)).toBe(0.5);
    expect(leadProgress(1.5, 1.5, 9, 1)).toBe(1);
    expect(leadProgress(100, 100, 1000, 8)).toBe(1);
  });
});

/** Un worker que no hace nada: el test contesta por él. */
class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { preventDefault(): void }) => void) | null = null;
  request!: SynthWorkerRequest;
  terminated = false;

  postMessage(request: SynthWorkerRequest): void {
    this.request = request;
  }

  terminate(): void {
    this.terminated = true;
  }

  reply(response: Record<string, unknown>): void {
    this.onmessage?.({ data: { v: PROTOCOL_VERSION, id: this.request.id, ...response } });
  }

  head(pages: number, bpm = 90): void {
    this.reply({ type: 'song', frames: pages * SONG_PAGE_FRAMES, bpm, barFrame: 28_800 });
  }

  /** La página siguiente (1,37 s), a los `seconds` de empezar. */
  page(seconds: number): void {
    const page = new Int16Array(2 * SONG_PAGE_FRAMES);
    this.reply({ type: 'song-page', page, renderMs: 1000 * seconds });
  }
}

const options: SongOptions = { level: 0.8, filter: 0, repeat: false, play: true };

/** La platina con un motor de mentira, que apunta lo que recibe. */
function setup() {
  const workers: FakeWorker[] = [];
  let sent: CoreCommandBody[] = [];
  const loading: (SongLoading | null)[] = [];
  const errors: string[] = [];
  const missing: (string | null)[] = [];
  const host = { free: true, speed: 1 };
  const deck = new SongDeck(
    {
      send: (command) => sent.push(command),
      canSetSong: () => host.free,
      songSpeed: () => host.speed,
      onLoading: (value) => loading.push(value),
      onMissing: (song) => missing.push(song && song.id),
      onError: (code) => errors.push(code),
    },
    () => {
      const worker = new FakeWorker();
      workers.push(worker);
      return worker as unknown as Worker;
    },
  );
  return {
    deck,
    workers,
    loading,
    errors,
    missing,
    host,
    /** Lo que se ha enviado al núcleo desde la última vez que se miró. */
    take(): CoreCommandBody[] {
      const commands = sent;
      sent = [];
      return commands;
    },
    /** Un estado del núcleo con la canción `serial` y estos avisos. */
    status(serial: number, ...notices: Partial<Notice>[]): void {
      deck.onStatus({
        song: { serial },
        notices: notices.map((notice) => ({ command: 'set-song', reason: 'none', ...notice })),
        noticeCount: notices.length,
      } as unknown as CoreStatus);
    },
  };
}

/** La canción de un `set-song`, comprobando que es lo que hay en ese sitio. */
function songOf(command: CoreCommandBody | undefined) {
  if (command?.type !== 'set-song' || !command.song) throw new Error('no es una canción');
  return command.song;
}

const pagesOf = (command: CoreCommandBody | undefined) =>
  command?.type === 'append-song' ? command.pages.length : 0;

describe('una canción incluida', () => {
  it('suena en cuanto lleva ventaja, y lo demás va llegando detrás', () => {
    const { deck, workers, loading, errors, status, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    const worker = workers[0]!;
    expect(worker.request).toMatchObject({ type: 'render-song', song: 'candil', sampleRate: RATE });
    worker.head(4);
    worker.page(0.1);
    expect(take()).toEqual([]);
    expect(deck.loading).toEqual({ source: 'library', id: 'candil', progress: 0.6826666666666666 });
    worker.page(0.2);
    const [first, second, ...rest] = take();
    expect(rest).toEqual([]);
    expect(songOf(first)).toMatchObject({
      id: 'candil',
      source: 'library',
      frames: 4 * SONG_PAGE_FRAMES,
      bpm: 90,
      barFrame: 28_800,
      gain: 1,
      level: 0.8,
      filter: 0,
      repeat: false,
      startBeat: null,
    });
    expect(songOf(first).pages).toHaveLength(2);
    expect(second).toEqual({ type: 'play' });
    // Sigue preparándose hasta que el núcleo dice que la tiene.
    const { serial } = songOf(first);
    status(serial - 1);
    expect(loading.at(-1)).not.toBeNull();
    status(serial);
    expect(loading.map((value) => value && value.progress)).toEqual([
      0,
      expect.any(Number),
      1,
      null,
    ]);
    expect(deck.loading).toBeNull();
    worker.page(0.3);
    expect(worker.terminated).toBe(false);
    worker.page(0.4);
    expect(take().map(pagesOf)).toEqual([1, 1]);
    expect(worker.terminated).toBe(true);
    expect(errors).toEqual([]);
  });

  it('con bucles más rápidos que ella, espera a tener la ventaja que toca', () => {
    const { deck, workers, host, take } = setup();
    host.speed = 2;
    deck.loadLibrary('elisa', RATE, options);
    workers[0]!.head(4);
    // Justo a la velocidad de la música: al doble, no llegaría.
    for (const seconds of [1.37, 2.73]) workers[0]!.page(seconds);
    expect(take()).toEqual([]);
    workers[0]!.page(4.1);
    expect(take()).toHaveLength(2);
  });

  it('elegir otra antes de que suene deja la primera', () => {
    const { deck, workers, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    workers[0]!.head(2);
    workers[0]!.page(0.1);
    deck.loadLibrary('ronda', RATE, options);
    expect(workers[0]!.terminated).toBe(true);
    // Lo que llegue tarde de la primera no cuenta.
    workers[0]!.page(0.2);
    expect(take()).toEqual([]);
    expect(deck.loading?.id).toBe('ronda');
    workers[1]!.head(2);
    for (const seconds of [0.1, 0.2]) workers[1]!.page(seconds);
    expect(songOf(take()[0]).id).toBe('ronda');
  });

  it('la que suena sigue llegando hasta que entra la siguiente', () => {
    const { deck, workers, status, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    workers[0]!.head(9);
    for (const seconds of [0.1, 0.2]) workers[0]!.page(seconds);
    status(songOf(take()[0]).serial);
    deck.loadLibrary('ronda', RATE, options);
    workers[0]!.page(0.3);
    expect(take().map(pagesOf)).toEqual([1]);
    workers[1]!.head(9);
    for (const seconds of [0.1, 0.2]) workers[1]!.page(seconds);
    expect(workers[0]!.terminated).toBe(false);
    status(songOf(take()[0]).serial);
    expect(workers[0]!.terminated).toBe(true);
    expect(workers[1]!.terminated).toBe(false);
  });

  it('si la siguiente se cancela, la que suena no se entera', () => {
    const { deck, workers, loading, status, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    workers[0]!.head(9);
    for (const seconds of [0.1, 0.2]) workers[0]!.page(seconds);
    status(songOf(take()[0]).serial);
    deck.loadLibrary('ronda', RATE, options);
    deck.cancel();
    expect(workers[1]!.terminated).toBe(true);
    expect(loading.at(-1)).toBeNull();
    workers[0]!.page(0.3);
    expect(take().map(pagesOf)).toEqual([1]);
    // Cancelar sin nada que cancelar no avisa de nada.
    const events = loading.length;
    deck.cancel();
    expect(loading).toHaveLength(events);
  });

  it('lo que se toca mientras se prepara vale para ella', () => {
    const { deck, workers, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    for (const command of [
      { type: 'set-level', layer: SONG_TRACK, level: 0.3 },
      { type: 'set-filter', layer: SONG_TRACK, amount: 0.6 },
      { type: 'set-level', layer: 0, level: 0.1 },
      { type: 'set-filter', layer: 0, amount: 0.1 },
      { type: 'set-song-repeat', repeat: true },
      { type: 'pause' },
    ] satisfies CoreCommandBody[]) {
      deck.onCommand(command);
    }
    workers[0]!.head(1);
    workers[0]!.page(0.1);
    const commands = take();
    expect(commands).toHaveLength(1);
    expect(songOf(commands[0])).toMatchObject({ level: 0.3, filter: 0.6, repeat: true });
    // Y si entonces se vuelve a reproducir, sí.
    deck.loadLibrary('candil', RATE, options);
    deck.onCommand({ type: 'stop' });
    deck.onCommand({ type: 'play' });
    workers[1]!.head(1);
    workers[1]!.page(0.1);
    expect(take().map((command) => command.type)).toEqual(['set-song', 'play']);
  });

  it('quitar la canción o abrir una sesión corta lo que viniera', () => {
    for (const command of [
      { type: 'set-song', song: null },
      { type: 'reset' },
    ] satisfies CoreCommandBody[]) {
      const { deck, workers, loading, status, take } = setup();
      deck.loadLibrary('candil', RATE, options);
      workers[0]!.head(9);
      for (const seconds of [0.1, 0.2]) workers[0]!.page(seconds);
      status(songOf(take()[0]).serial);
      deck.loadLibrary('ronda', RATE, options);
      deck.onCommand(command);
      expect(workers.map((worker) => worker.terminated)).toEqual([true, true]);
      expect(loading.at(-1)).toBeNull();
      workers[0]!.page(0.3);
      expect(take()).toEqual([]);
    }
  });

  it('de una sesión, entra en su sitio y a su tempo, sin sonar', () => {
    const { deck, workers, take } = setup();
    const seconds = (3 * SONG_PAGE_FRAMES) / RATE;
    const place = { startBeat: -8.9, tempo: 45, bpm: 90, barSeconds: 0.6, seconds };
    deck.loadLibrary('candil', RATE, { ...options, play: false, place });
    workers[0]!.head(3);
    // A la mitad de velocidad, a un render lento le basta con menos ventaja.
    workers[0]!.page(1.2);
    expect(take()).toEqual([]);
    workers[0]!.page(2.4);
    const [first, ...rest] = take();
    expect(songOf(first).startBeat).toBe(-8.9);
    expect(rest).toEqual([{ type: 'set-tempo', bpm: 45 }]);
  });

  it('si se cambia el tempo mientras llega, vale el nuevo', () => {
    const { deck, workers, take } = setup();
    const seconds = (3 * SONG_PAGE_FRAMES) / RATE;
    const place = { startBeat: null, tempo: 45, bpm: 90, barSeconds: 0.6, seconds };
    deck.loadLibrary('candil', RATE, { ...options, play: false, place });
    deck.onCommand({ type: 'set-tempo', bpm: 110 });
    workers[0]!.head(3);
    for (const at of [0.1, 0.2]) workers[0]!.page(at);
    expect(take()).toMatchObject([
      { type: 'set-song', song: { startBeat: null } },
      { type: 'set-tempo', bpm: 110 },
    ]);
  });
});

describe('durante una toma', () => {
  it('la que esté lista espera a que acabe', () => {
    const { deck, workers, host, status, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    host.free = false;
    workers[0]!.head(2);
    for (const seconds of [0.1, 0.2]) workers[0]!.page(seconds);
    status(0);
    expect(take()).toEqual([]);
    expect(deck.loading?.progress).toBe(1);
    host.free = true;
    status(0);
    expect(songOf(take()[0]).pages).toHaveLength(2);
  });

  it('si la toma ha empezado justo antes, se prepara otra vez y espera', () => {
    const { deck, workers, host, errors, status, take } = setup();
    deck.loadLibrary('candil', RATE, options);
    workers[0]!.head(1);
    workers[0]!.page(0.1);
    const { serial } = songOf(take()[0]);
    host.free = false;
    // Los avisos de otros comandos no van con ella.
    status(0, { command: 'set-tempo', code: 'locked' }, { code: 'locked' });
    expect(workers).toHaveLength(2);
    workers[1]!.head(1);
    workers[1]!.page(0.1);
    expect(take()).toEqual([]);
    host.free = true;
    status(0);
    expect(songOf(take()[0])).toMatchObject({ serial, pages: [expect.any(Int16Array)] });
    expect(errors).toEqual([]);
  });
});

describe('si algo falla', () => {
  it('no cabe en la memoria, o el núcleo no la quiere', () => {
    for (const [reason, code] of [
      ['no-memory', 'song-memory'],
      ['invalid', 'song-failed'],
    ] as const) {
      const { deck, workers, loading, errors, status } = setup();
      deck.loadLibrary('candil', RATE, options);
      workers[0]!.head(9);
      for (const seconds of [0.1, 0.2]) workers[0]!.page(seconds);
      status(0, { code: 'rejected', reason });
      expect(errors).toEqual([code]);
      expect(loading.at(-1)).toBeNull();
      expect(workers[0]!.terminated).toBe(true);
    }
  });

  it('el worker falla, no carga o se queda mudo', () => {
    vi.useFakeTimers();
    try {
      for (const fail of [
        (worker: FakeWorker) => worker.reply({ type: 'error', message: 'no' }),
        (worker: FakeWorker) => worker.onerror?.({ preventDefault: () => undefined }),
        () => vi.advanceTimersByTime(20_000),
      ]) {
        const { deck, workers, loading, errors } = setup();
        deck.loadLibrary('candil', RATE, options);
        workers[0]!.head(2);
        vi.advanceTimersByTime(19_000);
        workers[0]!.page(19);
        vi.advanceTimersByTime(19_000);
        expect(errors).toEqual([]);
        fail(workers[0]!);
        expect(errors).toEqual(['song-failed']);
        expect(loading.at(-1)).toBeNull();
        expect(workers[0]!.terminated).toBe(true);
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('un archivo del equipo', () => {
  const ready = (): ReadySong => ({
    frames: SONG_PAGE_FRAMES + 5,
    bpm: 0,
    barFrame: 0,
    gain: 0.5,
    pages: [new Int16Array(2 * SONG_PAGE_FRAMES), new Int16Array(10)],
  });

  const SECONDS = (SONG_PAGE_FRAMES + 5) / RATE;
  /** La canción de una sesión: un archivo que no va dentro. */
  const saved: SavedSong = {
    source: 'file',
    id: 'uno.mp3',
    seconds: SECONDS,
    level: 0.5,
    filter: 0,
    repeat: false,
    startBeat: -2,
    bpm: 120,
    barSeconds: 0.5,
  };

  it('entra entero, con el volumen igualado', async () => {
    const { deck, workers, loading, status, take } = setup();
    const file = new File([], 'mi tema.mp3');
    deck.loadFile(file, RATE, () => Promise.resolve(ready()), options);
    expect(loading).toEqual([{ source: 'file', id: 'mi tema.mp3', progress: null }]);
    await Promise.resolve();
    const [first, second] = take();
    expect(songOf(first)).toMatchObject({ id: 'mi tema.mp3', source: 'file', bpm: 0, gain: 0.5 });
    expect(songOf(first).pages).toHaveLength(2);
    expect(second).toEqual({ type: 'play' });
    const { serial } = songOf(first);
    expect(deck.fileOf(serial)).toBeNull();
    status(serial);
    expect(loading.at(-1)).toBeNull();
    expect(workers).toEqual([]);
    // El archivo se guarda mientras la canción esté puesta, y solo es de ella.
    expect(deck.fileOf(serial)).toBe(file);
    expect(deck.fileOf(serial - 1)).toBeNull();
    deck.onCommand({ type: 'set-song', song: null });
    expect(deck.fileOf(serial)).toBeNull();
  });

  it('al abrir una sesión, vuelve a su sitio con el tempo y el compás que tenía', async () => {
    const { deck, take } = setup();
    const place = { startBeat: -2, tempo: 100, bpm: 120, barSeconds: 0.5, seconds: SECONDS };
    const read = () => Promise.resolve(ready());
    deck.loadFile(new File([], 'uno.mp3'), RATE, read, { ...options, play: false, place });
    await Promise.resolve();
    const [first, second, ...rest] = take();
    expect(songOf(first)).toMatchObject({ startBeat: -2, bpm: 120, barFrame: 24_000 });
    expect(second).toEqual({ type: 'set-tempo', bpm: 100 });
    expect(rest).toEqual([]);
    // Con otro archivo más corto, el compás no puede caer fuera.
    const far = { ...place, barSeconds: 1000 };
    deck.loadFile(new File([], 'dos.mp3'), RATE, read, { ...options, place: far });
    await Promise.resolve();
    const song = songOf(take()[0]);
    expect(song.barFrame).toBe(song.frames);
  });

  it('si el archivo no dura lo mismo, es otra canción: ni el tempo ni el sitio son suyos', async () => {
    const { deck, errors, take } = setup();
    const read = () => Promise.resolve(ready());
    const place = { startBeat: -2, tempo: 100, bpm: 120, barSeconds: 0.5, seconds: SECONDS };
    // Hasta medio segundo es la misma: cada navegador corta el final a su manera.
    for (const [seconds, same] of [
      [SECONDS + 0.4, true],
      [SECONDS - 0.6, false],
    ] as const) {
      deck.loadFile(new File([], 'uno.mp3'), RATE, read, {
        ...options,
        play: false,
        place: { ...place, seconds },
      });
      await Promise.resolve();
      const [first, ...rest] = take();
      expect(songOf(first)).toMatchObject(
        same ? { startBeat: -2, bpm: 120 } : { startBeat: null, bpm: 0, barFrame: 0 },
      );
      expect(rest).toHaveLength(same ? 1 : 0);
      expect(errors).toEqual(same ? [] : ['song-other']);
    }
  });

  it('mientras falta, se sabe cuál es; deja de faltar cuando entra una o la sesión cambia', async () => {
    const { deck, missing, take, status } = setup();
    const read = () => Promise.resolve(ready());
    deck.setMissing(saved);
    deck.setMissing(saved);
    expect(missing).toEqual(['uno.mp3']);
    // Uno que no se puede leer no cambia nada.
    deck.loadFile(new File([], 'uno.mp3'), RATE, () => Promise.reject(new Error()), options);
    await vi.waitFor(() => expect(deck.loading).toBeNull());
    expect(deck.missing).toBe(saved);
    deck.loadFile(new File([], 'uno.mp3'), RATE, read, options);
    await Promise.resolve();
    expect(deck.missing).toBe(saved);
    status(songOf(take()[0]).serial);
    expect(deck.missing).toBeNull();
    for (const command of [
      { type: 'set-song', song: null },
      { type: 'reset' },
    ] satisfies CoreCommandBody[]) {
      deck.setMissing(saved);
      deck.onCommand({ type: 'play' });
      expect(deck.missing).toBe(saved);
      deck.onCommand(command);
      expect(deck.missing).toBeNull();
    }
    expect(missing).toEqual(['uno.mp3', null, 'uno.mp3', null, 'uno.mp3', null]);
  });

  it('el nombre, entero y con las tildes en una letra', async () => {
    const { deck, take } = setup();
    // Como lo da un Mac: la tilde, aparte. Y tan largo como deja un disco: 255 letras.
    const name = `${'canción '.repeat(31)}fin.mp3`;
    expect(name).toHaveLength(255);
    const file = new File([], name.normalize('NFD'));
    deck.loadFile(file, RATE, () => Promise.resolve(ready()), options);
    await Promise.resolve();
    expect(songOf(take()[0]).id).toBe(name);
    expect(songName(file)).toBe(name);
    // Uno más largo no viene de un disco: se corta donde acaba lo que admite el núcleo.
    expect(songName(new File([], `x${name}`))).toHaveLength(255);
  });

  it('si no caben las dos, la que hay puesta se quita antes y la nueva sigue su curso', async () => {
    const { deck, loading, take, status } = setup();
    deck.loadFile(new File([], 'uno.mp3'), RATE, () => Promise.resolve(ready()), options);
    await Promise.resolve();
    const { serial } = songOf(take()[0]);
    status(serial);
    const read = () => {
      deck.eject();
      return Promise.resolve(ready());
    };
    deck.loadFile(new File([], 'dos.mp3'), RATE, read, options);
    expect(deck.fileOf(serial)).toBeNull();
    expect(take()).toEqual([{ type: 'set-song', song: null }]);
    expect(loading.at(-1)).toMatchObject({ id: 'dos.mp3' });
    await Promise.resolve();
    expect(songOf(take()[0]).id).toBe('dos.mp3');
  });

  it('si no vale, dice por qué y no cambia nada', async () => {
    const { deck, loading, errors, take } = setup();
    const failures = [
      [new SongError('song-too-long'), 'song-too-long'],
      [new Error('¿?'), 'file-read'],
      [new RangeError('Array buffer allocation failed'), 'song-memory'],
    ] as const;
    for (const [error, code] of failures) {
      deck.loadFile(new File([], 'uno.mp3'), RATE, () => Promise.reject(error), options);
      await vi.waitFor(() => expect(errors.at(-1)).toBe(code));
    }
    expect(errors).toHaveLength(3);
    expect(loading.at(-1)).toBeNull();
    expect(take()).toEqual([]);
  });

  it('si se cambia de idea mientras se lee, no se usa ni avisa de sus errores', async () => {
    const { deck, errors, take } = setup();
    let alive = (): boolean => true;
    const reads: { resolve: (song: ReadySong) => void; reject: (error: Error) => void }[] = [];
    const read = (stillAlive: () => boolean) => {
      alive = stillAlive;
      return new Promise<ReadySong>((resolve, reject) => reads.push({ resolve, reject }));
    };
    deck.loadFile(new File([], 'uno.mp3'), RATE, read, options);
    expect(alive()).toBe(true);
    deck.cancel();
    expect(alive()).toBe(false);
    reads[0]!.resolve(ready());
    deck.loadFile(new File([], 'dos.mp3'), RATE, read, options);
    deck.cancel();
    reads[1]!.reject(new SongError('song-damaged'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(take()).toEqual([]);
    expect(errors).toEqual([]);
  });
});
