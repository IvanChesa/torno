/**
 * Copia de la sesión por tramos (para guardar, autoguardar y exportar). Copiar de golpe cuatro capas
 * de 60 s en el hilo de audio son varios milisegundos sin renderizar (más que un bloque); aquí se
 * reserva todo al pedirla (en el manejador del mensaje, a partir de `LoopCore.snapshot()`) y el
 * worklet copia un tramo en cada `process()`. El núcleo no la necesita: así no pesa en el worker
 * de exportación.
 *
 * Es coherente aunque la sesión cambie mientras tanto: el contenido confirmado de una capa no
 * cambia nunca (copia en escritura), así que se copia el que había al pedirla, con la mezcla de ese
 * momento. Lo mismo vale para la canción, cuyo audio solo se copia al exportarla.
 */
import { RECORDING_SOURCE, type LayerContent } from './content';
import { PROTOCOL_VERSION, type SessionCopyEvent, type SongData } from './protocol';
import type { LayerState, SessionState } from './session';
import { SongContent } from './song';

/** Muestras que se copian por cada muestra que se procesa (con bloques de 128: 32.768). */
export const COPY_SAMPLES_PER_FRAME = 256;
/**
 * Los tramos crecen de 1024 en 1024 muestras hasta el tamaño completo (32 bloques): la primera vez,
 * el bucle aún no está optimizado (en V8, un tramo entero tardaba 1–2 ms en los primeros bloques),
 * y con tramos pequeños da tiempo a que el JIT lo compile.
 */
export const COPY_FIRST_SAMPLES = 1024;

export interface CopySnapshot {
  readonly sampleRate: number;
  readonly bpm: number;
  readonly layers: readonly CopyLayer[];
  readonly song: CopySong | null;
}

/** La canción que está puesta (o la que espera su compás, sin sitio aún), sin copiar. */
export interface CopySong {
  readonly content: SongContent;
  readonly startBeat: number | null;
  readonly level: number;
  readonly filter: number;
  readonly repeat: boolean;
}

export interface CopyLayer {
  readonly content: LayerContent | null;
  readonly level: number;
  readonly muted: boolean;
  readonly pan: number;
  readonly reversed: boolean;
  readonly filter: number;
}

export class SessionCopy {
  /**
   * Calienta el bucle de copia antes de que suene nada (unos pocos ms, una vez, al crear el
   * worklet): así la primera copia de verdad ya corre optimizada y no da un bloque lento.
   */
  static warmUp(): void {
    const frames = 8192;
    const content: LayerContent = {
      data: new Float32Array(frames),
      frames,
      lengthBeats: 1,
      offsetBeats: 0,
      source: RECORDING_SOURCE,
    };
    const layer = { content, level: 1, muted: false, pan: 0, reversed: false, filter: 0 };
    const mix = { startBeat: null, level: 1, filter: 0, repeat: false };
    const song = new SongContent({
      ...mix,
      id: '',
      source: 'library',
      serial: 0,
      frames: frames / 2,
      bpm: 0,
      barFrame: 0,
      gain: 1,
      pages: [],
    });
    song.append([new Int16Array(frames)]);
    const snapshot = {
      sampleRate: 48_000,
      bpm: 90,
      layers: [layer],
      song: { ...mix, content: song },
    };
    for (let round = 0; round < 16; round++) {
      const copy = new SessionCopy(-1, snapshot, [new Int16Array(frames)]);
      while (!copy.done) copy.pump(frames);
    }
  }

  /** El evento que se envía al terminar, con el PCM ya en `transfer`. */
  readonly event: SessionCopyEvent;
  readonly transfer: ArrayBuffer[];
  readonly #sources: (Float32Array | null)[];
  readonly #targets: (Float32Array<ArrayBuffer> | null)[];
  /** Las páginas de la canción y las vacías en las que se copian. */
  readonly #songPages: readonly (Int16Array | null)[];
  readonly #emptyPages: readonly Int16Array[];
  #layer = 0;
  #page = 0;
  #at = 0;
  #ramp = COPY_FIRST_SAMPLES;

  /** `songPages`: páginas vacías a la medida de la canción, para copiar también su audio. */
  constructor(
    id: number,
    { sampleRate, bpm, layers, song }: CopySnapshot,
    songPages: readonly Int16Array[] = [],
  ) {
    this.#sources = layers.map((layer) => layer.content?.data ?? null);
    this.#targets = layers.map((layer) =>
      layer.content ? new Float32Array(layer.content.frames) : null,
    );
    const states: LayerState[] = layers.map((layer, i) => ({
      pcm: this.#targets[i] ?? null,
      lengthBeats: layer.content?.lengthBeats ?? 0,
      offsetBeats: layer.content?.offsetBeats ?? 0,
      source: layer.content?.source ?? null,
      level: layer.level,
      muted: layer.muted,
      pan: layer.pan,
      reversed: layer.reversed,
      filter: layer.filter,
    }));
    const session: SessionState = { sampleRate, bpm, layers: states };
    this.#songPages = song?.content.pages ?? [];
    this.#emptyPages = song && fits(song.content, songPages) ? songPages : [];
    this.event = {
      v: PROTOCOL_VERSION,
      type: 'session',
      id,
      session,
      song: song && describe(song, this.#emptyPages),
    };
    this.transfer = [];
    for (const target of this.#targets) if (target) this.transfer.push(target.buffer);
    for (const page of this.#emptyPages) this.transfer.push(page.buffer as ArrayBuffer);
    this.#skipEmpty();
  }

  get done(): boolean {
    return this.#layer >= this.#targets.length && this.#page >= this.#emptyPages.length;
  }

  /** Copia como mucho `budget` muestras más (menos en los primeros tramos; sin reservar nada). */
  pump(budget: number): void {
    let left = budget < this.#ramp ? budget : this.#ramp;
    this.#ramp += COPY_FIRST_SAMPLES;
    while (left > 0 && this.#layer < this.#targets.length) {
      const target = this.#targets[this.#layer]!;
      const source = this.#sources[this.#layer]!;
      const end = Math.min(target.length, this.#at + left);
      for (let i = this.#at; i < end; i++) target[i] = source[i]!;
      left -= end - this.#at;
      this.#at = end;
      if (end === target.length) {
        this.#layer++;
        this.#at = 0;
        this.#skipEmpty();
      }
    }
    while (left > 0 && this.#page < this.#emptyPages.length) {
      const target = this.#emptyPages[this.#page]!;
      const source = this.#songPages[this.#page]!;
      const end = Math.min(target.length, this.#at + left);
      for (let i = this.#at; i < end; i++) target[i] = source[i]!;
      left -= end - this.#at;
      this.#at = end;
      if (end === target.length) {
        this.#page++;
        this.#at = 0;
      }
    }
  }

  /** Salta las capas sin contenido: una sesión vacía ya está copiada al pedirla. */
  #skipEmpty(): void {
    while (this.#layer < this.#targets.length && !this.#targets[this.#layer]) this.#layer++;
  }
}

/** ¿Son esas páginas las de la canción, que ha llegado entera? */
function fits(content: SongContent, pages: readonly Int16Array[]): boolean {
  if (content.loaded < content.frames || pages.length !== content.pages.length) return false;
  return pages.every(
    (page, i) => page instanceof Int16Array && page.length === content.pages[i]!.length,
  );
}

function describe(song: CopySong, pages: readonly Int16Array[]): SongData {
  const { content, startBeat, level, filter, repeat } = song;
  const { id, source, serial, frames, bpm, barFrame, scale } = content;
  const gain = scale * 32_768;
  return {
    id,
    source,
    serial,
    frames,
    bpm,
    barFrame,
    gain,
    level,
    filter,
    repeat,
    startBeat,
    pages,
  };
}
