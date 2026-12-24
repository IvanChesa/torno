/**
 * Voz de la canción (PLAN fase 12): una cabeza de lectura estéreo. Como las de las capas (`voice.ts`),
 * sigue a la línea de tiempo o al disco, interpola con Hermite y, por encima de su velocidad, pasa
 * antes por el filtro contra el aliasing. Lo que cambia es que la canción no da la vuelta: fuera de
 * ella hay silencio. Y puede sonar mientras aún está llegando: si la cabeza alcanza lo que falta, la
 * voz se apaga con un fundido y vuelve cuando hay música de sobra.
 *
 * Cada cambio de sitio (poner otra, soltar el disco) es una voz nueva que entra mientras la anterior
 * se apaga siguiendo por donde iba.
 */
import { AntialiasFilter, antialiasThreshold } from './antialias';
import { MAX_BPM, MIN_SONG_BPM } from './constants';
import { Ramp } from './dsp';
import { readSong, type SongContent } from './song';
import { ANTIALIAS_HYSTERESIS, ANTIALIAS_PREROLL, DESIGN_GLIDE } from './voice';

/** La lectura más rápida posible: la canción más lenta con el tempo al máximo. */
const MAX_SPEED = MAX_BPM / MIN_SONG_BPM;
/** Muestras de más que piden la interpolación y el retardo del filtro. */
const READ_MARGIN = 64;
/** Muestras ya filtradas que se guardan por detrás de la lectura. */
const FILTERED_MARGIN = 4;
/** Saltos de la posición (en muestras) que el filtro sigue sin volver a empezar. */
const MAX_JUMP = 2;
/** Sin música por delante para esto, la voz se apaga (cabe el fundido)… */
const STARVE_SECONDS = 0.025;
/** …y vuelve cuando hay esto. */
const RESUME_SECONDS = 1;

export class SongVoice {
  song: SongContent | null = null;
  /** Sigue al disco en vez de a la línea de tiempo. */
  disc = false;
  /** Muestra de la canción que suena. Puede salirse por los dos lados. */
  position = 0;
  /** Muestras de la canción por muestra de salida. */
  speed = 1;
  /** Lo que se aparta de su sitio exacto para caer en muestras enteras (ver `SongTrack.sync`). */
  offset = 0;
  /** Muestra en la que la quiere la línea de tiempo (la escribe la pista antes de `follow`). */
  target = 0;
  /** Muestra a la que va la cabeza del disco. */
  discTarget = 0;
  readonly gain: Ramp;

  readonly #sampleRate: number;
  readonly #discFollow: number;
  readonly #dcBlock: number;
  #dcInL = 0;
  #dcInR = 0;
  #dcOutL = 0;
  #dcOutR = 0;

  /** Apaga la voz si se queda sin música y la vuelve a encender cuando llega más. */
  readonly #supply: Ramp;
  readonly #supplyGains: Float32Array;

  // Espacio de trabajo: lo leído de la canción y lo interpolado.
  readonly #rawL: Float32Array;
  readonly #rawR: Float32Array;
  readonly #tapL: Float32Array;
  readonly #tapR: Float32Array;
  readonly #mixL: Float32Array;
  readonly #mixR: Float32Array;
  /** Los argumentos con decimales de `#interpolate` (en V8, pasarlos en la llamada los reserva). */
  #from = 0;
  #step = 1;

  // Contra el aliasing del varispeed.
  readonly #antialiasL: AntialiasFilter;
  readonly #antialiasR: AntialiasFilter;
  readonly #antialiasOn: number;
  readonly #antialiasOff: number;
  readonly #antialiasMix: Ramp;
  readonly #mixGains: Float32Array;
  #antialiasActive = false;
  /** Lo filtrado: la muestra `#filteredBase` de la canción, en la casilla 0. */
  readonly #filteredL: Float32Array;
  readonly #filteredR: Float32Array;
  #filteredBase = 0;
  /** Última muestra de la canción que ha pasado por el filtro. */
  #fed = 0;
  /** Retardo del filtro con el que acabó el tramo anterior (se interpola hasta el nuevo). */
  #delay = 0;

  constructor(
    fade: Float32Array,
    discFollow: number,
    dcBlock: number,
    sampleRate: number,
    maxFrames: number,
  ) {
    this.#sampleRate = sampleRate;
    this.#discFollow = discFollow;
    this.#dcBlock = dcBlock;
    this.gain = new Ramp(0, fade);
    this.#supply = new Ramp(1, fade);
    this.#supplyGains = new Float32Array(maxFrames);
    const reach = ANTIALIAS_PREROLL + MAX_SPEED * maxFrames + READ_MARGIN;
    this.#rawL = new Float32Array(reach);
    this.#rawR = new Float32Array(reach);
    this.#filteredL = new Float32Array(reach);
    this.#filteredR = new Float32Array(reach);
    this.#tapL = new Float32Array(maxFrames);
    this.#tapR = new Float32Array(maxFrames);
    this.#mixL = new Float32Array(maxFrames);
    this.#mixR = new Float32Array(maxFrames);
    this.#antialiasL = new AntialiasFilter(sampleRate);
    this.#antialiasR = new AntialiasFilter(sampleRate);
    this.#antialiasOff = antialiasThreshold(sampleRate);
    this.#antialiasOn = this.#antialiasOff * ANTIALIAS_HYSTERESIS;
    this.#antialiasMix = new Ramp(0, fade);
    this.#mixGains = new Float32Array(maxFrames);
  }

  get active(): boolean {
    return this.song !== null;
  }

  /** La lectura pasa ahora por el filtro contra el aliasing. */
  get antialiased(): boolean {
    return this.#antialiasActive;
  }

  /** Ganancia actual (fundido incluido). */
  get level(): number {
    return this.gain.current;
  }

  /** Empieza a sonar en `position` y a `speed` (se escriben antes), entrando con el fundido `fade`. */
  begin(song: SongContent, disc: boolean, fade: Float32Array): void {
    this.song = song;
    this.disc = disc;
    this.discTarget = this.position;
    this.#dcInL = 0;
    this.#dcInR = 0;
    this.#dcOutL = 0;
    this.#dcOutR = 0;
    this.gain.set(0);
    this.gain.start(1, fade);
    this.#supply.set(1);
    if (this.#starved(song)) this.#supply.set(0);
    this.#antialiasActive = false;
    this.#antialiasMix.set(0);
    if (!disc) this.#updateAntialias(false);
  }

  /** Pasa a la posición de la línea de tiempo (`target`), con su velocidad ya en `speed`. */
  follow(): void {
    const jump = this.target - this.position;
    this.position = this.target;
    if (this.#antialiasActive && (jump > MAX_JUMP || jump < -MAX_JUMP)) this.#restartAntialias();
    this.#updateAntialias(true);
  }

  fadeOut(fade: Float32Array): void {
    this.gain.start(0, fade);
  }

  release(): void {
    this.song = null;
    this.gain.set(0);
  }

  /** Avanza el fundido sin leer (con el transporte parado, la canción calla). */
  skip(frames: number): void {
    this.gain.skip(frames);
    if (!this.gain.ramping && this.gain.target === 0) this.release();
  }

  /** Enciende, ajusta o apaga el filtro según la velocidad, como en `Voice`. */
  #updateAntialias(fade: boolean): void {
    const speed = this.speed;
    const mix = this.#antialiasMix;
    const on = this.#antialiasActive && mix.target === 1;
    const wanted = on ? speed > this.#antialiasOff : speed > this.#antialiasOn;
    if (wanted) {
      if (!this.#antialiasActive) {
        this.#antialiasL.design(speed);
        this.#antialiasR.design(speed);
        this.#delay = this.#antialiasL.delay;
        this.#antialiasActive = true;
        this.#restartAntialias();
      }
      if (mix.target !== 1) {
        if (fade) mix.start(1);
        else mix.set(1);
      }
    } else if (this.#antialiasActive && mix.target !== 0) {
      if (fade) {
        mix.start(0);
      } else {
        mix.set(0);
        this.#antialiasActive = false;
      }
    }
  }

  /** Vacía el filtro y lo pone a filtrar desde un poco antes de la lectura. */
  #restartAntialias(): void {
    this.#antialiasL.reset();
    this.#antialiasR.reset();
    this.#fed = Math.floor(this.position) + 2 - ANTIALIAS_PREROLL;
    this.#filteredBase = this.#fed + 1;
  }

  /** ¿Se acaba lo que ha llegado antes de que quepa un fundido? */
  #starved(song: SongContent): boolean {
    if (song.loaded >= song.frames) return false;
    const ahead = song.loaded - READ_MARGIN - this.position;
    const seconds = this.#supply.target === 1 ? STARVE_SECONDS : RESUME_SECONDS;
    return ahead < this.speed * seconds * this.#sampleRate;
  }

  /**
   * Suma a `outL`/`outR` las `frames` muestras siguientes × el fundido de la voz × `transport` (la
   * ganancia del transporte, o `null` si vale 1). `gains` es espacio de trabajo.
   */
  renderTimelineAdd(
    outL: Float32Array,
    outR: Float32Array,
    frames: number,
    gains: Float32Array,
    transport: Float32Array | null,
  ): void {
    const song = this.song;
    if (!song) return;
    const supply = this.#supply;
    const wanted = this.#starved(song) ? 0 : 1;
    if (supply.target !== wanted) supply.start(wanted);
    const supplied = !supply.ramping && supply.current === 1;
    const ramping = this.gain.ramping || transport !== null || !supplied;
    const constant = this.gain.current;
    if (ramping) {
      this.gain.renderInto(gains, frames);
      if (transport) for (let i = 0; i < frames; i++) gains[i] = gains[i]! * transport[i]!;
      if (!supplied) {
        const extra = this.#supplyGains;
        supply.renderInto(extra, frames);
        for (let i = 0; i < frames; i++) gains[i] = gains[i]! * extra[i]!;
      }
    }
    const tapL = this.#tapL;
    const tapR = this.#tapR;
    if (this.#antialiasActive) this.#readFiltered(song, tapL, tapR, frames);
    else this.#readDirect(song, tapL, tapR, frames);
    for (let i = 0; i < frames; i++) {
      const g = ramping ? gains[i]! : constant;
      outL[i] = outL[i]! + tapL[i]! * g;
      outR[i] = outR[i]! + tapR[i]! * g;
    }
    this.position += this.speed * frames;
    if (!this.gain.ramping && this.gain.target === 0) this.release();
    else if (this.position > song.frames + READ_MARGIN) this.release();
  }

  /** La canción tal cual, interpolada en `left`/`right`. */
  #readDirect(song: SongContent, left: Float32Array, right: Float32Array, frames: number): void {
    const position = this.position;
    const base = Math.floor(position) - 1;
    const last = Math.floor(position + this.speed * (frames - 1)) + 2;
    readSong(song, base, last - base + 1, this.#rawL, this.#rawR);
    this.#from = position - base;
    this.#step = this.speed;
    this.#interpolate(this.#rawL, this.#rawR, left, right, frames);
  }

  /** La canción pasada por el filtro contra el aliasing (y el fundido, al encenderlo y apagarlo). */
  #readFiltered(song: SongContent, left: Float32Array, right: Float32Array, frames: number): void {
    const filterL = this.#antialiasL;
    const filterR = this.#antialiasR;
    const position = this.position;
    const speed = this.speed;
    const designed = filterL.speed;
    if (Math.abs(speed - designed) > 1e-4 * speed) {
      const next =
        speed > designed
          ? Math.min(speed, designed * DESIGN_GLIDE)
          : Math.max(speed, designed / DESIGN_GLIDE);
      filterL.design(next);
      filterR.design(next);
    }
    // Se lee lo filtrado adelantado en su retardo, que pasa poco a poco del que había al nuevo.
    const delay = filterL.delay;
    const delayStep = (delay - this.#delay) / frames;
    const from = position + this.#delay + delayStep;
    const step = speed + delayStep;
    const last = Math.floor(from + step * (frames - 1)) + 2;
    // Lo filtrado que aún hace falta pasa al principio, y detrás va lo nuevo.
    const filteredL = this.#filteredL;
    const filteredR = this.#filteredR;
    const keep = Math.floor(from) - 1 - FILTERED_MARGIN;
    if (keep > this.#filteredBase) {
      const at = keep - this.#filteredBase;
      const end = this.#fed + 1 - this.#filteredBase;
      if (end > at) {
        filteredL.copyWithin(0, at, end);
        filteredR.copyWithin(0, at, end);
      }
      this.#filteredBase = keep;
    }
    const base = this.#filteredBase;
    const first = this.#fed + 1;
    const count = last - this.#fed;
    if (count > 0) {
      const rawL = this.#rawL;
      const rawR = this.#rawR;
      readSong(song, first, count, rawL, rawR);
      for (let i = 0; i < count; i++) {
        const l = filterL.process(rawL[i]!);
        const r = filterR.process(rawR[i]!);
        // Lo que se filtra solo para que el filtro coja carrera no se guarda.
        const at = first - base + i;
        if (at < 0) continue;
        filteredL[at] = l;
        filteredR[at] = r;
      }
      this.#fed = last;
    }
    this.#from = from - base;
    this.#step = step;
    this.#interpolate(filteredL, filteredR, left, right, frames);
    this.#delay = delay;

    const mixRamp = this.#antialiasMix;
    if (!mixRamp.ramping && mixRamp.current === 1) return;
    const directL = this.#mixL;
    const directR = this.#mixR;
    const mix = this.#mixGains;
    this.#readDirect(song, directL, directR, frames);
    mixRamp.renderInto(mix, frames);
    for (let i = 0; i < frames; i++) {
      const m = mix[i]!;
      left[i] = directL[i]! + (left[i]! - directL[i]!) * m;
      right[i] = directR[i]! + (right[i]! - directR[i]!) * m;
    }
    if (!mixRamp.ramping && mixRamp.target === 0) this.#antialiasActive = false;
  }

  /**
   * Interpola `frames` muestras de `fromL`/`fromR` desde la posición `#from`, de `#step` en `#step`.
   * Los pesos son los de `hermite` (`dsp.ts`), comunes a los dos canales: en una muestra entera sale
   * esa muestra, sin tocar.
   */
  #interpolate(
    fromL: Float32Array,
    fromR: Float32Array,
    left: Float32Array,
    right: Float32Array,
    frames: number,
  ): void {
    const from = this.#from;
    const step = this.#step;
    const whole = Math.floor(from);
    if (step === 1 && from === whole) {
      for (let i = 0; i < frames; i++) {
        left[i] = fromL[whole + i]!;
        right[i] = fromR[whole + i]!;
      }
      return;
    }
    for (let i = 0; i < frames; i++) {
      const p = from + step * i;
      const k = p | 0;
      const t = p - k;
      const t2 = t * t;
      const t3 = t2 * t;
      const a = -0.5 * t3 + t2 - 0.5 * t;
      const b = 1.5 * t3 - 2.5 * t2 + 1;
      const c = -1.5 * t3 + 2 * t2 + 0.5 * t;
      const d = 0.5 * t3 - 0.5 * t2;
      left[i] = fromL[k - 1]! * a + fromL[k]! * b + fromL[k + 1]! * c + fromL[k + 2]! * d;
      right[i] = fromR[k - 1]! * a + fromR[k]! * b + fromR[k + 1]! * c + fromR[k + 2]! * d;
    }
  }

  /**
   * Suma las `frames` muestras siguientes de la cabeza del disco, que sigue a `discTarget` con un
   * suavizado de un polo y no se sale de lo que ha llegado de la canción.
   */
  renderDiscAdd(outL: Float32Array, outR: Float32Array, frames: number, gains: Float32Array): void {
    const song = this.song;
    if (!song) return;
    const ramping = this.gain.ramping;
    const constant = this.gain.current;
    if (ramping) this.gain.renderInto(gains, frames);
    const follow = this.#discFollow;
    const dcBlock = this.#dcBlock;
    const target = Math.max(0, Math.min(song.loaded - 1, this.discTarget));
    const rawL = this.#rawL;
    const rawR = this.#rawR;
    let dcInL = this.#dcInL;
    let dcInR = this.#dcInR;
    let dcOutL = this.#dcOutL;
    let dcOutR = this.#dcOutR;
    let head = this.position;
    let read = Number.NaN;
    for (let i = 0; i < frames; i++) {
      head += (target - head) * follow;
      const k = Math.floor(head);
      if (k !== read) {
        readSong(song, k - 1, 4, rawL, rawR);
        read = k;
      }
      const t = head - k;
      const t2 = t * t;
      const t3 = t2 * t;
      const a = -0.5 * t3 + t2 - 0.5 * t;
      const b = 1.5 * t3 - 2.5 * t2 + 1;
      const c = -1.5 * t3 + 2 * t2 + 0.5 * t;
      const d = 0.5 * t3 - 0.5 * t2;
      const l = rawL[0]! * a + rawL[1]! * b + rawL[2]! * c + rawL[3]! * d;
      const r = rawR[0]! * a + rawR[1]! * b + rawR[2]! * c + rawR[3]! * d;
      // Filtro de continua: con la cabeza quieta, la salida se apaga sola en unos 16 ms.
      dcOutL = l - dcInL + dcBlock * dcOutL;
      dcOutR = r - dcInR + dcBlock * dcOutR;
      dcInL = l;
      dcInR = r;
      const g = ramping ? gains[i]! : constant;
      outL[i] = outL[i]! + dcOutL * g;
      outR[i] = outR[i]! + dcOutR * g;
    }
    this.#dcInL = dcInL;
    this.#dcInR = dcInR;
    this.#dcOutL = dcOutL;
    this.#dcOutR = dcOutR;
    this.position = head;
    if (!this.gain.ramping && this.gain.target === 0) this.release();
  }
}
