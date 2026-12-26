/**
 * Niveles de calidad del 3D (PLAN §4.6 y §5): lo que se pinta por píxel CSS, los segmentos de las
 * piezas torneadas y el tamaño del entorno y de las texturas. Lógica pura, sin `three`: se prueba en
 * Node. Los cantos se suavizan siempre, en todos los niveles, con MSAA: si no cabe en la memoria de
 * una vez, por franjas (`output.ts`).
 *
 * El nivel inicial sale del dispositivo (el escritorio empieza en alto y el móvil en bajo, como
 * mide §5) y **solo baja**, nunca sube solo: si los FPS no llegan mientras algo se mueve, pasa a uno
 * que alivie (`lighterQuality`). Subir y bajar en bucle sería peor que quedarse abajo.
 */

export type QualityLevel = 'low' | 'medium' | 'high';

export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'medium', 'high'];

export interface QualitySettings {
  /** Lo más que se pinta por píxel CSS. */
  readonly maxPixelRatio: number;
  /**
   * Lo que puede ocupar el lienzo, en MB: lo que dejan las texturas, la geometría y el entorno del
   * nivel (35 MB en alto y 11 en bajo, medidos) hasta su presupuesto (PLAN §5: 96 y 48). En medio,
   * como en alto: con menos, los mismos píxeles irían en más franjas, y bajar de nivel no aliviaría.
   */
  readonly maxCanvasMb: number;
  /** Segmentos alrededor de las piezas torneadas grandes (cuerpo, disco) y de las pequeñas. */
  readonly roundSegments: number;
  readonly smallSegments: number;
  /** Lado de cada cara del entorno (PMREM). */
  readonly environmentSize: number;
  /** Lado de la textura de la cubierta impresa (rótulos y escalas). */
  readonly printSize: number;
  /** Lado de las texturas en mosaico de la cerámica (grano, rugosidad y poros). */
  readonly grainSize: number;
  /** FPS por debajo de los que se baja de nivel (`0`: no hay nivel más bajo). */
  readonly minFps: number;
}

export const QUALITY: Readonly<Record<QualityLevel, QualitySettings>> = {
  low: {
    maxPixelRatio: 1.25,
    maxCanvasMb: 36,
    roundSegments: 72,
    smallSegments: 24,
    environmentSize: 64,
    printSize: 1024,
    grainSize: 256,
    minFps: 0,
  },
  medium: {
    maxPixelRatio: 1.5,
    maxCanvasMb: 60.8,
    roundSegments: 112,
    smallSegments: 36,
    environmentSize: 128,
    printSize: 1024,
    grainSize: 512,
    minFps: 40,
  },
  high: {
    maxPixelRatio: 2,
    maxCanvasMb: 60.8,
    roundSegments: 160,
    smallSegments: 48,
    environmentSize: 256,
    printSize: 2048,
    grainSize: 512,
    minFps: 50,
  },
};

/** Lo que se sabe del dispositivo antes de crear el contexto. */
export interface DeviceHints {
  /** Puntero grueso (táctil) como principal: un móvil o una tableta. */
  readonly coarsePointer: boolean;
  /** `navigator.hardwareConcurrency` (0 si no se sabe). */
  readonly cores: number;
  /** `navigator.deviceMemory` en GB (0 si no se sabe). */
  readonly memoryGb: number;
  /** El usuario pide ahorrar datos (`navigator.connection.saveData`). */
  readonly saveData: boolean;
}

/** El nivel con el que se empieza. */
export function initialQuality(device: DeviceHints): QualityLevel {
  if (device.saveData || device.coarsePointer) return 'low';
  const weak =
    (device.cores > 0 && device.cores < 4) || (device.memoryGb > 0 && device.memoryGb < 4);
  return weak ? 'medium' : 'high';
}

/** Las muestras del MSAA: las del lienzo en los navegadores. Cualquier tarjeta con WebGL 2 las da. */
export const MSAA_SAMPLES = 4;

/**
 * Las franjas, como mucho: un 5K a 2× necesita 35 para pintar todos sus píxeles. Con cada una se
 * vuelve a recorrer la escena.
 */
const MAX_STRIPS = 36;

/** Cómo se pinta el lienzo. */
export interface CanvasPlan {
  /** Los píxeles por píxel CSS. */
  readonly pixelRatio: number;
  /** En cuántas franjas (`SceneOutput`). */
  readonly strips: number;
}

/**
 * Cómo se pinta el lienzo en un nivel: con los píxeles de la pantalla, hasta el tope del nivel, y en
 * las franjas que hagan falta para que quepa en su memoria. En la página, de una vez; a pantalla
 * completa, en 3 en un portátil de 1440 × 900 a 2× y en 7 en un 4K al 100 %.
 *
 * Si ni con todas cabe (de un 6K en adelante), se pinta algo menos, pero no por debajo de un píxel
 * por píxel CSS: estirar píxeles tan grandes se ve borroso. Por eso un 4K al 100 % en el nivel bajo
 * se pasa un poco.
 */
export function canvasPlan(
  level: QualityLevel,
  devicePixelRatio: number,
  { width, height }: { readonly width: number; readonly height: number },
): CanvasPlan {
  const { maxPixelRatio, maxCanvasMb } = QUALITY[level];
  const wanted = devicePixelRatio > 1 ? Math.min(devicePixelRatio, maxPixelRatio) : 1;
  const bytes = (strips: number) => drawingBufferBytes(width * wanted, height * wanted, strips);
  const limit = maxCanvasMb * 2 ** 20;
  let strips = 1;
  while (strips < MAX_STRIPS && bytes(strips) > limit) strips++;
  // Lo que hay que encoger cada lado: la memoria crece con el producto de los dos.
  const scale = Math.min(1, Math.sqrt(limit / bytes(strips)));
  return { pixelRatio: Math.max(1, wanted * scale), strips };
}

/**
 * Las filas de cada franja. Pares: la tarjeta decide en bloques de 2 × 2 píxeles qué mipmap toca, y
 * con los bloques en el mismo sitio sale lo mismo que de una vez.
 */
export function stripRows(height: number, strips: number): number {
  return strips > 1 ? 2 * Math.ceil(height / strips / 2) : height;
}

/**
 * El nivel al que bajar cuando los FPS no llegan: el primero de debajo que no cueste más, o `null`.
 * A pantalla completa, en una pantalla muy grande a 1×, todos pintan los mismos píxeles, y el bajo,
 * con menos memoria, en muchas más franjas (en un 4K al 100 %, 36 en vez de 7): iría peor.
 */
export function lighterQuality(
  level: QualityLevel,
  devicePixelRatio: number,
  size: { readonly width: number; readonly height: number },
): QualityLevel | null {
  // A ojo: los píxeles que se pintan y las veces que se recorre la escena.
  const cost = (of: QualityLevel) => {
    const { pixelRatio, strips } = canvasPlan(of, devicePixelRatio, size);
    return pixelRatio ** 2 * strips;
  };
  const below = QUALITY_LEVELS.slice(0, QUALITY_LEVELS.indexOf(level)).reverse();
  return below.find((lower) => cost(lower) <= cost(level)) ?? null;
}

/** Fotogramas seguidos que se miden antes de decidir (unos 2 s a 60 fps). */
export const MONITOR_FRAMES = 120;
/** Un hueco mayor que este no es un fotograma lento: la pestaña estuvo oculta o en pausa. */
const MAX_FRAME_MS = 250;

/**
 * Vigila los FPS mientras el 3D pinta seguido (algo se mueve) y dice cuándo bajar de nivel. Solo
 * cuenta fotogramas consecutivos: entre dos animaciones no hay nada que medir.
 */
export class FrameMonitor {
  #level: QualityLevel;
  readonly #lighter: (level: QualityLevel) => QualityLevel | null;
  #frames = 0;
  #elapsed = 0;
  #last: number | null = null;

  /** `lighter`: el nivel que alivia a otro, si lo hay (`lighterQuality`). */
  constructor(level: QualityLevel, lighter: (level: QualityLevel) => QualityLevel | null) {
    this.#level = level;
    this.#lighter = lighter;
  }

  get level(): QualityLevel {
    return this.#level;
  }

  /** El nivel cambió por otra vía (a mano): se empieza a medir de cero. */
  reset(level: QualityLevel): void {
    this.#level = level;
    this.#frames = 0;
    this.#elapsed = 0;
    this.#last = null;
  }

  /** Se dejó de pintar seguido: el siguiente fotograma no cuenta el hueco. */
  pause(): void {
    this.#last = null;
  }

  /**
   * Un fotograma pintado en `time` (ms). Devuelve el nivel al que hay que bajar, o `null` si los FPS
   * llegan o no hay ninguno que alivie.
   */
  frame(time: number): QualityLevel | null {
    const last = this.#last;
    this.#last = time;
    if (last === null) return null;
    const delta = time - last;
    if (delta <= 0 || delta > MAX_FRAME_MS) return null;
    this.#frames++;
    this.#elapsed += delta;
    if (this.#frames < MONITOR_FRAMES) return null;
    const fps = (1000 * this.#frames) / this.#elapsed;
    this.#frames = 0;
    this.#elapsed = 0;
    if (fps >= QUALITY[this.#level].minFps) return null;
    const lower = this.#lighter(this.#level);
    if (lower) this.reset(lower);
    return lower;
  }
}

// --- Memoria de vídeo estimada (PLAN §5: ≤ 96 MB en alto, ≤ 48 MB en bajo) ------------------------

/** Una textura: su lado, bytes por texel y si lleva mipmaps (un tercio más). */
export interface TextureSize {
  readonly width: number;
  readonly height: number;
  readonly bytesPerTexel: number;
  readonly mipmaps: boolean;
}

export function textureBytes({ width, height, bytesPerTexel, mipmaps }: TextureSize): number {
  const base = width * height * bytesPerTexel;
  return mipmaps ? Math.round((base * 4) / 3) : base;
}

/**
 * El lienzo (el que se ve y el de detrás) y el destino en el que se pinta cada franja (`SceneOutput`):
 * su color y su profundidad, y otra vez los dos por cada muestra. A 4 bytes por píxel cada uno.
 */
export function drawingBufferBytes(width: number, height: number, strips: number): number {
  return 4 * width * (2 * height + (2 + 2 * MSAA_SAMPLES) * stripRows(height, strips));
}
