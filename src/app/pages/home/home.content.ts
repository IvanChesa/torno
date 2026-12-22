/**
 * Textos de la portada. Los del instrumento (su región, el póster y los avisos sin 3D) son los
 * revisados por Iván (05-11; docs/ESTILO.md). El titular, el rótulo, la nota y la franja son de
 * «Marfil» (fase 11, adaptados de la maqueta) y esperan su revisión.
 */
export const HOME_CONTENT = {
  reviewed: false,
  /** La marca, delante del titular solo para los lectores de pantalla (no se traduce). */
  brand: 'Torno',
  eyebrow: 'T—01 / El torno de bucles',
  /** El titular, una frase por renglón; la última, en cobalto. */
  title: ['Modela.', 'Toca.', 'Repite.'],
  lead: 'Un instrumento de bucles de cuatro capas. Y este se toca de verdad.',
  play: 'Tocar el torno',
  guide: 'Cómo se toca',
  /** Los rótulos de debajo de los botones. */
  notes: ['Doce bucles propios', 'Micrófono opcional', 'Nada sale de tu equipo'],
  /** La nota del teclado: nada suena solo. Las teclas van en `kbd`. */
  note: {
    before: 'Nada suena hasta que tocas. Con el foco en el instrumento,',
    play: 'Espacio',
    middle: 'reproduce y',
    help: '?',
    after: 'enseña los atajos.',
  },
  /** La franja de debajo de la portada: lo esencial, en cuatro rótulos. */
  strip: [
    'Hecho para las manos',
    'Cuatro capas, un solo reloj',
    'Un disco para el tiempo',
    'Un brazo para el timbre',
  ],
  instrument: {
    /** El nombre de la región del instrumento (no se ve: el titular está al lado). */
    label: 'El instrumento',
    poster: 'Torno, el instrumento, visto de frente.',
    /** Sin WebGL, o si el 3D se detiene y no vuelve, el plato HTML en su lugar (fase 8). */
    fallback: {
      webgl:
        'Este navegador no puede mostrar el 3D: aquí tienes el instrumento sin él, con los mismos controles.',
      context:
        'El 3D se ha detenido y no ha vuelto: sigue tocando aquí, sin él. Lo que suena no ha parado.',
    },
  },
} as const;
