/**
 * El filtro del brazo de expresión (PLAN §4.4): un paso bajo cuyo corte sigue al brazo suavizado,
 * recalculado cada `FILTER_BLOCK` muestras, con un fundido entre la señal seca y la filtrada al
 * ponerlo y al quitarlo. Con el brazo en el extremo exterior no hace nada (*bypass*). Lo usan cada
 * capa (un canal) y la canción (dos, uno por lado).
 */
import { SMOOTHING_SECONDS } from './constants';
import { Ramp } from './dsp';
import { cutoffForAmount, LowpassSvf } from './svf';

/** El corte del filtro se recalcula cada 32 muestras (con el valor suavizado). */
export const FILTER_BLOCK = 32;
/** Por debajo de este brazo (y con el objetivo en 0), el filtro se retira y pasa a *bypass*. */
const FILTER_RELEASE_AMOUNT = 1e-3;
/** Por debajo de esta distancia, el brazo suavizado llega a su objetivo exacto. */
const SNAP = 1e-6;

export class ArmFilter {
  /** Posición del brazo: 0 = sin filtro, 1 = corte en 150 Hz. */
  target = 0;
  /** El filtro está puesto (o quitándose): hay que llamar a `process`. */
  active = false;
  #amount = 0;
  #settlePending = false;
  #coefficientCountdown = 0;
  readonly #amountStep: number;
  readonly #svf: LowpassSvf;
  readonly #wet: Ramp;
  readonly #dry: Float32Array;
  readonly #wetGains: Float32Array;
  readonly #sampleRate: number;

  constructor(sampleRate: number, maxFrames: number, fade: Float32Array) {
    this.#sampleRate = sampleRate;
    this.#amountStep = 1 - Math.exp(-FILTER_BLOCK / (SMOOTHING_SECONDS * sampleRate));
    this.#svf = new LowpassSvf(sampleRate);
    this.#wet = new Ramp(0, fade);
    this.#dry = new Float32Array(maxFrames);
    this.#wetGains = new Float32Array(maxFrames);
  }

  set(amount: number): void {
    this.target = amount;
    if (amount > 0 && !this.active) {
      this.active = true;
      this.#amount = 0;
      this.#coefficientCountdown = 0;
      this.#settlePending = true;
      this.#wet.set(0);
      this.#wet.start(1);
    } else if (amount > 0 && this.#wet.target === 0) {
      this.#wet.start(1);
    }
  }

  /** Salta al estado final sin fundidos (al cargar una sesión con la salida parada). */
  settle(): void {
    this.#coefficientCountdown = 0;
    if (this.target > 0) {
      this.active = true;
      this.#amount = this.target;
      this.#settlePending = true;
      this.#wet.set(1);
    } else {
      this.active = false;
      this.#amount = 0;
      this.#wet.set(0);
      this.#svf.reset();
    }
  }

  /** Filtra en su sitio las `frames` primeras muestras de `buffer`. */
  process(buffer: Float32Array, frames: number): void {
    if (this.#settlePending) {
      this.#svf.settle(buffer[0]!);
      this.#settlePending = false;
    }
    const wetMixing = this.#wet.ramping || this.#wet.value < 1;
    if (wetMixing) {
      const dry = this.#dry;
      for (let j = 0; j < frames; j++) dry[j] = buffer[j]!;
      this.#wet.renderInto(this.#wetGains, frames);
    }
    let i = 0;
    while (i < frames) {
      if (this.#coefficientCountdown === 0) {
        this.#amount += (this.target - this.#amount) * this.#amountStep;
        if (Math.abs(this.target - this.#amount) < SNAP) this.#amount = this.target;
        this.#svf.setCutoff(cutoffForAmount(this.#amount, this.#sampleRate));
        this.#coefficientCountdown = FILTER_BLOCK;
        // Con el brazo de vuelta al extremo exterior, el filtro se retira (en un instante que no
        // depende del tamaño de bloque) y, al terminar el fundido, pasa a bypass.
        if (this.target === 0 && this.#amount < FILTER_RELEASE_AMOUNT && this.#wet.target === 1) {
          this.#wet.start(0);
        }
      }
      const n = Math.min(frames - i, this.#coefficientCountdown);
      this.#svf.processInPlace(buffer, i, n);
      this.#coefficientCountdown -= n;
      i += n;
    }
    if (wetMixing) {
      const dry = this.#dry;
      const wet = this.#wetGains;
      for (let j = 0; j < frames; j++) {
        const d = dry[j]!;
        buffer[j] = d + wet[j]! * (buffer[j]! - d);
      }
    }
    this.#svf.sanitize();
    if (this.target === 0 && this.#wet.target === 0 && !this.#wet.ramping) {
      this.active = false;
      this.#amount = 0;
      this.#svf.reset();
    }
  }
}
