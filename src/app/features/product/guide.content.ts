import detalle from '../../../images/detalle.webp' with { loader: 'file' };
import { siteUrl } from '../../core/site-url';
import type { ControlId } from '../../instrument';
import type { Shot } from '../../scene';

/**
 * Unas teclas y lo que hacen, en la línea de atajos de cada control: cada tecla en su `kbd`,
 * juntas (`combo`: una y otra a la vez) o como alternativas.
 */
export interface GuideKey {
  readonly keys: readonly string[];
  readonly combo?: boolean;
  readonly text: string;
}

export interface GuideEntry {
  readonly title: string;
  /** Dónde está en el aparato (el rótulo del panel, fase 11). */
  readonly place: string;
  readonly text: string;
  readonly keys: readonly GuideKey[];
  /** El control que señala «Ver en el instrumento». */
  readonly control: ControlId;
  /** Un encuadre de «Tocar» en lugar del de cerca (las capas, que son cuatro diales). */
  readonly shot?: Shot;
}

/**
 * «Conoce tu instrumento» (PLAN fase 7): la guía de los controles. Los gestos y las teclas son los
 * del modelo del instrumento (`instrument/`). Revisados por Iván (05-11). Pendientes de revisar: de
 * la fase 11 («Marfil»), el titular, la leyenda, la pista, el sitio de cada control (`place`) y el
 * tempo, que ya no dice «el grande de detrás»; de la 12, «Canciones» (con ella son diez), y lo que
 * cambia con una canción en el disco, el brazo y la sesión.
 */
export const GUIDE_CONTENT = {
  reviewed: false,
  /** El rótulo del titular: el nombre de la sección. */
  title: 'Conoce tu instrumento',
  /** El titular, una frase por renglón; la última, en cobalto. */
  headline: ['Pulsa', 'y suena.'],
  /** La leyenda de las pestañas. */
  pick: 'Elige un control. Mira qué hace.',
  hint: 'Con el ratón, el dedo o el teclado: las flechas giran, Intro pulsa y Mayús + Intro mantiene.',
  /** El rótulo de cada panel: dónde está el control en el aparato. */
  where: (index: number, place: string) =>
    `T—01 / ${String(index + 1).padStart(2, '0')} · ${place}`,
  /** La imagen: un render del motor en su vista de detalle (`scripts/render-poster.mjs`). */
  image: {
    src: siteUrl(detalle),
    width: 1152,
    height: 864,
    alt: 'De cerca: el dial grande del tempo, moleteado, la pantalla de puntos ámbar y las tres teclas cobalto de grabar, reproducir y deshacer.',
  },
  intro:
    'Diez cosas y ya lo tocas. «Ver en el instrumento» te lleva a cada control: la cámara viaja hasta él y lo señala, sin que suene nada.',
  show: 'Ver en el instrumento',
  /** El nombre accesible del botón: dice qué control. */
  showLabel: (title: string) => `Ver en el instrumento: ${title.toLowerCase()}`,
  entries: [
    {
      title: 'Reproducir y pausar',
      place: 'La tecla de reproducir',
      text: 'Pulsa la tecla de reproducir para que suenen las capas y otra vez para pausar. Mantenla pulsada para parar y volver al principio. La primera vez, la capa 1 arranca con una batería.',
      keys: [
        { keys: ['Espacio'], text: 'reproduce o pausa' },
        { keys: ['Mayús', 'Intro'], combo: true, text: 'en la tecla, mantener' },
      ],
      control: 'play',
    },
    {
      title: 'Grabar',
      place: 'La tecla de grabar',
      text: 'Pulsa la tecla de grabar para grabar con el micrófono en la capa elegida, y otra vez para cerrar la toma. Si la capa ya suena, lo que grabes se suma. Deshacer quita la última toma; mantenlo pulsado para rehacer.',
      keys: [
        { keys: ['R'], text: 'graba' },
        { keys: ['Z'], text: 'deshace' },
      ],
      control: 'record',
    },
    {
      title: 'Mezclar las capas',
      place: 'Los cuatro diales',
      text: 'Cada capa tiene su dial: gíralo para subir o bajar su nivel, púlsalo para elegirla y mantenlo pulsado para silenciarla. Su piloto dice si tiene sonido.',
      keys: [
        { keys: ['1–4'], text: 'eligen la capa' },
        { keys: ['↑', '↓'], text: 'en el dial, el nivel' },
      ],
      control: 'layer-0',
      shot: 'capas',
    },
    {
      title: 'Tempo',
      place: 'El dial principal',
      text: 'Gira el dial principal, el grande: de 40 a 240\u00a0BPM. Velocidad y tono cambian juntos, como en un tocadiscos.',
      keys: [
        { keys: ['↑', '↓'], text: 'de uno en uno' },
        { keys: ['Mayús'], text: 'con la flecha, de diez en diez' },
      ],
      control: 'main',
    },
    {
      title: 'El disco',
      place: 'El disco',
      text: 'Mantén el disco para congelar la capa elegida y arrástralo hacia delante o hacia atrás: una vuelta es un compás. Al soltarlo, la capa vuelve a su sitio en el tiempo. Una canción, en cambio, sigue desde donde la sueltes; si suenan bucles, salta a compases enteros para ir con ellos.',
      keys: [{ keys: ['Espacio'], text: 'en el disco, mantenerlo' }],
      control: 'disc',
    },
    {
      title: 'El brazo',
      place: 'El brazo',
      text: 'Desliza el brazo para filtrar la capa o la canción elegida: hacia el centro del disco, más apagada. En el otro extremo, sin filtro.',
      keys: [{ keys: ['←', '→'], text: 'en el brazo, moverlo' }],
      control: 'arm',
    },
    {
      title: 'Ajustes del bucle',
      place: 'El dial principal · Bucle',
      text: 'Pulsa el dial principal y entra en BUCLE: la duración de la toma (libre o de 1, 2 o 4\u00a0compases), la cuenta previa, el metrónomo, el reverso y el panorama de la capa, y marcar el tempo con pulsaciones.',
      keys: [
        { keys: ['Intro'], text: 'en el dial, entra' },
        { keys: ['Esc'], text: 'vuelve atrás' },
      ],
      control: 'main',
    },
    {
      title: 'Sonidos',
      place: 'El dial principal · Sonido',
      text: 'En SONIDO hay doce bucles propios: tres baterías, tres bajos, tres acordes y tres texturas. Recorrer la lista no cambia nada; el que eliges entra al empezar el compás siguiente.',
      keys: [{ keys: ['Intro'], text: 'en el dial, elige' }],
      control: 'main',
    },
    {
      title: 'Canciones',
      place: 'El dial principal · Canción',
      text: 'En CANCIÓN, o con «Poner una canción», elige una de las seis o un archivo tuyo. Suena con tus capas, y el disco y el brazo pasan a moverla. Cuando acabe, elígela otra vez o pon REPETIR en SÍ. Un archivo tuyo va a su velocidad. Para que siga el tempo, márcalo con pulsaciones en MARCAR TEMPO; después, pulsa MARCAR EL 1 justo al empezar un compás.',
      keys: [
        { keys: ['0'], text: 'elige la canción' },
        { keys: ['1–4'], text: 'vuelven a una capa' },
      ],
      control: 'main',
    },
    {
      title: 'Sesión',
      place: 'El dial principal · Sesión',
      text: 'En SESIÓN guardas y abres tu proyecto (un archivo .torno), exportas la mezcla en WAV o una pista por capa, borras una capa o empiezas de cero. Si la canción es un archivo tuyo, no va dentro: te lo pide al abrirlo. Todo se queda en tu equipo.',
      keys: [{ keys: ['Intro'], text: 'en el dial, entra' }],
      control: 'main',
    },
  ] as readonly GuideEntry[],
} as const;
