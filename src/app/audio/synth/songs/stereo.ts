/**
 * Búferes estéreo de las canciones: el bus de una pista (float32, para que una canción de dos
 * minutos quepa en memoria varias veces) y la nota en construcción (float64, reutilizable).
 */

export interface Stereo {
  readonly left: Float32Array<ArrayBuffer>;
  readonly right: Float32Array<ArrayBuffer>;
}

export function createStereo(frames: number): Stereo {
  return { left: new Float32Array(frames), right: new Float32Array(frames) };
}

/** Ganancias de cada canal para una posición de −1 (izquierda) a 1, con potencia constante. */
export function panGains(pan: number): readonly [left: number, right: number] {
  const angle = ((Math.min(1, Math.max(-1, pan)) + 1) * Math.PI) / 4;
  return [Math.SQRT2 * Math.cos(angle), Math.SQRT2 * Math.sin(angle)];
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
      const size = Math.ceil(length * 1.25);
      this.left = new Float64Array(size);
      this.right = new Float64Array(size);
    } else {
      this.left.fill(0, 0, length);
      this.right.fill(0, 0, length);
    }
    this.length = length;
    return this;
  }

  /** Lo suma en el bus a partir de la muestra `start` (lo que se sale, se pierde). */
  mixInto(bus: Stereo, start: number, gainLeft: number, gainRight: number): void {
    const { left, right } = this;
    const from = Math.max(0, -start);
    const to = Math.min(this.length, bus.left.length - start);
    for (let i = from; i < to; i++) {
      bus.left[start + i] = bus.left[start + i]! + gainLeft * left[i]!;
      bus.right[start + i] = bus.right[start + i]! + gainRight * right[i]!;
    }
  }
}
