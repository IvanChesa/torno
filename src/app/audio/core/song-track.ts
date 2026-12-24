/**
 * Pista de la canción (PLAN fase 12): la que está puesta, la que espera a su compás, sus voces, el
 * disco, el filtro y el volumen. Va aparte de las cuatro capas y suena una vez entera, no en bucle.
 *
 * No lleva reloj propio: guarda en qué pulso de la línea de tiempo empieza (`startBeat`) y de ahí sale
 * siempre su posición. Por eso no se separa de los bucles. Quién mueve la línea de tiempo es
 * `LoopCore`.
 */
import { ArmFilter } from './arm-filter';
import {
  CHANGE_FADE_SECONDS,
  DEFAULT_BPM,
  DEFAULT_SONG_LEVEL,
  DISC_BEATS_PER_TURN,
  DISC_DC_BLOCK_HZ,
  DISC_FOLLOW_SECONDS,
  DISC_RELEASE_FADE_SECONDS,
  SMOOTHING_SECONDS,
} from './constants';
import { fadeTable, framesOf, INSTANT_FADE, onePoleCoefficient } from './dsp';
import type { SongStatus } from './protocol';
import type { SongContent } from './song';
import { SongVoice } from './song-voice';
import type { Clock } from './transport';

/** Voces: la que suena más las que se están apagando, como en las capas (`VOICES_PER_LAYER`). */
export const SONG_VOICES = 8;
/** Por debajo de esta distancia, el volumen suavizado llega a su objetivo exacto. */
const SNAP = 1e-6;
/** Una velocidad a esta distancia de 1 es 1. */
const UNIT_SPEED = 1e-9;
/**
 * A su velocidad, la lectura se acerca a las muestras enteras como mucho este tramo en cada ancla
 * (128 muestras): la canción sale sin interpolar y el ajuste, de medio paso como mucho, no se oye.
 */
const ALIGN_STEP = 1 / 256;

/** Una canción que se pone, con sus ajustes: los que cambien mientras espera también son para ella. */
export interface SongEntry {
  readonly content: SongContent;
  level: number;
  filter: number;
  repeat: boolean;
  /** Pulso en el que empieza, si viene de una sesión guardada. */
  readonly startBeat: number | null;
}

export class SongTrack {
  content: SongContent | null = null;
  /** Pulso de la línea de tiempo en el que suena la muestra 0 de la canción. */
  startBeat = 0;
  repeat = false;
  /** Ha llegado al final sin repetirse. */
  ended = false;

  // En cola: entra en el pulso `pendingBeat` o, si es `NaN`, en cuanto se apague la salida.
  pending: SongEntry | null = null;
  pendingBeat = Number.NaN;
  pendingFrame = 0;

  discHeld = false;
  #discHoldPosition = 0;
  /** Muestras por vuelta, las de cuando se agarró: el tempo no mueve lo que la mano no mueve. */
  #discTurnFrames = 0;

  level = DEFAULT_SONG_LEVEL;
  #gain = DEFAULT_SONG_LEVEL;
  readonly #smoothing: number;
  readonly #filterL: ArmFilter;
  readonly #filterR: ArmFilter;

  readonly #voices: SongVoice[] = [];
  #current = -1;

  /** Muestras por minuto (60 · frecuencia): con una sola división, la posición es exacta. */
  readonly #framesPerMinute: number;
  readonly #sampleRate: number;
  /** El tempo de la canción o, si no tiene, el del transporte (va siempre a su velocidad). */
  #tempo = DEFAULT_BPM;

  #meterSum = 0;
  #meterFrames = 0;

  readonly #left: Float32Array;
  readonly #right: Float32Array;
  readonly #gains: Float32Array;
  readonly changeFade: Float32Array;
  readonly releaseFade: Float32Array;

  constructor(sampleRate: number, maxFrames: number) {
    this.#sampleRate = sampleRate;
    this.#framesPerMinute = 60 * sampleRate;
    this.changeFade = fadeTable(framesOf(CHANGE_FADE_SECONDS, sampleRate));
    this.releaseFade = fadeTable(framesOf(DISC_RELEASE_FADE_SECONDS, sampleRate));
    const follow = onePoleCoefficient(DISC_FOLLOW_SECONDS, sampleRate);
    const dcBlock = Math.exp((-2 * Math.PI * DISC_DC_BLOCK_HZ) / sampleRate);
    for (let i = 0; i < SONG_VOICES; i++) {
      this.#voices.push(new SongVoice(this.changeFade, follow, dcBlock, sampleRate, maxFrames));
    }
    this.#smoothing = onePoleCoefficient(SMOOTHING_SECONDS, sampleRate);
    this.#filterL = new ArmFilter(sampleRate, maxFrames, this.changeFade);
    this.#filterR = new ArmFilter(sampleRate, maxFrames, this.changeFade);
    this.#left = new Float32Array(maxFrames);
    this.#right = new Float32Array(maxFrames);
    this.#gains = new Float32Array(maxFrames);
  }

  // --- Dónde está -------------------------------------------------------------------------------

  /** Muestras de la canción por pulso del transporte. */
  get framesPerBeat(): number {
    return this.#framesPerMinute / this.#tempo;
  }

  /** Toma el tempo que manda: el suyo o, si no se sabe, el del transporte. */
  followTempo(transportBpm: number): void {
    const own = this.content?.bpm ?? 0;
    this.#tempo = own > 0 ? own : transportBpm;
  }

  /** Muestra de la canción que toca en un pulso (puede salirse de ella). */
  positionAt(beat: number): number {
    return ((beat - this.startBeat) * this.#framesPerMinute) / this.#tempo;
  }

  /** Coloca la canción para que en `beat` suene su muestra `position`. */
  anchor(beat: number, position: number): void {
    this.startBeat = beat - (position * this.#tempo) / this.#framesPerMinute;
  }

  /** La canción que espera o la que suena, si es la número `serial`. */
  find(serial: number): SongContent | null {
    if (this.pending && this.pending.content.serial === serial) return this.pending.content;
    return this.content && this.content.serial === serial ? this.content : null;
  }

  /** Muestra en la que está la cabeza del disco. */
  get discPosition(): number {
    const voice = this.#current >= 0 ? this.#voices[this.#current]! : undefined;
    return voice?.disc ? voice.position : this.#discHoldPosition;
  }

  // --- Lo que suena -----------------------------------------------------------------------------

  /** Cambia de canción sin que suene aún: hay que decir dónde empieza y llamar a `enter`. */
  put(entry: SongEntry, transportBpm: number): void {
    this.content = entry.content;
    this.level = entry.level;
    this.repeat = entry.repeat;
    this.setFilter(entry.filter);
    this.pending = null;
    this.ended = false;
    this.followTempo(transportBpm);
  }

  /**
   * Empieza a sonar donde toca en el pulso del reloj, con el fundido `fade`; lo que sonaba se apaga.
   * Al principio de la canción no hace falta fundido: sus extremos ya parten de cero.
   */
  enter(clock: Clock, fade: Float32Array = INSTANT_FADE): void {
    this.#fadeOut(fade.length > 0 ? fade : this.changeFade);
    const content = this.content;
    if (!content) return;
    const voice = this.#acquire();
    const speed = this.#speed(clock.beatsPerFrame);
    const exact = this.positionAt(clock.beat);
    voice.offset = speed === 1 ? Math.round(exact) - exact : 0;
    voice.speed = speed;
    voice.position = speed === 1 ? Math.round(exact) : exact;
    voice.begin(content, false, fade);
  }

  /** Recalcula la posición exacta de la voz que sigue a la línea de tiempo. */
  sync(clock: Clock): void {
    if (this.#current < 0) return;
    const voice = this.#voices[this.#current]!;
    if (!voice.active || voice.disc) return;
    const speed = this.#speed(clock.beatsPerFrame);
    const exact = ((clock.beat - this.startBeat) * this.#framesPerMinute) / this.#tempo;
    let position = exact + voice.offset;
    if (speed === 1) {
      const whole = Math.round(exact);
      const error = whole - position;
      if (error < 1e-6 && error > -1e-6) {
        position = whole;
      } else {
        const step = error > ALIGN_STEP ? ALIGN_STEP : error < -ALIGN_STEP ? -ALIGN_STEP : error;
        voice.offset += step;
        position += step;
      }
    }
    voice.speed = speed;
    voice.target = position;
    voice.follow();
  }

  #speed(beatsPerFrame: number): number {
    const speed = (beatsPerFrame * this.#framesPerMinute) / this.#tempo;
    return Math.abs(speed - 1) < UNIT_SPEED ? 1 : speed;
  }

  #fadeOut(fade: Float32Array): void {
    for (let i = 0; i < SONG_VOICES; i++) {
      const voice = this.#voices[i]!;
      if (voice.active && voice.gain.target !== 0) voice.fadeOut(fade);
    }
    this.#current = -1;
  }

  /** Quita la canción: lo que suena se apaga y el filtro vuelve a su sitio. */
  remove(): void {
    this.#fadeOut(this.changeFade);
    this.content = null;
    this.pending = null;
    this.discHeld = false;
    this.ended = false;
    this.setFilter(0);
  }

  /** Corta todo en seco y vuelve a los ajustes de partida (al cargar una sesión, sin salida). */
  silence(): void {
    for (let i = 0; i < SONG_VOICES; i++) this.#voices[i]!.release();
    this.#current = -1;
    this.remove();
    this.level = DEFAULT_SONG_LEVEL;
    this.repeat = false;
    this.settle();
  }

  /** ¿Suena alguna voz que sigue al disco (agarrado o apagándose al soltarlo)? */
  hasDiscVoice(): boolean {
    for (let i = 0; i < SONG_VOICES; i++) {
      const voice = this.#voices[i]!;
      if (voice.active && voice.disc) return true;
    }
    return false;
  }

  // --- Disco ------------------------------------------------------------------------------------

  /** Mantener el disco: la canción se queda quieta donde está. */
  holdDisc(clock: Clock): void {
    const content = this.content;
    if (this.discHeld || !content) return;
    this.discHeld = true;
    const position = Math.max(0, Math.min(content.frames, this.positionAt(clock.beat)));
    this.#discHoldPosition = position;
    this.#discTurnFrames = DISC_BEATS_PER_TURN * this.framesPerBeat;
    this.#fadeOut(this.changeFade);
    const voice = this.#acquire();
    voice.position = position;
    voice.speed = 1;
    voice.begin(content, true, this.changeFade);
  }

  /** Arrastrar: `turns` vueltas desde que se mantuvo. Una vuelta es un compás de la canción. */
  moveDisc(turns: number): void {
    if (!this.discHeld || this.#current < 0) return;
    this.#voices[this.#current]!.discTarget = this.#discHoldPosition + turns * this.#discTurnFrames;
  }

  // --- Mezcla -------------------------------------------------------------------------------------

  /** Posición del brazo de la canción (0 = sin filtro). */
  get filter(): number {
    return this.#filterL.target;
  }

  setFilter(amount: number): void {
    this.#filterL.set(amount);
    this.#filterR.set(amount);
    if (this.pending) this.pending.filter = amount;
  }

  setLevel(level: number): void {
    this.level = level;
    if (this.pending) this.pending.level = level;
  }

  setRepeat(repeat: boolean): void {
    this.repeat = repeat;
    if (this.pending) this.pending.repeat = repeat;
  }

  /** Salta al volumen y al filtro que hay puestos, sin suavizar (con la salida parada). */
  settle(): void {
    this.#gain = this.level;
    this.#filterL.settle();
    this.#filterR.settle();
  }

  // --- Render -------------------------------------------------------------------------------------

  /** Suma la canción a `busL`/`busR`: los argumentos son los de `LayerChannel.renderAdd`. */
  renderAdd(
    busL: Float32Array,
    busR: Float32Array,
    frames: number,
    advancing: boolean,
    transport: Float32Array | null,
  ): void {
    const left = this.#left;
    const right = this.#right;
    let sounding = false;
    for (let i = 0; i < SONG_VOICES; i++) {
      const voice = this.#voices[i]!;
      if (!voice.active) continue;
      if (!advancing && !voice.disc) {
        voice.skip(frames);
      } else {
        if (!sounding) {
          left.fill(0, 0, frames);
          right.fill(0, 0, frames);
          sounding = true;
        }
        if (voice.disc) voice.renderDiscAdd(left, right, frames, this.#gains);
        else voice.renderTimelineAdd(left, right, frames, this.#gains, transport);
      }
      if (!voice.active && this.#current === i) this.#current = -1;
    }
    if (this.#filterL.active) {
      if (!sounding) {
        left.fill(0, 0, frames);
        right.fill(0, 0, frames);
        sounding = true;
      }
      this.#filterL.process(left, frames);
      this.#filterR.process(right, frames);
    }
    const target = this.level;
    let gain = this.#gain;
    if (!sounding) {
      this.#gain = target;
      return;
    }
    const a = this.#smoothing;
    let sum = 0;
    for (let i = 0; i < frames; i++) {
      if (gain !== target) {
        gain += (target - gain) * a;
        if (Math.abs(target - gain) < SNAP) gain = target;
      }
      const l = left[i]! * gain;
      const r = right[i]! * gain;
      busL[i] = busL[i]! + l;
      busR[i] = busR[i]! + r;
      sum += l * l + r * r;
    }
    this.#gain = gain;
    this.#meterSum += sum;
    this.#meterFrames += frames;
  }

  // --- Estado -------------------------------------------------------------------------------------

  /** Aún se apaga una canción que ya no está puesta: su memoria sigue contando. */
  get fading(): boolean {
    for (let i = 0; i < SONG_VOICES; i++) {
      const song = this.#voices[i]!.song;
      if (song && song !== this.content) return true;
    }
    return false;
  }

  /** Memoria de las canciones vivas: la puesta, la que espera y las que se están apagando. */
  get bytes(): number {
    const pending = this.pending ? this.pending.content : null;
    let bytes = this.content ? this.content.bytes : 0;
    if (pending && pending !== this.content) bytes += pending.bytes;
    for (let i = 0; i < SONG_VOICES; i++) {
      const song = this.#voices[i]!.song;
      if (!song || song === this.content || song === pending) continue;
      let seen = false;
      for (let j = 0; j < i; j++) if (this.#voices[j]!.song === song) seen = true;
      if (!seen) bytes += song.bytes;
    }
    return bytes;
  }

  /** Escribe el estado de la pista (sin reservar: lo llama `process()` ≤ 30 veces por segundo). */
  writeStatus(status: SongStatus, clock: Clock): void {
    const content = this.pending ? this.pending.content : this.content;
    const rate = this.#sampleRate;
    status.present = content !== null;
    status.id = content ? content.id : '';
    status.source = content ? content.source : 'library';
    status.serial = content ? content.serial : 0;
    status.duration = content ? content.frames / rate : 0;
    status.loaded = content ? content.loaded / rate : 0;
    status.bpm = content ? content.bpm : 0;
    status.barSeconds = content ? content.barFrame / rate : 0;
    status.pending = this.pending !== null;
    status.position = 0;
    if (content && !this.pending) {
      const position = this.discHeld
        ? this.discPosition
        : this.ended
          ? content.frames
          : this.positionAt(clock.beat);
      status.position = Math.max(0, Math.min(content.frames, position)) / rate;
    }
    status.speed = this.#speed(clock.beatsPerFrame);
    status.startBeat = this.startBeat;
    status.level = this.level;
    status.filter = this.#filterL.target;
    status.repeat = this.repeat;
    status.ended = this.ended;
    status.discHeld = this.discHeld;
    const frames = this.#meterFrames;
    status.rms = frames === 0 ? 0 : Math.sqrt(this.#meterSum / (2 * frames));
    this.#meterSum = 0;
    this.#meterFrames = 0;
  }

  #acquire(): SongVoice {
    let index = -1;
    let quietest = 0;
    let quietestLevel = Infinity;
    for (let i = 0; i < SONG_VOICES && index < 0; i++) {
      const voice = this.#voices[i]!;
      if (!voice.active) {
        index = i;
      } else if (voice.level < quietestLevel) {
        quietestLevel = voice.level;
        quietest = i;
      }
    }
    if (index < 0) {
      this.#voices[quietest]!.release();
      index = quietest;
    }
    this.#current = index;
    return this.#voices[index]!;
  }
}
