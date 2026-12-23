/**
 * Los colores del aparato (DISENO.md §7): la dirección «Marfil» de la fase 11 (maqueta aprobada por
 * Iván el 08-12), los mismos que los tokens `--instrument-*` de `tokens.css` (lo comprueba un test).
 * Se escriben en sRGB; `three` los pasa a lineal.
 */
export const PALETTE = {
  /**
   * El cuerpo: aluminio lacado en marfil casi neutro, algo más oscuro que el fondo de la página
   * (revisión de estrategia, punto 5: `#e4ddcc` se veía amarillento).
   */
  body: '#e9e4d6',
  /** El vinilo, casi negro y mate (con surcos). */
  vinyl: '#121211',
  /** El plato, el zócalo y las patas: grafito. */
  graphite: '#2c2c2a',
  /** La etiqueta del disco y la arandela del brazo: papel marfil. */
  label: '#ece5d3',
  /** La marca de la etiqueta, que da una vuelta por compás: casi del color del papel. */
  labelMark: '#cfc6b2',
  /** La etiqueta con una canción puesta (fase 12): cobalto, con su marca en crema. */
  labelSong: '#2544db',
  labelSongMark: '#f4f0e6',
  /** Aluminio torneado: diales, brazo, eje y rueda. */
  aluminium: '#c8cbcf',
  aluminiumRoughness: 0.3,
  /** Las teclas: cobalto, como la acción de la web. */
  key: '#2544db',
  /** El fieltro del brazo. */
  felt: '#6b6965',
  /** La pantalla de puntos: casi negra, con los puntos en ámbar (`--color-screen`, `--color-phosphor`). */
  screen: '#14100b',
  phosphor: '#ffab40',
  /** Los pilotos de las capas encendidos (`--instrument-led-on`), en la raya de su dial. */
  pilot: '#5ee08a',
  /** Un sonido en cola (`--instrument-led-pending`). */
  warning: '#eec469',
  ledRecord: '#f23a2a',
  /** El anillo de luz de la capa elegida: el ámbar de la pantalla. */
  selection: '#ffab40',
  /** Los huecos: las juntas, las camas de las teclas, el marco de la pantalla, las ranuras. */
  recess: '#1a1815',
  /** La placa de dentro, que solo se ve al despiezar. */
  board: '#1f2b24',
  /** Lo impreso en la cubierta («TORNO» y los números) y la raya de los diales (`--instrument-ink`). */
  ink: '#57534c',
  /** Los iconos de las teclas, sobre el cobalto. */
  keyInk: '#f4f0e6',
  /** El anillo de luz del control enfocado o bajo el puntero (`--instrument-focus`), con su halo crema. */
  focus: '#2544db',
  focusHalo: '#f4f0e6',
} as const;
