/**
 * Las preguntas frecuentes (PLAN fase 7). Las siete de entonces, revisadas por Iván (05-11).
 * Pendientes de revisar: de la fase 11 («Marfil»), el titular y tres preguntas de la maqueta
 * (instalar, el tocadiscos y el código abierto); de la 12, «¿Puedo poner mi música?» y lo que dicen
 * de las canciones las del tocadiscos, lo que se sube, guardar y de dónde salen los sonidos; y de la
 * 13, instalarlo como aplicación y tocar sin conexión.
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
        'Se le parece, pero no lee discos: el disco agarra el tiempo de una capa o de una canción y el brazo filtra su sonido. Es un instrumento de bucles.',
    },
    {
      question: '¿Puedo poner mi música?',
      answer:
        'Sí. En «Poner una canción», elige «Tu archivo»: un MP3, WAV, M4A u OGG de hasta 6\u00a0minutos que tu navegador sepa leer. Suena con tus capas, y se abre aquí mismo, sin subirse a ningún sitio. Si vas a publicar la mezcla, que esa música sea tuya o tengas permiso.',
    },
    {
      question: '¿Se sube mi audio a algún sitio?',
      answer:
        'No. Todo pasa en tu navegador: ni el micrófono, ni lo que grabas, ni tus canciones, ni tus proyectos salen de él. El autoguardado se queda en este navegador, con una copia del archivo de tu canción, y se quita con «Borrar autoguardado». La página no usa cookies ni analítica, y no hace peticiones a nadie más.',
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
        'Sí. La sesión se guarda sola en este navegador, y en el menú SESIÓN puedes guardarla en un archivo .torno, exportar la mezcla en WAV de 24\u00a0bits o una pista por capa. La mezcla lleva los bucles y, si quieres, la canción entera. El .torno no lleva dentro el archivo de tu canción: te lo pide al abrirlo.',
    },
    {
      question: '¿De dónde salen los sonidos?',
      answer:
        'Del propio código: los doce bucles, en re menor y a 90\u00a0BPM, y las seis canciones se sintetizan en tu navegador, siempre igual. Candil, Ronda y Ribera son de Torno; las otras tres son arreglos propios de obras de dominio público, de Bach, Beethoven y Satie. No hay muestras de nadie ni audio generado por inteligencia artificial.',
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
