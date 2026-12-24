/**
 * Curvas por tramos: pares [x, y] ordenados por x y unidos por rectas. Con ellas se escriben los
 * matices de una voz, el volumen de una pista a lo largo de la canción y todo lo que en un
 * instrumento cambia con la altura.
 */
export type Curve = readonly (readonly [x: number, y: number])[];

/** Valor de la curva en `x` (fuera de ella, el del extremo). */
export function curveAt(curve: Curve, x: number): number {
  let [x0, y0] = curve[0]!;
  if (x <= x0) return y0;
  for (const [x1, y1] of curve) {
    if (x < x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    [x0, y0] = [x1, y1];
  }
  return y0;
}
