/**
 * Mezcla y acabado: ecualización, compresión, medida de sonoridad (LUFS, ITU-R BS.1770) y
 * limitador con anticipación que vigila el pico real (el que hay entre muestras).
 */
import { dbToGain, softClip } from '../effects';
import type { Stereo } from './stereo';

/** Coeficientes de un filtro de segundo orden, ya divididos por a0. */
export type Biquad = readonly [b0: number, b1: number, b2: number, a1: number, a2: number];

/** Una banda del ecualizador: tipo, frecuencia, ganancia en dB y anchura (Q). */
export type Band =
  | readonly [type: 'highpass' | 'lowpass', hz: number, db?: number, q?: number]
  | readonly [type: 'peak' | 'lowshelf' | 'highshelf', hz: number, db: number, q?: number];

/** Los filtros de siempre (R. Bristow-Johnson, «Audio EQ Cookbook»). */
export function biquad([type, hz, db = 0, q = Math.SQRT1_2]: Band, sampleRate: number): Biquad {
  const w = (2 * Math.PI * Math.min(hz, sampleRate * 0.49)) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const a = 10 ** (db / 40);
  const root = 2 * Math.sqrt(a) * alpha;
  let c: readonly [number, number, number, number, number, number];
  switch (type) {
    case 'lowpass':
      c = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
      break;
    case 'highpass':
      c = [(1 + cos) / 2, -1 - cos, (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha];
      break;
    case 'peak':
      c = [1 + alpha * a, -2 * cos, 1 - alpha * a, 1 + alpha / a, -2 * cos, 1 - alpha / a];
      break;
    case 'lowshelf':
      c = [
        a * (a + 1 - (a - 1) * cos + root),
        2 * a * (a - 1 - (a + 1) * cos),
        a * (a + 1 - (a - 1) * cos - root),
        a + 1 + (a - 1) * cos + root,
        -2 * (a - 1 + (a + 1) * cos),
        a + 1 + (a - 1) * cos - root,
      ];
      break;
    case 'highshelf':
      c = [
        a * (a + 1 + (a - 1) * cos + root),
        -2 * a * (a - 1 + (a + 1) * cos),
        a * (a + 1 + (a - 1) * cos - root),
        a + 1 - (a - 1) * cos + root,
        2 * (a - 1 - (a + 1) * cos),
        a + 1 - (a - 1) * cos - root,
      ];
      break;
  }
  const [b0, b1, b2, a0, a1, a2] = c;
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Pasa una señal por un filtro, en su sitio. */
export function applyBiquad(signal: Float32Array, [b0, b1, b2, a1, a2]: Biquad): void {
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < signal.length; i++) {
    const x = signal[i]!;
    const y = b0 * x + s1;
    s1 = b1 * x - a1 * y + s2;
    s2 = b2 * x - a2 * y;
    signal[i] = y;
  }
}

export function equalize(bus: Stereo, sampleRate: number, bands: readonly Band[]): void {
  for (const band of bands) {
    const c = biquad(band, sampleRate);
    applyBiquad(bus.left, c);
    applyBiquad(bus.right, c);
  }
}

export interface CompressorOptions {
  /** Umbral en dB. Se compara con el pico de los dos canales juntos, cada 16 muestras. */
  readonly threshold: number;
  readonly ratio: number;
  readonly attack: number;
  readonly release: number;
  /** Anchura de la rodilla, en dB. */
  readonly knee: number;
  /** Por debajo de estos Hz no escucha: así, un golpe de bombo no agacha todo lo demás. */
  readonly lowCut?: number;
}

/** Un filtro que no hace nada. */
const THROUGH: Biquad = [1, 0, 0, 0, 0];

/** Compresor de bus: los dos canales con la misma ganancia, para que nada se mueva de sitio. */
export function compress(bus: Stereo, sampleRate: number, options: CompressorOptions): void {
  const { left, right } = bus;
  const { threshold, ratio, knee } = options;
  const block = 16;
  const attack = Math.exp(-block / (options.attack * sampleRate));
  const release = Math.exp(-block / (options.release * sampleRate));
  const [b0, b1, b2, a1, a2] = options.lowCut
    ? biquad(['highpass', options.lowCut], sampleRate)
    : THROUGH;
  let l1 = 0;
  let l2 = 0;
  let r1 = 0;
  let r2 = 0;
  let reduction = 0;
  let gain = 1;
  for (let start = 0; start < left.length; start += block) {
    const end = Math.min(left.length, start + block);
    let power = 0;
    for (let i = start; i < end; i++) {
      const x = left[i]!;
      const y = right[i]!;
      const l = b0 * x + l1;
      l1 = b1 * x - a1 * l + l2;
      l2 = b2 * x - a2 * l;
      const r = b0 * y + r1;
      r1 = b1 * y - a1 * r + r2;
      r2 = b2 * y - a2 * r;
      power = Math.max(power, l * l + r * r);
    }
    const level = 10 * Math.log10(power / 2 + 1e-12);
    const over = level - threshold;
    let wanted = 0;
    if (over > knee / 2) wanted = over * (1 - 1 / ratio);
    else if (over > -knee / 2) wanted = ((over + knee / 2) ** 2 / (2 * knee)) * (1 - 1 / ratio);
    reduction = wanted + (reduction - wanted) * (wanted > reduction ? attack : release);
    const target = dbToGain(-reduction);
    const slope = (target - gain) / (end - start);
    for (let i = start; i < end; i++) {
      gain += slope;
      left[i] = left[i]! * gain;
      right[i] = right[i]! * gain;
    }
  }
}

/** Saturación suave del bus: junta y redondea sin que se note (con `drive` ≤ 1, casi nada). */
export function warm(bus: Stereo, drive: number): void {
  const { left, right } = bus;
  for (let i = 0; i < left.length; i++) {
    left[i] = softClip(drive * left[i]!) / drive;
    right[i] = softClip(drive * right[i]!) / drive;
  }
}

/** Los dos filtros de la ponderación K (BS.1770-4), a cualquier frecuencia de muestreo. */
function kWeighting(sampleRate: number): readonly [Biquad, Biquad] {
  const k1 = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
  const q1 = 0.7071752369554196;
  const vh = 10 ** (3.999843853973347 / 20);
  const vb = vh ** 0.4996667741545416;
  const a0 = 1 + k1 / q1 + k1 * k1;
  const shelf: Biquad = [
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

/** Energía ponderada K de cada tramo de 100 ms (la suma de los dos canales). */
export function weightedBlocks(bus: Stereo, sampleRate: number): Float64Array {
  const [first, second] = kWeighting(sampleRate);
  const step = Math.round(0.1 * sampleRate);
  const blocks = new Float64Array(Math.floor(bus.left.length / step));
  for (const channel of [bus.left, bus.right]) {
    const [b0, b1, b2, a1, a2] = first;
    const [, , , c1, c2] = second;
    let s1 = 0;
    let s2 = 0;
    let t1 = 0;
    let t2 = 0;
    for (let block = 0; block < blocks.length; block++) {
      let sum = 0;
      for (let i = block * step; i < (block + 1) * step; i++) {
        const x = channel[i]!;
        const y = b0 * x + s1;
        s1 = b1 * x - a1 * y + s2;
        s2 = b2 * x - a2 * y;
        const z = y + t1;
        t1 = -2 * y - c1 * z + t2;
        t2 = y - c2 * z;
        sum += z * z;
      }
      blocks[block] = blocks[block]! + sum / step;
    }
  }
  return blocks;
}

/** Sonoridad de una energía ponderada, en LUFS. */
export const powerToLufs = (power: number) => -0.691 + 10 * Math.log10(power + 1e-12);

/** Sonoridad integrada (BS.1770-4): tramos de 400 ms con las dos puertas, la absoluta y la relativa. */
export function integratedLoudness(blocks: Float64Array): number {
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

/** Puntos entre muestras en los que se busca el pico real, con sus 8 coeficientes (seno cardinal). */
const TRUE_PEAK_TAPS = [0.25, 0.5, 0.75].map((offset) =>
  Array.from({ length: 8 }, (_, k) => {
    const x = k - 3 - offset;
    const w = 0.5 + 0.5 * Math.cos((Math.PI * x) / 4.5);
    return ((x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w) as number;
  }),
);

/** Pico real alrededor de la muestra `i` (incluidos los tres puntos hasta la siguiente). */
function truePeakAt(signal: Float32Array, i: number): number {
  let peak = Math.abs(signal[i]!);
  if (i < 3 || i + 4 >= signal.length) return peak;
  for (const taps of TRUE_PEAK_TAPS) {
    let sum = 0;
    for (let k = 0; k < 8; k++) sum += taps[k]! * signal[i - 3 + k]!;
    peak = Math.max(peak, Math.abs(sum));
  }
  return peak;
}

/** Pico real de los dos canales. */
export function truePeak(bus: Stereo): number {
  let peak = 0;
  for (const channel of [bus.left, bus.right]) {
    for (let i = 0; i < channel.length; i++) peak = Math.max(peak, truePeakAt(channel, i));
  }
  return peak;
}

/**
 * Limitador con anticipación: la ganancia baja antes de que llegue el pico (4 ms, en rampa) y
 * vuelve despacio. Nada pasa de `ceiling`, tampoco entre muestras.
 */
export function limit(bus: Stereo, sampleRate: number, ceiling: number): void {
  const { left, right } = bus;
  const frames = left.length;
  const ahead = Math.max(1, Math.round(0.004 * sampleRate));
  const needed = new Float32Array(frames).fill(1);
  const watch = ceiling * 0.7;
  let any = false;
  for (let i = 0; i < frames; i++) {
    if (Math.abs(left[i]!) < watch && Math.abs(right[i]!) < watch) continue;
    const peak = Math.max(truePeakAt(left, i), truePeakAt(right, i));
    if (peak <= ceiling) continue;
    any = true;
    const gain = ceiling / peak;
    // El hueco entre dos muestras también lo tapa la siguiente.
    needed[i] = Math.min(needed[i]!, gain);
    if (i + 1 < frames) needed[i + 1] = Math.min(needed[i + 1]!, gain);
  }
  if (!any) return;
  // Hacia atrás: la bajada empieza antes del pico. Hacia delante: la vuelta es lenta.
  const down = 3 / ahead;
  for (let i = frames - 2; i >= 0; i--) {
    needed[i] = Math.min(needed[i]!, needed[i + 1]! + down * (1 - needed[i + 1]!) + 1e-6);
  }
  const back = 1 - Math.exp(-1 / (0.09 * sampleRate));
  let gain = 1;
  for (let i = 0; i < frames; i++) {
    gain = Math.min(needed[i]!, gain + back * (1 - gain));
    left[i] = left[i]! * gain;
    right[i] = right[i]! * gain;
  }
}
