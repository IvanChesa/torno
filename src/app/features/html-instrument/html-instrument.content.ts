/**
 * Textos del instrumento HTML (los del plato; los comunes con el 3D, en
 * `instrument-common.content.ts`). Los rótulos, revisados por Iván (05-11); la leyenda es nueva del
 * plato rectangular de la fase 11.
 */
export const HTML_INSTRUMENT_CONTENT = {
  reviewed: false,
  labels: {
    play: 'Reproducir',
    record: 'Grabar',
    undo: 'Deshacer',
    layer: (n: number) => `Capa ${n}`,
    main: 'Tempo y menú',
    disc: 'Disco',
    arm: 'Brazo',
    volume: 'Volumen',
    standby: 'Reposo',
  },
  /**
   * En el móvil, los rótulos de arriba del plato no caben junto a su pieza: van aquí, debajo (cada
   * control conserva su nombre accesible).
   */
  legend: [
    'Detrás, el reposo a la izquierda y el brazo a la derecha',
    'A la izquierda, el disco · A la derecha, el volumen en el canto y el dial del tempo y el menú',
  ],
} as const;
