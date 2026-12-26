import { TestBed } from '@angular/core/testing';
import type {
  AudioEngine,
  AutosaveDates,
  AutosaveSlot,
  CoreStatus,
  EngineEvent,
  EngineState,
  ExportMixOptions,
  LayerStatus,
  LoadedSession,
  Notice,
  SavedSong,
  SongLoading,
  SongStatus,
} from '../audio/engine';
import { MENU } from '../instrument';
import {
  AUDIO_ENGINE_API,
  SessionStore,
  STATUS_INTERVAL_MS,
  type AudioEngineApi,
} from './session.store';

/** Un motor de mentira: apunta lo que se le pide y deja emitir eventos. */
class FakeEngine {
  state: EngineState = 'ready';
  error = null;
  /** Se está grabando. */
  taking = false;
  latency = { mode: 'auto' as const, ms: 0 };
  autoLatencyMs = 31;
  readonly calls: unknown[][] = [];
  readonly #listeners = new Set<(event: EngineEvent) => void>();

  subscribe(listener: (event: EngineEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
  emit(event: EngineEvent): void {
    for (const listener of this.#listeners) listener(event);
  }
  #log(name: string, ...args: unknown[]): void {
    this.calls.push([name, ...args]);
  }
  async start(): Promise<void> {
    this.#log('start');
  }
  prepare(sounds: readonly string[]): void {
    this.#log('prepare', [...sounds]);
  }
  /** Si `retry` vuelve a cargar el audio (sin Web Audio no se puede). */
  retryable = true;
  async retry(): Promise<void> {
    this.#log('retry');
    if (!this.retryable) return;
    // Como el motor: vuelve a cargar el módulo y, un poco después, queda listo.
    this.state = 'loading';
    setTimeout(() => {
      this.state = 'ready';
      this.emit({ type: 'state', state: 'ready', error: null });
    });
  }
  send(command: unknown): void {
    this.#log('send', command);
  }
  heardAt(): number {
    return performance.now();
  }
  async record(options: unknown): Promise<void> {
    this.#log('record', options);
  }
  cancelRecording(): void {
    this.#log('cancelRecording');
  }
  /** Si se pone, `setSound` espera a esta promesa (un render que tarda). */
  soundGate: Promise<void> | null = null;
  async setSound(layer: number, id: string | null): Promise<void> {
    this.#log('setSound', layer, id);
    if (this.soundGate) await this.soundGate;
  }
  /** La canción que se está preparando, como la cuenta la platina. */
  songLoading: SongLoading | null = null;
  playSong(id: string, options: unknown): void {
    this.#log('playSong', id, options);
    this.loadingSong({ source: 'library', id, progress: 0 });
  }
  playSongFile(file: File, options: unknown): void {
    this.#log('playSongFile', file.name, options);
    this.loadingSong({ source: 'file', id: file.name, progress: null });
  }
  findSong(file: File): void {
    this.#log('findSong', file.name);
    this.loadingSong({ source: 'file', id: file.name, progress: null });
  }
  forgetSong(): void {
    this.#log('forgetSong');
    this.emit({ type: 'missing-song', song: null });
  }
  loadingSong(loading: SongLoading | null): void {
    this.songLoading = loading;
    this.emit({ type: 'song', loading });
  }
  setLatency(setting: unknown): void {
    this.#log('setLatency', setting);
  }
  /** Lo que devuelve `calibrate`: la latencia en ms, o `null` si se cancela a propósito. */
  calibrated: number | null = 23.46;
  async calibrate(): Promise<number | null> {
    this.#log('calibrate');
    return this.calibrated;
  }
  async standby(): Promise<void> {
    this.#log('standby');
  }
  wake(): void {
    this.#log('wake');
  }
  /** Si `saveFile` puede: si no, el motor avisa él y lo dice. */
  saves = true;
  async saveFile(settings: unknown): Promise<boolean> {
    this.#log('saveFile', settings);
    if (!this.saves) this.emit({ type: 'problem', code: 'save-failed' });
    return this.saves;
  }
  async exportMix({ repeats, fadeOut, withSong }: ExportMixOptions): Promise<void> {
    this.#log('exportMix', { repeats, fadeOut, withSong });
  }
  async exportStems(): Promise<void> {
    this.#log('exportStems');
  }
  scheduleAutosave(settings: unknown, slot: unknown): void {
    this.#log('scheduleAutosave', settings, slot);
  }
  cancelAutosave(): void {
    this.#log('cancelAutosave');
  }
  async autosaveNow(settings: unknown, slot: unknown): Promise<void> {
    this.#log('autosaveNow', settings, slot);
  }
  /** Lo que devuelve `openFile`: la sesión, `null` (el motor ya ha avisado) o un fallo. */
  opened: LoadedSession | null | 'throw' = null;
  async openFile(file: Blob): Promise<LoadedSession | null> {
    this.#log('openFile', file.size);
    if (this.opened === 'throw') throw new Error('inesperado');
    return this.opened;
  }
  /** Lo que devuelve `recoverAutosave`: la sesión autoguardada. */
  recovered: LoadedSession | null = null;
  async recoverAutosave(slot: unknown): Promise<LoadedSession | null> {
    this.#log('recoverAutosave', slot);
    return this.recovered;
  }
  sent(): unknown[] {
    return this.calls.filter((call) => call[0] === 'send').map((call) => call[1]);
  }
  /** Lo que tarda en sonar (ms) cada vez que se mide. */
  soundDelays: (number | null)[] = [];
  async measureFirstSound(since: number): Promise<number | null> {
    this.#log('measureFirstSound', since);
    return this.soundDelays.shift() ?? null;
  }
  diagnostics(): unknown {
    return { contextState: 'running' };
  }
}

/** Una sesión cargada, sin canción si no se dice. */
function loaded(
  settings: Partial<LoadedSession['settings']> = {},
  song: LoadedSession['song'] = 'none',
): LoadedSession {
  return {
    settings: {
      takeBars: 1,
      countIn: true,
      metronome: false,
      fitTempo: true,
      inputGain: 1,
      ...settings,
    },
    song,
  };
}

function layer(change: Partial<LayerStatus> = {}): LayerStatus {
  return {
    hasContent: false,
    sourceKind: 'empty',
    sourceId: '',
    lengthBeats: 0,
    positionBeats: 0,
    level: 1,
    muted: false,
    pan: 0,
    reversed: false,
    filter: 0,
    rms: 0,
    pending: false,
    undo: 0,
    redo: 0,
    discHeld: false,
    contentVersion: 0,
    ...change,
  };
}

function song(change: Partial<SongStatus> = {}): SongStatus {
  return {
    present: false,
    id: '',
    source: 'library',
    serial: 0,
    duration: 0,
    position: 0,
    loaded: 0,
    bpm: 0,
    speed: 1,
    level: 0.8,
    filter: 0,
    repeat: false,
    rms: 0,
    pending: false,
    ended: false,
    discHeld: false,
    startBeat: 0,
    barSeconds: 0,
    ...change,
  };
}

function status(change: Partial<CoreStatus> = {}, notices: Notice[] = []): CoreStatus {
  return {
    v: 5,
    type: 'status',
    frame: 0,
    beat: 0,
    contextFrame: 0,
    bpm: 90,
    transport: 'stopped',
    recording: 'idle',
    recordLayer: -1,
    recordProgress: 0,
    recordSeconds: 0,
    countInBeats: 0,
    layers: [layer(), layer(), layer(), layer()],
    song: song(),
    memoryBytes: 0,
    historyBytes: 0,
    limiterGain: 1,
    notices,
    noticeCount: notices.length,
    noticesDropped: 0,
    ...change,
  };
}

const notice = (change: Partial<Notice>): Notice => ({
  code: 'rejected',
  layer: -1,
  value: 0,
  command: 'none',
  reason: 'none',
  ...change,
});

/** Dónde está SESIÓN en el menú. */
const SESSION = MENU.items.findIndex((item) => item.label === 'SESIÓN');

/** Los dos huecos del autoguardado, de mentira: fechas y lo que se ha pedido borrar o pasar. */
class FakeAutosave {
  dates: AutosaveDates = { main: 1_700_000_000_000, pending: null };
  readonly calls: unknown[][] = [];
  readonly api: Omit<AudioEngineApi, 'load'> = {
    autosaveDates: async () => this.dates,
    deleteAutosave: async (slot?: AutosaveSlot) => {
      this.calls.push(['delete', slot ?? 'both']);
      return true;
    },
    promoteAutosave: async () => {
      this.calls.push(['promote']);
      return true;
    },
  };
}

async function setup(): Promise<{
  store: SessionStore;
  engine: FakeEngine;
  autosave: FakeAutosave;
}> {
  const engine = new FakeEngine();
  const autosave = new FakeAutosave();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AUDIO_ENGINE_API,
        useValue: { load: async () => engine as unknown as AudioEngine, ...autosave.api },
      },
    ],
  });
  const store = TestBed.inject(SessionStore);
  await store.start();
  return { store, engine, autosave };
}

/** La sesión actual con sonido en la capa 1. */
const withContent = (): EngineEvent => ({
  type: 'status',
  status: status({ layers: [layer({ hasContent: true }), layer(), layer(), layer()] }),
});

describe('SessionStore', () => {
  afterEach(() => vi.useRealTimers());

  it('primera reproducción: pone ALFAR en la capa 1 y reproduce cuando ya está', async () => {
    const { store, engine } = await setup();
    store.input({ type: 'press', control: 'play' });
    expect(engine.calls).toContainEqual(['setSound', 0, 'alfar']);
    await Promise.resolve();
    await Promise.resolve();
    const order = engine.calls.map((call) =>
      call[0] === 'send' ? (call[1] as { type: string }).type : call[0],
    );
    expect(order.indexOf('play')).toBeGreaterThan(order.indexOf('setSound'));
    expect(store.state().selected).toBe(1);
  });

  it('en reposo, reproducir despierta el audio antes de sonar (también la primera vez)', async () => {
    const { store, engine } = await setup();
    const order = () =>
      engine.calls.map((call) =>
        call[0] === 'send' ? (call[1] as { type: string }).type : (call[0] as string),
      );
    // La primera vez, con su sonido.
    engine.state = 'standby';
    store.input({ type: 'press', control: 'play' });
    await new Promise((resolve) => setTimeout(resolve));
    expect(order().filter((name) => /wake|setSound|play/.test(name))).toEqual([
      'wake',
      'setSound',
      'play',
    ]);
    // Despierto, reproducir no lo toca; otra vez en reposo, lo despierta.
    engine.state = 'ready';
    store.input({ type: 'press', control: 'play' });
    engine.state = 'standby';
    store.input({ type: 'press', control: 'play' });
    expect(order().filter((name) => /wake|play/.test(name))).toEqual([
      'wake',
      'play',
      'play',
      'wake',
      'play',
    ]);
  });

  it('primera reproducción: mientras llega el sonido, otro «reproducir» no hace nada y pausar la cancela', async () => {
    const { store, engine } = await setup();
    let release = () => undefined as void;
    engine.soundGate = new Promise<void>((resolve) => (release = resolve));
    store.input({ type: 'press', control: 'play' });
    // El estado del audio sigue diciendo «parado»: el segundo toque pide `play` y se absorbe.
    store.input({ type: 'press', control: 'play' });
    expect(engine.sent()).toEqual([]);
    release();
    await new Promise((resolve) => setTimeout(resolve));
    expect(engine.sent()).toEqual([{ type: 'play' }]);
  });

  it('primera reproducción: parar antes de que llegue el sonido cancela el arranque', async () => {
    const { store, engine } = await setup();
    let release = () => undefined as void;
    engine.soundGate = new Promise<void>((resolve) => (release = resolve));
    store.input({ type: 'press', control: 'play' });
    store.input({ type: 'hold', control: 'play' });
    release();
    await new Promise((resolve) => setTimeout(resolve));
    expect(engine.sent()).toEqual([{ type: 'stop' }]);
  });

  /** Lo que dice el motor del transporte, ya publicado en los signals (≤ 10/s). */
  async function transport(engine: FakeEngine, value: CoreStatus['transport']): Promise<void> {
    engine.emit({ type: 'status', status: status({ transport: value }) });
    await new Promise((resolve) => setTimeout(resolve, STATUS_INTERVAL_MS + 20));
  }

  it('diagnóstico: con el panel abierto, cada «reproducir» mide cuánto tarda en sonar', async () => {
    const { store, engine } = await setup();
    store.enableDiagnostics();
    engine.soundDelays = [180, null];
    // La primera reproducción de la página es la «en frío».
    store.input({ type: 'press', control: 'play', at: 100 });
    await new Promise((resolve) => setTimeout(resolve));
    // Con el transporte en marcha, el toque pausa: no mide.
    await transport(engine, 'playing');
    store.input({ type: 'press', control: 'play', at: 200 });
    await new Promise((resolve) => setTimeout(resolve));
    await transport(engine, 'stopped');
    store.input({ type: 'press', control: 'play', at: 300 });
    await new Promise((resolve) => setTimeout(resolve));
    expect(engine.sent()).toContainEqual({ type: 'pause' });
    expect(engine.calls.filter((call) => call[0] === 'measureFirstSound')).toEqual([
      ['measureFirstSound', 100],
      ['measureFirstSound', 300],
    ]);
    expect(store.firstSounds()).toEqual([
      { ms: 180, cold: true },
      { ms: null, cold: false },
    ]);
    expect(store.diagnostics()).toEqual({ contextState: 'running' });
  });

  it('diagnóstico: si la primera reproducción fue sin el panel, ninguna medida sale «en frío»', async () => {
    const { store, engine } = await setup();
    // Sin el panel, no se mide.
    store.input({ type: 'press', control: 'play', at: 100 });
    await new Promise((resolve) => setTimeout(resolve));
    expect(engine.calls.some((call) => call[0] === 'measureFirstSound')).toBe(false);
    // El panel llega después (va en un @defer): el motor, el worker y ALFAR ya están listos.
    store.enableDiagnostics();
    engine.soundDelays = [9.5];
    store.input({ type: 'press', control: 'play', at: 200 });
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.firstSounds()).toEqual([{ ms: 9.5, cold: false }]);
  });

  it('el momento de una pulsación: el del evento, salvo que no sea del reloj de performance.now()', async () => {
    const { store, engine } = await setup();
    store.enableDiagnostics();
    // jsdom y algunos navegadores antiguos dan en `event.timeStamp` la fecha: se usa el de ahora.
    const date = Date.now();
    store.input({ type: 'press', control: 'play', at: date });
    await new Promise((resolve) => setTimeout(resolve));
    const [, at] = engine.calls.find((call) => call[0] === 'measureFirstSound') ?? [];
    expect(at).toBeLessThan(date / 2);
    expect(at).toBeLessThanOrEqual(performance.now());
  });

  it('cada pulsación lleva su momento (para el tempo por pulsaciones)', async () => {
    const { store, engine } = await setup();
    // BUCLE → MARCAR TEMPO y dos pulsaciones a 500 ms: 120 BPM.
    // BUCLE → MARCAR TEMPO.
    store.input({ type: 'press', control: 'main' });
    store.input({ type: 'turn', control: 'main', steps: 2 });
    store.input({ type: 'press', control: 'main' });
    store.input({ type: 'turn', control: 'main', steps: 5 });
    store.input({ type: 'press', control: 'main', at: 1000 });
    store.input({ type: 'press', control: 'main', at: 1500 });
    expect(engine.sent()).toContainEqual({ type: 'set-tempo', bpm: 120 });
    // Sin `at`, el store pone el del reloj.
    store.input({ type: 'press', control: 'main' });
    const last = store.state().taps.at(-1);
    expect(Number.isFinite(last)).toBe(true);
    expect(last).not.toBe(1500);
  });

  it('traduce las intenciones del modelo a llamadas del motor', async () => {
    const { store, engine } = await setup();
    // La primera reproducción (ALFAR en la capa 1, reproducir y la capa 2 elegida) ya está hecha.
    store.input({ type: 'press', control: 'play' });
    await new Promise((resolve) => setTimeout(resolve));
    store.input({ type: 'turn', control: 'layer-1', steps: -30 });
    store.input({ type: 'hold', control: 'layer-1' });
    store.input({ type: 'press', control: 'play' });
    store.input({ type: 'press', control: 'record' });
    expect(engine.sent()).toEqual([
      { type: 'play' },
      { type: 'set-level', layer: 1, level: 0.7 },
      { type: 'set-mute', layer: 1, muted: true },
      { type: 'play' },
    ]);
    expect(engine.calls).toContainEqual([
      'record',
      { type: 'record', layer: 1, bars: 0, countIn: true, fitTempo: true },
    ]);
    // Cada edición pide un autoguardado (con sus ajustes; el motor pone el antirrebote).
    expect(engine.calls.filter((call) => call[0] === 'scheduleAutosave')).toHaveLength(2);
  });

  it('el estado del audio llega a los signals como mucho 10 veces por segundo', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    let publications = 0;
    let last = store.audio();
    for (let i = 0; i < 30; i++) {
      engine.emit({ type: 'status', status: status({ transport: 'playing', beat: i / 10 }) });
      vi.advanceTimersByTime(1000 / 30);
      if (store.audio() !== last) {
        publications++;
        last = store.audio();
      }
    }
    expect(publications).toBeGreaterThanOrEqual(9);
    expect(publications).toBeLessThanOrEqual(10);
    expect(store.audio().transport).toBe('playing');
    expect(STATUS_INTERVAL_MS).toBe(100);
  });

  it('los avisos del núcleo y del motor se convierten en textos', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    engine.emit({
      type: 'status',
      status: status({}, [notice({ code: 'rejected', command: 'record', reason: 'too-long' })]),
    });
    expect(store.message()).toMatchObject({ screen: 'TOMA DEMASIADO LARGA', tone: 'error' });
    engine.emit({ type: 'problem', code: 'mic-denied' });
    expect(store.message()?.text).toContain('no deja usar el micrófono');
    expect(store.display().status).toBe('SIN PERMISO DEL MICRÓFONO');
    // Un error lleva un párrafo: dura lo que se tarda en leerlo. En la pantalla del aparato, solo
    // tres segundos: ahí salen también la cuenta previa y lo que lleva la toma.
    const { length } = store.message()!.text;
    vi.advanceTimersByTime(3000);
    expect(store.message()?.text).toHaveLength(length);
    expect(store.display().status).not.toBe('SIN PERMISO DEL MICRÓFONO');
    vi.advanceTimersByTime(60 * length - 3001);
    expect(store.message()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.message()).toBeNull();
    // Los demás, y los errores cortos, tres segundos.
    for (const event of [
      { type: 'status', status: status({}, [notice({ code: 'locked' })]) },
      { type: 'problem', code: 'export-empty' },
    ] satisfies EngineEvent[]) {
      engine.emit(event);
      vi.advanceTimersByTime(2999);
      expect(store.message()).not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(store.message()).toBeNull();
    }
  });

  it('mientras exporta, la pantalla lo dice; un aviso o una toma, por delante', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    let finish = () => undefined as void;
    vi.spyOn(engine, 'exportStems').mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const main = (...steps: (number | 'press')[]) => {
      for (const step of steps) {
        store.input(
          step === 'press'
            ? { type: 'press', control: 'main' }
            : { type: 'turn', control: 'main', steps: step },
        );
      }
    };
    // SESIÓN → EXPORTAR PISTAS.
    main('press', SESSION, 'press', 3, 'press');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(store.busy()).toBe('exporting');
    expect(store.message()).toBeNull();
    expect(store.display().status).toBe('EXPORTANDO');
    engine.emit({ type: 'problem', code: 'mic-busy' });
    expect(store.display().status).toBe('MICRÓFONO OCUPADO');
    vi.advanceTimersByTime(4000);
    const taking = { recording: 'recording', recordLayer: 0, transport: 'playing' } as const;
    engine.emit({ type: 'status', status: status({ ...taking, recordSeconds: 1.5 }) });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    expect(store.display().status).toBe('GRABANDO 1,5 S');
    engine.emit({ type: 'status', status: status() });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    expect(store.display().status).toBe('EXPORTANDO');
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.display().status).toBe('TOMA LIBRE');
  });

  it('los controles vuelven a lo que dice el audio, salvo los que se acaban de mover', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    // Una sesión cargada trae otros niveles y otro tempo: los controles los adoptan.
    engine.emit({
      type: 'status',
      status: status({ bpm: 120, layers: [layer({ level: 0.5 }), layer(), layer(), layer()] }),
    });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    expect(store.state().controls.layers[0]?.level).toBe(0.5);
    expect(store.state().controls.bpm).toBe(120);
    // Mientras se mueve un dial, un estado viejo no lo pisa.
    store.input({ type: 'set', control: 'layer-0', value: 80 });
    engine.emit({
      type: 'status',
      status: status({ bpm: 120, layers: [layer({ level: 0.5 }), layer(), layer(), layer()] }),
    });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    expect(store.state().controls.layers[0]?.level).toBe(0.8);
  });

  it('calibrar guarda la latencia medida y la anuncia', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    engine.latency = { mode: 'auto', ms: 0 };
    // ENTRADA → LATENCIA → CALIBRAR.
    store.input({ type: 'press', control: 'main' });
    for (const steps of [3, 0, 1, 0, 1, 0]) {
      if (steps) store.input({ type: 'turn', control: 'main', steps });
      else store.input({ type: 'press', control: 'main' });
    }
    expect(engine.calls).toContainEqual(['calibrate']);
    await vi.waitFor(() => expect(store.message()?.screen).toBe('LATENCIA 23,5 MS'));
  });

  it('una calibración cancelada a propósito (reposo) no avisa de ningún error', async () => {
    const { store, engine } = await setup();
    engine.calibrated = null;
    // ENTRADA → LATENCIA → CALIBRAR.
    store.input({ type: 'press', control: 'main' });
    for (const steps of [3, 0, 1, 0, 1, 0]) {
      if (steps) store.input({ type: 'turn', control: 'main', steps });
      else store.input({ type: 'press', control: 'main' });
    }
    expect(engine.calls).toContainEqual(['calibrate']);
    await vi.waitFor(() => expect(store.busy()).toBe('idle'));
    expect(store.message()?.screen).toBe('CALIBRANDO');
    expect(store.state().settings.latency).toEqual({ mode: 'auto', ms: 0 });
  });

  it('abrir un archivo dice «cargada» solo si el motor la ha cargado, y avisa si algo falla', async () => {
    const { store, engine } = await setup();
    const file = new File([new Uint8Array(8)], 'sesion.torno');
    engine.opened = null;
    await store.openFile(file);
    expect(store.message()).toBeNull();
    engine.opened = 'throw';
    await store.openFile(file);
    expect(store.message()).toMatchObject({ screen: 'NO SE HA PODIDO CARGAR', tone: 'error' });
    expect(store.busy()).toBe('idle');
    expect(engine.calls.some((call) => call[0] === 'scheduleAutosave')).toBe(false);
    engine.opened = loaded({ takeBars: 4 });
    await store.openFile(file);
    expect(store.message()?.screen).toBe('SESIÓN CARGADA');
    expect(store.state().settings.takeBars).toBe(4);
    // Cargada, se autoguarda (si se recarga, se ofrece la sesión cargada, no la de antes).
    expect(engine.calls.filter((call) => call[0] === 'scheduleAutosave').at(-1)?.[1]).toMatchObject(
      { takeBars: 4 },
    );
  });

  it('guardar dice «guardado» solo si se ha guardado', async () => {
    const { store, engine } = await setup();
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    const save = async () => {
      // Menú → SESIÓN → GUARDAR.
      store.input({ type: 'press', control: 'main' });
      store.input({ type: 'turn', control: 'main', steps: SESSION });
      store.input({ type: 'press', control: 'main' });
      store.input({ type: 'press', control: 'main' });
      await settle();
      store.input({ type: 'escape' });
      store.input({ type: 'escape' });
    };
    engine.saves = false;
    await save();
    expect(store.message()).toMatchObject({ screen: 'NO SE HA PODIDO GUARDAR', tone: 'error' });
    expect(store.busy()).toBe('idle');
    engine.saves = true;
    await save();
    expect(store.message()?.screen).toBe('GUARDADO');
    expect(engine.calls.filter((call) => call[0] === 'saveFile')).toHaveLength(2);
  });

  it('autoguardado: ofrece recuperar y, al empezar de cero, lo borra', async () => {
    const { store, autosave } = await setup();
    await store.checkAutosave();
    expect(store.recovery()).toEqual({ main: 1_700_000_000_000, pending: null });
    await store.discardAutosave();
    expect(store.recovery()).toBeNull();
    expect(autosave.calls).toEqual([['delete', 'both']]);
  });

  it('con el panel sin contestar, lo nuevo va al segundo hueco y la sesión anterior no se toca', async () => {
    const { store, engine } = await setup();
    const lastSlot = () =>
      engine.calls.filter((call) => call[0] === 'scheduleAutosave').at(-1)?.[2];
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(lastSlot()).toBe('main');
    await store.checkAutosave();
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(lastSlot()).toBe('pending');
  });

  it('si hay sonido en la sesión actual, «Recuperar» pide confirmación y queda un solo hueco', async () => {
    const { store, engine, autosave } = await setup();
    await store.checkAutosave();
    engine.recovered = loaded();
    engine.emit(withContent());
    await store.recover();
    expect(store.confirmRecover()).toBe('main');
    expect(engine.calls.some((call) => call[0] === 'recoverAutosave')).toBe(false);
    // «Cancelar» vuelve al panel sin cambiar nada.
    store.cancelRecover();
    expect(store.confirmRecover()).toBeNull();
    expect(store.recovery()).not.toBeNull();
    // Confirmado (segunda pulsación): recupera la anterior y borra el hueco nuevo.
    await store.recover();
    await store.recover();
    expect(engine.calls).toContainEqual(['recoverAutosave', 'main']);
    expect(engine.calls.map((call) => call[0])).toContain('cancelAutosave');
    expect(autosave.calls).toEqual([['delete', 'pending']]);
    expect(store.recovery()).toBeNull();
    expect(store.confirmRecover()).toBeNull();
  });

  it('durante una toma, ni recupera ni abre: lo dice, y la sesión guardada sigue ofrecida', async () => {
    const { store, engine, autosave } = await setup();
    await store.checkAutosave();
    engine.recovered = loaded();
    engine.taking = true;
    const calls = engine.calls.length;
    await store.recover();
    expect(store.message()).toMatchObject({ screen: 'BLOQUEADO EN LA TOMA', tone: 'error' });
    await store.openFile(new File([new Uint8Array(8)], 'sesion.torno'));
    // Ni se ha leído nada, ni se ha dejado de autoguardar lo que se toca.
    expect(engine.calls.slice(calls).map((call) => call[0])).toEqual([]);
    expect(store.recovery()).toEqual({ main: 1_700_000_000_000, pending: null });
    // La toma empieza mientras se lee: el motor no la carga (y ya ha avisado).
    engine.taking = false;
    vi.spyOn(engine, 'recoverAutosave').mockImplementation(async () => {
      engine.taking = true;
      return null;
    });
    await store.recover();
    expect(store.recovery()).not.toBeNull();
    expect(autosave.calls).toEqual([]);
    expect(store.busy()).toBe('idle');
    // Con la toma ya acabada, se recupera.
    engine.taking = false;
    vi.spyOn(engine, 'recoverAutosave').mockResolvedValue(loaded());
    await store.recover();
    expect(store.recovery()).toBeNull();
    expect(store.message()?.screen).toBe('SESIÓN RECUPERADA');
  });

  it('si lo autoguardado no vale, deja de ofrecerse', async () => {
    const { store, engine } = await setup();
    await store.checkAutosave();
    engine.recovered = null;
    await store.recover();
    expect(store.recovery()).toBeNull();
  });

  it('tras recargar sin contestar se ofrecen las dos; recuperar la nueva la pasa al hueco principal', async () => {
    const { store, engine, autosave } = await setup();
    autosave.dates = { main: 1_700_000_000_000, pending: 1_700_000_600_000 };
    await store.checkAutosave();
    expect(store.recovery()).toEqual({ main: 1_700_000_000_000, pending: 1_700_000_600_000 });
    engine.recovered = loaded({ takeBars: 2 });
    // Sin sonido en la sesión actual: no hace falta confirmar.
    await store.recover('pending');
    expect(engine.calls).toContainEqual(['recoverAutosave', 'pending']);
    expect(autosave.calls).toEqual([['promote']]);
    expect(store.recovery()).toBeNull();
    expect(store.state().settings.takeBars).toBe(2);
  });

  it('con la confirmación de «Recuperar» abierta no se autoguarda nada; al cancelarla, sí', async () => {
    const { store, engine } = await setup();
    const scheduled = () => engine.calls.filter((call) => call[0] === 'scheduleAutosave');
    await store.checkAutosave();
    engine.emit(withContent());
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(scheduled().at(-1)?.[2]).toBe('pending');
    // «Recuperar» con sonido: pide confirmación y anula el autoguardado que esperaba (si llegara
    // mientras se confirma, pisaría el hueco que se va a recuperar).
    await store.recover();
    expect(store.confirmRecover()).toBe('main');
    expect(engine.calls.at(-1)?.[0]).toBe('cancelAutosave');
    const before = scheduled().length;
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(scheduled()).toHaveLength(before);
    // «Cancelar»: lo tocado se autoguarda, en el hueco nuevo.
    store.cancelRecover();
    expect(scheduled()).toHaveLength(before + 1);
    expect(scheduled().at(-1)?.[2]).toBe('pending');
  });

  it('con los dos huecos ofrecidos, lo nuevo espera a que se conteste: no pisa «lo que tocaste después»', async () => {
    const { store, engine, autosave } = await setup();
    autosave.dates = { main: 1_700_000_000_000, pending: 1_700_000_600_000 };
    await store.checkAutosave();
    engine.emit(withContent());
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(engine.calls.some((call) => call[0] === 'scheduleAutosave')).toBe(false);
    // Se contesta («Empezar de cero»): lo tocado pasa a ser la sesión autoguardada.
    await store.discardAutosave();
    expect(engine.calls.filter((call) => call[0] === 'autosaveNow').at(-1)?.[2]).toBe('main');
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(engine.calls.filter((call) => call[0] === 'scheduleAutosave').at(-1)?.[2]).toBe('main');
  });

  it('«Empezar de cero» con sonido en la sesión actual la deja como la única autoguardada', async () => {
    const { store, engine, autosave } = await setup();
    await store.checkAutosave();
    engine.emit(withContent());
    await store.discardAutosave();
    expect(engine.calls.filter((call) => call[0] === 'autosaveNow').at(-1)?.[2]).toBe('main');
    expect(autosave.calls).toEqual([['delete', 'pending']]);
    // Las ediciones siguientes ya van al hueco principal.
    store.input({ type: 'turn', control: 'layer-0', steps: -5 });
    expect(engine.calls.filter((call) => call[0] === 'scheduleAutosave').at(-1)?.[2]).toBe('main');
  });

  describe('antes de recargar la página (hay una versión nueva)', () => {
    /** El motor autoguarda de verdad: deja la fecha nueva en su hueco. */
    const saving = (engine: FakeEngine, autosave: FakeAutosave) => {
      const autosaveNow = engine.autosaveNow.bind(engine);
      vi.spyOn(engine, 'autosaveNow').mockImplementation(async (settings, slot) => {
        await autosaveNow(settings, slot);
        autosave.dates = { main: Date.now(), pending: null };
      });
    };

    it('sin nada en las capas, no hay nada que guardar', async () => {
      const { store, engine } = await setup();
      expect(await store.saveNow()).toBe(true);
      expect(engine.calls.filter((call) => call[0] === 'autosaveNow')).toEqual([]);
    });

    it('con sonido, autoguarda ya; en reposo, después de despertar el audio', async () => {
      const { store, engine, autosave } = await setup();
      saving(engine, autosave);
      engine.emit(withContent());
      expect(await store.saveNow()).toBe(true);
      expect(engine.calls.filter((call) => call[0] === 'autosaveNow').at(-1)?.[2]).toBe('main');
      expect(engine.calls.some((call) => call[0] === 'wake')).toBe(false);

      engine.state = 'standby';
      vi.spyOn(engine, 'wake').mockImplementation(() => {
        engine.state = 'ready';
        engine.emit({ type: 'state', state: 'ready', error: null });
      });
      expect(await store.saveNow()).toBe(true);
      expect(engine.wake).toHaveBeenCalledOnce();
      expect(engine.calls.filter((call) => call[0] === 'autosaveNow')).toHaveLength(2);
    });

    it('si no se ha guardado (sin sitio, por ejemplo), lo dice y no se puede recargar', async () => {
      const { store, engine } = await setup();
      engine.emit(withContent());
      // La fecha del hueco sigue siendo la de antes.
      expect(await store.saveNow()).toBe(false);
      expect(store.message()).toMatchObject({
        text: 'No se ha podido guardar la sesión.',
        tone: 'error',
      });
    });
  });

  it('si solo quedó el hueco nuevo, pasa a ser la sesión anterior', async () => {
    const { store, autosave } = await setup();
    autosave.dates = { main: null, pending: 1_700_000_600_000 };
    await store.checkAutosave();
    expect(autosave.calls).toEqual([['promote']]);
    expect(store.recovery()).toEqual({ main: 1_700_000_600_000, pending: null });
  });

  it('recuperar tras un error del audio lo reintenta y suelta el panel solo al cargar', async () => {
    const { store, engine } = await setup();
    await store.checkAutosave();
    engine.state = 'error';
    engine.recovered = loaded({ takeBars: 2, countIn: false, metronome: true, fitTempo: false });
    await store.recover();
    expect(engine.calls.map((call) => call[0])).toEqual(
      expect.arrayContaining(['retry', 'recoverAutosave']),
    );
    expect(store.recovery()).toBeNull();
    expect(store.message()?.screen).toBe('SESIÓN RECUPERADA');
    expect(store.state().settings.takeBars).toBe(2);
    expect(store.busy()).toBe('idle');
  });

  it('si el audio no puede arrancar, recuperar avisa al momento y el panel sigue', async () => {
    const { store, engine } = await setup();
    await store.checkAutosave();
    engine.state = 'error';
    engine.retryable = false;
    // Sin la espera de 10 s: el error no se puede reintentar.
    await store.recover();
    expect(engine.calls.some((call) => call[0] === 'recoverAutosave')).toBe(false);
    expect(store.recovery()).toEqual({ main: 1_700_000_000_000, pending: null });
    expect(store.message()).toMatchObject({ screen: 'AÚN NO SE PUEDE RECUPERAR', tone: 'error' });
    expect(store.busy()).toBe('idle');
  });

  it('el resumen en voz se emite con antirrebote y en frases', async () => {
    vi.useFakeTimers();
    const { store } = await setup();
    store.input({ type: 'press', control: 'layer-1' });
    store.input({ type: 'press', control: 'layer-2' });
    expect(store.announcement()).toBe('');
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('90 bpm, pausa. Capa 3, vacía. Toma libre.');
  });

  it('girar un dial no se anuncia (lo lee el propio control) y el resumen no lee símbolos', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    // El arranque del motor se anuncia; después, los giros ya no.
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('90 bpm, pausa. Capa 1, vacía. Toma libre.');
    store.input({ type: 'turn', control: 'main', steps: 5 });
    store.input({ type: 'turn', control: 'layer-0', steps: -2 });
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('90 bpm, pausa. Capa 1, vacía. Toma libre.');
    const drums = layer({
      hasContent: true,
      sourceKind: 'library',
      sourceId: 'alfar',
      lengthBeats: 8,
    });
    engine.emit({ type: 'status', status: status({ layers: [drums, layer(), layer(), layer()] }) });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    // En el menú: sin la flecha de los submenús, y el sonido de la capa dicho con palabras.
    store.input({ type: 'press', control: 'main' });
    store.input({ type: 'turn', control: 'main', steps: 1 });
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('Menú. Sonido. Toma libre.');
    store.input({ type: 'press', control: 'main' });
    store.input({ type: 'press', control: 'main' });
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('Batería. Alfar: en uso. Toma libre.');
  });

  it('preparar: carga el motor y renderiza ALFAR en silencio, una vez y sin arrancar el audio', async () => {
    const engine = new FakeEngine();
    const autosave = new FakeAutosave();
    let loads = 0;
    let fail = true;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AUDIO_ENGINE_API,
          useValue: {
            load: async () => {
              loads++;
              if (fail) throw new Error('sin red');
              return engine as unknown as AudioEngine;
            },
            ...autosave.api,
          },
        },
      ],
    });
    const store = TestBed.inject(SessionStore);
    // Si la carga falla (la red), el siguiente acercamiento lo intenta otra vez.
    store.preload();
    await new Promise((resolve) => setTimeout(resolve));
    fail = false;
    store.preload();
    store.preload();
    await new Promise((resolve) => setTimeout(resolve));
    store.preload();
    expect(loads).toBe(2);
    expect(engine.calls).toEqual([['prepare', ['alfar']]]);
  });

  it('pausar justo después de arrancar pausa: la entrada lee el último estado del audio', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    engine.emit(withContent());
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    store.input({ type: 'press', control: 'play' });
    expect(engine.sent().at(-1)).toEqual({ type: 'play' });
    // El audio ya dice «en marcha», pero los signals aún no lo saben (llega antes de 100 ms).
    const playing = status({
      transport: 'playing',
      layers: [layer({ hasContent: true }), layer(), layer(), layer()],
    });
    engine.emit({ type: 'status', status: playing });
    store.input({ type: 'press', control: 'play' });
    expect(engine.sent().at(-1)).toEqual({ type: 'pause' });
  });
});

describe('SessionStore: la canción', () => {
  afterEach(() => vi.useRealTimers());

  const CANDIL = song({
    present: true,
    id: 'candil',
    serial: 1,
    duration: 113.6,
    loaded: 113.6,
    bpm: 90,
  });
  const OPTIONS = { level: 0.8, filter: 0, repeat: false, play: true };
  /** Lo que haría el motor al llegarle la canción: el estado que la trae y, detrás, «ya está». */
  const arrive = (engine: FakeEngine, change: Partial<CoreStatus> = {}) => {
    engine.emit({ type: 'status', status: status({ song: CANDIL, ...change }) });
    engine.loadingSong(null);
  };

  it('poner una: se pide con sus ajustes y la pantalla lo cuenta hasta que suena, sin parpadear', async () => {
    const { store, engine } = await setup();
    store.input({ type: 'choose-song', song: 'candil' });
    expect(engine.calls).toContainEqual(['playSong', 'candil', OPTIONS]);
    expect(store.display().lines[1]).toBe('CANCIÓN · CANDIL');
    expect(store.display().status).toBe('PREPARANDO 0 %');
    // El estado que la trae llega antes que el aviso de que ya está, y los dos se ven a la vez.
    arrive(engine, { transport: 'playing' });
    expect(store.audio()).toMatchObject({
      songLoading: null,
      song: { source: 'library', id: 'candil', bpm: 90, duration: 113.6, pending: false },
    });
    expect(store.display().status).toBe('0:00 / 1:54');
  });

  it('su progreso llega a los signals como mucho 10 veces por segundo', async () => {
    const { store, engine } = await setup();
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    store.input({ type: 'choose-song', song: 'candil' });
    const progress = () => store.audio().songLoading?.progress;
    engine.loadingSong({ source: 'library', id: 'candil', progress: 0.2 });
    expect(progress()).toBe(0);
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    engine.loadingSong({ source: 'library', id: 'candil', progress: 0.4 });
    expect(progress()).toBe(0.4);
    // Otra canción se ve al momento.
    engine.loadingSong({ source: 'library', id: 'ronda', progress: 0 });
    expect(store.audio().songLoading?.id).toBe('ronda');
  });

  it('la primera vez, la pantalla lo dice antes de que llegue el motor; si no llega, deja de decirlo', async () => {
    let deliver: (engine: AudioEngine | null) => void = () => undefined;
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AUDIO_ENGINE_API,
          useValue: {
            load: () =>
              new Promise<AudioEngine>((resolve, reject) => {
                deliver = (engine) => (engine ? resolve(engine) : reject(new Error('red')));
              }),
            ...new FakeAutosave().api,
          },
        },
      ],
    });
    const store = TestBed.inject(SessionStore);
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    store.input({ type: 'choose-song', song: 'ronda' });
    expect(store.display().status).toBe('PREPARANDO 0 %');
    deliver(null);
    await settle();
    expect(store.audio().songLoading).toBeNull();
    expect(store.engineState()).toBe('error');
    // La segunda vez llega; también con un archivo propio.
    store.openSong(new File(['x'], 'Mi tema.mp3'));
    expect(store.display().lines[1]).toBe('CANCIÓN · MI TEMA');
    const engine = new FakeEngine();
    deliver(engine as unknown as AudioEngine);
    await settle();
    expect(engine.calls).toContainEqual(['playSongFile', 'Mi tema.mp3', OPTIONS]);
  });

  it('un archivo propio: el selector se abre en el gesto y el archivo va al motor', async () => {
    const { store, engine } = await setup();
    const picked: string[] = [];
    store.setFilePicker((kind) => picked.push(kind));
    store.input({ type: 'open-song' });
    expect(picked).toEqual(['song']);
    store.openSong(new File(['x'], 'Mi tema.mp3'));
    expect(engine.calls).toContainEqual(['playSongFile', 'Mi tema.mp3', OPTIONS]);
    expect(store.state().onSong).toBe(true);
    // Durante una toma no se abre ninguno.
    engine.emit({
      type: 'status',
      status: status({ recording: 'recording', recordLayer: 0, transport: 'playing' }),
    });
    const calls = engine.calls.length;
    store.openSong(new File(['x'], 'Otra.mp3'));
    expect(engine.calls.slice(calls)).toEqual([]);
    expect(store.message()?.screen).toBe('BLOQUEADO EN LA TOMA');
  });

  /** La canción de una sesión guardada con un archivo del equipo. */
  const SAVED: SavedSong = {
    source: 'file',
    id: 'Mi tema.mp3',
    seconds: 221,
    level: 0.5,
    filter: 0.2,
    repeat: false,
    startBeat: 0,
    bpm: 120,
    barSeconds: 0.5,
  };

  it('una sesión con una incluida: el disco y el brazo van con ella', async () => {
    const { store, engine } = await setup();
    engine.opened = loaded({}, 'coming');
    engine.loadingSong({ source: 'library', id: 'candil', progress: 0 });
    await store.openFile(new File([], 'sesion.torno'));
    expect(store.message()?.screen).toBe('SESIÓN CARGADA');
    expect(store.state().onSong).toBe(true);
    expect(store.missingSong()).toBeNull();
  });

  it('una sesión con un archivo propio: dice que falta, lo pide y, al elegirlo, vuelve a ella', async () => {
    const { store, engine } = await setup();
    const picked: string[] = [];
    store.setFilePicker((kind) => picked.push(kind));
    engine.opened = loaded({}, 'missing');
    engine.emit({ type: 'missing-song', song: SAVED });
    await store.openFile(new File([], 'sesion.torno'));
    expect(store.message()).toMatchObject({ screen: 'FALTA LA CANCIÓN', tone: 'info' });
    expect(store.state().onSong).toBe(false);
    expect(store.missingSong()).toEqual(SAVED);
    store.askForMissingSong();
    expect(picked).toEqual(['missing-song']);
    // Se llame como se llame, es el que faltaba: lo coloca el motor. Mientras se abre, no se pide.
    store.findMissingSong(new File(['x'], 'copia de mi tema.mp3'));
    expect(engine.calls.at(-1)).toEqual(['findSong', 'copia de mi tema.mp3']);
    expect(store.state().onSong).toBe(true);
    expect(store.missingSong()).toBeNull();
    // Si no se puede leer, sigue faltando.
    engine.emit({ type: 'problem', code: 'song-damaged' });
    engine.loadingSong(null);
    expect(store.missingSong()).toEqual(SAVED);
    // Y si entra, ya no.
    engine.emit({ type: 'missing-song', song: null });
    expect(store.missingSong()).toBeNull();
  });

  it('seguir sin la canción que falta: deja de pedirse y así se autoguarda', async () => {
    const { store, engine } = await setup();
    engine.emit({ type: 'missing-song', song: SAVED });
    store.forgetMissingSong();
    expect(store.missingSong()).toBeNull();
    expect(engine.calls.map((call) => call[0]).slice(-2)).toEqual([
      'forgetSong',
      'scheduleAutosave',
    ]);
  });

  it('exportar la mezcla con la canción, solo si se pide y hay una puesta', async () => {
    const { store, engine } = await setup();
    const settle = () => new Promise((resolve) => setTimeout(resolve));
    const main = (...steps: (number | 'press')[]) => {
      for (const step of steps) {
        store.input(
          step === 'press'
            ? { type: 'press', control: 'main' }
            : { type: 'turn', control: 'main', steps: step },
        );
      }
    };
    // SESIÓN → EXPORTAR MEZCLA → CANCIÓN: ENTERA → EXPORTAR.
    main('press', SESSION, 'press', 2, 'press', 2, 'press', 1, 'press', 1, 'press');
    await settle();
    const exported = () => engine.calls.filter((call) => call[0] === 'exportMix').map((c) => c[1]);
    expect(exported()).toEqual([{ repeats: 4, fadeOut: true, withSong: false }]);
    arrive(engine);
    main('press');
    await settle();
    expect(exported()[1]).toEqual({ repeats: 4, fadeOut: true, withSong: true });
  });

  it('con solo una canción puesta, «Recuperar» también pide confirmación', async () => {
    const { store, engine } = await setup();
    await store.checkAutosave();
    arrive(engine);
    await store.recover();
    expect(store.confirmRecover()).toBe('main');
  });

  it('en reposo, ponerla despierta el audio dentro del gesto', async () => {
    const { store, engine } = await setup();
    engine.state = 'standby';
    store.input({ type: 'choose-song', song: 'candil' });
    expect(engine.calls.map((call) => call[0]).slice(-2)).toEqual(['wake', 'playSong']);
  });

  it('volumen, repetir, tempo, disco y quitar llegan al núcleo', async () => {
    const { store, engine } = await setup();
    const before = engine.sent().length;
    store.input({ type: 'choose-song', song: 'candil' });
    arrive(engine);
    store.input({ type: 'turn', control: 'arm', steps: 30 });
    store.input({ type: 'grab' });
    store.input({ type: 'drop' });
    store.input({ type: 'remove-song' });
    expect(engine.sent().slice(before)).toEqual([
      { type: 'set-filter', layer: 4, amount: 0.3 },
      { type: 'disc-hold', layer: 4 },
      { type: 'disc-release' },
      { type: 'set-song', song: null },
    ]);
    expect(store.state().controls.song.filter).toBe(0);
    // Ya sin ella, quitarla otra vez se dice.
    engine.emit({ type: 'status', status: status() });
    store.input({ type: 'remove-song' });
    expect(store.message()?.screen).toBe('NO HAY CANCIÓN');
    expect(engine.sent().slice(before)).toHaveLength(4);
  });

  it('ponerla, repetirla, marcar su 1 y quitarla son cambios de la sesión: se autoguardan', async () => {
    const { store, engine } = await setup();
    const saves = () => engine.calls.filter((call) => call[0] === 'scheduleAutosave').length;
    store.input({ type: 'choose-song', song: 'candil' });
    expect(saves()).toBe(0);
    arrive(engine, { notices: [notice({ code: 'song-started' })], noticeCount: 1 });
    expect(saves()).toBe(1);
    // Menú → CANCIÓN, abierta por CANDIL: de ahí a REPETIR, a MARCAR EL 1 y a QUITAR.
    const main = (steps: number) => store.input({ type: 'turn', control: 'main', steps });
    const press = () => store.input({ type: 'press', control: 'main' });
    press();
    press();
    main(8);
    press();
    main(1);
    press();
    expect(engine.sent().at(-1)).toEqual({ type: 'set-song-repeat', repeat: true });
    expect(saves()).toBe(2);
    main(2);
    press();
    expect(engine.sent().at(-1)).toMatchObject({ type: 'mark-bar' });
    expect(saves()).toBe(3);
    main(1);
    press();
    expect(engine.sent().at(-1)).toEqual({ type: 'set-song', song: null });
    expect(saves()).toBe(4);
  });

  it('se lee en voz que se prepara, y que ha terminado aunque sigan los bucles', async () => {
    vi.useFakeTimers();
    const { store, engine } = await setup();
    store.input({ type: 'choose-song', song: 'candil' });
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('90 bpm, pausa. Canción, candil. Preparando.');
    const layers = [layer({ hasContent: true }), layer(), layer(), layer()];
    arrive(engine, { transport: 'playing', layers });
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('90 bpm, en marcha. Canción, candil.');
    engine.emit({
      type: 'status',
      status: status(
        { transport: 'playing', layers, song: { ...CANDIL, position: 113.6, ended: true } },
        [notice({ code: 'song-ended' })],
      ),
    });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    expect(store.display().status).toBe('FIN DE LA CANCIÓN');
    vi.advanceTimersByTime(700);
    expect(store.announcement()).toBe('90 bpm, en marcha. Canción, candil. Fin de la canción.');
  });

  it('los controles de la canción vuelven a lo que dice el audio', async () => {
    const { store, engine } = await setup();
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    engine.emit({
      type: 'status',
      status: status({ song: { ...CANDIL, level: 0.5, filter: 0.2, repeat: true } }),
    });
    vi.advanceTimersByTime(STATUS_INTERVAL_MS);
    expect(store.state().controls.song).toEqual({ level: 0.5, filter: 0.2, repeat: true });
  });

  it('marcar el 1 manda el pulso que se oía al pulsar, no el del último estado', async () => {
    const { store, engine } = await setup();
    const now = performance.now();
    vi.spyOn(engine, 'heardAt').mockReturnValue(now);
    const markAt = (at: number) => {
      store.input({ type: 'escape' });
      store.input({ type: 'escape' });
      store.input({ type: 'press', control: 'main' });
      store.input({ type: 'press', control: 'main' });
      store.input({ type: 'turn', control: 'main', steps: 10 });
      store.input({ type: 'press', control: 'main', at });
    };
    arrive(engine, { transport: 'playing', beat: 12, bpm: 120 });
    markAt(now + 250);
    // A 120 BPM, un cuarto de segundo es medio pulso.
    expect(engine.sent().at(-1)).toEqual({ type: 'mark-bar', beat: 12.5 });
    expect(store.message()?.screen).toBe('1 MARCADO');
    // Parada, el pulso no avanza.
    arrive(engine, { beat: 7, bpm: 120 });
    markAt(now + 500);
    expect(engine.sent().at(-1)).toEqual({ type: 'mark-bar', beat: 7 });
    engine.emit({
      type: 'status',
      status: status({ song: CANDIL }, [notice({ command: 'mark-bar', reason: 'disc' })]),
    });
    expect(store.message()?.screen).toBe('NO SE HA MARCADO');
  });

  it('con el micrófono abierto y una canción, el aviso de los auriculares dura toda la toma', async () => {
    const { store, engine } = await setup();
    const taking = { recording: 'recording', recordLayer: 0, transport: 'playing' } as const;
    const publish = async (change: Partial<CoreStatus>) => {
      engine.emit({ type: 'status', status: status(change) });
      await new Promise((resolve) => setTimeout(resolve, STATUS_INTERVAL_MS + 10));
    };
    engine.emit({ type: 'mic', mic: 'on' });
    await publish(taking);
    expect(store.headphones()).toBe(false);
    await publish({ ...taking, song: CANDIL });
    expect(store.headphones()).toBe(true);
    engine.emit({ type: 'mic', mic: 'off' });
    expect(store.headphones()).toBe(false);
  });

  it('agarrar el disco de una canción que se acaba de ir no dice que no hay nada que deshacer', async () => {
    const { store, engine } = await setup();
    engine.emit({
      type: 'status',
      status: status({}, [notice({ command: 'disc-hold', reason: 'empty' })]),
    });
    expect(store.message()).toBeNull();
    engine.emit({
      type: 'status',
      status: status({}, [notice({ command: 'undo', reason: 'empty' })]),
    });
    expect(store.message()?.screen).toBe('NADA QUE DESHACER');
  });
});
