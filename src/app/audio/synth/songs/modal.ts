/**
 * Síntesis modal: un cuerpo que se golpea o se pulsa (una cuerda, una lámina, un tambor) vibra como
 * la suma de sus modos, y cada modo es un seno que se apaga solo. Con las frecuencias, los niveles y
 * las caídas de cada cuerpo salen el piano, el arpa, el contrabajo, el vibráfono o los platillos.
 *
 * Cada modo es un resonador de dos polos: 2 productos y 1 resta por muestra. Van de cuatro en
 * cuatro, para que el procesador adelante los cuatro a la vez.
 */
import type { NoteBuffer } from './stereo';

export interface Mode {
  readonly hz: number;
  /** Nivel de cada canal al empezar (pico del seno). */
  readonly left: number;
  readonly right: number;
  /** Segundos hasta −60 dB. */
  readonly t60: number;
  /** Fase inicial de cada canal, en radianes: distinta en cada uno, el sonido se abre. */
  readonly phaseLeft: number;
  readonly phaseRight: number;
}

export interface Strike {
  /** Segundos que tarda en salir el golpe (un fieltro es más lento que una púa). */
  readonly attack: number;
  /** Segundos hasta que se apaga (el apagador del piano, la mano sobre la cuerda). */
  readonly gate: number;
  /** Caída después de apagarla, en segundos hasta −60 dB. */
  readonly release: number;
}

const LN_1000 = Math.log(1000);
/** Un modo deja de calcularse al bajar de este nivel (−96 dB). */
const SILENCE = 10 ** (-96 / 20);

/** Muestras que hacen falta para que un modo llegue al silencio, con su apagado. */
function modeFrames(mode: Mode, strike: Strike, sampleRate: number): number {
  const level = Math.max(Math.abs(mode.left), Math.abs(mode.right));
  if (level <= SILENCE) return 0;
  const free = (Math.log(level / SILENCE) / LN_1000) * mode.t60;
  if (free <= strike.gate) return Math.ceil(free * sampleRate);
  const atGate = level * Math.exp((-LN_1000 * strike.gate) / mode.t60);
  const release = Math.min(strike.release, mode.t60);
  const tail = (Math.log(Math.max(1, atGate / SILENCE)) / LN_1000) * release;
  return Math.ceil((strike.gate + tail) * sampleRate);
}

/** Coeficientes de cada resonador: 8 por modo, seguidos. */
const FIELDS = 8;

/**
 * Muestras que se calculan de una vez. Todos los modos pasan por un bloque antes de ir al siguiente:
 * así lo que se está sumando no sale de la caché del procesador, porque una nota larga son varios
 * MB. Con la nota entera de una vez, la pista de piano del Preludio tardaba 19,5 s en WebKit; por
 * bloques, 2,2 s, y salen los mismos bytes.
 */
const BLOCK = 1024;

/** Cuatro modos que se calculan juntos. */
interface Quad {
  /** Muestras hasta que callan los cuatro. */
  readonly frames: number;
  readonly c: Float64Array;
  /** Las dos últimas muestras de cada resonador: s[n], s[n−1]. */
  readonly s: Float64Array;
}

/**
 * Suma los modos en `out` (que se vacía antes) y devuelve su longitud. Después del ataque y del
 * apagado, nada salta: el nivel entra con media campana de coseno y sale con una exponencial.
 */
export function ring(
  out: NoteBuffer,
  modes: readonly Mode[],
  strike: Strike,
  sampleRate: number,
): number {
  const nyquist = sampleRate * 0.46;
  const sorted = modes
    .filter((mode) => mode.hz < nyquist)
    .map((mode) => ({ mode, frames: modeFrames(mode, strike, sampleRate) }))
    .filter(({ frames }) => frames > 0)
    .sort((a, b) => b.frames - a.frames);
  const length = sorted[0]?.frames ?? 0;
  out.reset(length);
  const quads: Quad[] = [];
  for (let first = 0; first < sorted.length; first += 4) {
    const four = sorted.slice(first, first + 4);
    quads.push(
      prepare(
        four.map(({ mode }) => mode),
        four[0]!.frames,
        strike,
        sampleRate,
      ),
    );
  }
  // Hasta que se suelta la nota, cada modo con su caída; después, con la del apagado.
  const gate = Math.min(length, Math.round(strike.gate * sampleRate));
  for (let from = 0; from < length;) {
    const to = Math.min(from + BLOCK, from < gate ? gate : length);
    for (const quad of quads) {
      if (quad.frames <= from) break; // Van de más largos a más cortos.
      ringFour(out.left, out.right, quad, from < gate ? 0 : 2, from, Math.min(to, quad.frames));
    }
    from = to;
  }
  fadeIn(out, Math.max(1, Math.round(strike.attack * sampleRate)));
  fadeOut(out, Math.max(1, Math.round(0.004 * sampleRate)));
  return length;
}

/** Los coeficientes y el estado de partida de cuatro modos (o menos: los que falten, callados). */
function prepare(modes: readonly Mode[], frames: number, strike: Strike, sampleRate: number): Quad {
  const c = new Float64Array(4 * FIELDS);
  const s = new Float64Array(8);
  modes.forEach((mode, k) => {
    const at = k * FIELDS;
    const angle = (2 * Math.PI * mode.hz) / sampleRate;
    const radius = Math.exp(-LN_1000 / (mode.t60 * sampleRate));
    const damped = Math.exp(-LN_1000 / (Math.min(strike.release, mode.t60) * sampleRate));
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    // s[n] = rⁿ·sen(θn), y de s[n] y s[n−1] sale cualquier fase: a·s[n] + b·s[n−1].
    c[at] = 2 * radius * cos;
    c[at + 1] = radius * radius;
    c[at + 2] = 2 * damped * cos;
    c[at + 3] = damped * damped;
    c[at + 4] = mode.left * (Math.cos(mode.phaseLeft) + (Math.sin(mode.phaseLeft) * cos) / sin);
    c[at + 5] = (-mode.left * Math.sin(mode.phaseLeft) * radius) / sin;
    c[at + 6] = mode.right * (Math.cos(mode.phaseRight) + (Math.sin(mode.phaseRight) * cos) / sin);
    c[at + 7] = (-mode.right * Math.sin(mode.phaseRight) * radius) / sin;
    // s[0] = 0, y s[−1] = −sen(θ)/r es lo que lo hace arrancar.
    s[2 * k + 1] = -sin / radius;
  });
  return { frames, c, s };
}

/** Cuatro resonadores a la vez, de `from` a `to`. `shift` elige la caída: 0, la suya; 2, la del apagado. */
function ringFour(
  left: Float64Array,
  right: Float64Array,
  { c, s }: Quad,
  shift: number,
  from: number,
  to: number,
): void {
  let a1 = s[0]!;
  let a2 = s[1]!;
  let b1 = s[2]!;
  let b2 = s[3]!;
  let c1 = s[4]!;
  let c2 = s[5]!;
  let d1 = s[6]!;
  let d2 = s[7]!;
  const pa = c[shift]!;
  const sa = c[shift + 1]!;
  const la = c[4]!;
  const ka = c[5]!;
  const ra = c[6]!;
  const qa = c[7]!;
  const pb = c[8 + shift]!;
  const sb = c[9 + shift]!;
  const lb = c[12]!;
  const kb = c[13]!;
  const rb = c[14]!;
  const qb = c[15]!;
  const pc = c[16 + shift]!;
  const sc = c[17 + shift]!;
  const lc = c[20]!;
  const kc = c[21]!;
  const rc = c[22]!;
  const qc = c[23]!;
  const pd = c[24 + shift]!;
  const sd = c[25 + shift]!;
  const ld = c[28]!;
  const kd = c[29]!;
  const rd = c[30]!;
  const qd = c[31]!;
  for (let i = from; i < to; i++) {
    left[i] =
      left[i]! + la * a1 + ka * a2 + lb * b1 + kb * b2 + lc * c1 + kc * c2 + ld * d1 + kd * d2;
    right[i] =
      right[i]! + ra * a1 + qa * a2 + rb * b1 + qb * b2 + rc * c1 + qc * c2 + rd * d1 + qd * d2;
    const a0 = pa * a1 - sa * a2;
    a2 = a1;
    a1 = a0;
    const b0 = pb * b1 - sb * b2;
    b2 = b1;
    b1 = b0;
    const c0 = pc * c1 - sc * c2;
    c2 = c1;
    c1 = c0;
    const d0 = pd * d1 - sd * d2;
    d2 = d1;
    d1 = d0;
  }
  s[0] = a1;
  s[1] = a2;
  s[2] = b1;
  s[3] = b2;
  s[4] = c1;
  s[5] = c2;
  s[6] = d1;
  s[7] = d2;
}

/** Entrada de media campana de coseno (el tiempo que el martillo o el dedo tocan el cuerpo). */
export function fadeIn(note: NoteBuffer, frames: number): void {
  const count = Math.min(frames, note.length);
  for (let i = 0; i < count; i++) {
    const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / count);
    note.left[i] = note.left[i]! * w;
    note.right[i] = note.right[i]! * w;
  }
}

/** Salida igual: una nota no acaba nunca con un salto. */
export function fadeOut(note: NoteBuffer, frames: number): void {
  const count = Math.min(frames, note.length);
  for (let i = 0; i < count; i++) {
    const at = note.length - count + i;
    const w = 0.5 + 0.5 * Math.cos((Math.PI * (i + 1)) / count);
    note.left[at] = note.left[at]! * w;
    note.right[at] = note.right[at]! * w;
  }
}
