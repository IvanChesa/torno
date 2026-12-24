/**
 * Límites y valores del núcleo de audio (PLAN §4.4 y §5). Todo lo que el núcleo mide en muestras
 * se calcula a partir de estos segundos y de la frecuencia de muestreo del contexto.
 */

/** Capas del instrumento. */
export const LAYER_COUNT = 4;
/** Compás de 4/4. */
export const BEATS_PER_BAR = 4;

export const MIN_BPM = 40;
export const MAX_BPM = 240;
export const DEFAULT_BPM = 90;

/** Duración de una toma: 0 = libre; si no, compases. */
export const TAKE_BARS = [0, 1, 2, 4] as const;
export type TakeBars = (typeof TAKE_BARS)[number];

/** La toma libre se cierra sola a los 60 s. */
export const MAX_TAKE_SECONDS = 60;
/** Una capa no pasa de 60 s a su tempo nativo (la memoria del peor caso cuenta con ello). */
export const MAX_LAYER_SECONDS = 60;
/** Una toma libre más corta se descarta: casi siempre es una doble pulsación. */
export const MIN_FREE_TAKE_SECONDS = 0.25;
/** La cuenta previa dura al menos 4 pulsos y acaba en un límite de compás. */
export const COUNT_IN_BEATS = 4;

/**
 * La pista de la canción va aparte de las capas. En los comandos que valen para una capa o para ella
 * (volumen, filtro y disco), es el número que sigue a la última capa.
 */
export const SONG_TRACK = LAYER_COUNT;
/** Una canción dura como mucho 6 minutos. */
export const MAX_SONG_SECONDS = 360;
/** Letras de su nombre: lo más que puede medir el de un archivo en cualquier sistema. */
export const MAX_SONG_NAME = 255;
/**
 * Tempo propio de una canción. El de un archivo se marca a mano sobre lo que se oye, así que puede
 * salirse del dial; con 30 BPM como poco, la canción nunca se lee a más de 8 veces su velocidad.
 */
export const MIN_SONG_BPM = 30;
export const MAX_SONG_BPM = 480;
/**
 * La canción se guarda en páginas de 65 536 muestras estéreo de 16 bits (256 KiB, 1,37 s a 48 kHz):
 * llega a trozos según se renderiza o se lee, sin una reserva de decenas de MB de una vez.
 */
export const SONG_PAGE_FRAMES = 65_536;
/**
 * Lo más que dura una mezcla exportada con la canción: 8 minutos, 138 MB a 48 kHz. Solo se pasa una
 * muy larga con el tempo muy por debajo del suyo.
 */
export const MAX_SONG_MIX_SECONDS = 480;
/** Ganancia fija máxima con la que se iguala el volumen de un archivo propio. */
export const MAX_SONG_GAIN = 4;
/** Volumen de la canción al ponerla: deja sitio a los bucles que se tocan encima. */
export const DEFAULT_SONG_LEVEL = 0.8;

/** Estados que se pueden deshacer por capa (más el actual). */
export const UNDO_DEPTH = 3;

/** Suavizado de un polo de los parámetros que se mueven en directo. */
export const SMOOTHING_SECONDS = 0.01;
/** Fundido cruzado de los cambios de contenido: sonido en cola, reverso, toma y deshacer. */
export const CHANGE_FADE_SECONDS = 0.01;
/**
 * Fundido cruzado de la junta de una toma con lo que se grabó justo después. Con 10 ms, el salto de
 * un cruce de Δ = 2 (polaridad opuesta a fondo de escala) es de 0,0071 a 44,1 kHz: dentro de §5.
 */
export const JUNCTION_FADE_SECONDS = 0.01;
/** Fundido al soltar el disco y volver a la línea de tiempo. */
export const DISC_RELEASE_FADE_SECONDS = 0.015;
/** Fundido de la salida al reproducir, pausar y parar. */
export const TRANSPORT_FADE_SECONDS = 0.01;
/** La cabeza del disco sigue al ángulo con esta constante de tiempo (sin escalones). */
export const DISC_FOLLOW_SECONDS = 0.01;
/** Una vuelta del disco = un compás. */
export const DISC_BEATS_PER_TURN = BEATS_PER_BAR;
/** Vueltas del disco que se aceptan en `disc-move` (más allá se pierde la precisión). */
export const MAX_DISC_TURNS = 1e6;
/**
 * La voz del disco pasa por un filtro de continua de un polo: un disco quieto no suena (la cabeza
 * congelada daría una continua) y el sonido al arrastrarlo no cambia por encima de unos 30 Hz.
 */
export const DISC_DC_BLOCK_HZ = 10;

/** Techo del limitador: −0,3 dBFS. */
export const LIMITER_CEILING = 10 ** (-0.3 / 20);
/** Anticipación del limitador (también es su latencia). */
export const LIMITER_LOOKAHEAD_SECONDS = 0.001;
/** Recuperación del limitador. */
export const LIMITER_RELEASE_SECONDS = 0.08;

/** Corte del filtro con el brazo casi en el extremo exterior y en el interior. */
export const FILTER_OPEN_HZ = 18_000;
export const FILTER_CLOSED_HZ = 150;
/** El corte nunca pasa de esta fracción de la frecuencia de muestreo. */
export const FILTER_MAX_FRACTION = 0.45;

/** Ganancia de entrada del micrófono: 0–200 %. */
export const MAX_INPUT_GAIN = 2;
/** Latencia de ida y vuelta máxima que se compensa. */
export const MAX_LATENCY_SECONDS = 1;

/** Eventos hacia el hilo principal: como mucho 30 por segundo. */
export const STATUS_RATE_HZ = 30;
/** Avisos que caben entre dos eventos (el resto se descarta y se cuenta). */
export const NOTICE_CAPACITY = 16;
