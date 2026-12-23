/**
 * El titular y la entradilla de «Anatomía de un bucle», aparte del resto de sus textos
 * (`loop-anatomy.content.ts`): son los que la portada enseña mientras llega la sección, y así los
 * demás viajan con ella y no en el JS inicial (fase 13). Adaptados de la maqueta: pendientes de
 * revisar.
 */
export const LOOP_ANATOMY_INTRO = {
  reviewed: false,
  /** El rótulo del titular: el nombre de la sección. */
  kicker: 'Anatomía de un bucle',
  /** El titular, una frase por renglón; la última, en cobalto. */
  title: ['Tu sonido.', 'Tu manera.'],
  intro:
    'Empieza con un ritmo. Tararea algo encima. Añade un bajo y luego una textura. Cada sonido se repite en su capa, y juntos se convierten en tu bucle.',
} as const;
