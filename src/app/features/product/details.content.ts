/**
 * Textos de «Los detalles» («Marfil», fase 11): tres columnas, adaptadas de la maqueta a lo que hace
 * el instrumento (la guía y el modelo). «Despiezar el instrumento» y su alternativa son los
 * revisados por Iván (05-11); lo demás espera su revisión.
 */
export const DETAILS_CONTENT = {
  reviewed: false,
  kicker: 'Cada cosa en su sitio',
  /** El titular, una frase por renglón; la última, en cobalto. */
  title: ['Los detalles', 'hablan solos.'],
  columns: [
    {
      title: 'Un objeto, no una app.',
      text: 'Aluminio marfil, diales moleteados y teclas cobalto. Pocas piezas, cada una con su trabajo, y todas se tocan: con el ratón, con el dedo o con el teclado.',
      caption: 'Cuerpo · aluminio marfil',
    },
    {
      title: 'La mano sobre el tiempo.',
      text: 'El disco da una vuelta por compás. Agárralo y la capa elegida se congela; arrástralo y suena hacia delante o hacia atrás. Al soltarlo, vuelve a su sitio, y las otras capas no se paran.',
      caption: 'Disco · tiempo y giro',
    },
    {
      title: 'Un brazo con otro oficio.',
      text: 'El brazo no lee surcos: filtra. Llévalo hacia el centro del disco y la capa elegida suena más apagada; en el otro extremo, limpia. Acaba en un fieltro, no en una aguja.',
      caption: 'Brazo · filtro',
    },
  ],
  explode: 'Despiezar el instrumento',
  /** Sin el 3D (o sin WebGL) no hay piezas que separar: lo dice en lugar del botón. */
  noExplode: 'Despiézalo en el 3D, en un navegador con WebGL.',
} as const;
