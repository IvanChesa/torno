/**
 * Textos del marco de la web (cabecera, pie y «Pausar movimiento»). Los de la fase 7 los revisó
 * Iván (05-11); los de «Marfil» (fase 11: la navegación nueva, «Hecho por», la llamada de la
 * cabecera, las columnas y la línea final del pie) salen de la maqueta y esperan su revisión.
 */
export const APP_CONTENT = {
  reviewed: false,
  skipLink: 'Saltar al contenido',
  homeLabel: 'Torno, inicio',
  navLabel: 'Principal',
  nav: { instrument: 'El aparato', idea: 'La idea', about: 'Sobre el proyecto' },
  /** «Hecho por Iván», con su nombre enlazado a su web. */
  by: 'Hecho por',
  byName: 'Iván',
  cta: 'Aprende los controles',
  /** El de la cabecera de toda la web (CLAUDE.md: «Pausar movimiento» en todas las animaciones). */
  pauseMotion: 'Pausar movimiento',
  reducedBySystem: 'Tu sistema ya pide menos movimiento: nada se mueve solo.',
  /** El lema del pie, en dos líneas. */
  tagline: ['Marfil, cobalto', 'y cuatro capas.'],
  privacy:
    'Sin cookies, sin analítica y sin peticiones a terceros. Tu audio no sale de tu navegador.',
  columns: {
    instrument: 'El aparato',
    making: 'Cómo está hecho',
    author: 'Iván Chesa',
  },
  links: {
    play: 'Tocarlo',
    controls: 'Los controles',
    details: 'Los detalles',
    spec: 'La ficha técnica',
    about: 'Sobre el proyecto',
    faq: 'Las preguntas',
    code: 'El código en GitHub',
    license: 'Licencia MIT',
  },
  authorPrefix: 'Un proyecto de',
  legalLabel: 'Legal',
  /** La línea de abajo del pie: la pieza, su origen y el autor. */
  series: 'T—01 · Marfil',
  credit: 'Inspirado en TAPE, de Ethan. Código, sonidos y modelo 3D propios.',
} as const;
