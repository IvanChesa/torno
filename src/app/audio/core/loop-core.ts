/**
 * LoopCore (PLAN §4.4): el instrumento entero a nivel de muestras. Es la fuente de verdad del audio
 * y se ejecuta igual en el worklet, en la exportación (`renderOffline`) y en los tests de Node.
 *
 * - `handle(comando)` cambia el estado entre bloques. Puede reservar memoria (los búferes de una
 *   toma), pero nunca hace trabajo pesado.
 * - `process(...)` genera la salida por tramos de ≤ 128 muestras partidos en los instantes exactos
 *   (límite de compás de la cola, inicio y final de una toma, fin de un fundido, anclas de las
 *   voces), así que el resultado no depende del tamaño del bloque. No reserva memoria.
 * - `status` se actualiza como mucho 30 veces por segundo, contado en muestras.
 */
import {
  BEATS_PER_BAR,
  COUNT_IN_BEATS,
  DEFAULT_BPM,
  JUNCTION_FADE_SECONDS,
  LAYER_COUNT,
  MAX_BPM,
  MAX_DISC_TURNS,
  MAX_INPUT_GAIN,
  MAX_LATENCY_SECONDS,
  MAX_LAYER_SECONDS,
  MAX_TAKE_SECONDS,
  MIN_BPM,
  MIN_FREE_TAKE_SECONDS,
  NOTICE_CAPACITY,
  MAX_SONG_BPM,
  MIN_SONG_BPM,
  SMOOTHING_SECONDS,
  SONG_TRACK,
  STATUS_RATE_HZ,
  TAKE_BARS,
  TRANSPORT_FADE_SECONDS,
} from './constants';
import { CalibrationRun } from './calibration';
import { LayerChannel } from './channel';
import { isNumberIn, isObject } from './checks';
import { RECORDING_SOURCE, type LayerContent, type MutableLayerContent } from './content';
import { fadeTable, framesOf, INSTANT_FADE, onePoleCoefficient, Ramp, wrap } from './dsp';
import { Limiter } from './limiter';
import { MEMORY_BUDGET_BYTES, MemoryCounter } from './memory';
import { Metronome } from './metronome';
import {
  PROTOCOL_VERSION,
  type CalibrationEvent,
  type CoreCommand,
  type CoreCommandType,
  type CoreStatus,
  type LayerStatus,
  type LibrarySound,
  type CancelReason,
  type Notice,
  type NoticeCode,
  type NoticeReason,
  type RejectReason,
  type SongData,
  type SongStatus,
  type TransportState,
} from './protocol';
import { Recorder, type TakeKind } from './recorder';
import type { CopySnapshot } from './session-copy';
import { EMPTY_LAYER, validateSessionState, type LayerState, type SessionState } from './session';
import { isValidSong, songBytes, SongContent } from './song';
import { SongTrack, type SongEntry } from './song-track';
import { barAtOrAfter, nextBarAfter, Transport, type Clock } from './transport';

/** Tramo máximo de proceso (el bloque del AudioWorklet). */
export const MAX_SEGMENT = 128;
/** Cada 128 muestras del transporte, las voces recalculan su posición exacta: deriva 0. */
export const ANCHOR_FRAMES = 128;

/**
 * Con bucles sonando, una canción espera como mucho a que den la vuelta uno de este largo: así sus
 * acordes empiezan con los de los bucles de dos compases, que son los de la colección.
 */
const MAX_SONG_GRID = 2 * BEATS_PER_BAR;
/** Lo que se perdona en el final de una canción: un hueco que no se oye o un resto que no compensa. */
const END_TOLERANCE_SECONDS = 0.02;
/** Compases que tiene que haber entre dos «1» marcados a mano para afinar el tempo con ellos. */
const REFINE_BARS = 4;
/** Pulsos que puede caer del compás previsto: más es que se ha marcado otro pulso, no otro compás. */
const REFINE_BEATS = 0.75;

/** Lo que rompería una toma en marcha (también en la cuenta previa): espera a que termine. */
const LOCKED_IN_TAKE: ReadonlySet<CoreCommandType> = new Set<CoreCommandType>([
  'set-tempo',
  'set-reverse',
  'set-sound',
  'clear-layer',
  'undo',
  'redo',
  'disc-hold',
  'set-song',
  'restart-song',
  'set-song-tempo',
  'mark-bar',
  'load-session',
  'reset',
]);
/** Lo que haría sonar algo más que los clics de una calibración. */
const BUSY_CALIBRATING: ReadonlySet<CoreCommandType> = new Set<CoreCommandType>([
  'play',
  'record',
  'set-song',
  'restart-song',
  'load-session',
  'reset',
]);

/** Por qué no se ha hecho lo que pedía un comando (nada, si se ha hecho). */
type Refusal = RejectReason | void;

/** Una sesión validada con sus contenidos ya creados: aplicarla no reserva memoria. */
interface PreparedSession {
  readonly bpm: number;
  readonly layers: readonly LayerState[];
  readonly contents: readonly (LayerContent | null)[];
  /** La canción que ha llegado mientras la sesión esperaba a que se apagara la salida. */
  song: SongEntry | null;
}

export interface LoopCoreOptions {
  readonly sampleRate: number;
  /** En directo suena el metrónomo; en la exportación, no. */
  readonly live?: boolean;
  /** Presupuesto de memoria (por defecto, el de §5). */
  readonly memoryBudgetBytes?: number;
}

/** Compases enteros que mejor encajan una toma de `frames` muestras (0 si ninguno cabe en 40–240). */
export function fitBars(frames: number, bpm: number, sampleRate: number): number {
  // Tempo con el que `bars` compases duran exactamente `frames` muestras: bars × perBar.
  const perBar = (BEATS_PER_BAR * 60 * sampleRate) / frames;
  let bars = Math.max(1, Math.round((frames * bpm) / (60 * sampleRate) / BEATS_PER_BAR));
  while (bars * perBar < MIN_BPM) bars++;
  while (bars > 1 && bars * perBar > MAX_BPM) bars--;
  const fitted = bars * perBar;
  return fitted >= MIN_BPM && fitted <= MAX_BPM ? bars : 0;
}

export class LoopCore {
  readonly sampleRate: number;
  readonly live: boolean;
  /** Latencia que añade el núcleo a la salida (la anticipación del limitador), en muestras. */
  readonly outputLatency: number;
  readonly status: CoreStatus;
  /** `process` ha dejado un estado nuevo en `status` (≤ 30/s); lo baja quien lo envía. */
  statusReady = false;
  /** Grabación de una calibración terminada, para enviarla; quien la envía la pone a `null`. */
  calibrationResult: CalibrationEvent | null = null;

  readonly #transport: Transport;
  readonly #channels: LayerChannel[] = [];
  readonly #song: SongTrack;
  /** Muestra del transporte en la que la canción acaba o vuelve a empezar (−1: ninguna) y su pulso. */
  #songEndFrame = -1;
  #songEndBeat = 0;
  readonly #recorder: Recorder;
  readonly #limiter: Limiter;
  readonly #metronome: Metronome;
  readonly #memory = new MemoryCounter(LAYER_COUNT * 8);
  readonly #memoryBudget: number;
  readonly #fixedBytes: number;
  #memoryBytes = 0;
  #historyBytes = 0;
  #memoryDirty = true;

  #transportStateValue: TransportState = 'stopped';
  readonly #transportGain: Ramp;
  #stopAfterFade = false;
  /** Cambia cada vez que el transporte vuelve al principio (las tomas lo comprueban). */
  #generation = 0;
  #takeGeneration = 0;
  #pendingLoad: PreparedSession | null = null;
  #calibration: CalibrationRun | null = null;

  #metronomeEnabled = false;
  #nextClickBeat = Number.NaN;
  #timerRunning = false;
  #timerTotal = 0;
  #timerClick = 0;

  #latency = 0;
  #volumeTarget = 1;
  #volume = 1;
  #inputGainTarget = 1;
  #inputGain = 1;
  readonly #smoothing: number;

  #plannedFrames = 0;
  /** Capa (o canción, `SONG_TRACK`) que se mantiene con el disco; −1, ninguna. */
  #discLayer = -1;
  #anchorDirty = true;
  /** Pulso y velocidad del transporte al principio del tramo: las voces los leen de aquí. */
  readonly #clock: Clock = { beat: 0, beatsPerFrame: 0 };
  /**
   * Los instantes programados (cola, inicio de la toma, clics) se guardan en muestras enteras del
   * transporte; si el tempo o la línea de tiempo cambian, se recalculan.
   */
  #scheduleDirty = false;
  #takeStartFrame = 0;
  #nextClickFrame = 0;

  readonly #statusInterval: number;
  #statusCountdown: number;
  readonly #queued: Notice[] = [];
  #queuedCount = 0;
  #dropped = 0;

  readonly #busL = new Float32Array(MAX_SEGMENT);
  readonly #busR = new Float32Array(MAX_SEGMENT);
  readonly #transportBuffer = new Float32Array(MAX_SEGMENT);
  readonly #inputGains = new Float32Array(MAX_SEGMENT);
  readonly #clicks = new Float32Array(MAX_SEGMENT);
  readonly #minFreeFrames: number;
  readonly #maxTakeFrames: number;
  readonly #maxLayerFrames: number;

  constructor(options: LoopCoreOptions) {
    const rate = options.sampleRate;
    if (!(rate >= 8000 && rate <= 384_000)) throw new RangeError(`Frecuencia no válida: ${rate}`);
    this.sampleRate = rate;
    this.live = options.live ?? true;
    this.#memoryBudget = options.memoryBudgetBytes ?? MEMORY_BUDGET_BYTES;
    this.#transport = new Transport(rate, DEFAULT_BPM);
    for (let i = 0; i < LAYER_COUNT; i++) this.#channels.push(new LayerChannel(rate, MAX_SEGMENT));
    this.#song = new SongTrack(rate, MAX_SEGMENT);
    this.#recorder = new Recorder(rate, fadeTable(framesOf(JUNCTION_FADE_SECONDS, rate)));
    this.#limiter = new Limiter(rate);
    this.#metronome = new Metronome(rate);
    this.outputLatency = this.#limiter.lookahead;
    this.#transportGain = new Ramp(0, fadeTable(framesOf(TRANSPORT_FADE_SECONDS, rate)));
    this.#smoothing = onePoleCoefficient(SMOOTHING_SECONDS, rate);
    this.#statusInterval = Math.ceil(rate / STATUS_RATE_HZ);
    this.#statusCountdown = this.#statusInterval;
    this.#minFreeFrames = Math.round(MIN_FREE_TAKE_SECONDS * rate);
    this.#maxTakeFrames = Math.round(MAX_TAKE_SECONDS * rate);
    this.#maxLayerFrames = Math.round(MAX_LAYER_SECONDS * rate);
    // Memoria fija: espacio de trabajo, fundidos, limitador y clics (orden de magnitud).
    this.#fixedBytes =
      LAYER_COUNT * 4 * MAX_SEGMENT * 4 + 4 * MAX_SEGMENT * 4 + Math.ceil(rate * 0.2) * 4;
    for (let i = 0; i < NOTICE_CAPACITY; i++) this.#queued.push(emptyNotice());
    this.status = createStatus();
    this.#updateStatus();
  }

  // --- API ------------------------------------------------------------------------------------

  get bpm(): number {
    return this.#transport.bpm;
  }

  get beat(): number {
    return this.#transport.beat;
  }

  get transportFrame(): number {
    return this.#transport.frame;
  }

  get transportState(): TransportState {
    return this.#transportStateValue;
  }

  /** La canción que está puesta (para tests). */
  get songContent(): SongContent | null {
    return this.#song.content;
  }

  /** Contenido actual de una capa (para tests y para guardar). */
  layerContent(layer: number): LayerContent | null {
    return this.#channels[layer]?.content ?? null;
  }

  /**
   * Genera `frames` muestras estéreo en `outL`/`outR` desde `offset`. `input` es el micrófono (mono,
   * las mismas muestras desde `offset`) o `null`.
   */
  process(
    input: Float32Array | null,
    outL: Float32Array,
    outR: Float32Array,
    frames = outL.length,
    offset = 0,
  ): void {
    let done = 0;
    while (done < frames) {
      this.#processEvents();
      const n = this.#segmentLength(frames - done);
      this.#renderSegment(input, outL, outR, offset + done, n);
      done += n;
    }
  }

  /**
   * Lo que suena ahora, sin copiar el PCM: el contenido de cada capa (que no cambia nunca) y su
   * mezcla. Con esto, el worklet copia la sesión por tramos (`SessionCopy`) sin parar el audio.
   */
  snapshot(): CopySnapshot {
    const { content, startBeat, level, filter, repeat, pending } = this.#song;
    return {
      sampleRate: this.sampleRate,
      bpm: this.#transport.bpm,
      layers: this.#channels.map((channel) => ({
        content: channel.content,
        level: channel.level,
        muted: channel.muted,
        pan: channel.pan,
        reversed: channel.reversed,
        filter: channel.filter,
      })),
      song: pending ?? (content && { content, startBeat, level, filter, repeat }),
    };
  }

  /** Arranca sin fundido de entrada: la exportación empieza en el pulso 0 a volumen pleno. */
  playImmediately(): void {
    this.#transportStateValue = 'playing';
    this.#transportGain.set(1);
    this.#stopAfterFade = false;
    this.#anchorDirty = true;
  }

  /** Actualiza `status` ya, sin esperar al siguiente intervalo. */
  flushStatus(): CoreStatus {
    this.#updateStatus();
    return this.status;
  }

  /** Bytes de audio en uso (búferes vivos + memoria fija). */
  get memoryInUse(): number {
    this.#updateMemory();
    return this.#memoryBytes;
  }

  // --- Comandos -----------------------------------------------------------------------------

  /**
   * Aplica un comando entre dos bloques. Lo que llega por el puerto no es de fiar: cada campo se
   * comprueba, y un comando no válido se ignora con un aviso `rejected`.
   */
  handle(command: CoreCommand): void {
    const { type } = command;
    if (this.#recorder.active && LOCKED_IN_TAKE.has(type)) {
      this.#notify('locked', this.#recorder.layer, 0, type);
      return;
    }
    const reason =
      this.#calibration && BUSY_CALIBRATING.has(type) ? 'busy' : this.#handleCommand(command);
    if (reason) this.#notify('rejected', -1, 0, reason === 'unknown' ? 'none' : type, reason);
  }

  /** Lo hace, o dice por qué no. */
  #handleCommand(command: CoreCommand): Refusal {
    const transport = this.#transport;
    switch (command.type) {
      case 'play':
        this.#startTransport();
        return;
      case 'pause':
        this.#pause(false);
        return;
      case 'stop':
        this.#pause(true);
        return;
      case 'set-tempo':
        if (!isNumberIn(command.bpm, MIN_BPM, MAX_BPM)) return 'range';
        this.#setTempo(command.bpm);
        return;
      case 'set-level': {
        if (command.layer === SONG_TRACK && isNumberIn(command.level, 0, 1)) {
          this.#song.setLevel(command.level);
          return;
        }
        const channel = this.#channelAt(command.layer);
        if (!channel || !isNumberIn(command.level, 0, 1)) return 'range';
        channel.setMix(command.level, channel.muted, channel.pan);
        return;
      }
      case 'set-mute': {
        const channel = this.#channelAt(command.layer);
        if (!channel || typeof command.muted !== 'boolean') return 'range';
        channel.setMix(channel.level, command.muted, channel.pan);
        return;
      }
      case 'set-pan': {
        const channel = this.#channelAt(command.layer);
        if (!channel || !isNumberIn(command.pan, -1, 1)) return 'range';
        channel.setMix(channel.level, channel.muted, command.pan);
        return;
      }
      case 'set-reverse': {
        const channel = this.#channelAt(command.layer);
        if (!channel || typeof command.reversed !== 'boolean') {
          return 'range';
        }
        channel.setReversed(command.reversed, transport.beat, transport.beatsPerFrame);
        return;
      }
      case 'set-filter': {
        if (command.layer === SONG_TRACK && isNumberIn(command.amount, 0, 1)) {
          this.#song.setFilter(command.amount);
          return;
        }
        const channel = this.#channelAt(command.layer);
        if (!channel || !isNumberIn(command.amount, 0, 1)) return 'range';
        channel.setFilter(command.amount);
        return;
      }
      case 'set-sound':
        return this.#setSound(command.layer, command.sound);
      case 'clear-layer': {
        const channel = this.#channelAt(command.layer);
        if (!channel) return 'range';
        channel.dropPending();
        this.#applyContent(command.layer, null);
        return;
      }
      case 'undo':
      case 'redo':
        return this.#moveHistory(command.layer, command.type === 'undo');
      case 'trim-history':
        if (!isNumberIn(command.bytes, 0, Infinity)) return 'range';
        this.#trimHistory(command.bytes);
        return;
      case 'disc-hold': {
        const channel = this.#channelAt(command.layer);
        const song = command.layer === SONG_TRACK;
        if (!channel && !song) return 'range';
        if (song && !this.#song.content) return 'empty';
        if (this.#discLayer >= 0 && this.#discLayer !== command.layer) this.#releaseDisc();
        this.#discLayer = command.layer;
        if (channel) {
          channel.holdDisc(transport.beat, transport.beatsPerFrame);
        } else {
          transport.writeClock(this.#clock);
          this.#song.holdDisc(this.#clock);
          this.#scheduleDirty = true;
        }
        return;
      }
      case 'disc-move':
        if (this.#discLayer < 0) return;
        if (!isNumberIn(command.turns, -MAX_DISC_TURNS, MAX_DISC_TURNS)) {
          return 'range';
        }
        if (this.#discLayer === SONG_TRACK) this.#song.moveDisc(command.turns);
        else this.#channels[this.#discLayer]!.moveDisc(command.turns);
        return;
      case 'disc-release':
        this.#releaseDisc();
        return;
      case 'record':
        return this.#record(command.layer, command.bars, command.countIn, command.fitTempo);
      case 'cancel-recording':
        this.#cancelTake('cancelled');
        this.#cancelCalibration('cancelled');
        return;
      case 'set-song':
        if (command.song !== null) return this.#setSong(command.song);
        this.#removeSong();
        return;
      case 'append-song':
        return this.#appendSong(command.serial, command.pages);
      case 'restart-song':
        return this.#restartSong();
      case 'set-song-repeat':
        if (typeof command.repeat !== 'boolean') return 'range';
        this.#setSongRepeat(command.repeat);
        return;
      case 'set-song-tempo':
        return this.#setSongTempo(command.bpm);
      case 'mark-bar':
        return this.#markBar(command.beat);
      case 'set-volume':
        if (!isNumberIn(command.volume, 0, 1)) return 'range';
        this.#volumeTarget = command.volume;
        return;
      case 'set-input-gain':
        if (!isNumberIn(command.gain, 0, MAX_INPUT_GAIN)) return 'range';
        this.#inputGainTarget = command.gain;
        return;
      case 'set-metronome':
        if (typeof command.enabled !== 'boolean') return 'range';
        this.#metronomeEnabled = command.enabled;
        return;
      case 'set-latency':
        if (
          !Number.isInteger(command.frames) ||
          !isNumberIn(command.frames, 0, MAX_LATENCY_SECONDS * this.sampleRate)
        ) {
          return 'range';
        }
        this.#latency = command.frames;
        return;
      case 'load-session':
        return this.#load(command.session);
      case 'reset':
        return this.#load(this.#emptySession());
      case 'standby':
        // Reposo: nada sigue sonando, tampoco una capa agarrada con el disco.
        this.#cancelTake('standby');
        this.#cancelCalibration('standby');
        this.#releaseDisc();
        this.#pause(false);
        return;
      case 'calibrate':
        // Con el transporte parado y sin toma: si no, los clics se mezclarían con la música.
        if (this.#recorder.active || this.#calibration || this.#transportStateValue !== 'stopped') {
          return 'busy';
        }
        this.#calibration = new CalibrationRun(this.sampleRate);
        this.calibrationResult = null;
        this.#memoryDirty = true;
        return;
      default:
        return 'unknown';
    }
  }

  #channelAt(layer: number): LayerChannel | undefined {
    return Number.isInteger(layer) && layer >= 0 && layer < LAYER_COUNT
      ? this.#channels[layer]
      : undefined;
  }

  #setSound(layer: number, sound: LibrarySound | null): Refusal {
    const channel = this.#channelAt(layer);
    if (!channel) return 'range';
    let content: LayerContent | null = null;
    if (sound !== null) {
      if (!this.#isValidSound(sound)) return 'invalid';
      if (!this.#ensureMemory(sound.pcm.byteLength)) return 'no-memory';
      content = {
        data: sound.pcm,
        frames: sound.pcm.length,
        lengthBeats: sound.lengthBeats,
        offsetBeats: 0,
        source: { kind: 'library', id: sound.id },
      };
    }
    if (this.#transportStateValue === 'playing') {
      // En marcha: espera al siguiente límite de compás (exacto a la muestra).
      channel.pendingActive = true;
      channel.pendingContent = content;
      channel.pendingBeat = nextBarAfter(this.#transport.beat);
      this.#loopsChanged();
      return;
    }
    channel.dropPending();
    this.#applyContent(layer, content);
    this.#notify('sound-applied', layer, this.#transport.frame);
  }

  #isValidSound(sound: LibrarySound): boolean {
    if (!isObject(sound)) return false;
    const { pcm, lengthBeats, id } = sound;
    if (!(pcm instanceof Float32Array) || typeof id !== 'string' || id.length > 64) return false;
    if (pcm.length < 1 || pcm.length > this.#maxLayerFrames) return false;
    if (!isNumberIn(lengthBeats, 1e-3, 10_000)) return false;
    const nativeBpm = (60 * this.sampleRate * lengthBeats) / pcm.length;
    return nativeBpm >= MIN_BPM * 0.99 && nativeBpm <= MAX_BPM * 1.01;
  }

  /** Deshacer o rehacer. Deshacer con un cambio en cola solo cancela la cola. */
  #moveHistory(layer: number, undo: boolean): Refusal {
    const channel = this.#channelAt(layer);
    if (!channel) return 'range';
    this.#loopsChanged();
    if (undo && channel.pendingActive) {
      channel.dropPending();
      return;
    }
    const moved = undo ? channel.history.undo() : channel.history.redo();
    if (!moved) return 'empty';
    channel.show(channel.content, this.#transport.beat, this.#transport.beatsPerFrame);
  }

  #releaseDisc(): void {
    const layer = this.#discLayer;
    if (layer < 0) return;
    this.#discLayer = -1;
    if (layer === SONG_TRACK) this.#releaseSong();
    else this.#channels[layer]!.releaseDisc(this.#transport.beat, this.#transport.beatsPerFrame);
  }

  // --- Canción --------------------------------------------------------------------------------

  #setSong(data: SongData): Refusal {
    if (!isValidSong(data, this.sampleRate)) return 'invalid';
    if (!this.#ensureMemory(songBytes(data.frames))) return 'no-memory';
    const content = new SongContent(data);
    if (!content.append(data.pages)) return 'invalid';
    const { level, filter, repeat, startBeat } = data;
    const entry: SongEntry = { content, level, filter, repeat, startBeat };
    this.#memoryDirty = true;
    // Detrás de una sesión que aún espera para cargarse, la canción entra con ella.
    if (this.#pendingLoad) this.#pendingLoad.song = entry;
    else this.#placeSong(entry);
  }

  #appendSong(serial: number, pages: readonly Int16Array[]): Refusal {
    const waiting = this.#pendingLoad?.song?.content;
    const content = waiting?.serial === serial ? waiting : this.#song.find(serial);
    // De una canción que ya se ha quitado: llega tarde y no hace falta.
    if (!content) return;
    if (!Array.isArray(pages) || !content.append(pages)) return 'invalid';
  }

  /** ¿Puede la canción mover la línea de tiempo? Ni con bucles ni con una toma colocada en ella. */
  #timelineFree(): boolean {
    const { startBeat } = this.#recorder;
    return this.#loopBeats() === 0 && startBeat !== startBeat;
  }

  /** La canción entra ya o, con bucles sonando (o mientras se apaga la salida), espera su momento. */
  #placeSong(entry: SongEntry): void {
    const track = this.#song;
    const state = this.#transportStateValue;
    if (
      state === 'playing' ? this.#timelineFree() : state === 'stopped' && !this.#recorder.active
    ) {
      this.#startSong(entry);
      return;
    }
    track.pending = entry;
    track.pendingBeat =
      state === 'playing' ? this.#songStart(this.#transport.beat, entry.content) : Number.NaN;
    this.#scheduleDirty = true;
  }

  /**
   * Empieza la canción por el principio y lleva allí el transporte. Sin bucles, el transporte toma
   * además su tempo; con bucles (parados), la canción se adapta al que hay.
   */
  #startSong(entry: SongEntry): void {
    const track = this.#song;
    const transport = this.#transport;
    const { content } = entry;
    this.#dropSongDisc();
    if (content.bpm > 0 && this.#loopBeats() === 0) transport.setTempo(content.bpm);
    track.put(entry, transport.bpm);
    if (this.#transportStateValue === 'stopped' && !track.hasDiscVoice()) track.settle();
    // El primer compás de la canción, en el pulso 0 (lo que haya antes, en los pulsos negativos).
    track.startBeat = entry.startBeat ?? -content.barFrame / track.framesPerBeat;
    this.#relocate(track.startBeat);
    this.#enterSong();
  }

  /** Le llega el compás a la canción que esperaba. */
  #startPendingSong(): void {
    const track = this.#song;
    const entry = track.pending!;
    const beat = track.pendingBeat;
    if (beat !== beat || this.#timelineFree()) {
      track.pending = null;
      this.#startSong(entry);
      return;
    }
    this.#dropSongDisc();
    track.put(entry, this.#transport.bpm);
    track.startBeat = beat;
    this.#enterSong();
  }

  /** La voz de la canción empieza (o vuelve a empezar) donde toca ahora. */
  #cueSong(fade?: Float32Array): void {
    this.#transport.writeClock(this.#clock);
    this.#song.enter(this.#clock, fade);
  }

  #enterSong(): void {
    this.#cueSong();
    this.#scheduleDirty = true;
    this.#memoryDirty = true;
    this.#notify('song-started', -1, this.#transport.frame);
  }

  /** Al cambiar de canción con el disco agarrado, la nueva entra suelta. */
  #dropSongDisc(): void {
    if (this.#discLayer === SONG_TRACK) this.#discLayer = -1;
    this.#song.discHeld = false;
  }

  /** Cada cuántos pulsos puede entrar la canción, o saltar: con los bucles, de vuelta en vuelta. */
  #songGrid(): number {
    const loop = this.#loopBeats();
    if (loop === 0 || loop % BEATS_PER_BAR !== 0) return BEATS_PER_BAR;
    return loop < MAX_SONG_GRID ? loop : MAX_SONG_GRID;
  }

  /** Pulso en el que entra `content` a partir de `from`: su primer compás cae con los bucles. */
  #songStart(from: number, content: SongContent): number {
    const bpm = content.bpm > 0 ? content.bpm : this.#transport.bpm;
    const lead = (content.barFrame * bpm) / (60 * this.sampleRate);
    const grid = this.#songGrid();
    return Math.ceil((from + lead) / grid) * grid - lead;
  }

  #removeSong(): void {
    if (this.#pendingLoad) this.#pendingLoad.song = null;
    const track = this.#song;
    if (!track.content && !track.pending) return;
    if (this.#discLayer === SONG_TRACK) this.#discLayer = -1;
    track.remove();
    this.#scheduleDirty = true;
    this.#memoryDirty = true;
    // Sin nada más que suene, el transporte se para.
    if (this.#loopBeats() === 0) this.#pause(true);
  }

  #restartSong(): Refusal {
    const track = this.#song;
    if (track.pending) return;
    const { content, level, filter, repeat } = track;
    if (!content) return 'empty';
    this.#placeSong({ content, level, filter, repeat, startBeat: null });
  }

  #setSongRepeat(repeat: boolean): void {
    const track = this.#song;
    track.setRepeat(repeat);
    this.#scheduleDirty = true;
    // Había acabado y los bucles siguen: vuelve a entrar en su compás.
    if (repeat && track.ended) this.#restartSong();
  }

  /** Soltar el disco con la canción: sigue desde donde se deja. */
  #releaseSong(): void {
    const track = this.#song;
    const transport = this.#transport;
    const position = track.discPosition;
    track.discHeld = false;
    track.ended = false;
    if (this.#transportStateValue !== 'playing' || this.#loopBeats() === 0) {
      // Sin bucles que la esperen, es la línea de tiempo la que va a donde está la canción.
      this.#relocate(track.startBeat + position / track.framesPerBeat);
    } else {
      // Con bucles sonando, la canción salta vueltas enteras de ellos: hasta la más cercana.
      const grid = this.#songGrid();
      const away = track.positionAt(transport.beat) - position;
      track.startBeat += Math.round(away / track.framesPerBeat / grid) * grid;
    }
    this.#cueSong(track.releaseFade);
    this.#scheduleDirty = true;
  }

  /** ¿Pone la canción el tempo? Entonces una primera toma se adapta a ella, y no al revés. */
  #songSetsTempo(): boolean {
    const content = this.#song.content;
    return content !== null && content.bpm > 0;
  }

  /** Cambia el tempo sin que nada salte: una canción sin tempo propio sigue por donde iba, igual. */
  #setTempo(bpm: number): void {
    const track = this.#song;
    const beat = this.#transport.beat;
    const position = track.positionAt(beat);
    this.#transport.setTempo(bpm);
    track.followTempo(this.#transport.bpm);
    if (track.content?.bpm === 0) track.anchor(beat, position);
    this.#timelineMoved();
  }

  /**
   * El tempo que se ha marcado sobre la canción. Es el que se oye: si iba más deprisa o más despacio
   * de lo suyo, el propio sale de ahí. Ella suena igual; los bucles pasan a su tempo.
   */
  #setSongTempo(bpm: number): Refusal {
    const track = this.#song;
    const content = track.content;
    const transport = this.#transport;
    if (!content || track.pending) return 'empty';
    const own = content.bpm > 0 ? (bpm * content.bpm) / transport.bpm : bpm;
    if (!isNumberIn(bpm, MIN_BPM, MAX_BPM) || !isNumberIn(own, MIN_SONG_BPM, MAX_SONG_BPM)) {
      return 'range';
    }
    const position = track.positionAt(transport.beat);
    content.bpm = own;
    transport.setTempo(bpm);
    track.followTempo(transport.bpm);
    track.anchor(transport.beat, position);
    const mark = content.markFrame;
    if (mark === mark) this.#alignBar(mark, position);
    this.#timelineMoved();
  }

  /**
   * «Marcar el 1»: el pulso que se oía al pulsar pasa a ser principio de compás. La canción no se
   * mueve. En un archivo, si ya se había marcado otro unos compases antes, entre los dos tiene que
   * haber un número entero de compases, y con eso se afina el tempo: las pulsaciones se quedan a un
   * 1 o 2 % del de verdad, y en un minuto los bucles se irían más de medio segundo.
   */
  #markBar(beat: number): Refusal {
    const track = this.#song;
    const content = track.content;
    const transport = this.#transport;
    if (!content || track.pending) return 'empty';
    if (track.discHeld) return 'disc';
    let marked = track.positionAt(beat);
    if (!isNumberIn(marked, 0, content.frames)) return 'range';
    const position = track.positionAt(transport.beat);
    if (content.source === 'library') {
      // El tempo de las incluidas es exacto: la pulsación solo dice cuál de sus pulsos es el 1.
      const beats = Math.round((marked - content.barFrame) / track.framesPerBeat);
      marked = content.barFrame + beats * track.framesPerBeat;
    }
    // Con `NaN` (no hay otro marcado) ninguna comparación se cumple.
    const span = (marked - content.markFrame) / track.framesPerBeat;
    const whole = Math.round(span / BEATS_PER_BAR) * BEATS_PER_BAR;
    const ratio = whole / span;
    const refine =
      content.source === 'file' &&
      content.bpm > 0 &&
      Math.abs(whole) >= REFINE_BARS * BEATS_PER_BAR &&
      Math.abs(span - whole) <= REFINE_BEATS;
    if (
      refine &&
      isNumberIn(transport.bpm * ratio, MIN_BPM, MAX_BPM) &&
      isNumberIn(content.bpm * ratio, MIN_SONG_BPM, MAX_SONG_BPM)
    ) {
      content.bpm *= ratio;
      transport.setTempo(transport.bpm * ratio);
      track.followTempo(transport.bpm);
      track.anchor(transport.beat, position);
    } else {
      content.markFrame = marked;
    }
    this.#alignBar(marked, position);
  }

  /**
   * Mueve la línea de tiempo lo justo para que la muestra `frame` de la canción caiga en un principio
   * de compás. `position` es la que suena ahora, y sigue sonando igual.
   */
  #alignBar(frame: number, position: number): void {
    const track = this.#song;
    const beat = this.#transport.beat;
    const at = beat + (frame - position) / track.framesPerBeat;
    const next = beat + Math.round(at / BEATS_PER_BAR) * BEATS_PER_BAR - at;
    track.content!.barFrame = wrap(frame, BEATS_PER_BAR * track.framesPerBeat);
    this.#relocate(next);
    track.anchor(next, position);
  }

  /** Lleva la línea de tiempo al pulso `beat`. Los bucles que suenan pasan allí con un fundido. */
  #relocate(beat: number): void {
    const transport = this.#transport;
    transport.locate(beat);
    for (let i = 0; i < LAYER_COUNT; i++) {
      const channel = this.#channels[i]!;
      if (this.#transportStateValue !== 'stopped') channel.jump(beat, transport.beatsPerFrame);
      if (channel.pendingActive) channel.pendingBeat = nextBarAfter(beat);
    }
    this.#timelineMoved();
  }

  // --- Transporte -----------------------------------------------------------------------------

  #startTransport(): void {
    if (this.#transportStateValue === 'playing') return;
    if (this.#atSongEnd()) this.#rewind();
    this.#transportStateValue = 'playing';
    this.#transportGain.start(1);
    this.#stopAfterFade = false;
    this.#anchorDirty = true;
    // Si esperaba a que se apagara la salida, que ya no se apaga, se coloca ahora.
    const song = this.#song.pending;
    if (song) this.#placeSong(song);
  }

  /** ¿Se ha dejado la canción en su final (con el disco), sin nada más que suene? */
  #atSongEnd(): boolean {
    const { content, pending } = this.#song;
    if (!content || pending || this.#recorder.active || this.#loopBeats() > 0) return false;
    const left = content.frames - this.#song.positionAt(this.#transport.beat);
    return left <= END_TOLERANCE_SECONDS * this.sampleRate;
  }

  /** Pausar (o parar y volver al pulso 0): cierra la toma o cancela la cuenta previa. */
  #pause(stop: boolean): void {
    const recorder = this.#recorder;
    if (recorder.state === 'count-in') this.#cancelTake('cancelled');
    else if (recorder.state === 'recording') this.#closeTake(true);
    if (this.#transportStateValue === 'stopped') {
      if (stop) this.#rewind();
      return;
    }
    if (stop) this.#stopAfterFade = true;
    if (this.#transportStateValue === 'playing') {
      this.#transportStateValue = 'pausing';
      this.#transportGain.start(0);
    }
  }

  /** La salida ya se ha apagado: se aplica la cola y, si era parar, se vuelve al principio. */
  #finishPause(): void {
    this.#transportStateValue = 'stopped';
    for (let i = 0; i < LAYER_COUNT; i++) {
      if (this.#channels[i]!.pendingActive) this.#applyPending(i);
    }
    if (this.#song.pending && !this.#recorder.settling) this.#startPendingSong();
    if (this.#stopAfterFade) {
      this.#stopAfterFade = false;
      this.#rewind();
    }
    this.#notify('stopped', -1, 0);
  }

  /** Vuelve al principio: el pulso 0 o, con una canción puesta, el pulso en el que empieza. */
  #rewind(): void {
    const track = this.#song;
    this.#transport.rewind();
    if (track.content) {
      // Una canción sin tempo ni bucles encima no guarda sitio con nada: empieza en el pulso 0.
      if (track.content.bpm === 0 && this.#loopBeats() === 0 && !this.#recorder.active) {
        track.startBeat = 0;
      }
      this.#transport.locate(track.startBeat);
      track.ended = false;
      // La voz calla al llegar al final: hace falta otra, que espera en el principio.
      this.#cueSong();
    }
    this.#generation++;
    this.#timelineMoved();
  }

  /** La línea de tiempo ha cambiado de golpe: las voces y el metrónomo se recolocan. */
  #timelineMoved(): void {
    this.#anchorDirty = true;
    this.#nextClickBeat = Number.NaN;
    this.#scheduleDirty = true;
  }

  /** Recalcula en muestras los instantes programados (tras un cambio de tempo o de línea de tiempo). */
  #reschedule(): void {
    const transport = this.#transport;
    for (let i = 0; i < LAYER_COUNT; i++) {
      const channel = this.#channels[i]!;
      if (channel.pendingActive) channel.pendingFrame = transport.frameAtBeat(channel.pendingBeat);
    }
    const recorder = this.#recorder;
    if (recorder.state === 'count-in' && recorder.startBeat === recorder.startBeat) {
      this.#takeStartFrame = transport.frameAtBeat(recorder.startBeat);
    }
    this.#scheduleSong();
    this.#scheduleDirty = false;
  }

  /** Cuándo entra la canción que espera y cuándo acaba, o vuelve a empezar, la que suena. */
  #scheduleSong(): void {
    const transport = this.#transport;
    const track = this.#song;
    const { content, pending } = track;
    const now = transport.beat;
    // Lo que toca justo en esta muestra aún no ha pasado: dos de margen, por los redondeos.
    const due = now - 2 * transport.beatsPerFrame;
    if (pending && track.pendingBeat === track.pendingBeat) {
      // Va con los bucles que hay ahora; si ya no queda ninguno, no tiene a qué esperar.
      track.pendingBeat = this.#timelineFree() ? now : this.#songStart(due, pending.content);
      track.pendingFrame = transport.frameAtBeat(track.pendingBeat);
    }
    this.#songEndFrame = -1;
    if (!content || track.ended || track.discHeld) return;
    const perBeat = track.framesPerBeat;
    let end = track.startBeat + content.frames / perBeat;
    // El final puede haber quedado atrás (al soltar el disco en él, o al irse un bucle): si se repite,
    // vuelve desde el principio en el primer compás que llegue.
    if (track.repeat) {
      if (content.bpm > 0) {
        // En compás. Un archivo cortado justo no espera al siguiente por un redondeo.
        const tolerance = (END_TOLERANCE_SECONDS * this.sampleRate) / perBeat;
        end = this.#songStart(Math.max(end - tolerance, due), content);
      } else if (end < now) end = now;
    }
    this.#songEndBeat = end;
    this.#songEndFrame = transport.frameAtBeat(end);
  }

  /** La canción ha llegado al final: se repite o se calla. */
  #finishSong(): void {
    const track = this.#song;
    if (track.repeat) {
      track.startBeat = this.#songEndBeat;
      this.#cueSong();
      this.#scheduleSong();
      return;
    }
    track.ended = true;
    this.#songEndFrame = -1;
    this.#notify('song-ended', -1, this.#transport.frame);
  }

  // --- Cola y contenido -----------------------------------------------------------------------

  #applyPending(layer: number): void {
    const channel = this.#channels[layer]!;
    const content = channel.pendingContent;
    channel.dropPending();
    this.#applyContent(layer, content);
    this.#notify('sound-applied', layer, this.#transport.frame);
  }

  /** Una edición: el contenido nuevo entra en el historial y suena con un fundido cruzado. */
  #applyContent(layer: number, content: LayerContent | null): void {
    const channel = this.#channels[layer]!;
    this.#loopsChanged();
    if (content === channel.content) return;
    channel.history.push(content);
    channel.show(content, this.#transport.beat, this.#transport.beatsPerFrame);
  }

  /** Otros bucles: ocupan otra cosa, y la canción que se repite o que espera va con ellos. */
  #loopsChanged(): void {
    this.#memoryDirty = true;
    this.#scheduleDirty = true;
  }

  /** Duración del bucle de la sesión: la de la capa más larga (también si está en cola). */
  #loopBeats(): number {
    let beats = 0;
    for (let i = 0; i < LAYER_COUNT; i++) {
      const channel = this.#channels[i]!;
      const content = channel.content;
      if (content && content.lengthBeats > beats) beats = content.lengthBeats;
      const pending = channel.pendingActive ? channel.pendingContent : null;
      if (pending && pending.lengthBeats > beats) beats = pending.lengthBeats;
    }
    return beats;
  }

  // --- Tomas ----------------------------------------------------------------------------------

  /** Grabar: empieza una toma, la termina o cancela la cuenta previa. */
  #record(layer: number, bars: number, countIn: boolean, fitTempo: boolean): Refusal {
    const recorder = this.#recorder;
    if (!this.#channelAt(layer)) return 'range';
    if (recorder.active) {
      if (layer !== recorder.layer) {
        this.#notify('locked', recorder.layer, 0, 'record');
        return;
      }
      if (recorder.state === 'count-in') this.#cancelTake('cancelled');
      else this.#closeTake(false);
      return;
    }
    if (!(TAKE_BARS as readonly number[]).includes(bars)) return 'range';
    if (this.#discLayer >= 0) return 'disc';
    const playing = this.#transportStateValue === 'playing';
    const withCountIn = countIn === true;
    if (!playing && this.#atSongEnd()) this.#rewind();
    // Con el transporte parado a mitad de compás, la cuenta previa empieza en el compás siguiente:
    // los clics de la cuenta siguen el ritmo de la toma y se graba desde ese compás.
    if (!playing && withCountIn) {
      const bar = barAtOrAfter(this.#transport.beat);
      if (bar !== this.#transport.beat) {
        const track = this.#song;
        const position = track.positionAt(this.#transport.beat);
        this.#transport.locate(bar);
        if (track.content?.bpm === 0) track.anchor(bar, position);
        this.#timelineMoved();
      }
    }
    const kind: TakeKind = bars > 0 ? 'fixed' : this.#loopBeats() > 0 ? 'follow' : 'first';
    // El tempo y el transporte ya no cambian hasta que empiece: el pulso de inicio se sabe ahora.
    const beat = this.#transport.beat;
    const startBeat = withCountIn
      ? playing
        ? barAtOrAfter(beat + COUNT_IN_BEATS)
        : beat
      : kind === 'fixed'
        ? barAtOrAfter(beat)
        : beat;
    const refused = this.#planTake(layer, kind, bars, fitTempo === true, startBeat);
    if (refused) return refused;
    if (playing) {
      this.#scheduleTakeStart(withCountIn);
      return;
    }
    if (withCountIn) {
      // Con el transporte parado, la cuenta previa va antes de arrancarlo.
      const beatFrames = (60 * this.sampleRate) / this.#transport.bpm;
      recorder.timerBeatFrames = beatFrames;
      recorder.timerFrames = Math.round(COUNT_IN_BEATS * beatFrames);
      this.#timerTotal = recorder.timerFrames;
      this.#timerClick = 0;
      this.#timerRunning = true;
      return;
    }
    this.#startTransport();
    this.#scheduleTakeStart(false);
  }

  /**
   * Reserva el búfer de la toma (en el manejador del comando: aquí sí se puede reservar). Primera
   * toma libre: 60 s. Con duración: la de la toma o, si se sobregraba, una copia de lo que sonará
   * durante la toma, que es sobre lo que se graba.
   */
  #planTake(
    layer: number,
    kind: TakeKind,
    bars: number,
    fitTempo: boolean,
    startBeat: number,
  ): Refusal {
    const channel = this.#channels[layer]!;
    // Un sonido en cola en esta capa: si entra (en su compás) antes de que empiece la toma, se graba
    // sobre él; si la toma empieza antes (una toma libre que empieza ya), entra ahora.
    if (channel.pendingActive && channel.pendingBeat > startBeat) this.#applyPending(layer);
    const content = channel.pendingActive ? channel.pendingContent : channel.content;
    const sessionBeats = this.#loopBeats();
    // El que ha entrado era «apagado», y no queda ningún otro bucle: es una primera toma.
    if (kind === 'follow' && sessionBeats === 0) kind = 'first';
    let target: MutableLayerContent;
    if (kind === 'first') {
      if (!this.#ensureMemory(this.#maxTakeFrames * 4)) return 'no-memory';
      this.#plannedFrames = -1;
      target = recordingOf(new Float32Array(this.#maxTakeFrames), 0, 0, 0);
    } else {
      const takeBeats = kind === 'fixed' ? bars * BEATS_PER_BAR : sessionBeats;
      const frames = Math.round((takeBeats * 60 * this.sampleRate) / this.#transport.bpm);
      if (frames > this.#maxTakeFrames) return 'too-long';
      this.#plannedFrames = frames;
      if (!content) {
        if (!this.#ensureMemory(frames * 4)) return 'no-memory';
        target = recordingOf(new Float32Array(frames), frames, takeBeats, 0);
      } else if (takeBeats <= content.lengthBeats) {
        // La capa conserva su duración y su fase: la toma se suma a una copia.
        if (!this.#ensureMemory(content.frames * 4)) return 'no-memory';
        const data = content.data.slice(0, content.frames);
        target = recordingOf(data, content.frames, content.lengthBeats, content.offsetBeats);
      } else {
        // La toma es más larga que la capa: la capa crece hasta la duración de la toma y su vuelta
        // empieza donde empieza la toma. La copia es lo que sonará durante la toma, leído desde la
        // cabeza de la capa en ese pulso: «lo que oíste más lo que tocaste».
        const framesPerBeat = content.frames / content.lengthBeats;
        const total = Math.round(takeBeats * framesPerBeat);
        if (total > this.#maxLayerFrames) return 'too-long';
        const { junction } = this.#recorder;
        const copied = total + junction.length;
        if (!this.#ensureMemory(copied * 4)) return 'no-memory';
        const head =
          Math.round(wrap(startBeat - content.offsetBeats, content.lengthBeats) * framesPerBeat) %
          content.frames;
        // En reverso, la cabeza de la capa nueva baja desde su final: una copia hacia delante que
        // empiece en −cabeza − total (módulo la capa) suena al revés igual que la capa original.
        const from = channel.reversed ? wrap(-head - total, content.frames) : head;
        // Si no son vueltas enteras, donde se corta se cruza con lo que venía detrás: sin clic.
        const data = new Float32Array(copied);
        for (let at = -from; at < copied; at += content.frames) {
          const end = Math.min(content.frames, copied - at);
          data.set(content.data.subarray(Math.max(0, -at), end), Math.max(0, at));
        }
        for (let i = 0; i < junction.length; i++) {
          data[i]! += (data[total + i]! - data[i]!) * (1 - junction[i]!);
        }
        target = recordingOf(data, total, takeBeats, wrap(startBeat, takeBeats));
      }
    }
    // Una toma en una capa vacía suena tal como se ha tocado.
    if (!content) channel.reversed = false;
    // Sobre una canción, el máximo también son compases enteros.
    const bar = BEATS_PER_BAR * this.#transport.framesPerBeat;
    const maxFrames =
      kind === 'first' && this.#songSetsTempo()
        ? Math.round(Math.floor(this.#maxTakeFrames / bar) * bar)
        : this.#maxTakeFrames;
    this.#recorder.arm(layer, kind, target, content !== null, fitTempo, maxFrames);
    this.#memoryDirty = true;
    return;
  }

  /**
   * Cierra la toma en la muestra actual. Una primera toma libre sobre una canción con tempo se queda
   * en compases enteros, los más cercanos: si faltan, se sigue grabando hasta completarlos (salvo al
   * pausar); si sobran, se recorta. Así el bucle no se separa de la canción.
   */
  #closeTake(pausing: boolean): void {
    const recorder = this.#recorder;
    const frame = this.#transport.frame;
    const elapsed = frame - recorder.startFrame;
    if (recorder.closedFrames >= 0) {
      // Ya cerrada, seguía grabando hasta completar su compás: al pausar, acaba aquí. Si ya se había
      // parado, acabó entonces, y el reloj ha vuelto al principio.
      const own = this.#takeGeneration === this.#generation;
      if (pausing && own && elapsed < recorder.closedFrames) recorder.closedFrames = elapsed;
      return;
    }
    if (recorder.kind !== 'first' || !this.#songSetsTempo()) {
      recorder.close(frame);
      return;
    }
    if (elapsed < this.#minFreeFrames) {
      this.#cancelTake('too-short');
      return;
    }
    const bar = BEATS_PER_BAR * this.#transport.framesPerBeat;
    const most = Math.floor((recorder.maxFrames + 1) / bar);
    const bars = Math.max(1, Math.min(Math.round(elapsed / bar), most));
    const frames = Math.min(Math.round(bars * bar), recorder.maxFrames);
    recorder.closeLoop(frames, pausing ? Math.min(elapsed, frames) : frames);
  }

  /** Pulso de inicio: tras la cuenta previa, en el siguiente compás (fija) o ya (libre). */
  #scheduleTakeStart(withCountIn: boolean): void {
    const recorder = this.#recorder;
    const beat = this.#transport.beat;
    if (withCountIn) recorder.startBeat = barAtOrAfter(beat + COUNT_IN_BEATS);
    else if (recorder.kind === 'fixed') recorder.startBeat = barAtOrAfter(beat);
    else recorder.startBeat = beat;
    this.#takeStartFrame = this.#transport.frameAtBeat(recorder.startBeat);
    if (beat >= recorder.startBeat) this.#beginTake();
  }

  /** Empieza a grabar en la muestra actual del transporte. */
  #beginTake(): void {
    const recorder = this.#recorder;
    const transport = this.#transport;
    const channel = this.#channels[recorder.layer]!;
    const target = recorder.target!;
    const beat = transport.beat;
    recorder.startBeat = beat;
    this.#takeGeneration = this.#generation;
    let takeFrames = -1;
    let writeStart = 0;
    let direction = 1;
    let speed = 1;
    if (recorder.kind !== 'first') {
      takeFrames = this.#plannedFrames;
      if (!recorder.overdub) {
        // La muestra 0 de la toma suena en el pulso en que empieza.
        target.offsetBeats = wrap(beat, target.lengthBeats);
      } else {
        // Se escribe donde suena la cabeza de lectura de la capa.
        const framesPerBeat = target.frames / target.lengthBeats;
        let p = wrap(beat - target.offsetBeats, target.lengthBeats) * framesPerBeat;
        if (p >= target.frames) p -= target.frames;
        speed = transport.beatsPerFrame * framesPerBeat;
        if (channel.reversed) {
          direction = -1;
          writeStart = target.frames - 1 - p;
          if (writeStart < 0) writeStart += target.frames;
        } else {
          writeStart = p;
        }
      }
    }
    recorder.begin(
      transport.frame,
      takeFrames,
      this.#latency + this.outputLatency,
      writeStart,
      direction,
      speed,
    );
    this.#notify('take-started', recorder.layer, transport.frame);
  }

  /** La toma está completa (también su final cruzado con la junta): entra en la capa. */
  #commitTake(): void {
    const recorder = this.#recorder;
    const transport = this.#transport;
    const layer = recorder.layer;
    const channel = this.#channels[layer]!;
    const target = recorder.target!;
    if (recorder.kind === 'first' && this.#songSetsTempo()) {
      // La canción manda: ni el tempo ni la línea de tiempo cambian, y el bucle guarda su sitio.
      const bars = Math.round((target.frames * transport.beatsPerFrame) / BEATS_PER_BAR);
      target.lengthBeats = bars * BEATS_PER_BAR;
      target.offsetBeats = wrap(recorder.startBeat, target.lengthBeats);
    } else if (recorder.kind === 'first') {
      const frames = recorder.closedFrames;
      if (frames < this.#minFreeFrames) {
        this.#cancelTake('too-short');
        return;
      }
      target.frames = frames;
      const song = this.#song;
      const songPosition = song.positionAt(recorder.startBeat);
      const songNow = song.positionAt(transport.beat);
      let bpm = transport.bpm;
      let beats = frames * transport.beatsPerFrame;
      if (recorder.fitTempo) {
        const bars = fitBars(frames, bpm, this.sampleRate);
        if (bars > 0) {
          beats = bars * BEATS_PER_BAR;
          bpm = (beats * 60 * this.sampleRate) / frames;
          this.#notify('tempo-fitted', layer, bpm);
        }
      }
      target.lengthBeats = beats;
      target.offsetBeats = 0;
      // La primera toma empieza en el pulso 0. Sin otras capas, redefinir la línea de tiempo no
      // mueve nada que suene; si se paró entre medias, ya está en el pulso 0.
      if (this.#takeGeneration === this.#generation)
        transport.redefine(recorder.startFrame, 0, bpm);
      else transport.setTempo(bpm);
      if (song.content) {
        // Una canción sin tempo toma el de la toma, que se ha tocado con ella: sigue sonando igual, y
        // desde ahora el dial mueve las dos a la vez.
        song.content.bpm = transport.bpm;
        song.followTempo(transport.bpm);
        song.anchor(0, songPosition);
        song.content.barFrame = wrap(songPosition, BEATS_PER_BAR * song.framesPerBeat);
        song.content.markFrame = songPosition;
        // Si se paró, la línea de tiempo va a donde está la canción: al principio o, si ya vuelve a
        // sonar, por donde vaya.
        if (this.#takeGeneration !== this.#generation) {
          transport.locate(song.startBeat + songNow / song.framesPerBeat);
        }
      }
      this.#timelineMoved();
      for (let i = 0; i < LAYER_COUNT; i++) {
        const other = this.#channels[i]!;
        if (other.pendingActive) other.pendingBeat = nextBarAfter(transport.beat);
      }
    }
    channel.history.push(target);
    channel.show(target, transport.beat, transport.beatsPerFrame);
    this.#notify('take-committed', layer, target.frames);
    recorder.finish();
    this.#loopsChanged();
  }

  #cancelCalibration(reason: CancelReason): void {
    if (!this.#calibration) return;
    this.#calibration = null;
    this.#metronome.stop();
    this.#memoryDirty = true;
    this.#notify('calibration-cancelled', -1, 0, 'none', reason);
  }

  #cancelTake(reason: CancelReason): void {
    const recorder = this.#recorder;
    if (!recorder.active) return;
    const layer = recorder.layer;
    this.#timerRunning = false;
    recorder.finish();
    this.#memoryDirty = true;
    this.#notify('take-cancelled', layer, 0, 'none', reason);
  }

  // --- Sesión ---------------------------------------------------------------------------------

  #emptySession(): SessionState {
    const layers: LayerState[] = [];
    for (let i = 0; i < LAYER_COUNT; i++) layers.push(EMPTY_LAYER);
    return { sampleRate: this.sampleRate, bpm: DEFAULT_BPM, layers };
  }

  /** Cargar (o sesión nueva): con la salida en marcha, primero se apaga y después se carga. */
  #load(session: SessionState): Refusal {
    const checked = validateSessionState(session, {
      sampleRate: this.sampleRate,
      checkSamples: false,
    });
    if (typeof checked === 'string') return checked;
    // Los contenidos se crean aquí (en el manejador del comando): si hay que esperar al fundido,
    // aplicar la sesión dentro de `process()` ya no reserva nada.
    const prepared: PreparedSession = {
      bpm: checked.bpm,
      layers: checked.layers,
      contents: checked.layers.map((state) =>
        state.pcm
          ? {
              data: state.pcm,
              frames: state.pcm.length,
              lengthBeats: state.lengthBeats,
              offsetBeats: state.offsetBeats,
              source: state.source ?? RECORDING_SOURCE,
            }
          : null,
      ),
      song: null,
    };
    // El deshacer no sobrevive a una carga: se suelta ya, y el pico de memoria es el estado actual
    // más la sesión nueva. El disco se suelta (con su fundido) antes de cargar.
    for (let i = 0; i < LAYER_COUNT; i++) {
      const channel = this.#channels[i]!;
      channel.history.reset(channel.content);
    }
    this.#releaseDisc();
    this.#memoryDirty = true;
    if (this.#transportStateValue === 'stopped' && !this.#discSounding()) {
      this.#applyLoad(prepared);
      return;
    }
    // Sonando: primero se apaga la salida (y el disco), y `#processEvents` aplica la carga.
    this.#pendingLoad = prepared;
    this.#pause(true);
  }

  /** ¿Suena alguna voz del disco? (No pasan por el fundido del transporte.) */
  #discSounding(): boolean {
    for (let i = 0; i < LAYER_COUNT; i++) if (this.#channels[i]!.hasDiscVoice()) return true;
    return this.#song.hasDiscVoice();
  }

  #applyLoad(session: PreparedSession): void {
    this.#releaseDisc();
    this.#song.silence();
    this.#rewind();
    this.#transport.setTempo(session.bpm);
    const perFrame = this.#transport.beatsPerFrame;
    for (let i = 0; i < LAYER_COUNT; i++) {
      const state = session.layers[i] ?? EMPTY_LAYER;
      const content = session.contents[i] ?? null;
      const channel = this.#channels[i]!;
      channel.silence();
      channel.dropPending();
      channel.history.reset(content);
      channel.reversed = state.reversed;
      channel.setMix(state.level, state.muted, state.pan);
      channel.settleMix();
      channel.setFilter(state.filter);
      channel.settleFilter();
      // Con la salida parada, las voces entran ya a volumen pleno (el transporte hará el fundido).
      channel.show(content, 0, perFrame, INSTANT_FADE);
    }
    if (session.song) this.#startSong(session.song);
    this.#memoryDirty = true;
  }

  // --- Estado, avisos y memoria ---------------------------------------------------------------

  #notify(
    code: NoticeCode,
    layer: number,
    value: number,
    command: CoreCommandType | 'none' = 'none',
    reason: NoticeReason = 'none',
  ): void {
    if (this.#queuedCount >= NOTICE_CAPACITY) {
      this.#dropped++;
      return;
    }
    const notice = this.#queued[this.#queuedCount++]!;
    notice.code = code;
    notice.layer = layer;
    notice.value = value;
    notice.command = command;
    notice.reason = reason;
  }

  #updateStatus(): void {
    const status = this.status;
    const transport = this.#transport;
    const recorder = this.#recorder;
    const clock = this.#clock;
    transport.writeClock(clock);
    status.frame = transport.frame;
    status.beat = clock.beat;
    status.bpm = transport.bpm;
    status.transport = this.#transportStateValue;
    status.recording = recorder.state;
    status.recordLayer = recorder.layer;
    status.recordSeconds = 0;
    status.recordProgress = 0;
    status.countInBeats = 0;
    if (recorder.state === 'recording') {
      const length = recorder.kind === 'first' ? recorder.closedFrames : recorder.takeFrames;
      const elapsed = Math.max(0, transport.frame - recorder.startFrame);
      const shown = length >= 0 && elapsed > length ? length : elapsed;
      status.recordSeconds = shown / this.sampleRate;
      status.recordProgress = length > 0 ? shown / length : -1;
    } else if (recorder.state === 'count-in') {
      status.countInBeats = this.#timerRunning
        ? recorder.timerFrames / recorder.timerBeatFrames
        : Math.max(0, recorder.startBeat - clock.beat);
    }
    for (let i = 0; i < LAYER_COUNT; i++) this.#channels[i]!.writeStatus(status.layers[i]!, clock);
    this.#song.writeStatus(status.song, clock);
    this.#updateMemory();
    status.memoryBytes = this.#memoryBytes;
    status.historyBytes = this.#historyBytes;
    status.limiterGain = this.#limiter.minGain;
    this.#limiter.resetMinGain();
    for (let i = 0; i < this.#queuedCount; i++) {
      const from = this.#queued[i]!;
      const to = status.notices[i]!;
      to.code = from.code;
      to.layer = from.layer;
      to.value = from.value;
      to.command = from.command;
      to.reason = from.reason;
    }
    status.noticeCount = this.#queuedCount;
    status.noticesDropped = this.#dropped;
    this.#queuedCount = 0;
    this.#dropped = 0;
  }

  /** Recalcula los bytes en uso si algo ha cambiado (sin reservas). */
  #updateMemory(): void {
    if (!this.#memoryDirty) return;
    const memory = this.#memory;
    memory.reset();
    for (let i = 0; i < LAYER_COUNT; i++) {
      const channel = this.#channels[i]!;
      memory.add(channel.content?.data);
      if (channel.pendingActive) memory.add(channel.pendingContent?.data);
    }
    memory.add(this.#recorder.target?.data);
    memory.add(this.#calibration?.event.pcm);
    const load = this.#pendingLoad;
    if (load) for (let i = 0; i < LAYER_COUNT; i++) memory.add(load.contents[i]?.data);
    // Lo último, el historial: un búfer que además suena no se puede soltar.
    const needed = memory.total;
    for (let i = 0; i < LAYER_COUNT; i++) {
      const { history } = this.#channels[i]!;
      for (let j = 0; j < history.size; j++) memory.add(history.at(j)?.data);
    }
    this.#historyBytes = memory.total - needed;
    // Las canciones van en muchas páginas: se cuentan enteras, desde que se ponen hasta que callan.
    const song = this.#song.bytes + (load?.song ? load.song.content.bytes : 0);
    this.#memoryBytes = memory.total + song + this.#fixedBytes;
    this.#memoryDirty = this.#song.fading;
  }

  /** ¿Caben `extra` bytes más en el presupuesto? Si hace falta, se olvida deshacer. */
  #ensureMemory(extra: number): boolean {
    return this.#trimHistory(this.#memoryBudget - extra);
  }

  /**
   * Se olvida el deshacer más antiguo de la capa con más estados guardados, hasta ocupar como mucho
   * `bytes` o hasta que no quede nada que soltar. ¿Lo ha conseguido?
   */
  #trimHistory(bytes: number): boolean {
    this.#memoryDirty = true;
    this.#updateMemory();
    while (this.#memoryBytes > bytes) {
      let best = -1;
      let most = 1;
      for (let i = 0; i < LAYER_COUNT; i++) {
        const size = this.#channels[i]!.history.size;
        if (size > most) {
          most = size;
          best = i;
        }
      }
      if (best < 0) return false;
      this.#channels[best]!.history.dropOldest();
      this.#memoryDirty = true;
      this.#updateMemory();
    }
    return true;
  }

  // --- Proceso --------------------------------------------------------------------------------

  /** Lo que ocurre justo en la muestra actual: cola, inicio y cierre de tomas, fin de fundidos. */
  #processEvents(): void {
    const transport = this.#transport;
    const recorder = this.#recorder;
    if (this.#scheduleDirty) this.#reschedule();
    if (this.#transportStateValue === 'pausing' && !this.#transportGain.ramping) {
      this.#finishPause();
    }
    // Una carga espera a que la salida esté apagada del todo, también la voz del disco.
    if (this.#pendingLoad && this.#transportStateValue === 'stopped' && !this.#discSounding()) {
      const load = this.#pendingLoad;
      this.#pendingLoad = null;
      this.#applyLoad(load);
    }
    if (recorder.state === 'count-in' && this.#timerRunning && recorder.timerFrames <= 0) {
      this.#timerRunning = false;
      this.#startTransport();
      this.#scheduleTakeStart(false);
    }
    const song = this.#song;
    if (this.#transportStateValue === 'playing') {
      const frame = transport.frame;
      for (let i = 0; i < LAYER_COUNT; i++) {
        const channel = this.#channels[i]!;
        if (channel.pendingActive && frame >= channel.pendingFrame) this.#applyPending(i);
      }
      // Detrás de una primera toma ya cerrada: si entrase antes que ella, le cambiaría el tempo.
      if (song.pending && frame >= song.pendingFrame && !recorder.settling) {
        this.#startPendingSong();
        this.#reschedule();
      } else if (this.#songEndFrame >= 0 && frame >= this.#songEndFrame) {
        this.#finishSong();
      }
      // Se ha acabado y no queda nada sonando: el transporte vuelve al principio.
      if (song.ended && !song.pending && !recorder.active && this.#loopBeats() === 0) {
        this.#pause(true);
      }
      if (
        recorder.state === 'count-in' &&
        recorder.startBeat === recorder.startBeat &&
        frame >= this.#takeStartFrame
      ) {
        this.#beginTake();
      }
      if (
        recorder.state === 'recording' &&
        recorder.closedFrames < 0 &&
        transport.frame >= recorder.endFrame()
      ) {
        this.#closeTake(false);
      }
    } else if (this.#transportStateValue === 'stopped' && song.pending && !recorder.active) {
      // La que esperaba a esa toma, con todo ya parado: empiezan juntas.
      this.#startSong(song.pending);
    }
    if (recorder.complete) this.#commitTake();
  }

  /** Muestras hasta el siguiente instante exacto (o hasta el final del bloque). */
  #segmentLength(remaining: number): number {
    const transport = this.#transport;
    const recorder = this.#recorder;
    let n = remaining < MAX_SEGMENT ? remaining : MAX_SEGMENT;
    if (this.#transportStateValue !== 'stopped') {
      n = sooner(n, ANCHOR_FRAMES - (transport.frame % ANCHOR_FRAMES));
    }
    if (this.#transportStateValue === 'pausing') n = sooner(n, this.#transportGain.remaining);
    if (this.#transportStateValue === 'playing') {
      const frame = transport.frame;
      for (let i = 0; i < LAYER_COUNT; i++) {
        const channel = this.#channels[i]!;
        if (channel.pendingActive) n = sooner(n, channel.pendingFrame - frame);
      }
      if (this.#song.pending) n = sooner(n, this.#song.pendingFrame - frame);
      if (this.#songEndFrame >= 0) n = sooner(n, this.#songEndFrame - frame);
      if (recorder.state === 'count-in' && recorder.startBeat === recorder.startBeat) {
        n = sooner(n, this.#takeStartFrame - frame);
      }
      if (recorder.state === 'recording' && recorder.closedFrames < 0) {
        n = sooner(n, recorder.endFrame() - frame);
      }
    }
    if (recorder.state === 'count-in' && this.#timerRunning) n = sooner(n, recorder.timerFrames);
    if (recorder.state === 'recording' && recorder.closedFrames >= 0) {
      n = sooner(n, recorder.framesToComplete);
    }
    return n;
  }

  #renderSegment(
    input: Float32Array | null,
    outL: Float32Array,
    outR: Float32Array,
    offset: number,
    n: number,
  ): void {
    const transport = this.#transport;
    const advancing = this.#transportStateValue !== 'stopped';
    transport.writeClock(this.#clock);
    if (advancing && (this.#anchorDirty || transport.frame % ANCHOR_FRAMES === 0)) {
      for (let i = 0; i < LAYER_COUNT; i++) this.#channels[i]!.syncTimeline(this.#clock);
      this.#song.sync(this.#clock);
      this.#anchorDirty = false;
    }
    let gain: Float32Array | null = null;
    if (this.#transportGain.ramping) {
      this.#transportGain.renderInto(this.#transportBuffer, n);
      gain = this.#transportBuffer;
    }
    const busL = this.#busL;
    const busR = this.#busR;
    busL.fill(0, 0, n);
    busR.fill(0, 0, n);
    for (let i = 0; i < LAYER_COUNT; i++) {
      this.#channels[i]!.renderAdd(busL, busR, n, advancing, gain);
    }
    this.#song.renderAdd(busL, busR, n, advancing, gain);
    this.#renderInput(input, offset, n);
    this.#limiter.processInto(busL, busR, outL, outR, offset, n);
    // El metrónomo va después del limitador: un clic no hace «bombear» la música.
    if (this.live && !this.#calibration) this.#renderClicks(outL, outR, offset, n);
    this.#renderVolume(outL, outR, offset, n);
    if (this.#calibration) this.#renderCalibration(input, outL, outR, offset, n);
    if (advancing) transport.advance(n);
    if (this.#timerRunning) this.#recorder.timerFrames -= n;
    this.#statusCountdown -= n;
    if (this.#statusCountdown <= 0) {
      this.#statusCountdown += this.#statusInterval;
      this.#updateStatus();
      this.statusReady = true;
    }
  }

  /**
   * Metrónomo y cuenta previa: un clic en la muestra exacta de cada pulso, sumado a la salida del
   * limitador con su saturación de seguridad (la suma nunca pasa del techo).
   */
  #renderClicks(outL: Float32Array, outR: Float32Array, offset: number, n: number): void {
    const transport = this.#transport;
    const recorder = this.#recorder;
    const countIn = recorder.state === 'count-in';
    const counting = countIn && !this.#timerRunning;
    if (this.#transportStateValue === 'playing' && (this.#metronomeEnabled || counting)) {
      if (this.#nextClickBeat !== this.#nextClickBeat) {
        this.#nextClickBeat = Math.ceil(this.#clock.beat);
        this.#nextClickFrame = transport.frameAtBeat(this.#nextClickBeat);
      }
      const delay = this.#nextClickFrame - transport.frame;
      if (delay < n) {
        this.#metronome.trigger(
          wrap(this.#nextClickBeat, BEATS_PER_BAR) === 0,
          delay + this.outputLatency,
        );
        this.#nextClickBeat++;
        this.#nextClickFrame = transport.frameAtBeat(this.#nextClickBeat);
      }
    } else {
      this.#nextClickBeat = Number.NaN;
    }
    if (countIn && this.#timerRunning && this.#timerClick < COUNT_IN_BEATS) {
      const elapsed = this.#timerTotal - recorder.timerFrames;
      const at = Math.round(this.#timerClick * recorder.timerBeatFrames);
      if (at - elapsed < n) {
        const delay = at > elapsed ? at - elapsed : 0;
        this.#metronome.trigger(this.#timerClick === 0, delay + this.outputLatency);
        this.#timerClick++;
      }
    }
    // Los clics salen con la latencia del limitador, como la música, para seguir en su pulso.
    this.#addClicks(outL, outR, offset, n);
  }

  /** Suma a la salida los clics que suenen, sin pasar del techo del limitador. */
  #addClicks(outL: Float32Array, outR: Float32Array, offset: number, n: number): void {
    if (!this.#metronome.active) return;
    const clicks = this.#clicks;
    clicks.fill(0, 0, n);
    this.#metronome.renderInto(clicks, n);
    const limiter = this.#limiter;
    for (let i = 0; i < n; i++) {
      const c = clicks[i]!;
      if (c === 0) continue;
      outL[offset + i] = limiter.clip(outL[offset + i]! + c);
      outR[offset + i] = limiter.clip(outR[offset + i]! + c);
    }
  }

  /**
   * Calibración: los clics suenan en sus muestras exactas, a nivel fijo (después del volumen: con
   * la rueda a cero también se oyen), y la entrada se graba sin tocar. Al terminar, la grabación
   * queda en `calibrationResult`.
   */
  #renderCalibration(
    input: Float32Array | null,
    outL: Float32Array,
    outR: Float32Array,
    offset: number,
    n: number,
  ): void {
    const run = this.#calibration!;
    const at = run.nextClickFrame;
    if (at >= 0 && at < run.frame + n) {
      this.#metronome.trigger(false, at > run.frame ? at - run.frame : 0);
      run.nextClick++;
    }
    this.#addClicks(outL, outR, offset, n);
    run.record(input, offset, n);
    if (!run.done) return;
    this.calibrationResult = run.event;
    this.#calibration = null;
    this.#memoryDirty = true;
    this.#notify('calibrated', -1, run.frame);
  }

  /** Ganancia de entrada suavizada y grabación. */
  #renderInput(input: Float32Array | null, offset: number, n: number): void {
    const target = this.#inputGainTarget;
    if (this.#recorder.state !== 'recording') {
      this.#inputGain = target;
      return;
    }
    const gains = this.#inputGains;
    const a = this.#smoothing;
    let g = this.#inputGain;
    for (let i = 0; i < n; i++) {
      g += (target - g) * a;
      if (Math.abs(target - g) < 1e-6) g = target;
      gains[i] = g;
    }
    this.#inputGain = g;
    this.#recorder.processInput(input, offset, n, gains);
  }

  /** Volumen general (rueda), suavizado, después del limitador. */
  #renderVolume(outL: Float32Array, outR: Float32Array, offset: number, n: number): void {
    const target = this.#volumeTarget;
    let v = this.#volume;
    const end = offset + n;
    if (v === target) {
      if (v === 1) return;
      for (let i = offset; i < end; i++) {
        outL[i] = outL[i]! * v;
        outR[i] = outR[i]! * v;
      }
      return;
    }
    const a = this.#smoothing;
    for (let i = offset; i < end; i++) {
      v += (target - v) * a;
      if (Math.abs(target - v) < 1e-6) v = target;
      outL[i] = outL[i]! * v;
      outR[i] = outR[i]! * v;
    }
    this.#volume = v;
  }
}

/** Lo que deja una toma en su capa. */
function recordingOf(
  data: Float32Array,
  frames: number,
  lengthBeats: number,
  offsetBeats: number,
): MutableLayerContent {
  return { data, frames, lengthBeats, offsetBeats, source: RECORDING_SOURCE };
}

function emptyNotice(): Notice {
  return { code: 'stopped', layer: -1, value: 0, command: 'none', reason: 'none' };
}

function emptyLayerStatus(): LayerStatus {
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
  };
}

function emptySongStatus(): SongStatus {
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
    level: 1,
    filter: 0,
    repeat: false,
    rms: 0,
    pending: false,
    ended: false,
    discHeld: false,
    startBeat: 0,
    barSeconds: 0,
  };
}

function createStatus(): CoreStatus {
  const layers: LayerStatus[] = [];
  for (let i = 0; i < LAYER_COUNT; i++) layers.push(emptyLayerStatus());
  const notices: Notice[] = [];
  for (let i = 0; i < NOTICE_CAPACITY; i++) notices.push(emptyNotice());
  return {
    v: PROTOCOL_VERSION,
    type: 'status',
    frame: 0,
    beat: 0,
    contextFrame: 0,
    bpm: DEFAULT_BPM,
    transport: 'stopped',
    recording: 'idle',
    recordLayer: -1,
    recordProgress: 0,
    recordSeconds: 0,
    countInBeats: 0,
    layers,
    song: emptySongStatus(),
    memoryBytes: 0,
    historyBytes: 0,
    limiterGain: 1,
    notices,
    noticeCount: 0,
    noticesDropped: 0,
  };
}

/** El menor de los dos, si a `frames` le queda algo: lo que ya ha pasado no parte ningún tramo. */
function sooner(n: number, frames: number): number {
  return frames > 0 && frames < n ? frames : n;
}
