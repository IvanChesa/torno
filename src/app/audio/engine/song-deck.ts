/**
 * La platina: prepara la canción que se pone y se la da al núcleo por páginas (PLAN fase 12).
 *
 * - **Una incluida** la renderiza una copia del worker de síntesis solo para ella, y empieza a sonar
 *   en cuanto lleva ventaja de sobra para no quedarse sin música (`leadProgress`). Lo demás sigue
 *   llegando mientras suena.
 * - **Un archivo del equipo** llega entero (`song-file.ts`).
 *
 * Solo se prepara una a la vez: pedir otra, o quitarla, cancela la anterior. Durante una toma el
 * núcleo no cambia de canción, así que la que esté lista espera a que acabe.
 *
 * Una sesión guardada con un archivo del equipo no lo lleva dentro: hasta que se vuelve a elegir, aquí
 * queda apuntado cuál falta (`missing`).
 */
import { SONG_TRACK } from '../core/constants';
import {
  PROTOCOL_VERSION,
  isCurrentMessage,
  type CoreCommandBody,
  type CoreStatus,
  type Notice,
  type SongData,
  type SongSource,
  type SynthWorkerRequest,
  type SynthWorkerResponse,
} from '../core/protocol';
import type { SavedSong } from '../files/torno-format';
import { createSynthWorker } from './synth-worker';

/** Una canción que se está preparando. */
export interface SongLoading {
  readonly source: SongSource;
  /** El id de la canción incluida o el nombre del archivo (como mucho, `MAX_NAME` letras). */
  readonly id: string;
  /** Lo que lleva de lo que necesita para empezar a sonar, de 0 a 1; `null` si no se puede saber. */
  readonly progress: number | null;
}

/** Cómo se pone una canción. */
export interface SongOptions {
  readonly level: number;
  readonly filter: number;
  readonly repeat: boolean;
  /** ¿Suena en cuanto está? */
  readonly play: boolean;
  /** El sitio que tenía en la sesión que se abre; sin él, la coloca el núcleo. */
  readonly place?: SongPlace;
}

/** El sitio de una canción en una sesión guardada. */
export interface SongPlace {
  /** Pulso en el que empieza; `null` si aún esperaba su compás: la coloca el núcleo. */
  readonly startBeat: number | null;
  /** Tempo del transporte, que puede no ser el de la canción. */
  readonly tempo: number;
  /** El tempo que se le puso a un archivo propio (0: ninguno). Las incluidas traen el suyo. */
  readonly bpm: number;
  /** Dónde cae su compás, en segundos de la canción. */
  readonly barSeconds: number;
  /** Lo que duraba: si el archivo que se elige no dura lo mismo, es otra canción y este no es su sitio. */
  readonly seconds: number;
}

/** Lo que mide una canción a la frecuencia del contexto: como en `SongData`. */
export type SongHead = Pick<SongData, 'frames' | 'bpm' | 'barFrame' | 'gain'>;

/** Una canción entera, ya en páginas. */
export interface ReadySong extends SongHead {
  readonly pages: readonly Int16Array<ArrayBuffer>[];
}

export type SongErrorCode =
  /** Una canción incluida no se ha podido preparar. */
  | 'song-failed'
  /** El archivo no es de un formato que este navegador sepa leer. */
  | 'song-format'
  /** El formato es de los que lee, pero el archivo no está bien. */
  | 'song-damaged'
  | 'song-too-long'
  /** Con lo que hay en las capas, no cabe. */
  | 'song-memory'
  /** Solo se puede abrir entero, y así no cabe. */
  | 'song-too-big'
  /** El archivo no es el de la canción que faltaba: ha entrado como una nueva. */
  | 'song-other'
  /** El navegador no deja leer el archivo. */
  | 'file-read';

/** Una canción que no se ha podido preparar, y por qué. */
export class SongError extends Error {
  constructor(readonly code: SongErrorCode) {
    super(code);
  }
}

/** Lo que la platina necesita del motor. */
export interface SongDeckHost {
  /** Envía un comando al núcleo. */
  send(command: CoreCommandBody, transfer?: Transferable[]): void;
  /** ¿Puede cambiar de canción el núcleo ahora mismo? Durante una toma, no. */
  canSetSong(): boolean;
  /** A cuántas veces su velocidad sonaría una canción de `bpm`. */
  songSpeed(bpm: number): number;
  onLoading(loading: SongLoading | null): void;
  /** Falta el archivo de la canción de la sesión (`null`: ya no falta). */
  onMissing(song: SavedSong | null): void;
  onError(code: SongErrorCode): void;
}

/** Con menos música que esta por delante, no empieza a sonar. */
const MIN_LEAD_SECONDS = 2;
/** Parte del ritmo que lleva el render con la que se cuenta: hay trozos con mucha más música que otros. */
const RENDER_PACE = 0.7;
/** Sin noticias del worker en este tiempo, se da por perdido. */
const WORKER_TIMEOUT_MS = 20_000;
/** Lo que puede medir el nombre de una canción en el núcleo. */
const MAX_NAME = 64;
/** La misma canción puede salir algo más corta o más larga según el navegador que la abre. */
const SAME_SONG_SECONDS = 0.5;

/** El nombre con el que se conoce un archivo: las tildes, siempre en una sola letra (en un Mac, no). */
export function songName(file: File): string {
  return file.name.normalize().slice(0, MAX_NAME);
}

/**
 * Cuánto de lo necesario para empezar a sonar está ya hecho (1: puede empezar), de una canción de
 * `seconds` que lleva `done` segundos renderizados en `elapsed` y que sonaría a `speed` veces su
 * velocidad. Si el render va más deprisa que la música, basta con un margen; si va más despacio, la
 * ventaja tiene que durar hasta que el render acabe: d ≥ s · (1 − ritmo / velocidad).
 */
export function leadProgress(
  seconds: number,
  done: number,
  elapsed: number,
  speed: number,
): number {
  if (done >= seconds) return 1;
  if (done <= 0) return 0;
  const pace = elapsed > 0 ? (RENDER_PACE * done) / elapsed : Infinity;
  const lead = Math.max(MIN_LEAD_SECONDS, seconds * (1 - pace / speed));
  return Math.min(1, done / Math.min(seconds, lead));
}

/** Una canción que se prepara o que está llegando al núcleo. */
interface Job {
  readonly serial: number;
  readonly source: SongSource;
  readonly id: string;
  readonly sampleRate: number;
  /** El archivo del que sale, si es del equipo. */
  readonly file: File | null;
  /** Empieza a prepararla. Se repite si el núcleo no ha podido quedársela. */
  readonly start: () => void;
  place: SongPlace | undefined;
  level: number;
  filter: number;
  repeat: boolean;
  play: boolean;
  head: SongHead | null;
  /** Páginas que aún no tiene el núcleo. */
  pages: Int16Array<ArrayBuffer>[];
  /** Muestras preparadas y lo que se ha tardado, en segundos. */
  done: number;
  elapsed: number;
  progress: number | null;
  /** Ya se le ha dado al núcleo: lo que llegue después va detrás. */
  sent: boolean;
  worker: Worker | null;
  timeout: ReturnType<typeof setTimeout> | undefined;
}

let nextSerial = 1;

export class SongDeck {
  readonly #host: SongDeckHost;
  readonly #createWorker: () => Worker;
  /** La que se está preparando. La que suena sigue hasta que esta entra. */
  #next: Job | null = null;
  /** La que ya tiene el núcleo, mientras le quede música por llegar. */
  #current: Job | null = null;
  /** El archivo de la canción que tiene el núcleo, y cuál es. */
  #file: { readonly serial: number; readonly file: File } | null = null;
  #missing: SavedSong | null = null;

  constructor(host: SongDeckHost, createWorker = () => createSynthWorker('torno-cancion')) {
    this.#host = host;
    this.#createWorker = createWorker;
  }

  /** La canción que se está preparando, o `null`. */
  get loading(): SongLoading | null {
    const job = this.#next;
    return job && { source: job.source, id: job.id, progress: job.progress };
  }

  /** ¿Le sigue llegando música a la que tiene el núcleo? */
  get delivering(): boolean {
    return this.#current !== null;
  }

  /** El archivo de la canción `serial`, si es la que tiene el núcleo: el autoguardado lo conserva. */
  fileOf(serial: number): File | null {
    return this.#file?.serial === serial ? this.#file.file : null;
  }

  /** La canción de la sesión, si aún no está su archivo. */
  get missing(): SavedSong | null {
    return this.#missing;
  }

  setMissing(song: SavedSong | null): void {
    if (song === this.#missing) return;
    this.#missing = song;
    this.#host.onMissing(song);
  }

  /** Prepara una canción incluida, a la frecuencia del contexto. */
  loadLibrary(id: string, sampleRate: number, options: SongOptions): void {
    const job = this.#begin(id, null, sampleRate, options, () => this.#render(job));
    job.start();
  }

  /**
   * Prepara un archivo del equipo. `read` lo lee entero (o falla con un `SongError`); si entretanto
   * se cancela, `alive` le dice que lo deje.
   */
  loadFile(
    file: File,
    sampleRate: number,
    read: (alive: () => boolean) => Promise<ReadySong>,
    options: SongOptions,
  ): void {
    const job = this.#begin(songName(file), file, sampleRate, options, () => {
      read(() => this.#next === job).then(
        ({ pages, ...head }) => {
          if (this.#next !== job) return;
          job.head = head;
          job.pages = [...pages];
          job.done = head.frames;
          this.#advance(job);
        },
        (error: unknown) => this.#fail(job, codeOf(error)),
      );
    });
    job.start();
  }

  /** Quita ya la que hay puesta, para que quepa la que se está preparando. */
  eject(): void {
    this.#finish();
    this.#file = null;
    this.#host.send({ type: 'set-song', song: null });
  }

  /** Deja la canción que se estuviera preparando. La que ya tiene el núcleo no se toca. */
  cancel(): void {
    if (!this.#next) return;
    this.#close(this.#next);
    this.#next = null;
    this.#host.onLoading(null);
  }

  /** Lo que se toca mientras se prepara una canción vale también para ella. */
  onCommand(command: CoreCommandBody): void {
    switch (command.type) {
      // El núcleo se queda sin canción: ni la que viene ni lo que falte de la que hay.
      case 'set-song':
      case 'load-session':
      case 'reset':
        this.cancel();
        this.#finish();
        this.#file = null;
        this.setMissing(null);
        return;
    }
    const job = this.#next;
    if (!job) return;
    switch (command.type) {
      case 'play':
        job.play = true;
        return;
      case 'pause':
      case 'stop':
      case 'standby':
        job.play = false;
        return;
      case 'set-level':
        if (command.layer === SONG_TRACK) job.level = command.level;
        return;
      case 'set-filter':
        if (command.layer === SONG_TRACK) job.filter = command.amount;
        return;
      case 'set-song-repeat':
        job.repeat = command.repeat;
        return;
      case 'set-tempo':
        if (job.place) job.place = { ...job.place, tempo: command.bpm };
        return;
    }
  }

  /** Con cada estado del núcleo: si ya la tiene, si no la ha querido o si puede entrar. */
  onStatus(status: CoreStatus): void {
    const job = this.#next;
    if (!job) return;
    if (job.sent) {
      for (let i = 0; i < status.noticeCount; i++) {
        if (this.#refused(job, status.notices[i]!)) return;
      }
      if (status.song.serial === job.serial) this.#arrived(job);
    } else if (job.head) {
      this.#advance(job);
    }
  }

  #begin(
    id: string,
    file: File | null,
    sampleRate: number,
    { level, filter, repeat, play, place }: SongOptions,
    start: () => void,
  ): Job {
    if (this.#next) this.#close(this.#next);
    const source: SongSource = file ? 'file' : 'library';
    const progress = file ? null : 0;
    this.#next = {
      serial: nextSerial++,
      source,
      id,
      sampleRate,
      place,
      file,
      start,
      level,
      filter,
      repeat,
      play,
      head: null,
      pages: [],
      done: 0,
      elapsed: 0,
      progress,
      sent: false,
      worker: null,
      timeout: undefined,
    };
    this.#host.onLoading({ source, id, progress });
    return this.#next;
  }

  // --- Una canción incluida ----------------------------------------------------------------------

  #render(job: Job): void {
    const worker = this.#createWorker();
    job.worker = worker;
    worker.onmessage = (event: MessageEvent<unknown>) => {
      if (job.worker !== worker || !isCurrentMessage(event.data)) return;
      this.#watch(job);
      const message = event.data as SynthWorkerResponse;
      switch (message.type) {
        case 'song': {
          const { frames, bpm, barFrame } = message;
          job.head = { frames, bpm, barFrame, gain: 1 };
          return;
        }
        case 'song-page':
          job.pages.push(message.page);
          job.done += message.page.length / 2;
          job.elapsed = message.renderMs / 1000;
          this.#advance(job);
          if (job.done === job.head?.frames) this.#close(job);
          return;
        case 'error':
          this.#fail(job, 'song-failed');
          return;
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      this.#fail(job, 'song-failed');
    };
    this.#watch(job);
    const request: SynthWorkerRequest = {
      v: PROTOCOL_VERSION,
      type: 'render-song',
      id: job.serial,
      song: job.id,
      sampleRate: job.sampleRate,
    };
    worker.postMessage(request);
  }

  #watch(job: Job): void {
    clearTimeout(job.timeout);
    job.timeout = setTimeout(() => this.#fail(job, 'song-failed'), WORKER_TIMEOUT_MS);
  }

  /** Suelta el worker: lo que tuviera a medias, y su memoria, se van con él. */
  #close(job: Job): void {
    clearTimeout(job.timeout);
    job.worker?.terminate();
    job.worker = null;
    if (this.#current === job) this.#current = null;
  }

  /** Deja de traer lo que le falte a la canción que tiene el núcleo. */
  #finish(): void {
    if (this.#current) this.#close(this.#current);
  }

  /** Avisa de que no ha salido, salvo que ya nadie la espere. */
  #fail(job: Job, code: SongErrorCode): void {
    if (job !== this.#next && job !== this.#current) return;
    this.#close(job);
    if (job === this.#next) this.cancel();
    this.#host.onError(code);
  }

  // --- Hacia el núcleo ---------------------------------------------------------------------------

  /** Le da al núcleo lo que haya, si ya es el momento. */
  #advance(job: Job): void {
    const { head, pages } = job;
    if (!head) return;
    if (job.sent) {
      job.pages = [];
      if (pages.length === 0) return;
      this.#host.send({ type: 'append-song', serial: job.serial, pages }, buffersOf(pages));
      return;
    }
    const { place } = job;
    const speed = place && head.bpm > 0 ? place.tempo / head.bpm : undefined;
    const progress = leadProgress(
      head.frames / job.sampleRate,
      job.done / job.sampleRate,
      job.elapsed,
      speed ?? this.#host.songSpeed(head.bpm),
    );
    if (progress !== job.progress) {
      job.progress = progress;
      this.#host.onLoading({ source: job.source, id: job.id, progress });
    }
    if (progress === 1 && this.#host.canSetSong()) this.#put(job, head);
  }

  #put(job: Job, head: SongHead): void {
    const { serial, source, id, level, filter, repeat, pages } = job;
    const place = this.#placeOf(job, head);
    job.sent = true;
    job.pages = [];
    const startBeat = place?.startBeat ?? null;
    const song: SongData = {
      ...head,
      ...(place && {
        bpm: source === 'file' ? place.bpm : head.bpm,
        barFrame: Math.min(head.frames, Math.round(place.barSeconds * job.sampleRate)),
      }),
      id,
      source,
      serial,
      level,
      filter,
      repeat,
      startBeat,
      pages,
    };
    this.#host.send({ type: 'set-song', song }, buffersOf(pages));
    if (place) this.#host.send({ type: 'set-tempo', bpm: place.tempo });
    if (job.play) this.#host.send({ type: 'play' });
  }

  /** El sitio que tenía en la sesión, si es la misma canción. */
  #placeOf({ place, file, sampleRate }: Job, { frames }: SongHead): SongPlace | null {
    if (!place) return null;
    if (Math.abs(frames / sampleRate - place.seconds) <= SAME_SONG_SECONDS) return place;
    if (file) this.#host.onError('song-other');
    return null;
  }

  /** Ya la tiene el núcleo: a la de antes no le hace falta nada más. */
  #arrived(job: Job): void {
    this.#finish();
    this.#next = null;
    this.#file = job.file && { serial: job.serial, file: job.file };
    this.setMissing(null);
    if (job.done !== job.head?.frames) this.#current = job;
    this.#host.onLoading(null);
  }

  /**
   * ¿No se ha quedado el núcleo con la canción? Si ha empezado una toma justo antes, se prepara otra
   * vez (las páginas ya no están aquí) y espera a que acabe. Con lo demás, no hay nada que hacer.
   */
  #refused(job: Job, { command, code, reason }: Notice): boolean {
    if (command !== 'set-song') return false;
    if (code === 'locked' || reason === 'busy') {
      this.#close(job);
      Object.assign(job, { head: null, pages: [], done: 0, elapsed: 0, sent: false });
      job.start();
      return true;
    }
    if (code !== 'rejected') return false;
    this.#fail(job, reason === 'no-memory' ? 'song-memory' : 'song-failed');
    return true;
  }
}

/** Por qué no se ha podido abrir un archivo. Reservar memoria que no hay es un `RangeError`. */
function codeOf(error: unknown): SongErrorCode {
  if (error instanceof SongError) return error.code;
  return error instanceof RangeError ? 'song-memory' : 'file-read';
}

const buffersOf = (pages: readonly Int16Array<ArrayBuffer>[]) => pages.map((page) => page.buffer);
