/**
 * El sitio donde suena la música: la sala (reverberación de 16 líneas con realimentación), el eco
 * que va de un lado a otro y los dos efectos de movimiento, coro y trémolo.
 */
import { SynthFilter } from '../filter';
import { sine } from '../oscillators';
import type { Effect, Stereo } from './stereo';

export interface RoomOptions {
  /** Tamaño: multiplica las 16 líneas (1 ≈ una sala de conciertos pequeña). */
  readonly size: number;
  /** Segundos hasta −60 dB en los medios. */
  readonly seconds: number;
  /** Segundos hasta −60 dB en lo más agudo: el aire y las telas se los comen antes. */
  readonly secondsHigh: number;
  /** Retardo antes de la sala, en segundos. */
  readonly predelay: number;
  /** Los graves que no entran en la sala (la embarran), en Hz. */
  readonly lowCut: number;
  /** Nivel de las primeras reflexiones (0–1). */
  readonly early: number;
}

/**
 * Longitudes de las 16 líneas, en milisegundos: sin múltiplos comunes, para que ninguna nota se quede
 * resonando. Las ocho primeras son las que se mueven.
 */
const LINES_MS = [
  29.7, 37.9, 44.9, 53.3, 61.7, 71.9, 81.1, 91.7, 33.1, 41.3, 48.7, 57.1, 66.1, 76.3, 86.9, 97.3,
];
const LINES = LINES_MS.length;
const MOVING = 8;
/** Difusores de la entrada de cada canal (paso todo en serie): convierten un golpe en una nube. */
const DIFFUSERS_MS = [4.77, 3.59, 12.73, 9.31, 5.09, 3.83, 12.21, 9.77];
const DIFFUSION = Float64Array.of(0.72, 0.72, 0.62, 0.62, 0.72, 0.72, 0.62, 0.62);

/** Primeras reflexiones de cada lado: ms, nivel del mismo canal y nivel del otro. */
const EARLY = [
  [9.1, 0.62, 0.12, 10.3, 0.58, 0.14],
  [15.7, -0.34, 0.41, 17.9, 0.37, -0.38],
  [23.3, 0.46, -0.2, 21.1, -0.41, 0.23],
  [31.9, 0.2, 0.36, 34.7, 0.24, 0.33],
  [42.7, -0.31, 0.17, 45.1, 0.27, -0.2],
  [56.3, 0.19, -0.24, 53.9, -0.22, 0.21],
] as const;

/** Potencia de 2 en la que cabe `length`. */
const ringSize = (length: number) => 2 ** Math.ceil(Math.log2(Math.max(2, length)));

/** La sala trabaja a esta frecuencia, más o menos: por encima de 11 kHz la cola no aporta nada. */
const ROOM_RATE = 26_000;

/** Muestras de la mezcla por cada una de la sala. Cada trozo que le llega tiene que ser múltiplo. */
export const roomStep = (sampleRate: number) => Math.max(1, Math.round(sampleRate / ROOM_RATE));

/**
 * La sala: suma en `out` la de lo que llega por `send` (que se gasta), los dos del mismo trozo. Las
 * 16 líneas se mezclan entre sí en cada vuelta con una matriz ortogonal (no pierde ni añade energía,
 * y cada línea llega a todas por igual) y pasan por un filtro que apaga antes los agudos. Ocho se
 * alargan y encogen un poco, muy despacio: sin eso, la cola suena metálica.
 */
export function room(
  sampleRate: number,
  options: RoomOptions,
  gain: number,
): (send: Stereo, out: Stereo) => void {
  const hall = buildHall(sampleRate, options, gain);
  return (send, out) => fillHall(hall, send, out);
}

/** Lo que la sala necesita en cada vuelta y lo que recuerda de la anterior. */
type Hall = ReturnType<typeof buildHall>;

function buildHall(sampleRate: number, options: RoomOptions, gain: number) {
  const step = roomStep(sampleRate);
  const rate = sampleRate / step;
  const downLeft = decimator(step);
  const downRight = decimator(step);
  const toFrames = (ms: number) => Math.max(1, Math.round((ms * rate) / 1000));
  // Las líneas y los difusores van en un solo búfer circular, cada uno en su tramo: se escribe en
  // `base − i` y se lee en `base + longitud − i`.
  const margin = 24;
  const lengths = [
    ...LINES_MS.map((ms) => toFrames(ms * options.size)),
    ...DIFFUSERS_MS.map(toFrames),
  ];
  const writes = new Int32Array(lengths.length);
  const reads = new Int32Array(lengths.length);
  let total = 0;
  lengths.forEach((length, k) => {
    writes[k] = total;
    reads[k] = total + length;
    total += length + margin;
  });
  const size = ringSize(total);
  const mask = size - 1;
  const tank = new Float32Array(size);
  // Filtro de cada línea (Jot): la ganancia da la caída de los medios y el polo, la de los agudos.
  const feedback = new Float64Array(LINES);
  const poles = new Float64Array(LINES);
  const ratio = options.secondsHigh / options.seconds;
  for (let k = 0; k < LINES; k++) {
    const g = 10 ** ((-3 * lengths[k]!) / (rate * options.seconds));
    const pole = Math.min(0.9, (Math.LN10 / 4) * Math.log10(g) * (1 - 1 / (ratio * ratio)));
    poles[k] = pole;
    feedback[k] = g * (1 - pole);
  }
  const predelay = toFrames(1000 * options.predelay);
  const delays = Int32Array.from(EARLY.flatMap((tap) => [toFrames(tap[0]), toFrames(tap[3])]));
  const levels = Float64Array.from(EARLY.flatMap((tap) => [tap[1], tap[2], tap[4], tap[5]]));
  const preSize = ringSize(Math.max(predelay, ...delays) + 2);
  return {
    step,
    rate,
    downLeft,
    downRight,
    tank,
    mask,
    writes,
    reads,
    feedback,
    poles,
    lowpass: new Float64Array(LINES),
    v: new Float64Array(LINES),
    predelay,
    delays,
    levels,
    preLeft: new Float32Array(preSize),
    preRight: new Float32Array(preSize),
    lowCut: options.lowCut,
    cutLeft: new SynthFilter(rate),
    cutRight: new SynthFilter(rate),
    // Vaivén de las líneas que se mueven: un tercio de milisegundo como mucho.
    depth: Math.min((margin - 4) / 2, 0.00032 * rate),
    shift: new Float64Array(MOVING),
    early: 0.42 * options.early * gain,
    late: 0.42 * gain,
    done: 0,
    lastLeft: 0,
    lastRight: 0,
  };
}

function fillHall(hall: Hall, send: Stereo, out: Stereo): void {
  // Con todo en constantes de la función, y no en el cierre, el bucle va una cuarta parte más rápido.
  const { step, rate, tank, mask, writes, reads, feedback, poles, lowpass, v } = hall;
  const { predelay, delays, levels, preLeft, preRight, lowCut, cutLeft, cutRight } = hall;
  const { depth, shift, early, late, done } = hall;
  const preMask = preLeft.length - 1;
  const taps = EARLY.length;
  let { lastLeft, lastRight } = hall;
  const count = hall.downLeft(send.left);
  hall.downRight(send.right);
  for (let n = 0; n < count; n++) {
    const i = done + n;
    const at = i & preMask;
    preLeft[at] = cutLeft.step(send.left[n]!, lowCut, Math.SQRT1_2, 'highpass');
    preRight[at] = cutRight.step(send.right[n]!, lowCut, Math.SQRT1_2, 'highpass');
    let earlyLeft = 0;
    let earlyRight = 0;
    for (let k = 0; k < taps; k++) {
      const l = (i - delays[2 * k]!) & preMask;
      const r = (i - delays[2 * k + 1]!) & preMask;
      earlyLeft += levels[4 * k]! * preLeft[l]! + levels[4 * k + 1]! * preRight[l]!;
      earlyRight += levels[4 * k + 2]! * preRight[r]! + levels[4 * k + 3]! * preLeft[r]!;
    }
    let inLeft = preLeft[(i - predelay) & preMask]!;
    let inRight = preRight[(i - predelay) & preMask]!;
    for (let k = 0; k < 4; k++) {
      const g = DIFFUSION[k]!;
      const a = tank[(reads[LINES + k]! - i) & mask]!;
      const x = inLeft - g * a;
      tank[(writes[LINES + k]! - i) & mask] = x;
      inLeft = a + g * x;
      const b = tank[(reads[LINES + 4 + k]! - i) & mask]!;
      const y = inRight - g * b;
      tank[(writes[LINES + 4 + k]! - i) & mask] = y;
      inRight = b + g * y;
    }
    if (i % 32 === 0) {
      for (let k = 0; k < MOVING; k++) {
        shift[k] = depth * (1 + sine((i * (0.17 + 0.083 * k)) / rate + 0.13 * k));
      }
    }
    for (let k = 0; k < MOVING; k++) {
      const offset = shift[k]!;
      const whole = offset | 0;
      const read = reads[k]! - i + whole;
      const a = tank[read & mask]!;
      const x = a + (tank[(read + 1) & mask]! - a) * (offset - whole);
      const y = feedback[k]! * x + poles[k]! * lowpass[k]!;
      lowpass[k] = y;
      v[k] = y;
    }
    for (let k = MOVING; k < LINES; k++) {
      const y = feedback[k]! * tank[(reads[k]! - i) & mask]! + poles[k]! * lowpass[k]!;
      lowpass[k] = y;
      v[k] = y;
    }
    // El lado izquierdo oye las líneas pares y el derecho, las impares, con signos alternos.
    const lateLeft = v[0]! - v[2]! + v[4]! - v[6]! + v[8]! - v[10]! + v[12]! - v[14]!;
    const lateRight = v[1]! - v[3]! + v[5]! - v[7]! + v[9]! - v[11]! + v[13]! - v[15]!;
    // La mezcla: de cuatro en cuatro y, después, una de cada grupo (½·suma − cada una).
    for (let k = 0; k < LINES; k += 4) {
      const a = v[k]!;
      const b = v[k + 1]!;
      const c = v[k + 2]!;
      const d = v[k + 3]!;
      const half = 0.5 * (a + b + c + d);
      v[k] = half - a;
      v[k + 1] = half - b;
      v[k + 2] = half - c;
      v[k + 3] = half - d;
    }
    for (let k = 0; k < 4; k++) {
      const a = v[k]!;
      const b = v[k + 4]!;
      const c = v[k + 8]!;
      const d = v[k + 12]!;
      const half = 0.5 * (a + b + c + d);
      const input = k % 2 === 0 ? inLeft : inRight;
      tank[(writes[k]! - i) & mask] = half - a + input;
      tank[(writes[k + 4]! - i) & mask] = half - b - input;
      tank[(writes[k + 8]! - i) & mask] = half - c + input;
      tank[(writes[k + 12]! - i) & mask] = half - d - input;
    }
    // De vuelta a la frecuencia de la mezcla, en recta de una muestra a la siguiente.
    const left = late * lateLeft + early * earlyLeft;
    const right = late * lateRight + early * earlyRight;
    const start = n * step;
    const end = Math.min(out.left.length, start + step);
    for (let j = start; j < end; j++) {
      const f = (j - start + 1) / step;
      out.left[j] = out.left[j]! + lastLeft + (left - lastLeft) * f;
      out.right[j] = out.right[j]! + lastRight + (right - lastRight) * f;
    }
    lastLeft = left;
    lastRight = right;
  }
  hall.done += count;
  hall.lastLeft = lastLeft;
  hall.lastRight = lastRight;
}

/**
 * Deja una de cada `step` muestras, promediadas en triángulo con sus vecinas, al principio del mismo
 * trozo. Devuelve cuántas.
 */
function decimator(step: number): (signal: Float32Array) => number {
  if (step === 1) return (signal) => signal.length;
  /** Las últimas del trozo anterior: la primera de cada trozo las necesita. */
  const before = new Float32Array(step - 1);
  return (signal) => {
    const count = Math.ceil(signal.length / step);
    const last = signal.slice(1 - step);
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let k = 1 - step; k < step; k++) {
        // Lo de la izquierda ya está pisado, pero solo hasta `i`: se lee antes de escribir encima.
        const at = i * step + k;
        sum += (step - Math.abs(k)) * ((at < 0 ? before[step - 1 + at] : signal[at]) ?? 0);
      }
      signal[i] = sum / (step * step);
    }
    before.set(last);
    return count;
  };
}

export interface EchoOptions {
  /** Segundos entre repeticiones. */
  readonly seconds: number;
  readonly feedback: number;
  /** Cada repetición pasa por este paso banda: más lejana y sin graves. */
  readonly lowCut: number;
  readonly highCut: number;
}

/**
 * Eco de lado a lado: la primera repetición, a la izquierda; la segunda, a la derecha… Suma en `out`
 * y también en lo que va a la sala.
 */
export function echo(
  sampleRate: number,
  options: EchoOptions,
  gain: number,
  hallGain: number,
): (send: Stereo, out: Stereo, hall: Stereo) => void {
  const delay = Math.max(1, Math.round(options.seconds * sampleRate));
  const lineLeft = new Float32Array(delay);
  const lineRight = new Float32Array(delay);
  const lowLeft = new SynthFilter(sampleRate);
  const lowRight = new SynthFilter(sampleRate);
  const highLeft = new SynthFilter(sampleRate);
  const highRight = new SynthFilter(sampleRate);
  const q = Math.SQRT1_2;
  let cursor = 0;
  return (send, out, hall) => {
    for (let i = 0; i < out.left.length; i++) {
      const a = lineLeft[cursor]!;
      const b = lineRight[cursor]!;
      const x = 0.5 * (send.left[i]! + send.right[i]!) + options.feedback * b;
      lineLeft[cursor] = lowLeft.step(
        highLeft.step(x, options.lowCut, q, 'highpass'),
        options.highCut,
        q,
        'lowpass',
      );
      lineRight[cursor] = lowRight.step(
        highRight.step(options.feedback * a, options.lowCut, q, 'highpass'),
        options.highCut,
        q,
        'lowpass',
      );
      const [left, right] = [a + 0.2 * b, b / Math.max(0.3, options.feedback) + 0.2 * a];
      out.left[i] = out.left[i]! + gain * left;
      out.right[i] = out.right[i]! + gain * right;
      hall.left[i] = hall.left[i]! + hallGain * left;
      hall.right[i] = hall.right[i]! + hallGain * right;
      cursor = cursor + 1 === delay ? 0 : cursor + 1;
    }
  };
}

/** Coro: dos copias que llegan tarde, cada una a un lado, con un retardo que va y viene. */
export function chorus(sampleRate: number, mix: number): Effect {
  const size = ringSize(0.04 * sampleRate);
  const mask = size - 1;
  const line = new Float32Array(size);
  const base = 0.014 * sampleRate;
  const depth = 0.0032 * sampleRate;
  const step = 0.6 / sampleRate; // Un vaivén cada 1,7 s.
  let done = 0;
  let phase = 0;
  return ({ left, right }) => {
    for (let i = 0; i < left.length; i++) {
      const at = done + i;
      line[at & mask] = 0.5 * (left[i]! + right[i]!);
      const delayLeft = base + depth * sine(phase);
      const delayRight = base * 1.27 + depth * sine(phase + 0.27);
      left[i] = left[i]! + mix * readLine(line, at - delayLeft, mask);
      right[i] = right[i]! + mix * readLine(line, at - delayRight, mask);
      phase += step;
      if (phase >= 1) phase -= 1;
    }
    done += left.length;
  };
}

function readLine(line: Float32Array, at: number, mask: number): number {
  const whole = Math.floor(at);
  const a = line[whole & mask]!;
  return a + (line[(whole + 1) & mask]! - a) * (at - whole);
}

/** Trémolo: el motor del vibráfono o el del piano eléctrico, que reparte entre los dos lados. */
export function tremolo(sampleRate: number, hz: number, depth: number): Effect {
  const step = hz / sampleRate;
  let phase = 0;
  return ({ left, right }) => {
    for (let i = 0; i < left.length; i++) {
      left[i] = left[i]! * (1 - depth * (0.5 + 0.5 * sine(phase)));
      right[i] = right[i]! * (1 - depth * (0.5 + 0.5 * sine(phase + 0.36)));
      phase += step;
      if (phase >= 1) phase -= 1;
    }
  };
}
