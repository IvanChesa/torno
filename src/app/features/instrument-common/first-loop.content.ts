import type { FirstLoopCueId } from '../../instrument';

/**
 * «Tu primer bucle» (PLAN fase 13.a): los textos de la guía de la primera visita. Cada frase dice qué
 * tocar y qué pasa; los nombres del menú, en mayúsculas, como salen en la pantalla. Caben en dos
 * líneas en el escritorio y en tres en el móvil (`--stage-guide-height`); en los más estrechos (a 320
 * px, o tumbado), con las más largas la fila crece una. Pendientes de que los revise Iván.
 */
export const FIRST_LOOP_CONTENT = {
  reviewed: false,
  title: 'Tu primer bucle',
  /** Lo que se ve y lo que se oye del paso en el que va. */
  count: (step: number, total: number) => `${step} de ${total}`,
  step: (step: number, total: number) => `Paso ${step} de ${total}.`,
  skip: 'Saltar paso',
  close: 'Cerrar',
  /** El nombre accesible: en la chuleta hay otro «Cerrar». */
  closeLabel: 'Cerrar la guía',
  /** El botón de la chuleta de atajos. */
  open: 'Ver la guía «Tu primer bucle»',
} as const;

/** Una frase en tres partes: la de en medio, lo que hay que tocar, va destacada. */
export type FirstLoopText = readonly [before: string, target: string, after: string];

/** En vez de la del paso, si su control no se ve en el 3D: de cerca, girado o despiezado. */
export const FIRST_LOOP_AWAY: FirstLoopText = [
  'El control de este paso no se ve desde aquí. Pulsa ',
  '«Completo»',
  ' para ver el aparato entero.',
];

/** Lo que dice la guía en cada momento; `layer` es la capa de la que habla (1–4). */
export const FIRST_LOOP_CUES: Readonly<Record<FirstLoopCueId, (layer: number) => FirstLoopText>> = {
  'play-first': () => ['Pulsa la ', 'tecla de reproducir', '. La capa 1 arranca con una batería.'],
  play: () => ['Pulsa la ', 'tecla de reproducir', '. Otra vez, y se pausa.'],

  'pick-empty': (layer) => [`Elige la capa ${layer}, que está vacía: pulsa `, 'su dial', '.'],
  'open-menu': (layer) => [
    `La capa ${layer} está vacía. Pulsa el `,
    'dial principal',
    ', el grande, y ponle un sonido desde su menú.',
  ],
  'open-menu-change': (layer) => [
    `Las cuatro capas tienen sonido. Para cambiar el de la capa ${layer}, pulsa el `,
    'dial principal',
    ', el grande.',
  ],
  root: () => ['Este es el menú, y ya está en ', 'SONIDO', '. Pulsa otra vez el dial para entrar.'],
  'root-turn': () => ['Gira el dial hasta ', 'SONIDO', ' y púlsalo.'],
  'other-menu': () => [
    'Lo que buscas está en ',
    'SONIDO',
    '. Mantén pulsado el dial, o pulsa Esc, para volver atrás.',
  ],
  families: () => [
    'Gira el dial hasta ',
    'BAJO',
    ' y púlsalo. Para girar, arrastra hacia la derecha o usa las flechas.',
  ],
  family: () => ['', 'Pulsa el dial', ' para ver sus sonidos, o sigue girando.'],
  sounds: (layer) => ['Gira para elegir uno y ', 'pulsa el dial', `: se pone en la capa ${layer}.`],
  question: () => [
    'La pantalla pregunta antes de seguir. Gira para responder y ',
    'pulsa el dial',
    '.',
  ],
  queued: (layer) => ['Listo. ', `La capa ${layer}`, ' entra al empezar el compás siguiente.'],

  level: (layer) => [
    'Baja y sube el ',
    `dial de la capa ${layer}`,
    ': es su nivel. Arrastra en vertical o usa las flechas.',
  ],
  'level-menu': (layer) => [
    'Baja y sube el ',
    `dial de la capa ${layer}`,
    ': es su nivel. Para volver atrás en el menú, mantén pulsado el dial principal.',
  ],

  'pick-sounding': (layer) => [
    `El brazo filtra la capa elegida. Elige la capa ${layer}, que ya suena: pulsa `,
    'su dial',
    '.',
  ],
  shape: () => [
    'Desliza el ',
    'brazo',
    ' hacia el centro del disco: la capa suena más apagada. O arrastra el disco y mueve su tiempo.',
  ],
  'shape-song': () => [
    'Desliza el ',
    'brazo',
    ' hacia el centro del disco: la canción suena más apagada. O arrastra el disco y mueve su tiempo.',
  ],

  'record-pick': (layer) => [
    `Y si quieres, graba algo tuyo. Elige la capa ${layer}, que está vacía: pulsa `,
    'su dial',
    '.',
  ],
  record: () => [
    'Si quieres, graba algo tuyo: pulsa la ',
    'tecla de grabar',
    '. Te pedirá el micrófono; lo que grabes no sale de tu equipo.',
  ],
  'count-in': () => ['Suena la ', 'cuenta previa', '. Al terminar, empieza la toma.'],
  recording: () => ['Grabando. Pulsa otra vez la ', 'tecla de grabar', ' para terminar la toma.'],

  end: () => [
    'Ya tienes ',
    'tu primer bucle',
    '. En el menú, en SESIÓN, lo guardas o lo exportas. Esta guía sigue en «Atajos».',
  ],
  'end-empty': () => ['Hasta aquí la guía. Si quieres verla otra vez, está en ', '«Atajos»', '.'],
};
