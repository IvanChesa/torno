/**
 * Textos de «Anatomía de un bucle» (PLAN fase 7). Las capas, los botones y los avisos son los
 * revisados por Iván (05-11). En la fase 11 («Marfil») cambian la figura (cuatro filas en lugar de
 * cuatro anillos), y llegan el titular, los párrafos y los rótulos del panel, adaptados de la
 * maqueta: pendientes de revisar.
 */
export const LOOP_ANATOMY_CONTENT = {
  reviewed: false,
  /** El rótulo del titular: el nombre de la sección. */
  kicker: 'Anatomía de un bucle',
  /** El titular, una frase por renglón; la última, en cobalto. */
  title: ['Tu sonido.', 'Tu manera.'],
  intro:
    'Empieza con un ritmo. Tararea algo encima. Añade un bajo y luego una textura. Cada sonido se repite en su capa, y juntos se convierten en tu bucle.',
  more: 'Elige los sonidos en el dial principal o graba con el micrófono: con la latencia calibrada, la toma cae a dos muestras de su sitio. Escucha las capas una a una o juntas.',
  /** El enlace a la guía. */
  controls: 'Ver los controles',
  /** Los rótulos del panel. */
  panel: {
    title: 'Cuatro capas, un solo reloj',
    meta: '2 compases · 90\u00a0BPM',
    /** Los pulsos de los dos compases, encima de las ondas. */
    beats: ['1', '2', '3', '4', '5', '6', '7', '8'],
    together: 'Juntas',
    loop: 'Tu bucle.',
    foot: 'Una idea se repite. Cada capa nueva le da adónde ir.',
  },
  /** De la fila de arriba a la de abajo, como las capas de la 1 a la 4. */
  layers: [
    {
      id: 'alfar',
      role: 'Batería',
      name: 'Alfar',
      text: 'Bombo, caja y charles, con el pulso algo arrastrado.',
    },
    { id: 'raiz', role: 'Bajo', name: 'Raíz', text: 'Un bajo redondo que sigue los acordes.' },
    { id: 'olivo', role: 'Acordes', name: 'Olivo', text: 'Piano eléctrico cálido, sincopado.' },
    { id: 'cierzo', role: 'Textura', name: 'Cierzo', text: 'Viento: ruido que sopla y silba.' },
  ],
  listen: 'Escuchar',
  listenLabel: (role: string, name: string) => `Escuchar ${role.toLowerCase()}: ${name}`,
  listenAll: 'Escuchar las cuatro',
  stop: 'Parar',
  /** La figura, para los lectores de pantalla. */
  figure:
    'Las cuatro capas, una por fila, sobre los mismos dos compases: la forma de onda de cada sonido a lo largo del bucle. Los golpes de la batería, el bajo que sigue los acordes, los acordes sincopados y el viento continuo de la textura.',
  /** Lo que dice la región viva al sonar y al parar. */
  playing: (names: string) => `Suena: ${names}.`,
  stopped: 'Parado.',
  failed: 'No se ha podido escuchar. Toca otra vez.',
  standby: 'El instrumento está en reposo: despiértalo con su botón de reposo para escuchar.',
} as const;
