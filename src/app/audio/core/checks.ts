/** Comprobaciones de lo que llega de fuera del núcleo: por el puerto o de un archivo. */

/** ¿Es un número (no `NaN`) entre `min` y `max`, los dos incluidos? */
export function isNumberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}

/** ¿Es un objeto (no `null`)? Sus campos se comprueban aparte. */
export function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}
