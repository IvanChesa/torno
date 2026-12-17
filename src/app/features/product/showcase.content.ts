/**
 * Textos de la banda azul de la portada («Marfil», fase 11): el aparato visto desde arriba.
 * Adaptados de la maqueta; pendientes de revisar.
 */
export const SHOWCASE_CONTENT = {
  reviewed: false,
  kicker: 'Un objeto, no un dibujo',
  /** El titular, una frase por renglón; la última, en azul claro. */
  title: ['Bien desde', 'cualquier lado.'],
  /** El texto del sello que gira (decorativo: no llega a los lectores de pantalla). */
  badge: 'Torno · Marfil y cobalto · T—01 ·',
  /*
   * TODO(fase 11.f): la imagen es la de la maqueta (Gemini), de relleno, hasta el render del motor
   * con el mismo nombre y tamaño. El texto alternativo ya describe el aparato nuevo.
   */
  image: {
    src: '/img/cenital.webp',
    width: 1024,
    height: 1024,
    alt: 'Torno visto desde arriba sobre el azul: el cuerpo marfil, el disco negro con su etiqueta a la izquierda, el brazo, los cuatro diales numerados delante, el dial grande, la pantalla ámbar y las tres teclas cobalto.',
  },
  caption: [
    'Aluminio marfil · disco negro · teclas cobalto',
    'Gíralo con «Inspeccionar»: se deja mirar desde cualquier lado.',
  ],
} as const;
