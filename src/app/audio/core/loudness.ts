/**
 * Sonoridad en LUFS (ITU-R BS.1770-4): lo fuerte que se oye algo, no lo que marca su pico. La usan
 * las canciones incluidas al renderizarse y los archivos propios al abrirse.
 */

/** Coeficientes de un filtro de segundo orden, ya divididos por a0. */
type Coefficients = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];

/** Los dos filtros de la ponderación K, a cualquier frecuencia de muestreo. */
function kWeighting(sampleRate: number): readonly [shelf: Coefficients, highpass: Coefficients] {
  const k1 = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
  const q1 = 0.7071752369554196;
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  const a0 = 1 + k1 / q1 + k1 * k1;
  const shelf: Coefficients = [
    (vh + (vb * k1) / q1 + k1 * k1) / a0,
    (2 * (k1 * k1 - vh)) / a0,
    (vh - (vb * k1) / q1 + k1 * k1) / a0,
    (2 * (k1 * k1 - 1)) / a0,
    (1 - k1 / q1 + k1 * k1) / a0,
  ];
  const k2 = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
  const q2 = 0.5003270373238773;
  const b0 = 1 + k2 / q2 + k2 * k2;
  return [shelf, [1, -2, 1, (2 * (k2 * k2 - 1)) / b0, (1 - k2 / q2 + k2 * k2) / b0]];
}

/** Lo que se guarda de un canal de un trozo al siguiente. */
interface ChannelState {
  /** Los cuatro retardos de los dos filtros. */
  readonly memory: Float64Array;
  /** Energía de lo que va de tramo. */
  sum: number;
}

/**
 * Mide una señal estéreo que llega por orden, en trozos de cualquier tamaño: el resultado es el
 * mismo que de una vez.
 */
export class LoudnessMeter {
  readonly #filters: readonly [Coefficients, Coefficients];
  /** Muestras de un tramo de 100 ms y las que lleva el que se está midiendo. */
  readonly #step: number;
  #filled = 0;
  readonly #left: ChannelState = { memory: new Float64Array(4), sum: 0 };
  readonly #right: ChannelState = { memory: new Float64Array(4), sum: 0 };
  readonly #blocks: number[] = [];

  constructor(sampleRate: number) {
    this.#filters = kWeighting(sampleRate);
    this.#step = Math.round(0.1 * sampleRate);
  }

  /** Mide las muestras de `from` a `to` de los dos canales. */
  push(left: Float32Array, right: Float32Array, from = 0, to = left.length): void {
    for (let at = from; at < to;) {
      const end = Math.min(to, at + this.#step - this.#filled);
      this.#measure(left, this.#left, at, end);
      this.#measure(right, this.#right, at, end);
      this.#filled += end - at;
      at = end;
      if (this.#filled < this.#step) return;
      this.#blocks.push(this.#left.sum / this.#step + this.#right.sum / this.#step);
      this.#left.sum = 0;
      this.#right.sum = 0;
      this.#filled = 0;
    }
  }

  #measure(channel: Float32Array, state: ChannelState, from: number, to: number): void {
    const [[b0, b1, b2, a1, a2], [, , , c1, c2]] = this.#filters;
    const { memory } = state;
    let s1 = memory[0]!;
    let s2 = memory[1]!;
    let t1 = memory[2]!;
    let t2 = memory[3]!;
    let { sum } = state;
    for (let i = from; i < to; i++) {
      const x = channel[i]!;
      const y = b0 * x + s1;
      s1 = b1 * x - a1 * y + s2;
      s2 = b2 * x - a2 * y;
      const z = y + t1;
      t1 = -2 * y - c1 * z + t2;
      t2 = y - c2 * z;
      sum += z * z;
    }
    memory[0] = s1;
    memory[1] = s2;
    memory[2] = t1;
    memory[3] = t2;
    state.sum = sum;
  }

  /** Energía ponderada K de cada tramo entero de 100 ms (la suma de los dos canales). */
  get blocks(): readonly number[] {
    return this.#blocks;
  }

  get lufs(): number {
    return integratedLoudness(this.#blocks);
  }
}

/** Energía ponderada K de cada tramo de 100 ms de una señal entera. */
export function weightedBlocks(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
): readonly number[] {
  const meter = new LoudnessMeter(sampleRate);
  meter.push(left, right);
  return meter.blocks;
}

/** Sonoridad de una energía ponderada, en LUFS. */
export const powerToLufs = (power: number) => -0.691 + 10 * Math.log10(power + 1e-12);

/** Sonoridad integrada: tramos de 400 ms con las dos puertas, la absoluta y la relativa. */
export function integratedLoudness(blocks: readonly number[]): number {
  const windows: number[] = [];
  for (let k = 0; k + 4 <= blocks.length; k++) {
    windows.push((blocks[k]! + blocks[k + 1]! + blocks[k + 2]! + blocks[k + 3]!) / 4);
  }
  const mean = (values: readonly number[]) =>
    values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
  const audible = windows.filter((power) => powerToLufs(power) > -70);
  const gate = powerToLufs(mean(audible)) - 10;
  return powerToLufs(mean(audible.filter((power) => powerToLufs(power) > gate)));
}
