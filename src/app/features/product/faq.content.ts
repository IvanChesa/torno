/**
 * Las preguntas frecuentes (PLAN fase 7). Las siete de entonces, revisadas por Iván (05-11); en la
 * fase 11 («Marfil») llegan el titular y tres preguntas de la maqueta (instalar, el tocadiscos y el
 * código abierto), y en la 13, instalarlo como aplicación y tocar sin conexión. Las cuatro, pendientes
 * de revisar.
 */
export const FAQ_CONTENT = {
  reviewed: false,
  kicker: 'Antes del primer bucle',
  title: 'Unas buenas preguntas.',
  items: [
    {
      question: '¿Tengo que instalar algo?',
      answer:
        'No. Torno se toca en el navegador, en el ordenador o en el móvil: ábrelo y pulsa reproducir. Si lo quieres a mano, el menú de muchos navegadores deja instalarlo como una aplicación, en su propia ventana.',
    },
    {
      question: '¿Funciona sin conexión?',
      answer:
        'Sí. La primera vez que lo tocas, a los pocos segundos, tu navegador guarda los archivos de la web: desde entonces se abre, suena y graba sin red. Cuando hay conexión, se abre siempre la última versión.',
    },
    {
      question: '¿Es un tocadiscos?',
      answer:
        'Se le parece, pero no lee discos: el disco agarra el tiempo de una capa y el brazo filtra su sonido. Es un instrumento de bucles.',
    },
    {
      question: '¿Se sube mi audio a algún sitio?',
      answer:
        'No. Todo pasa en tu navegador: ni el micrófono, ni lo que grabas, ni tus proyectos salen de él. La página no usa cookies ni analítica, y no hace peticiones a nadie más.',
    },
    {
      question: '¿Necesito auriculares?',
      answer:
        'Para escuchar, no. Para grabar encima de lo que suena, sí: sin ellos, el micrófono recoge también los altavoces. Mejor con cable, porque los inalámbricos añaden mucho retraso.',
    },
    {
      question: '¿Funciona en el móvil?',
      answer:
        'Sí. El aparato se encuadra para la pantalla pequeña y la zona de toque de cada control mide 44\u00a0píxeles como poco, salvo la de la tecla de reproducir: va entre las otras dos y es más estrecha. La página se desplaza por encima de él con el dedo. En un iPhone todavía no se ha probado a fondo.',
    },
    {
      question: '¿Y sin 3D, o con un lector de pantalla?',
      answer:
        'Cada control es un elemento de la página con su nombre y su valor: se toca igual con el teclado o con un lector de pantalla. Si el navegador no puede mostrar el 3D, aparece el instrumento en plano, con los mismos controles.',
    },
    {
      question: '¿Puedo guardar lo que hago?',
      answer:
        'Sí. La sesión se guarda sola en este navegador, y en el menú SESIÓN puedes guardarla en un archivo .torno, exportar la mezcla en WAV de 24\u00a0bits o una pista por capa.',
    },
    {
      question: '¿De dónde salen los sonidos?',
      answer:
        'Del propio código: los doce bucles se sintetizan en tu navegador, siempre igual, en re menor y a 90\u00a0BPM. No hay muestras de nadie ni audio generado por inteligencia artificial.',
    },
    {
      question: '¿Por qué cambia el tono al cambiar el tempo?',
      answer:
        'Porque Torno cambia la velocidad, como un tocadiscos: más rápido, más agudo. Es una decisión: así el sonido no se deforma.',
    },
    {
      question: '¿Es de código abierto?',
      answer:
        'Sí: el código tiene licencia MIT. La marca, los textos de la web y las imágenes quedan fuera.',
    },
  ],
} as const;
