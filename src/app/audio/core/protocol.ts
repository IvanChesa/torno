/**
 * Mensajes entre el hilo principal, el worklet y los workers (PLAN §4.3, D7): tipados, versionados
 * y sin `SharedArrayBuffer`. Un mensaje con otra versión se ignora.
 *
 * - Hilo principal → worklet: los comandos de `LoopCore` (`CoreCommand`) y las peticiones del
 *   propio worklet (`WorkletRequest`: copia de la sesión y cierre).
 * - Worklet → hilo principal: el estado agrupado (`CoreStatus`, ≤ 30/s) con los avisos discretos,
 *   la copia de la sesión y la grabación de la calibración (`WorkletEvent`).
 * - Hilo principal ↔ workers: los sonidos de la biblioteca y las canciones (`synth.worker`) y la
 *   exportación a WAV (`export.worker`).
 */
import type { TakeBars } from './constants';
import type { SessionError, SessionState } from './session';

/**
 * Sube con cada cambio de forma de los mensajes: un worklet viejo en la caché no se entiende con un
 * hilo principal nuevo (5: la pista de la canción, fase 12).
 */
export const PROTOCOL_VERSION = 5;

/** Nombre con el que se registra el procesador del worklet. */
export const PROCESSOR_NAME = 'torno';

interface Versioned {
  readonly v: typeof PROTOCOL_VERSION;
}

// --- Comandos del núcleo (hilo principal → worklet) ------------------------------------------

/** Un sonido de la biblioteca, ya renderizado a la frecuencia del contexto. */
export interface LibrarySound {
  readonly id: string;
  /** PCM mono del bucle (llega como `Transferable`). */
  readonly pcm: Float32Array;
  readonly lengthBeats: number;
}

/** De dónde sale una canción: una de las incluidas o un archivo de quien toca. */
export type SongSource = 'library' | 'file';

/** Una canción a la frecuencia del contexto, con las primeras páginas (el resto, con `append-song`). */
export interface SongData {
  readonly id: string;
  readonly source: SongSource;
  /** Distinto en cada canción que se pone: dice a cuál pertenecen las páginas que llegan después. */
  readonly serial: number;
  /** Duración en muestras. */
  readonly frames: number;
  /** Su tempo. 0 si no se sabe: entonces suena a velocidad normal, vaya como vaya el transporte. */
  readonly bpm: number;
  /** Muestra en la que empieza su primer compás. */
  readonly barFrame: number;
  /** Ganancia fija con la que se iguala su volumen al de las demás. */
  readonly gain: number;
  readonly level: number;
  readonly filter: number;
  readonly repeat: boolean;
  /**
   * Pulso en el que empieza, para dejarla como estaba al guardar la sesión. Con `null` empieza con el
   * primer compás o, con bucles sonando, en el siguiente que toque.
   */
  readonly startBeat: number | null;
  /** Páginas de `SONG_PAGE_FRAMES` muestras: izquierda y derecha, alternadas (`Transferable`). */
  readonly pages: readonly Int16Array[];
}

export type CoreCommand = Versioned &
  (
    | { readonly type: 'play' }
    | { readonly type: 'pause' }
    /** Mantener reproducir: parar y volver al pulso 0. */
    | { readonly type: 'stop' }
    | { readonly type: 'set-tempo'; readonly bpm: number }
    /** Volumen de una capa o de la canción (`SONG_TRACK`). */
    | { readonly type: 'set-level'; readonly layer: number; readonly level: number }
    | { readonly type: 'set-mute'; readonly layer: number; readonly muted: boolean }
    | { readonly type: 'set-pan'; readonly layer: number; readonly pan: number }
    | { readonly type: 'set-reverse'; readonly layer: number; readonly reversed: boolean }
    /**
     * Brazo de expresión, de una capa o de la canción (`SONG_TRACK`): 0 = sin filtro (extremo
     * exterior), 1 = corte en 150 Hz.
     */
    | { readonly type: 'set-filter'; readonly layer: number; readonly amount: number }
    /** Cambio de sonido (o APAGADO con `null`): en marcha, espera al siguiente compás. */
    | { readonly type: 'set-sound'; readonly layer: number; readonly sound: LibrarySound | null }
    | { readonly type: 'clear-layer'; readonly layer: number }
    | { readonly type: 'undo'; readonly layer: number }
    | { readonly type: 'redo'; readonly layer: number }
    /** Olvidar los pasos de deshacer más antiguos hasta ocupar `bytes`, o hasta que no quede ninguno. */
    | { readonly type: 'trim-history'; readonly bytes: number }
    /** Mantener el disco: una capa o la canción (`SONG_TRACK`) se quedan quietas donde están. */
    | { readonly type: 'disc-hold'; readonly layer: number }
    /** Vueltas del disco desde que se mantuvo (1 vuelta = 1 compás; negativo = atrás). */
    | { readonly type: 'disc-move'; readonly turns: number }
    | { readonly type: 'disc-release' }
    /** Grabar: empieza una toma, la termina o cancela la cuenta previa. */
    | {
        readonly type: 'record';
        readonly layer: number;
        readonly bars: TakeBars;
        readonly countIn: boolean;
        /** Ajustar el tempo a la primera toma libre si no hay otras capas. */
        readonly fitTempo: boolean;
      }
    | { readonly type: 'cancel-recording' }
    /**
     * Poner una canción (o quitarla, con `null`). Sin bucles, el transporte toma su tempo y empieza
     * por el principio; con bucles sonando, entra en su compás, al tempo que hay.
     */
    | { readonly type: 'set-song'; readonly song: SongData | null }
    /** Las páginas siguientes de la canción `serial`, en orden. */
    | {
        readonly type: 'append-song';
        readonly serial: number;
        readonly pages: readonly Int16Array[];
      }
    /** La canción que está puesta, otra vez desde el principio. */
    | { readonly type: 'restart-song' }
    | { readonly type: 'set-song-repeat'; readonly repeat: boolean }
    /** El tempo al que se oye la canción: lo toman ella y el transporte, sin que cambie cómo suena. */
    | { readonly type: 'set-song-tempo'; readonly bpm: number }
    /**
     * Marcar el 1: el pulso `beat` de la línea de tiempo (el que se oía) pasa a ser principio de
     * compás. La canción no se mueve; los bucles se recolocan.
     */
    | { readonly type: 'mark-bar'; readonly beat: number }
    | { readonly type: 'set-volume'; readonly volume: number }
    | { readonly type: 'set-input-gain'; readonly gain: number }
    | { readonly type: 'set-metronome'; readonly enabled: boolean }
    /** Latencia de ida y vuelta (salida + entrada) que se resta a las tomas, en muestras. */
    | { readonly type: 'set-latency'; readonly frames: number }
    | { readonly type: 'load-session'; readonly session: SessionState }
    | { readonly type: 'reset' }
    /** Reposo: cancela la toma y pausa (el motor libera después el micrófono y el contexto). */
    | { readonly type: 'standby' }
    /**
     * Calibrar la latencia: con el transporte parado, suenan clics en muestras conocidas y se graba
     * la entrada sin tocar. El resultado sale en un `CalibrationEvent`.
     */
    | { readonly type: 'calibrate' }
  );

export type CoreCommandType = CoreCommand['type'];

type WithoutVersion<C> = C extends unknown ? Omit<C, 'v'> : never;
/** Un comando sin la versión (la pone quien lo envía). */
export type CoreCommandBody = WithoutVersion<CoreCommand>;

// --- Estado y avisos (worklet → hilo principal) ----------------------------------------------

export type TransportState = 'stopped' | 'playing' | 'pausing';
export type RecordingState = 'idle' | 'count-in' | 'recording';

export type NoticeCode =
  /** Empieza a grabar (acaba la cuenta previa; `value` = muestra del transporte). */
  | 'take-started'
  /** La toma está en la capa (`value` = muestras). */
  | 'take-committed'
  /** Toma descartada (`reason`: cancelled, too-short, standby). */
  | 'take-cancelled'
  /** Ha entrado un cambio de sonido de la cola (`value` = muestra del transporte). */
  | 'sound-applied'
  /** El tempo se ha ajustado a la primera toma libre (`value` = BPM). */
  | 'tempo-fitted'
  /** Comando ignorado durante una toma (`command`). */
  | 'locked'
  /** Comando no válido o imposible (`command` y `reason`). */
  | 'rejected'
  /** La salida se ha apagado del todo tras pausar o parar. */
  | 'stopped'
  /** Ha entrado una canción, o la misma desde el principio (`value` = muestra del transporte). */
  | 'song-started'
  /** La canción ha llegado al final sin repetirse. */
  | 'song-ended'
  /** La calibración ha terminado: su grabación sale en un `CalibrationEvent`. */
  | 'calibrated'
  /** Calibración interrumpida (`reason`: cancelled o standby). */
  | 'calibration-cancelled';

/** Por qué se rechaza un comando (o el error de la sesión que no se ha podido cargar). */
export type RejectReason =
  | 'range'
  | 'invalid'
  | 'no-memory'
  | 'too-long'
  | 'disc'
  | 'empty'
  | 'unknown'
  /** Calibrando, o calibrar con el transporte en marcha o durante una toma. */
  | 'busy'
  | SessionError;

/** Por qué se descarta una toma. */
export type CancelReason = 'cancelled' | 'too-short' | 'standby';

export type NoticeReason = RejectReason | CancelReason | 'none';

export interface Notice {
  code: NoticeCode;
  layer: number;
  value: number;
  /** El comando bloqueado o rechazado (`none` si el aviso no viene de un comando). */
  command: CoreCommandType | 'none';
  reason: NoticeReason;
}

export interface LayerStatus {
  hasContent: boolean;
  sourceKind: 'empty' | 'library' | 'recording';
  sourceId: string;
  lengthBeats: number;
  /** Pulso dentro del bucle de la capa. */
  positionBeats: number;
  level: number;
  muted: boolean;
  pan: number;
  reversed: boolean;
  filter: number;
  /** RMS desde el último estado, en escala ±1. */
  rms: number;
  /** Hay un cambio de sonido esperando al siguiente compás. */
  pending: boolean;
  undo: number;
  redo: number;
  discHeld: boolean;
  /** Sube cada vez que cambia el sonido de la capa (la pantalla rehace su forma de onda). */
  contentVersion: number;
}

/** La pista de la canción. Los tiempos, en segundos de la canción a su velocidad original. */
export interface SongStatus {
  /** Hay una canción puesta (o esperando a su compás). */
  present: boolean;
  id: string;
  source: SongSource;
  serial: number;
  duration: number;
  position: number;
  /** Lo que ha llegado ya, desde el principio. */
  loaded: number;
  /** Su tempo (0: no se sabe). */
  bpm: number;
  /** Velocidad a la que se lee (1 = la suya). */
  speed: number;
  level: number;
  filter: number;
  repeat: boolean;
  /** RMS desde el último estado, en escala ±1. */
  rms: number;
  /** Espera al compás en el que entra. */
  pending: boolean;
  /** Ha llegado al final y los bucles siguen. */
  ended: boolean;
  discHeld: boolean;
  /** Pulso en el que empieza y segundo en el que cae su 1: con eso, la sesión guarda su sitio. */
  startBeat: number;
  barSeconds: number;
}

export interface CoreStatus extends Versioned {
  readonly type: 'status';
  /** Muestra y pulso del transporte. */
  frame: number;
  beat: number;
  /**
   * La muestra del contexto (`currentFrame` del worklet) en la que acaba el bloque de este estado:
   * con ella, el hilo principal sabe cuándo suena ese pulso por el altavoz (`AudioEngine.heardAt`),
   * sin depender de cuándo le llega el mensaje. La pone el adaptador del worklet; el núcleo, 0.
   */
  contextFrame: number;
  bpm: number;
  transport: TransportState;
  recording: RecordingState;
  recordLayer: number;
  /** Fracción de la toma grabada (−1 si es una primera toma libre: aún no tiene duración). */
  recordProgress: number;
  recordSeconds: number;
  /** Pulsos que faltan para que empiece a grabar. */
  countInBeats: number;
  readonly layers: LayerStatus[];
  readonly song: SongStatus;
  /** Memoria de audio en uso, en bytes. */
  memoryBytes: number;
  /** De ella, la que solo sirve para deshacer y rehacer: se puede soltar (`trim-history`). */
  historyBytes: number;
  /** Ganancia mínima del limitador desde el último estado (1 = no ha limitado). */
  limiterGain: number;
  /** Avisos desde el último estado (los primeros `noticeCount`). */
  readonly notices: Notice[];
  noticeCount: number;
  /** Avisos que no cupieron. */
  noticesDropped: number;
}

// --- Worklet: peticiones y eventos propios -------------------------------------------------------

/** Lo que el hilo principal pide al worklet, además de los comandos del núcleo. */
export type WorkletRequest = Versioned &
  /**
   * Copia de la sesión (para guardar, autoguardar o exportar); responde con un `SessionCopyEvent`. El
   * audio de la canción solo se copia si llegan páginas vacías a su medida (`createSongPage`), que
   * vuelven llenas: son decenas de MB, y así no se reservan en el hilo de audio.
   */
  (
    | {
        readonly type: 'copy-session';
        readonly id: number;
        readonly songPages: readonly Int16Array[];
      }
    /** El procesador deja de pedir `process()` y el nodo se puede liberar. */
    | { readonly type: 'dispose' }
  );

export type WorkletMessage = CoreCommand | WorkletRequest;

/** Copia de la sesión, con el PCM transferido (sin copias de más). */
export interface SessionCopyEvent extends Versioned {
  readonly type: 'session';
  readonly id: number;
  readonly session: SessionState;
  /**
   * La canción que hay puesta (o la que espera su compás, con `startBeat: null`). Sin páginas si no
   * se ha pedido su audio, si aún no había llegado entera o si ya no es la misma.
   */
  readonly song: SongData | null;
}

/**
 * Grabación de la calibración: la entrada sin tocar desde el principio de la calibración y las
 * muestras de esa grabación en las que empezó a sonar cada clic.
 */
export interface CalibrationEvent extends Versioned {
  readonly type: 'calibration';
  readonly sampleRate: number;
  readonly pcm: Float32Array;
  readonly clickFrames: readonly number[];
}

export type WorkletEvent = CoreStatus | SessionCopyEvent | CalibrationEvent;

// --- Hilo principal ↔ worker de síntesis ------------------------------------------------------

export interface RenderSoundRequest extends Versioned {
  readonly type: 'render-sound';
  readonly id: number;
  /** Id del sonido de la biblioteca. */
  readonly sound: string;
  readonly sampleRate: number;
}

export interface RenderSoundResponse extends Versioned {
  readonly type: 'sound';
  readonly id: number;
  readonly sound: string;
  /** PCM mono del bucle; llega como `Transferable` (sin copia). */
  readonly pcm: Float32Array<ArrayBuffer>;
  readonly lengthBeats: number;
  readonly renderMs: number;
}

/** Renderizar una canción incluida. Contesta con un `SongHeadResponse` y, después, sus páginas. */
export interface RenderSongRequest extends Versioned {
  readonly type: 'render-song';
  readonly id: number;
  readonly song: string;
  readonly sampleRate: number;
}

/** Lo que mide la canción: como en `SongData`. */
export interface SongHeadResponse extends Versioned {
  readonly type: 'song';
  readonly id: number;
  readonly frames: number;
  readonly bpm: number;
  readonly barFrame: number;
}

/** La página siguiente, en cuanto está: así la canción suena mientras se renderiza lo demás. */
export interface SongPageResponse extends Versioned {
  readonly type: 'song-page';
  readonly id: number;
  /** Como las de `SongData.pages`; llega como `Transferable`. */
  readonly page: Int16Array<ArrayBuffer>;
  /** Lo que se lleva renderizando, para saber a qué ritmo va. */
  readonly renderMs: number;
}

export interface WorkerErrorResponse extends Versioned {
  readonly type: 'error';
  readonly id: number;
  readonly message: string;
}

export type SynthWorkerRequest = RenderSoundRequest | RenderSongRequest;
export type SynthWorkerResponse =
  RenderSoundResponse | SongHeadResponse | SongPageResponse | WorkerErrorResponse;

// --- Hilo principal ↔ worker de exportación ---------------------------------------------------

export type ExportWorkerRequest = Versioned &
  /** Mezcla estéreo: `repeats` vueltas del bucle (1–8) y, si se pide, un fundido al final. */
  (
    | {
        readonly type: 'export-mix';
        readonly id: number;
        readonly session: SessionState;
        readonly repeats: number;
        readonly fadeOut: boolean;
        /** Con ella, la mezcla es la canción entera con los bucles encima: las vueltas no cuentan. */
        readonly song: SongData | null;
      }
    /** Una pista mono por capa con sonido, una vuelta del bucle. */
    | { readonly type: 'export-stems'; readonly id: number; readonly session: SessionState }
  );

/** Un trozo de la mezcla, por orden, o el WAV entero de una pista. */
export interface ExportPartResponse extends Versioned {
  readonly type: 'export-part';
  readonly id: number;
  /** Capa de la pista (−1 = la mezcla). */
  readonly layer: number;
  /** Llega como `Transferable`. */
  readonly bytes: ArrayBuffer;
}

/** Ya no falta ningún trozo. */
export interface ExportDoneResponse extends Versioned {
  readonly type: 'exported';
  readonly id: number;
  readonly renderMs: number;
}

export type ExportWorkerResponse = ExportPartResponse | ExportDoneResponse | WorkerErrorResponse;

/** ¿Es un mensaje de este protocolo y de esta versión? (No valida el resto de campos.) */
export function isCurrentMessage(data: unknown): data is Versioned & { readonly type: string } {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { v?: unknown }).v === PROTOCOL_VERSION &&
    typeof (data as { type?: unknown }).type === 'string'
  );
}
