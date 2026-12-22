/**
 * Textos del cierre de la portada. Los enlaces y compartir son los revisados por Iván (05-11); el
 * cierre cobalto de «Marfil» (fase 11: el rótulo, el titular, la frase, las tres cifras y los dos
 * botones) espera su revisión. Las cifras son hechos del instrumento, no mediciones: cuatro capas,
 * doce bucles y ninguna cookie (lo comprueba un e2e).
 */
export const CLOSING_CONTENT = {
  reviewed: false,
  kicker: 'Todo empieza con una vuelta',
  /** El titular, una frase por renglón (sin cobalto: va sobre el cobalto). */
  title: ['Pon el torno', 'a girar.'],
  text: 'Una pieza de portafolio que se toca. Ábrela, haz un bucle y llévatelo en WAV.',
  stats: [
    { value: '4', label: 'capas', detail: 'sonando a la vez' },
    { value: '12', label: 'bucles propios', detail: 'sintetizados en tu equipo' },
    { value: '0', label: 'cookies', detail: 'y 0 peticiones a terceros' },
  ],
  play: 'Tocar ahora',
  code: 'Ver el código abierto',
  about: 'Cómo está hecho',
  contact: 'Escribe a Iván',
  share: 'Compartir',
  /** Lo que se comparte (con el menú del sistema, si lo hay). */
  shareText: 'Torno: un instrumento de bucles de cuatro capas que se toca en el navegador.',
  copied: 'Enlace copiado.',
  /** Sin menú del sistema ni portapapeles: el enlace, para copiarlo a mano. */
  manual: (url: string) => `Copia el enlace: ${url}`,
} as const;
