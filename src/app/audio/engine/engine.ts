/**
 * AudioEngine (PLAN §4.3): el audio en el hilo principal. Se carga con `import()` (nunca va en el
 * bundle inicial) y es el único sitio que toca el `AudioContext`, el micrófono y los archivos.
 *
 * - **Arranque.** Adopta el contexto que creó el desbloqueo en el gesto (nunca crea uno), carga el
 *   módulo del worklet con 5 s de espera y conecta el nodo. Si no hay contexto, o el sistema lo
 *   tiene suspendido, espera a un toque («Toca para activar el sonido» / «Toca para reanudar»).
 * - **Comandos** hacia `LoopCore` (los de antes de que el nodo exista esperan en una cola) y
 *   **estado** de vuelta (≤ 30/s), que se reparte a quien escuche.
 * - **Canción**: la prepara la platina (`song-deck.ts`), que se la da al núcleo según llega.
 * - **Micrófono** solo al grabar o calibrar, con `play-and-record` en la sesión de audio, y suelto
 *   al acabar la toma, en reposo y con la pestaña oculta.
 * - **Reposo**: cancela la toma, pausa, suelta el micrófono y suspende el contexto.
 *
 * Devuelve códigos de error, nunca textos: los pone la interfaz.
 */
import { measureLatency } from '../core/calibration';
import {
  PROCESSOR_NAME,
  PROTOCOL_VERSION,
  isCurrentMessage,
  type CalibrationEvent,
  type CoreCommand,
  type CoreCommandBody,
  type CoreStatus,
  type ExportPartResponse,
  type ExportWorkerRequest,
  type ExportWorkerResponse,
  type LibrarySound,
  type Notice,
  type RenderSoundResponse,
  type SessionCopyEvent,
  type SynthWorkerRequest,
  type SynthWorkerResponse,
  type WorkletEvent,
  type WorkletRequest,
} from '../core/protocol';
import { MAX_SONG_MIX_SECONDS } from '../core/constants';
import { TRANSIENT_BUDGET_BYTES } from '../core/memory';
import type { SessionState } from '../core/session';
import { songBytes, songFramesAt } from '../core/song';
import { createSongPage, songPageCount } from '../core/song-pages';
import { mixPeak, waveformPeaks } from '../core/waveform';
import {
  isTornoError,
  MAX_TORNO_BYTES,
  readTorno,
  TORNO_EXTENSION,
  TORNO_MIME,
  writeTorno,
  type SavedSong,
  type TornoSettings,
} from '../files/torno-format';
import { createZip, type ZipEntry } from '../files/zip';
import { clearAutosave, loadAutosave, saveAutosave, type AutosaveSlot } from './autosave';
import {
  playbackStats,
  waitForSound,
  type EngineDiagnostics,
  type OutputWindow,
} from './diagnostics';
import { download, fileStamp } from './download';
import {
  autoLatencySeconds,
  latencyFrames,
  loadLatency,
  saveLatency,
  type LatencySetting,
} from './latency';
import { Microphone, MicrophoneError, type MicrophoneErrorCode } from './microphone';
import { resampleSession } from './resample';
import {
  SongDeck,
  songName,
  type SongErrorCode,
  type SongLoading,
  type SongOptions,
} from './song-deck';
import { readSongFile } from './song-file';
import { createSynthWorker } from './synth-worker';
import { holdAudioUnlock, onAudioUnlock, setAudioSessionType, unlockedContext } from './unlock';
import { WORKLET_PATH } from './worklet-url.generated';

export type EngineState =
  /** Sin arrancar. */
  | 'idle'
  /** Cargando el módulo del worklet. */
  | 'loading'
  /** Listo: el contexto está en marcha y el núcleo responde. */
  | 'ready'
  /** Hace falta un toque para activar el sonido (el toque llegó antes que el JS, o no hubo). */
  | 'needs-gesture'
  /** El sistema ha suspendido el audio (una llamada, otra app…): hace falta un toque. */
  | 'interrupted'
  | 'standby'
  /** No se puede seguir: ver `error` (algunos se pueden reintentar). */
  | 'error';

export type EngineErrorCode =
  | 'no-web-audio'
  | 'worklet-timeout'
  | 'worklet-failed'
  | 'calibration-failed'
  | 'sound-failed'
  /** El archivo no es un `.torno` válido (no se ha cambiado nada). */
  | 'file-invalid'
  /** Un `.torno` de una versión más nueva. */
  | 'file-version'
  | 'file-too-large'
  | 'file-read'
  /** No se ha podido cargar la sesión (sin audio, o al remuestrearla): no se ha cambiado nada. */
  | 'load-failed'
  /** Durante una toma no se cambia de sesión: no se ha cambiado nada. */
  | 'load-locked'
  | 'save-failed'
  | 'export-failed'
  /** No hay nada que exportar. */
  | 'export-empty'
  /** Solo hay una canción, y se ha pedido la mezcla sin ella. */
  | 'export-only-song'
  /** Con la canción, la mezcla pasaría de `MAX_SONG_MIX_SECONDS`. */
  | 'export-too-long'
  /** El navegador no deja más espacio para el autoguardado. */
  | 'autosave-quota'
  /** Se autoguarda la sesión, pero no el archivo de su canción. */
  | 'autosave-song'
  | SongErrorCode
  | MicrophoneErrorCode;

export type MicState = 'off' | 'requesting' | 'on';

export type EngineEvent =
  | { readonly type: 'state'; readonly state: EngineState; readonly error: EngineErrorCode | null }
  | { readonly type: 'status'; readonly status: CoreStatus }
  | { readonly type: 'mic'; readonly mic: MicState }
  /** La canción que se está preparando (`null` al entrar, al cancelarla o si falla). */
  | { readonly type: 'song'; readonly loading: SongLoading | null }
  /** La canción de la sesión cuyo archivo hay que elegir (`null`: ya no falta). */
  | { readonly type: 'missing-song'; readonly song: SavedSong | null }
  /** Algo no ha salido (el motor sigue funcionando): la interfaz lo cuenta. */
  | { readonly type: 'problem'; readonly code: EngineErrorCode };

/** Lo que se ha abierto de un archivo o del autoguardado. */
export interface LoadedSession {
  readonly settings: TornoSettings;
  /** Su canción: no tenía, está entrando o hay que elegir su archivo. */
  readonly song: 'none' | 'coming' | 'missing';
}

/** Copia de lo que hay en el núcleo. */
type SessionCopy = Pick<SessionCopyEvent, 'session' | 'song'>;

/** Un sonido de la biblioteca en la caché del motor. */
interface CachedSound {
  readonly pcm: Float32Array;
  readonly lengthBeats: number;
}

export interface ExportMixOptions {
  /** Vueltas de los bucles, 1–8. Con la canción no cuentan. */
  readonly repeats: number;
  readonly fadeOut: boolean;
  readonly withSong: boolean;
}

export interface RecordOptions {
  readonly layer: number;
  readonly bars: 0 | 1 | 2 | 4;
  readonly countIn: boolean;
  readonly fitTempo: boolean;
}

const MODULE_TIMEOUT_MS = 5000;
/**
 * La frecuencia que se supone al preparar sin contexto: la de los móviles (Android e iPhone) y la
 * de la mayoría de los PC. Con otra (44,1 kHz en algunos Mac y en el CI de Linux), la primera
 * reproducción renderiza otra vez, en caliente.
 */
const LIKELY_SAMPLE_RATE = 48_000;
const REQUEST_TIMEOUT_MS = 10_000;
/** Lo que «Grabar» espera a un audio que carga o se reanuda: más de lo que puede tardar el módulo. */
const RECORD_WAIT_MS = 10_000;
/** Lo que guardar y exportar esperan a que la canción acabe de llegar. */
const SONG_WAIT_MS = 60_000;
/** Lo que se espera a que el núcleo diga que ha soltado memoria. */
const TRIM_WAIT_MS = 1000;
/** Antirrebote del autoguardado tras una edición. */
const AUTOSAVE_DELAY_MS = 1500;
/** Tras pedir el reposo, se espera a que la salida se apague antes de suspender el contexto. */
const STANDBY_FADE_MS = 150;
/** La escucha de la anatomía: pico de la mezcla (−1 dBFS), margen al empezar y fundidos, en s. */
const PREVIEW_PEAK = 10 ** (-1 / 20);
const PREVIEW_LEAD_S = 0.03;
const PREVIEW_FADE_S = 0.01;
const PREVIEW_STOP_S = 0.02;

/** Una carga del módulo por contexto; si falla, el siguiente intento vuelve a cargarlo. */
const modules = new WeakMap<AudioContext, Promise<void>>();

export class AudioEngine {
  #state: EngineState = 'idle';
  #error: EngineErrorCode | null = null;
  #context: AudioContext | null = null;
  #node: AudioWorkletNode | null = null;
  #starting: Promise<void> | null = null;
  #status: CoreStatus | null = null;
  readonly #queue: { command: CoreCommand; transfer: Transferable[] }[] = [];
  readonly #listeners = new Set<(event: EngineEvent) => void>();
  readonly #statusWaiters = new Set<(status: CoreStatus) => void>();
  readonly #copies = new Map<number, (copy: SessionCopy) => void>();
  #calibration: {
    resolve: (event: CalibrationEvent) => void;
    reject: (error: Error) => void;
  } | null = null;
  /** La calibración en curso, para cancelarla a propósito (reposo, pestaña oculta). */
  #calibrationRun: { cancelled: boolean } | null = null;
  #nextId = 1;

  readonly #mic = new Microphone();
  #micState: MicState = 'off';
  /** Capa que se graba con el micrófono abierto (−1 si ninguna). */
  #micLayer = -1;
  /** Cambia con cada «Grabar»: una petición cancelada no revive si después se hace otra. */
  #recordRequest = 0;
  #latency: LatencySetting = loadLatency();

  readonly #songs = new SongDeck({
    send: (command, transfer) => this.#post(command, transfer),
    canSetSong: () => (this.#status?.recording ?? 'idle') === 'idle' && !this.#calibrationRun,
    songSpeed: (bpm) => this.#songSpeed(bpm),
    onLoading: (loading) => this.#emit({ type: 'song', loading }),
    onMissing: (song) => this.#emit({ type: 'missing-song', song }),
    onError: (code) => this.#emit({ type: 'problem', code }),
  });

  #synth: Worker | null = null;
  /**
   * El worker de exportación se crea al arrancar y se reutiliza: exportar no hace ninguna petición
   * de red (PLAN §5, privacidad).
   */
  #exporter: Worker | null = null;
  #autosaveTimer: ReturnType<typeof setTimeout> | undefined;
  #autosaveSettings: TornoSettings | null = null;
  #autosaveSlot: AutosaveSlot = 'main';
  /** Sube al cancelar: un autoguardado que ya estaba copiando la sesión no llega a escribir. */
  #autosaveGeneration = 0;
  /** El archivo que no cabe en el autoguardado: ni se avisa ni se intenta con cada cambio. */
  #songNotSaved: { readonly file: File; readonly slot: AutosaveSlot } | null = null;
  /** Los sonidos renderizados (o renderizándose), por sonido y frecuencia: `alfar@48000`. */
  readonly #sounds = new Map<string, Promise<CachedSound>>();
  /** Ya se ha preparado en silencio (`prepare`). */
  #prepared = false;
  /** La escucha de la anatomía de un bucle que suena (o `null`), y cuál es la última pedida. */
  #preview: { gain: GainNode; sources: AudioBufferSourceNode[] } | null = null;
  #previewToken = 0;
  /** Solo con el diagnóstico (`measureFirstSound`): lee lo que sale del núcleo. */
  #analyser: AnalyserNode | null = null;
  #analyserData: Float32Array<ArrayBuffer> | null = null;

  constructor() {
    onAudioUnlock(() => this.#onUnlock());
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.#onHidden();
      });
    }
  }

  get state(): EngineState {
    return this.#state;
  }

  get error(): EngineErrorCode | null {
    return this.#error;
  }

  get latency(): LatencySetting {
    return this.#latency;
  }

  /**
   * ¿Se graba o se calibra, o está a punto? El micrófono se pide antes que la toma: así se sabe antes
   * de que el núcleo lo diga. Mientras, no se cambia de sesión.
   */
  get taking(): boolean {
    return this.#micState !== 'off' || (this.#status?.recording ?? 'idle') !== 'idle';
  }

  /** Estimación automática de la latencia de ida y vuelta, en ms (con el contexto en marcha). */
  get autoLatencyMs(): number {
    return this.#context ? autoLatencySeconds(this.#context, this.#mic.inputLatency) * 1000 : 0;
  }

  // --- Diagnóstico (`?diagnostico=1`) -----------------------------------------------------------

  /** Lo que el navegador dice del audio ahora mismo (para las pruebas en los móviles). */
  diagnostics(): EngineDiagnostics {
    const context = this.#context;
    const ms = (seconds: number | undefined) =>
      typeof seconds === 'number' && Number.isFinite(seconds) ? seconds * 1000 : null;
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    return {
      contextState: context?.state ?? null,
      sampleRate: context?.sampleRate ?? null,
      baseLatencyMs: context ? ms(context.baseLatency) : null,
      outputLatencyMs: context ? ms(context.outputLatency) : null,
      inputLatencyMs: this.#micState === 'on' ? this.#mic.inputLatency * 1000 : null,
      autoLatencyMs: this.autoLatencyMs,
      latency: this.#latency,
      audioSession: session?.type ?? null,
      memoryBytes: this.#status?.memoryBytes ?? null,
      playback: context ? playbackStats(context) : null,
    };
  }

  /**
   * Cuántos ms tarda en sonar algo desde `since` (reloj de `performance.now()`, el del toque), o
   * `null` si no suena en `timeoutMs`. Si el audio aún está cargando, la espera lo incluye.
   */
  measureFirstSound(since: number, timeoutMs = 5000): Promise<number | null> {
    return waitForSound(() => this.#output(), since, timeoutMs);
  }

  /**
   * Lo último que ha salido del núcleo, con la hora a la que sale por el altavoz su última muestra
   * (crea el analizador la primera vez). La ventana, de 16384 muestras (≈ 0,34 s a 48 kHz), cubre
   * de sobra lo que pueda tardar en leerse aunque el hilo principal esté ocupado.
   */
  #output(): OutputWindow | null {
    const context = this.#context;
    const node = this.#node;
    if (!context || !node) return null;
    if (!this.#analyser || !this.#analyserData) {
      this.#analyser = new AnalyserNode(context, { fftSize: 16_384 });
      this.#analyserData = new Float32Array(this.#analyser.fftSize);
      node.connect(this.#analyser);
    }
    this.#analyser.getFloatTimeDomainData(this.#analyserData);
    // La última muestra del analizador es la de `currentTime`; `getOutputTimestamp` dice a qué hora
    // sale por el altavoz el instante del contexto que suena ahora. Sin esa marca, la hora actual.
    const stamp =
      typeof context.getOutputTimestamp === 'function' ? context.getOutputTimestamp() : undefined;
    const end =
      stamp?.performanceTime && stamp.contextTime !== undefined
        ? stamp.performanceTime + (context.currentTime - stamp.contextTime) * 1000
        : performance.now();
    return { samples: this.#analyserData, sampleRate: context.sampleRate, end };
  }

  /**
   * Cuándo sale por el altavoz el final del bloque de un estado del núcleo (reloj de
   * `performance.now()`): el disco del 3D va con lo que suena, y no depende de cuándo llegó el
   * mensaje (con el hilo principal ocupado, puede tardar). `getOutputTimestamp` dice a qué hora sale
   * un instante del contexto. Sin esa marca, la hora de ahora corregida con lo que el contexto ya ha
   * avanzado desde el estado, más la latencia de salida.
   */
  heardAt(status: CoreStatus): number {
    const context = this.#context;
    if (!context) return performance.now();
    const seconds = status.contextFrame / context.sampleRate;
    const stamp =
      typeof context.getOutputTimestamp === 'function' ? context.getOutputTimestamp() : undefined;
    if (stamp?.performanceTime && stamp.contextTime !== undefined) {
      return stamp.performanceTime + (seconds - stamp.contextTime) * 1000;
    }
    const latency = (context.outputLatency || 0) + (context.baseLatency || 0);
    return performance.now() + (seconds - context.currentTime + latency) * 1000;
  }

  subscribe(listener: (event: EngineEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  // --- Arranque --------------------------------------------------------------------------------

  /** Arranca (o espera a que arranque). Sin contexto desbloqueado, pasa a `needs-gesture`. */
  start(): Promise<void> {
    if (this.#state === 'ready' || this.#state === 'standby') return Promise.resolve();
    if (this.#starting) return this.#starting;
    if (typeof AudioContext === 'undefined') {
      this.#setState('error', 'no-web-audio');
      return Promise.resolve();
    }
    const context = unlockedContext();
    if (!context) {
      this.#setState('needs-gesture');
      return Promise.resolve();
    }
    this.#starting = this.#boot(context).finally(() => (this.#starting = null));
    return this.#starting;
  }

  /** Reintentar tras un error del módulo (5 s sin cargar o fallo de red). */
  retry(): Promise<void> {
    if (this.#state === 'error' && this.#error === 'no-web-audio') return Promise.resolve();
    if (this.#state === 'error') this.#setState('idle');
    return this.start();
  }

  async #boot(context: AudioContext): Promise<void> {
    this.#setState('loading');
    if (this.#context !== context) {
      this.#context = context;
      context.addEventListener('statechange', () => this.#onContextState());
    }
    try {
      await loadModule(context);
    } catch (error) {
      this.#setState(
        'error',
        error instanceof ModuleTimeout ? 'worklet-timeout' : 'worklet-failed',
      );
      return;
    }
    if (!this.#node) {
      const node = new AudioWorkletNode(context, PROCESSOR_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 1,
        channelCountMode: 'explicit',
        channelInterpretation: 'speakers',
      });
      node.port.onmessage = (event: MessageEvent<unknown>) => this.#receive(event.data);
      node.connect(context.destination);
      this.#node = node;
      this.#exportWorker();
      for (const { command, transfer } of this.#queue.splice(0)) {
        node.port.postMessage(command, transfer);
      }
    }
    this.#onContextState();
  }

  #onUnlock(): void {
    // Un gesto ha desbloqueado (o reanudado) el audio: si se esperaba, se sigue.
    if (this.#state === 'needs-gesture' && !this.#starting) void this.start();
  }

  #onContextState(): void {
    const context = this.#context;
    if (!context || !this.#node) return;
    if (this.#state === 'standby' || this.#state === 'error') return;
    if (context.state === 'running') this.#setState('ready');
    else if (this.#state === 'ready' || this.#state === 'interrupted')
      this.#setState('interrupted');
    else this.#setState('needs-gesture');
  }

  // --- Comandos y estado -----------------------------------------------------------------------

  /** Envía un comando al núcleo (si el nodo aún no existe, espera en la cola). */
  send(command: CoreCommandBody, transfer: Transferable[] = []): void {
    this.#songs.onCommand(command);
    this.#post(command, transfer);
  }

  #post(command: CoreCommandBody, transfer: Transferable[] = []): void {
    const message = { v: PROTOCOL_VERSION, ...command } as CoreCommand;
    if (this.#node) this.#node.port.postMessage(message, transfer);
    else this.#queue.push({ command: message, transfer });
  }

  #request(request: WorkletRequest, transfer: Transferable[] = []): void {
    this.#node?.port.postMessage(request, transfer);
  }

  #receive(data: unknown): void {
    if (!isCurrentMessage(data)) return;
    const event = data as WorkletEvent;
    switch (event.type) {
      case 'status':
        this.#status = event;
        for (let i = 0; i < event.noticeCount; i++) this.#onNotice(event.notices[i]!);
        for (const waiter of this.#statusWaiters) waiter(event);
        this.#emit({ type: 'status', status: event });
        // Después: cuando diga que la canción ya está, quien escucha tiene el estado que la trae.
        this.#songs.onStatus(event);
        return;
      case 'session':
        this.#copies.get(event.id)?.(event);
        this.#copies.delete(event.id);
        return;
      case 'calibration':
        this.#calibration?.resolve(event);
        this.#calibration = null;
        return;
    }
  }

  #onNotice(notice: Notice): void {
    const takeOver =
      (notice.code === 'take-committed' || notice.code === 'take-cancelled') &&
      notice.layer === this.#micLayer;
    const recordRejected = notice.code === 'rejected' && notice.command === 'record';
    if (takeOver || recordRejected) this.#closeMic();
  }

  /** Espera a que el estado cumpla `predicate` (o falla a los `ms`). */
  #until(predicate: (status: CoreStatus) => boolean, ms: number): Promise<CoreStatus> {
    if (this.#status && predicate(this.#status)) return Promise.resolve(this.#status);
    return new Promise((resolve, reject) => {
      const done = (status: CoreStatus) => {
        if (!predicate(status)) return;
        clearTimeout(timer);
        this.#statusWaiters.delete(done);
        resolve(status);
      };
      const timer = setTimeout(() => {
        this.#statusWaiters.delete(done);
        reject(new Error('timeout'));
      }, ms);
      this.#statusWaiters.add(done);
    });
  }

  // --- Grabación y micrófono -------------------------------------------------------------------

  /**
   * Grabar: si no hay toma, pide el micrófono, aplica la latencia y empieza (el núcleo decide cuándo,
   * según la duración y la cuenta previa). Con una toma en marcha, la cierra o cancela la cuenta
   * previa. Pulsar otra vez mientras se espera el permiso lo cancela.
   */
  async record(options: RecordOptions): Promise<void> {
    const status = this.#status;
    if (status && status.recording !== 'idle') {
      this.send({ type: 'record', ...options });
      return;
    }
    // Pulsar otra vez mientras se espera (al audio o al permiso del micrófono) lo cancela.
    if (this.#requestingMic()) {
      this.#closeMic();
      return;
    }
    setAudioSessionType('play-and-record');
    this.#setMic('requesting');
    const request = ++this.#recordRequest;
    // Con el audio aún cargando (recién tocado) o reanudándose (recién salido del reposo), grabar
    // espera, como reproducir espera en la cola.
    if (this.#state === 'loading') await this.#loaded(RECORD_WAIT_MS);
    // Cancelada mientras tanto: `#closeMic` ya lo ha dejado en «off» (o lo ha vuelto a pedir otra).
    if (!this.#requestingMic() || request !== this.#recordRequest) return;
    const context = this.#context;
    const node = this.#node;
    // Ni sin audio ni con la pestaña oculta (se puede ocultar mientras carga): nadie vería que graba.
    if (!context || !node || this.#state !== 'ready' || document.visibilityState === 'hidden') {
      this.#closeMic();
      return;
    }
    let opened: boolean;
    try {
      opened = await this.#mic.connect(context, node);
    } catch (error) {
      this.#closeMic();
      this.#emit({ type: 'problem', code: micCode(error) });
      return;
    }
    if (!opened) return;
    this.#micLayer = options.layer;
    this.#setMic('on');
    this.send({ type: 'set-latency', frames: this.#latencyFrames() });
    this.send({ type: 'record', ...options });
  }

  /**
   * Espera a que el motor salga de «cargando»: a que arranque o a que el navegador reanude el audio;
   * como mucho, `ms`. Mira el estado y no la promesa de `resume()`, que puede quedarse pendiente
   * aunque el audio vuelva con otro gesto (unlock.ts).
   */
  #loaded(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      };
      const timer = setTimeout(done, ms);
      const unsubscribe = this.subscribe((event) => {
        if (event.type === 'state' && event.state !== 'loading') done();
      });
    });
  }

  /** Cancelar la toma (o la cuenta previa, o la petición del micrófono). */
  cancelRecording(): void {
    this.send({ type: 'cancel-recording' });
    this.#closeMic();
  }

  #closeMic(): void {
    this.#mic.close();
    this.#micLayer = -1;
    setAudioSessionType('playback');
    this.#setMic('off');
  }

  /** ¿Se espera para grabar o calibrar (al audio o al permiso del micrófono)? */
  #requestingMic(): boolean {
    return this.#micState === 'requesting';
  }

  #setMic(mic: MicState): void {
    if (mic === this.#micState) return;
    this.#micState = mic;
    this.#emit({ type: 'mic', mic });
  }

  #latencyFrames(): number {
    const rate = this.#context?.sampleRate ?? 48_000;
    return latencyFrames(this.#latency, this.autoLatencyMs / 1000, rate);
  }

  /** Cambia el modo o el valor de la latencia y lo guarda en este dispositivo. */
  setLatency(setting: LatencySetting): void {
    this.#latency = setting;
    saveLatency(setting);
    if (this.#node) this.send({ type: 'set-latency', frames: this.#latencyFrames() });
  }

  /**
   * Calibración por clic: para el transporte, abre el micrófono, hace sonar 8 clics y mide cuánto
   * tardan en volver. Guarda el resultado (modo «calibrada») y lo devuelve en ms. Si se cancela a
   * propósito (reposo o pestaña oculta), devuelve `null`: no es un error que haya que avisar.
   */
  async calibrate(): Promise<number | null> {
    const context = this.#context;
    const node = this.#node;
    if (!context || !node || this.#state !== 'ready') throw new EngineError('calibration-failed');
    const run = { cancelled: false };
    this.#calibrationRun = run;
    try {
      this.send({ type: 'pause' });
      await this.#until((status) => status.transport === 'stopped', 2000);
      if (run.cancelled) return null;
      setAudioSessionType('play-and-record');
      this.#setMic('requesting');
      if (!(await this.#mic.connect(context, node))) throw new EngineError('calibration-failed');
      if (run.cancelled) return null;
      this.#setMic('on');
      const recording = await withTimeout(
        new Promise<CalibrationEvent>((resolve, reject) => {
          this.#calibration = { resolve, reject };
          this.send({ type: 'calibrate' });
        }),
        REQUEST_TIMEOUT_MS,
      );
      const result = measureLatency(recording.pcm, recording.clickFrames, recording.sampleRate);
      if (!result) throw new EngineError('calibration-failed');
      const ms = (1000 * result.latencyFrames) / recording.sampleRate;
      this.setLatency({ mode: 'calibrated', ms: Math.round(ms * 10) / 10 });
      return ms;
    } catch (error) {
      this.send({ type: 'cancel-recording' });
      if (run.cancelled) return null;
      if (error instanceof MicrophoneError) throw new EngineError(error.code);
      throw error instanceof EngineError ? error : new EngineError('calibration-failed');
    } finally {
      this.#calibration = null;
      if (this.#calibrationRun === run) this.#calibrationRun = null;
      this.#closeMic();
    }
  }

  /** Cancela a propósito la calibración en curso (reposo, pestaña oculta), sin aviso de error. */
  #cancelCalibration(): void {
    if (this.#calibrationRun) this.#calibrationRun.cancelled = true;
    this.#calibration?.reject(new EngineError('calibration-failed'));
    this.#calibration = null;
  }

  // --- Reposo y pestaña oculta -----------------------------------------------------------------

  /** Reposo: cancela la toma, pausa, suelta el micrófono y suspende el contexto. */
  async standby(): Promise<void> {
    if (this.#state === 'standby') return;
    holdAudioUnlock(true);
    this.send({ type: 'standby' });
    this.#cancelCalibration();
    this.#closeMic();
    this.stopPreview();
    this.#setState('standby');
    await new Promise((resolve) => setTimeout(resolve, STANDBY_FADE_MS));
    // Si entretanto se ha salido del reposo, el contexto sigue en marcha.
    if (this.state === ('standby' as EngineState)) {
      await this.#context?.suspend().catch(() => undefined);
    }
  }

  /** Salir del reposo. Se llama dentro del gesto: reanuda el contexto antes de cualquier `await`. */
  wake(): void {
    if (this.#state !== 'standby') return;
    holdAudioUnlock(false);
    const context = this.#context;
    if (!context) {
      this.#setState('idle');
      return;
    }
    this.#setState('loading');
    context.resume().then(
      () => this.#onContextState(),
      () => this.#setState('interrupted'),
    );
  }

  #onHidden(): void {
    // Pestaña oculta: la toma (o la cuenta previa, o la calibración) se cancela, el disco se
    // suelta, se pausa y se suelta el micrófono. La escucha de la anatomía, también se para.
    this.stopPreview();
    if (!this.#node) return;
    this.send({ type: 'cancel-recording' });
    this.send({ type: 'disc-release' });
    this.send({ type: 'pause' });
    this.#cancelCalibration();
    this.#closeMic();
  }

  // --- Escuchar sin tocar la sesión ------------------------------------------------------------

  /**
   * Escucha sonidos de la biblioteca sin tocar la sesión (la anatomía de un bucle, PLAN fase 7):
   * una vuelta de su bucle, todos a la vez, por la salida del contexto, con un fundido corto al
   * entrar y al salir. Solo tras un gesto: si el contexto no está desbloqueado, no suena y devuelve
   * `false`. La mezcla se baja lo justo para que su pico no pase de −1 dBFS (sin el limitador del
   * núcleo). Lo que estuviera sonando de antes se para. `onStart` se llama al programarlo, con lo
   * que falta para que suene (en ms). Devuelve `true` al terminar de sonar, o `false` si se para
   * antes.
   */
  async preview(ids: readonly string[], onStart?: (delayMs: number) => void): Promise<boolean> {
    this.stopPreview();
    const token = ++this.#previewToken;
    await this.start();
    const context = this.#context;
    if (!context || this.#state !== 'ready' || ids.length === 0) return false;
    let sounds: CachedSound[];
    try {
      sounds = await Promise.all(ids.map((id) => this.#cachedSound(id, context.sampleRate)));
    } catch {
      this.#emit({ type: 'problem', code: 'sound-failed' });
      return false;
    }
    if (token !== this.#previewToken) return false;
    const length = Math.max(...sounds.map((sound) => sound.pcm.length));
    const gain = new GainNode(context, { gain: 0 });
    gain.connect(context.destination);
    const level = Math.min(1, PREVIEW_PEAK / mixPeak(sounds.map((sound) => sound.pcm)));
    const start = context.currentTime + PREVIEW_LEAD_S;
    const end = start + length / context.sampleRate;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + PREVIEW_FADE_S);
    gain.gain.setValueAtTime(level, end - PREVIEW_FADE_S);
    gain.gain.linearRampToValueAtTime(0, end);
    const sources = sounds.map((sound) => {
      const buffer = new AudioBuffer({ length, sampleRate: context.sampleRate });
      buffer.copyToChannel(sound.pcm as Float32Array<ArrayBuffer>, 0);
      const source = new AudioBufferSourceNode(context, { buffer });
      source.connect(gain);
      source.start(start);
      return source;
    });
    this.#preview = { gain, sources };
    onStart?.((start - context.currentTime) * 1000);
    return new Promise<boolean>((resolve) => {
      sources[0]!.onended = () => {
        const finished = this.#preview?.gain === gain;
        if (finished) this.#preview = null;
        gain.disconnect();
        resolve(finished);
      };
    });
  }

  /** Para la escucha de la anatomía (con un fundido de 20 ms, sin chasquido). */
  stopPreview(): void {
    this.#previewToken++;
    const preview = this.#preview;
    const context = this.#context;
    this.#preview = null;
    if (!preview || !context) return;
    const now = context.currentTime;
    preview.gain.gain.cancelScheduledValues(now);
    preview.gain.gain.setValueAtTime(preview.gain.gain.value, now);
    preview.gain.gain.linearRampToValueAtTime(0, now + PREVIEW_STOP_S);
    for (const source of preview.sources) source.stop(now + PREVIEW_STOP_S + 0.005);
  }

  // --- Sonidos y sesión ------------------------------------------------------------------------

  /**
   * Prepara en silencio, antes del gesto, lo que necesita la primera reproducción (PLAN §5,
   * «Síntesis»): el módulo del worklet, a la caché del navegador, y esos sonidos, renderizados en
   * el worker de síntesis. No crea el contexto ni suena. Sin contexto, la frecuencia es una
   * suposición (`LIKELY_SAMPLE_RATE`): si el contexto sale con otra, el sonido se renderiza otra
   * vez al reproducir, ya con el worker en marcha y en caliente.
   */
  prepare(sounds: readonly string[]): void {
    if (this.#prepared) return;
    this.#prepared = true;
    prefetchModule();
    const rate = (this.#context ?? unlockedContext())?.sampleRate ?? LIKELY_SAMPLE_RATE;
    for (const id of sounds) this.#cachedSound(id, rate).catch(() => undefined);
  }

  /** Un sonido de la biblioteca a la frecuencia del contexto (renderizado una vez y guardado). */
  async loadSound(id: string): Promise<LibrarySound> {
    const rate = this.#context?.sampleRate;
    if (!rate) throw new EngineError('sound-failed');
    // Lo preparado a otra frecuencia ya no sirve.
    for (const key of this.#sounds.keys()) {
      if (!key.endsWith(`@${rate}`)) this.#sounds.delete(key);
    }
    const cached = await this.#cachedSound(id, rate);
    // El núcleo se queda con su copia (transferida): la de la caché sirve para la próxima vez.
    return { id, pcm: cached.pcm.slice(), lengthBeats: cached.lengthBeats };
  }

  /** El sonido renderizado a esa frecuencia, o el render en marcha (dos peticiones, un render). */
  #cachedSound(id: string, rate: number): Promise<CachedSound> {
    const key = `${id}@${rate}`;
    let sound = this.#sounds.get(key);
    if (!sound) {
      sound = this.#renderSound(id, rate).then(({ pcm, lengthBeats }) => ({ pcm, lengthBeats }));
      // Si falla, la próxima petición lo intenta otra vez.
      sound.catch(() => this.#sounds.delete(key));
      this.#sounds.set(key, sound);
    }
    return sound;
  }

  /** Cambia el sonido de una capa (o la apaga con `null`): en marcha, entra en el compás siguiente. */
  async setSound(layer: number, id: string | null): Promise<void> {
    if (id === null) {
      this.send({ type: 'set-sound', layer, sound: null });
      return;
    }
    try {
      const sound = await this.loadSound(id);
      this.send({ type: 'set-sound', layer, sound }, [sound.pcm.buffer as ArrayBuffer]);
    } catch {
      this.#emit({ type: 'problem', code: 'sound-failed' });
    }
  }

  #renderSound(id: string, sampleRate: number): Promise<RenderSoundResponse> {
    const worker = (this.#synth ??= createSynthWorker('torno-sintesis'));
    const request: SynthWorkerRequest = {
      v: PROTOCOL_VERSION,
      type: 'render-sound',
      id: this.#nextId++,
      sound: id,
      sampleRate,
    };
    const response = new Promise<RenderSoundResponse>((resolve, reject) => {
      const onMessage = (event: MessageEvent<unknown>) => {
        if (!isCurrentMessage(event.data)) return;
        const message = event.data as SynthWorkerResponse;
        if (message.id !== request.id) return;
        worker.removeEventListener('message', onMessage);
        if (message.type === 'sound') resolve(message);
        else reject(new EngineError('sound-failed'));
      };
      worker.addEventListener('message', onMessage);
      worker.postMessage(request);
    });
    return withTimeout(response, REQUEST_TIMEOUT_MS);
  }

  // --- Canción ----------------------------------------------------------------------------------

  /** La canción que se está preparando, o `null`. */
  get songLoading(): SongLoading | null {
    return this.#songs.loading;
  }

  /** Pone una canción incluida. Si ya es la que está puesta, vuelve al principio. */
  playSong(id: string, options: SongOptions): void {
    const song = this.#status?.song;
    if (song?.present && song.source === 'library' && song.id === id && this.#wholeSong()) {
      this.#songs.cancel();
      this.#post({ type: 'restart-song' });
      if (options.play) this.#post({ type: 'play' });
      return;
    }
    const rate = this.#songRate();
    if (rate) this.#songs.loadLibrary(id, rate, options);
  }

  /**
   * Pone un archivo de audio del equipo. Si es el que le faltaba a la sesión (se llama igual), con la
   * mezcla y en el sitio que tenía.
   */
  playSongFile(file: File, options: SongOptions): void {
    const song = this.#songs.missing;
    const same = song !== null && song.id === songName(file);
    this.#loadSongFile(file, same ? this.#restored(song, options.play) : options);
  }

  /** El archivo que le faltaba a la sesión, se llame como se llame. No empieza a sonar solo. */
  findSong(file: File): void {
    const song = this.#songs.missing;
    if (song) this.#loadSongFile(file, this.#restored(song, false));
  }

  /** La sesión sigue sin la canción que le faltaba. */
  forgetSong(): void {
    this.#songs.setMissing(null);
  }

  /** Cómo estaba una canción en la sesión, para volver a ponerla igual. */
  #restored(song: SavedSong, play: boolean, tempo = this.#status?.bpm ?? song.bpm): SongOptions {
    const { level, filter, repeat, startBeat, bpm, barSeconds, seconds } = song;
    return { level, filter, repeat, play, place: { startBeat, tempo, bpm, barSeconds, seconds } };
  }

  /**
   * El archivo se abre aquí mismo: no sale del dispositivo. La canción que suena sigue hasta que esta
   * entra, salvo que no quepan las dos.
   */
  #loadSongFile(file: File, options: SongOptions): void {
    const rate = this.#songRate();
    if (!rate) return;
    const read = (alive: () => boolean) => {
      return readSongFile(file, rate, {
        alive,
        reserve: async (bytes, insist) => alive() && this.#makeRoom(bytes, rate, insist, alive),
      });
    };
    this.#songs.loadFile(file, rate, read, options);
  }

  /** Arranca el motor, si hace falta, y dice a qué frecuencia hay que preparar una canción. */
  #songRate(): number | undefined {
    void this.start();
    const rate = (this.#context ?? unlockedContext())?.sampleRate;
    if (!rate) this.#emit({ type: 'problem', code: 'song-failed' });
    return rate;
  }

  /**
   * ¿Caben esos bytes un momento, dentro del pico de §5? Con `insist`, hace sitio: la canción puesta,
   * que se iba a ir de todos modos, y el deshacer más antiguo, si no basta. Si ni así caben, no quita
   * nada. Y si mientras tanto se ha pedido otra (`alive`), tampoco.
   */
  async #makeRoom(
    bytes: number,
    sampleRate: number,
    insist: boolean,
    alive: () => boolean,
  ): Promise<boolean> {
    const most = TRANSIENT_BUDGET_BYTES - bytes;
    const status = this.#status;
    // Sin noticias del núcleo todavía, está vacío.
    if (!status || status.memoryBytes <= most) return most >= 0;
    const { memoryBytes, historyBytes, song } = status;
    const songs = song.present ? songBytes(Math.round(song.duration * sampleRate)) : 0;
    if (!insist || memoryBytes - historyBytes - songs > most) return false;
    if (memoryBytes - songs > most) {
      this.#post({ type: 'trim-history', bytes: most + songs });
      const trimmed = ({ memoryBytes }: CoreStatus) => memoryBytes - songs <= most;
      const done = await this.#until(trimmed, TRIM_WAIT_MS).catch(() => null);
      if (!done || !alive()) return false;
    }
    if (songs > 0) this.#songs.eject();
    return true;
  }

  /** ¿Está entera la canción que hay puesta, o llegando? (Si su render falló a medias, no.) */
  #wholeSong(): boolean {
    const song = this.#status?.song;
    return song !== undefined && (song.loaded >= song.duration || this.#songs.delivering);
  }

  /** A cuántas veces su velocidad sonaría una canción: sin bucles, el tempo lo pone ella. */
  #songSpeed(bpm: number): number {
    const status = this.#status;
    if (!status || bpm <= 0 || !status.layers.some((layer) => layer.hasContent)) return 1;
    return status.bpm / bpm;
  }

  /**
   * Las formas de onda de las capas, de una copia de la sesión: un pico por tramo, normalizado (la
   * pantalla del aparato, PLAN §0.2). Se pide solo cuando cambia el sonido de una capa.
   */
  async waveforms(bins: number): Promise<(Float32Array | null)[]> {
    const { session } = await this.copySession();
    return session.layers.map((layer) => (layer.pcm ? waveformPeaks(layer.pcm, bins) : null));
  }

  /**
   * Copia de la sesión que suena (para guardar, autoguardar o exportar). De la canción, solo sus
   * datos, salvo que se den páginas vacías para su audio.
   */
  copySession(songPages: readonly Int16Array<ArrayBuffer>[] = []): Promise<SessionCopy> {
    const id = this.#nextId++;
    const copy = new Promise<SessionCopy>((resolve) => {
      this.#copies.set(id, resolve);
      this.#request(
        { v: PROTOCOL_VERSION, type: 'copy-session', id, songPages },
        songPages.map((page) => page.buffer),
      );
    });
    return withTimeout(copy, REQUEST_TIMEOUT_MS).finally(() => this.#copies.delete(id));
  }

  /** La copia con el audio de la canción, cuando ha llegado entera. */
  async #copyWithSong(): Promise<SessionCopy> {
    const { bpm, song } = await this.#until(
      () => !this.#songs.loading && !this.#songs.delivering,
      SONG_WAIT_MS,
    );
    if (!song.present) return this.copySession();
    const { sampleRate } = this.#context!;
    const frames = Math.round(song.duration * sampleRate);
    if (songFramesAt({ frames, bpm: song.bpm }, bpm) > MAX_SONG_MIX_SECONDS * sampleRate) {
      throw new EngineError('export-too-long');
    }
    const pages = Array.from({ length: songPageCount(frames) }, (_, i) =>
      createSongPage(frames, i),
    );
    const copy = await this.copySession(pages);
    // La han cambiado justo ahora, o su render se quedó a medias.
    if (copy.song && copy.song.pages.length === 0) throw new EngineError('export-failed');
    return copy;
  }

  /** Lo que se guarda de la canción: la que hay puesta o, si no, la que sigue sin su archivo. */
  #savedSong({ session: { sampleRate }, song }: SessionCopy): SavedSong | null {
    if (!song) return this.#songs.missing;
    const { source, id, frames, level, filter, repeat, startBeat, bpm, barFrame } = song;
    const seconds = frames / sampleRate;
    const barSeconds = barFrame / sampleRate;
    return { source, id, seconds, level, filter, repeat, startBeat, bpm, barSeconds };
  }

  /**
   * Carga una sesión ya validada. Si su frecuencia no es la del contexto, se remuestrea antes (con
   * `OfflineAudioContext`). El núcleo la vuelve a comprobar y, si no vale, no cambia nada. Sin
   * audio, o si no se puede remuestrear, lanza `load-failed`; durante una toma, `load-locked`: el
   * núcleo no la dejaría entrar. Tampoco cambian nada.
   */
  async loadSession(state: SessionState): Promise<void> {
    const rate = this.#context?.sampleRate;
    if (!rate) throw new EngineError('load-failed');
    let session = state;
    if (state.sampleRate !== rate) {
      try {
        session = await resampleSession(state, rate);
      } catch {
        throw new EngineError('load-failed');
      }
    }
    if (this.taking) throw new EngineError('load-locked');
    const transfer: Transferable[] = [];
    for (const layer of session.layers)
      if (layer.pcm) transfer.push(layer.pcm.buffer as ArrayBuffer);
    this.send({ type: 'load-session', session }, transfer);
  }

  // --- Archivos ----------------------------------------------------------------------------------

  /** Guarda la sesión en un `.torno` (con sus ajustes) y lo descarga. Si no puede, avisa: `false`. */
  async saveFile(settings: TornoSettings): Promise<boolean> {
    try {
      // Una canción que se está poniendo también se guarda.
      await this.#until(() => !this.#songs.loading, SONG_WAIT_MS).catch(() => undefined);
      const copy = await this.copySession();
      const bytes = writeTorno(copy.session, settings, this.#savedSong(copy));
      download(new Blob([bytes], { type: TORNO_MIME }), `torno-${fileStamp()}${TORNO_EXTENSION}`);
      return true;
    } catch {
      this.#emit({ type: 'problem', code: 'save-failed' });
      return false;
    }
  }

  /**
   * Abre un `.torno`: lo lee y lo valida entero antes de tocar nada. Si no vale, avisa y el núcleo
   * sigue como estaba (y devuelve `null`).
   */
  async openFile(file: Blob): Promise<LoadedSession | null> {
    if (file.size > MAX_TORNO_BYTES) {
      this.#emit({ type: 'problem', code: 'file-too-large' });
      return null;
    }
    let bytes: ArrayBuffer;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      this.#emit({ type: 'problem', code: 'file-read' });
      return null;
    }
    return this.#loadTorno(bytes, null);
  }

  /** `songFile`: el archivo de su canción, si se tiene. */
  async #loadTorno(bytes: ArrayBuffer, songFile: File | null): Promise<LoadedSession | null> {
    const result = readTorno(bytes);
    if (isTornoError(result)) {
      this.#emit({ type: 'problem', code: result === 'version' ? 'file-version' : 'file-invalid' });
      return null;
    }
    try {
      await this.loadSession(result.session);
    } catch (error) {
      const code = error instanceof EngineError ? error.code : 'load-failed';
      this.#emit({ type: 'problem', code });
      return null;
    }
    const { session, settings, song } = result;
    return { settings, song: song ? this.#restoreSong(song, session.bpm, songFile) : 'none' };
  }

  /** La canción de una sesión recién cargada: una incluida se prepara; un archivo, si se tiene. */
  #restoreSong(song: SavedSong, tempo: number, file: File | null): 'coming' | 'missing' {
    const options = this.#restored(song, false, tempo);
    if (song.source === 'library') {
      this.#songs.loadLibrary(song.id, this.#context!.sampleRate, options);
      return 'coming';
    }
    // Falta hasta que entra: si el archivo ya no se puede leer, se pide.
    this.#songs.setMissing(song);
    if (!file) return 'missing';
    this.#loadSongFile(file, options);
    return 'coming';
  }

  /**
   * Exporta la mezcla en un WAV estéreo de 24 bits: tantas vueltas de los bucles (1–8) o, con la
   * canción, ella entera con los bucles encima.
   */
  async exportMix({ repeats, fadeOut, withSong }: ExportMixOptions): Promise<void> {
    // Cada trozo pasa a un `Blob` según llega: el navegador los guarda fuera de la página.
    const parts: Blob[] = [];
    const done = await this.#export(
      withSong,
      (id, { session, song }) => ({
        v: PROTOCOL_VERSION,
        type: 'export-mix',
        id,
        session,
        repeats,
        fadeOut,
        song: withSong ? song : null,
      }),
      ({ bytes }) => parts.push(new Blob([bytes])),
    );
    if (done) download(new Blob(parts, { type: 'audio/wav' }), `torno-mezcla-${fileStamp()}.wav`);
  }

  /** Exporta una pista mono de 24 bits por capa con sonido, juntas en un ZIP (la canción no va). */
  async exportStems(): Promise<void> {
    const stems: ZipEntry[] = [];
    const done = await this.#export(
      false,
      (id, { session }) => ({ v: PROTOCOL_VERSION, type: 'export-stems', id, session }),
      ({ layer, bytes }) =>
        stems.push({ name: `torno-capa-${layer + 1}.wav`, bytes: new Uint8Array(bytes) }),
    );
    if (!done) return;
    const now = new Date();
    const zip = createZip(stems, now);
    download(new Blob([zip], { type: 'application/zip' }), `torno-pistas-${fileStamp(now)}.zip`);
  }

  /** Copia la sesión y la exporta en el worker. `false` si no ha podido (y lo avisa). */
  async #export(
    withSong: boolean,
    request: (id: number, copy: SessionCopy) => ExportWorkerRequest,
    onPart: (part: ExportPartResponse) => void,
  ): Promise<boolean> {
    let copy: SessionCopy;
    try {
      copy = await (withSong ? this.#copyWithSong() : this.copySession());
    } catch (error) {
      const code = error instanceof EngineError ? error.code : 'export-failed';
      this.#emit({ type: 'problem', code });
      return false;
    }
    const transfer: Transferable[] = [];
    for (const { pcm } of copy.session.layers) if (pcm) transfer.push(pcm.buffer as ArrayBuffer);
    for (const page of copy.song?.pages ?? []) transfer.push(page.buffer as ArrayBuffer);
    const message = request(this.#nextId++, copy);
    if (transfer.length === 0) {
      const onlySong = message.type === 'export-mix' && copy.song !== null;
      this.#emit({ type: 'problem', code: onlySong ? 'export-only-song' : 'export-empty' });
      return false;
    }
    const worker = this.#exportWorker();
    try {
      await new Promise<void>((resolve, reject) => {
        worker.onmessage = (event: MessageEvent<unknown>) => {
          if (!isCurrentMessage(event.data)) return;
          const response = event.data as ExportWorkerResponse;
          if (response.id !== message.id) return;
          if (response.type === 'export-part') onPart(response);
          else if (response.type === 'exported') resolve();
          else reject(new Error(response.message));
        };
        worker.onerror = (event) => {
          event.preventDefault();
          reject(new Error(event.message));
        };
        worker.postMessage(message, transfer);
      });
      return true;
    } catch {
      // Un worker que ha fallado no se reutiliza.
      worker.terminate();
      this.#exporter = null;
      this.#emit({ type: 'problem', code: 'export-failed' });
      return false;
    } finally {
      worker.onmessage = null;
      worker.onerror = null;
    }
  }

  #exportWorker(): Worker {
    return (this.#exporter ??= new Worker(new URL('../workers/export.worker', import.meta.url), {
      type: 'module',
      name: 'torno-exportacion',
    }));
  }

  // --- Autoguardado ------------------------------------------------------------------------------

  /**
   * Pide un autoguardado (con antirrebote) tras una edición confirmada, en el hueco `slot`. Durante
   * una toma, o mientras entra una canción, se espera; una sesión vacía vacía ese hueco.
   */
  scheduleAutosave(settings: TornoSettings, slot: AutosaveSlot = 'main'): void {
    this.#autosaveSettings = settings;
    this.#autosaveSlot = slot;
    clearTimeout(this.#autosaveTimer);
    this.#autosaveTimer = setTimeout(() => void this.#autosave(), AUTOSAVE_DELAY_MS);
  }

  /** Olvida el autoguardado pendiente (también uno que ya estuviera copiando la sesión). */
  cancelAutosave(): void {
    clearTimeout(this.#autosaveTimer);
    this.#autosaveTimer = undefined;
    this.#autosaveGeneration++;
  }

  /** Autoguarda ya, sin antirrebote, en el hueco `slot` (al contestar el panel de recuperar). */
  autosaveNow(settings: TornoSettings, slot: AutosaveSlot): Promise<void> {
    this.cancelAutosave();
    this.#autosaveSettings = settings;
    this.#autosaveSlot = slot;
    return this.#autosave();
  }

  async #autosave(): Promise<void> {
    const settings = this.#autosaveSettings;
    const slot = this.#autosaveSlot;
    const generation = this.#autosaveGeneration;
    if (!settings || !this.#node) return;
    if (this.#songs.loading || (this.#status && this.#status.recording !== 'idle')) {
      this.scheduleAutosave(settings, slot);
      return;
    }
    try {
      const copy = await this.copySession();
      if (generation !== this.#autosaveGeneration) return;
      const song = this.#savedSong(copy);
      if (!song && copy.session.layers.every((layer) => !layer.pcm)) {
        await clearAutosave(slot);
        return;
      }
      const file = copy.song && this.#songs.fileOf(copy.song.serial);
      const { buffer } = writeTorno(copy.session, settings, song);
      const before = this.#songNotSaved;
      const refused = before?.file === file;
      // Si ya no cupo en este hueco, no se intenta otra vez: se escribiría entero con cada cambio.
      const result = await saveAutosave(
        buffer,
        slot,
        refused && before?.slot === slot ? null : file,
      );
      if (result === 'quota') this.#emit({ type: 'problem', code: 'autosave-quota' });
      if (result === 'saved-without-song' && file) {
        this.#songNotSaved = { file, slot };
        if (!refused) this.#emit({ type: 'problem', code: 'autosave-song' });
      }
    } catch {
      // Sin respuesta del núcleo (reposo, pestaña cerrándose): se intentará en la próxima edición.
    }
  }

  /** Carga la sesión autoguardada en `slot`, con el archivo de su canción (`null`: no hay o no vale). */
  async recoverAutosave(slot: AutosaveSlot = 'main'): Promise<LoadedSession | null> {
    const saved = await loadAutosave(slot);
    return saved && this.#loadTorno(saved.bytes, saved.song);
  }

  // --- Eventos ---------------------------------------------------------------------------------

  #setState(state: EngineState, error: EngineErrorCode | null = null): void {
    if (state === this.#state && error === this.#error) return;
    this.#state = state;
    this.#error = error;
    this.#emit({ type: 'state', state, error });
  }

  #emit(event: EngineEvent): void {
    for (const listener of this.#listeners) listener(event);
  }
}

/** Error de una operación del motor, con su código (los textos los pone la interfaz). */
export class EngineError extends Error {
  constructor(readonly code: EngineErrorCode) {
    super(code);
  }
}

function micCode(error: unknown): EngineErrorCode {
  return error instanceof MicrophoneError ? error.code : 'mic-failed';
}

class ModuleTimeout extends Error {}

let prefetching = false;

/**
 * Descarga el módulo del worklet antes de que exista el contexto: lleva hash y caché inmutable, así
 * que `addModule` lo encuentra ya en la caché del navegador. Si falla, `addModule` lo vuelve a pedir.
 */
function prefetchModule(): void {
  if (prefetching || typeof fetch !== 'function') return;
  prefetching = true;
  const url = new URL(WORKLET_PATH, document.baseURI).href;
  fetch(url)
    .then((response) => response.arrayBuffer())
    .catch(() => (prefetching = false));
}

function loadModule(context: AudioContext): Promise<void> {
  let loading = modules.get(context);
  if (!loading) {
    const url = new URL(WORKLET_PATH, document.baseURI).href;
    loading = withTimeout(context.audioWorklet.addModule(url), MODULE_TIMEOUT_MS, ModuleTimeout);
    loading.catch(() => modules.delete(context));
    modules.set(context, loading);
  }
  return loading;
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  Failure: new () => Error = Error,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Failure()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

let instance: AudioEngine | undefined;

/** El motor (uno por página). */
export function audioEngine(): AudioEngine {
  return (instance ??= new AudioEngine());
}
