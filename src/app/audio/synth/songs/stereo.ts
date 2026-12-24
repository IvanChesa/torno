/**
 * Búferes estéreo de las canciones. Una canción se mezcla de trozo en trozo, con todas las pistas a
 * la vez, y nunca está entera en memoria: cada pista tiene su bus (una ventana que avanza, en
 * float32) y todas comparten la nota en construcción (float64, reutilizable).
 */

export interface Stereo {
  readonly left: Float32Array<ArrayBuffer>;
  readonly right: Float32Array<ArrayBuffer>;
}

/**
 * Algo por lo que pasa el sonido: cambia el trozo en su sitio y se acuerda de por dónde iba para el
 * siguiente. Trozo a trozo o de una vez, salen los mismos bytes.
 */
export type Effect = (chunk: Stereo) => void;

export function createStereo(frames: number): Stereo {
  return { left: new Float32Array(frames), right: new Float32Array(frames) };
}

/** Las muestras de `from` a `to`, sin copiarlas. */
export function slice({ left, right }: Stereo, from: number, to: number): Stereo {
  return { left: left.subarray(from, to), right: right.subarray(from, to) };
}

/** Junta los trozos, en orden, en un estéreo de `frames` muestras. */
export function gather(chunks: Iterable<Stereo>, frames: number): Stereo {
  const out = createStereo(frames);
  let at = 0;
  for (const { left, right } of chunks) {
    out.left.set(left, at);
    out.right.set(right, at);
    at += left.length;
  }
  return out;
}

/** Ganancias de cada canal para una posición de −1 (izquierda) a 1, con potencia constante. */
export function panGains(pan: number): readonly [left: number, right: number] {
  const angle = ((Math.min(1, Math.max(-1, pan)) + 1) * Math.PI) / 4;
  return [Math.SQRT2 * Math.cos(angle), Math.SQRT2 * Math.sin(angle)];
}

/**
 * El bus de una pista: una ventana sobre la canción, de lo último que se llevó la mesa a donde llega
 * la nota más larga. Los instrumentos suman por delante; lo que ya se ha llevado la mesa no se puede
 * tocar.
 */
export class Bus {
  left = new Float32Array(0);
  right = new Float32Array(0);
  /** Muestras de la canción: lo que caiga más allá, se pierde. */
  readonly frames: number;
  /** Muestra de la canción que ocupa la casilla 0. */
  #origin = 0;
  /** La siguiente que se llevará la mesa. */
  #head = 0;
  /** Hasta dónde hay algo escrito. De ahí en adelante, la ventana está a cero. */
  #tail = 0;

  constructor(frames: number) {
    this.frames = frames;
  }

  /**
   * Hace sitio para sumar de la muestra `from` a la `to` de la canción y devuelve la que ocupa la
   * casilla 0 de `left` y `right` (que pueden ser otros a partir de ahora).
   */
  reserve(from: number, to: number): number {
    if (from < this.#head) {
      throw new RangeError(`La muestra ${from} llega tarde: la mesa ya va por la ${this.#head}`);
    }
    if (to - this.#origin > this.left.length) this.#slide(to - this.#head);
    this.#tail = Math.max(this.#tail, to);
    return this.#origin;
  }

  /** Copia en `out` las muestras siguientes, tantas como quepan, y avanza. */
  take(out: Stereo): void {
    const from = this.#head - this.#origin;
    const count = Math.max(0, Math.min(out.left.length, this.#tail - this.#head));
    out.left.set(this.left.subarray(from, from + count));
    out.right.set(this.right.subarray(from, from + count));
    out.left.fill(0, count);
    out.right.fill(0, count);
    this.#head += out.left.length;
  }

  /**
   * Pasa al principio lo que queda por llevarse. Si no caben `length` muestras, agranda la ventana;
   * y si sobra la mitad, la encoge: una nota larga no se queda con la memoria toda la canción.
   */
  #slide(length: number): void {
    const from = this.#head - this.#origin;
    const to = Math.max(from, this.#tail - this.#origin);
    const { left, right } = this;
    // Con algo de sobra, para no tener que moverla con cada nota.
    const size = Math.ceil(1.25 * length);
    if (length > left.length || 2 * size < left.length) {
      this.left = new Float32Array(size);
      this.right = new Float32Array(size);
      this.left.set(left.subarray(from, to));
      this.right.set(right.subarray(from, to));
    } else {
      for (const channel of [left, right]) {
        channel.copyWithin(0, from, to);
        channel.fill(0, to - from, to);
      }
    }
    this.#origin = this.#head;
  }
}

/**
 * Una nota mientras se calcula. Un solo búfer para toda la canción: crece hasta la nota más larga y
 * no vuelve a pedir memoria.
 */
export class NoteBuffer {
  left = new Float64Array(0);
  right = new Float64Array(0);
  length = 0;

  /** Lo deja en silencio y con `length` muestras. */
  reset(length: number): this {
    if (length > this.left.length) {
      const size = Math.ceil(length * 1.1);
      this.left = new Float64Array(size);
      this.right = new Float64Array(size);
    } else {
      this.left.fill(0, 0, length);
      this.right.fill(0, 0, length);
    }
    this.length = length;
    return this;
  }

  /** Una copia, sin sitio de sobra. */
  clone(): NoteBuffer {
    const copy = new NoteBuffer();
    copy.left = this.left.slice(0, this.length);
    copy.right = this.right.slice(0, this.length);
    copy.length = this.length;
    return copy;
  }

  /** Lo suma en el bus a partir de la muestra `start` (lo que se sale de la canción, se pierde). */
  mixInto(bus: Bus, start: number, gainLeft: number, gainRight: number): void {
    const from = Math.max(0, -start);
    const to = Math.min(this.length, bus.frames - start);
    if (to <= from) return;
    const shift = start - bus.reserve(start + from, start + to);
    const { left, right } = this;
    const { left: outLeft, right: outRight } = bus;
    for (let i = from; i < to; i++) {
      outLeft[shift + i] = outLeft[shift + i]! + gainLeft * left[i]!;
      outRight[shift + i] = outRight[shift + i]! + gainRight * right[i]!;
    }
  }
}
