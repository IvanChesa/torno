import despiece from '../../../images/despiece.webp' with { loader: 'file' };
import { siteUrl } from '../../core/site-url';

/**
 * La ficha técnica (PLAN fase 7): solo cifras **medidas**, cada una con cómo se midió y el informe
 * donde está el detalle (docs/ESTILO.md §5). Todas se han medido en el PC de desarrollo. Revisados
 * por Iván (05-11); en la fase 10 solo cambia la cifra del peso, medida otra vez. En la fase 11
 * («Marfil») llegan el titular, el enlace al repositorio y la imagen despiezada (pendientes de
 * revisar), y se miden otra vez, con el aparato, las fuentes y las imágenes nuevas, los FPS y el
 * peso de la primera visita (informe de la fase 11, §6). En la fase 12, con las canciones, se miden
 * otra vez el peso y la CPU, sin canción y con ella, y se aclara que la memoria de las capas va sin
 * canción.
 */
export interface SpecRow {
  readonly name: string;
  readonly value: string;
  readonly how: string;
  /** El informe de la fase donde está la medición (`docs/informes/fase-N.md`). */
  readonly phase: number;
}

const ROWS: readonly SpecRow[] = [
  {
    name: 'Frecuencia de muestreo',
    value: '48\u00a0kHz',
    how: 'La del dispositivo, sin forzarla: el audio se procesa a la de la tarjeta de sonido, sin remuestrear. Medida con Chromium en el PC de desarrollo.',
    phase: 7,
  },
  {
    name: 'Capas',
    value: '4 · 3 deshacer',
    how: 'Cuatro capas de hasta 60\u00a0s con tres estados de deshacer cada una. En el peor caso, y sin canción, 195,8\u00a0MB de memoria a 48\u00a0kHz, contados por el propio núcleo.',
    phase: 1,
  },
  {
    name: 'Del gesto al audio',
    value: '0,4–4,3\u00a0ms',
    how: 'Del evento del navegador al mensaje que llega al hilo de audio, con el 3D pintando: mediana de 0,4\u00a0ms con una tecla y de 3,9\u00a0ms arrastrando un dial.',
    phase: 6,
  },
  {
    name: 'Primer sonido',
    value: '10–15\u00a0ms',
    how: 'De pulsar a la primera muestra en la salida, con el motor cargado, en 20 medidas con Chromium sin interfaz. Sin contar la latencia del dispositivo, que va aparte.',
    phase: 2,
  },
  {
    // Revisión del bloque E, #2: la cifra por red, tal como se mide (informe de la fase 8, §6).
    name: 'Primer toque de la visita',
    value: '205–225\u00a0ms',
    how: 'En una visita nueva y por red: tres segundos con el instrumento a la vista (el primer sonido se prepara solo, en silencio) y un toque en reproducir, hasta que sale por los altavoces. Incluye arrancar el audio del dispositivo (unos 66\u00a0ms) y la latencia de salida. Con Chromium en el PC de desarrollo; los toques siguientes van como en la fila anterior.',
    phase: 8,
  },
  {
    name: 'Latencia de salida',
    value: '50\u00a0ms',
    how: 'Lo que añaden el navegador y el sistema hasta los altavoces (10 + 40\u00a0ms), en el PC de desarrollo.',
    phase: 7,
  },
  {
    name: 'Toma alineada',
    value: '0,04\u00a0ms',
    how: 'Tras calibrar con clics, una toma grabada de la propia salida, retrasada 20\u00a0ms, cae a 2 muestras de su sitio.',
    phase: 2,
  },
  {
    // Medida otra vez en la fase 12, con la pista de la canción en el núcleo (en la 7, 218–232× y 35×
    // en el peor caso, que entonces no la llevaba).
    name: 'CPU del audio',
    value: '204–233×',
    how: 'El núcleo con 4\u00a0capas, filtros y limitador, frente al tiempo real: 60\u00a0s de audio a 48\u00a0kHz, en tres ejecuciones, en el PC de desarrollo. Con una canción encima, 168–182×. En el peor caso, a 240\u00a0BPM y con la canción a ocho veces su velocidad, 31–33×.',
    phase: 12,
  },
  {
    name: 'Fotogramas por segundo',
    value: '144\u00a0fps',
    how: 'El 3D en el escritorio (RTX 3060), en los tres niveles de calidad: la frecuencia de la pantalla. Sin nada que mover, 0\u00a0fps.',
    phase: 11,
  },
  {
    // Medida otra vez en la fase 13, con las dos fases juntas: el motor de las canciones, la guía de
    // la primera visita y lo que hace falta para instalarlo (en la fase 11, 536 kB · 1,36 MB; en la
    // 10, 579 kB · 1,39 MB).
    name: 'Peso de la primera visita',
    value: '546\u00a0kB · 1,47\u00a0MB',
    how: 'Todo lo que se descarga para ver la portada, en bruto: sin el 3D y con él. El 3D se genera con código, sin modelos ni texturas que descargar.',
    phase: 13,
  },
];

export const SPEC_SHEET_CONTENT = {
  reviewed: false,
  /** El rótulo del titular: el nombre de la sección. */
  title: 'Ficha técnica',
  /** El titular, una frase por renglón; la última, en cobalto. */
  headline: ['Conoce', 'tu torno.'],
  intro:
    'Cifras medidas, no objetivos: cada una con cómo se midió y el informe donde está el detalle.',
  code: 'El código y los informes, en GitHub',
  /** La imagen: un render del motor despiezado, sobre el fondo de la banda (render-poster.mjs). */
  image: {
    src: siteUrl(despiece),
    width: 1120,
    height: 895,
    alt: 'Torno despiezado en capas, de abajo arriba: el zócalo grafito, la placa verde, el cuerpo marfil y, separados en el aire, el disco con su plato, el brazo, los diales de aluminio y las tres teclas cobalto.',
  },
  rows: ROWS,
  /** El enlace a cada informe, en el repositorio. */
  report: (phase: number) => `Informe de la fase ${phase}`,
} as const;
