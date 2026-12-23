// Niveles de calidad del 3D (PLAN §4.6 y §5): el nivel inicial, el DPR, el MSAA, la bajada
// automática cuando los FPS no llegan y la memoria de vídeo estimada.
import { describe, expect, it } from 'vitest';
import {
  canvasPlan,
  drawingBufferBytes,
  FrameMonitor,
  initialQuality,
  lowerQuality,
  MONITOR_FRAMES,
  QUALITY,
  QUALITY_LEVELS,
  textureBytes,
  type DeviceHints,
} from './quality';

const DESKTOP: DeviceHints = {
  coarsePointer: false,
  cores: 8,
  memoryGb: 8,
  saveData: false,
};

/** Pasa `count` fotogramas de `ms` cada uno; devuelve el último nivel pedido (o `null`). */
function run(
  monitor: FrameMonitor,
  count: number,
  ms: number,
  start = 0,
): ReturnType<FrameMonitor['frame']> {
  let result: ReturnType<FrameMonitor['frame']> = null;
  let time = start;
  for (let i = 0; i <= count; i++) {
    const next = monitor.frame(time);
    if (next) result = next;
    time += ms;
  }
  return result;
}

describe('niveles', () => {
  it('cada nivel pinta menos que el de encima', () => {
    for (const key of [
      'maxPixelRatio',
      'roundSegments',
      'smallSegments',
      'environmentSize',
    ] as const) {
      const values = QUALITY_LEVELS.map((level) => QUALITY[level][key]);
      expect([...values].sort((a, b) => a - b)).toEqual(values);
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it('el escritorio empieza en alto; el móvil, el ahorro de datos y un PC flojo, más abajo', () => {
    expect(initialQuality(DESKTOP)).toBe('high');
    expect(initialQuality({ ...DESKTOP, coarsePointer: true })).toBe('low');
    expect(initialQuality({ ...DESKTOP, saveData: true })).toBe('low');
    expect(initialQuality({ ...DESKTOP, cores: 2 })).toBe('medium');
    expect(initialQuality({ ...DESKTOP, memoryGb: 2 })).toBe('medium');
    // Sin datos del dispositivo, no se castiga.
    expect(initialQuality({ ...DESKTOP, cores: 0, memoryGb: 0 })).toBe('high');
  });

  it('la densidad tiene un techo por nivel, y en la página cabe con MSAA', () => {
    // El aparato en la página: su caja no pasa de 637 × 510 px CSS en ninguna ventana.
    const page = { width: 637, height: 510, samples: 4 };
    expect(canvasPlan('high', 3, page)).toEqual({ pixelRatio: 2, samples: 4 });
    expect(canvasPlan('medium', 3, page)).toEqual({ pixelRatio: 1.5, samples: 4 });
    expect(canvasPlan('low', 3, page)).toEqual({ pixelRatio: 1.25, samples: 4 });
    expect(canvasPlan('high', 1.5, page)).toEqual({ pixelRatio: 1.5, samples: 4 });
    // Con la página alejada (menos de 1×) se pinta más de lo que se ve, como siempre.
    for (const density of [1, 0.5, 0]) {
      expect(canvasPlan('high', density, page)).toEqual({ pixelRatio: 1, samples: 4 });
    }
    // Sin tamaño aún, lo del nivel.
    const none = { width: 0, height: 0, samples: 4 };
    expect(canvasPlan('high', 2, none)).toEqual({ pixelRatio: 2, samples: 4 });
  });

  // El aparato a pantalla completa, en px CSS, y la densidad de la pantalla.
  it('a pantalla completa, si el MSAA no cabe, todos los píxeles y el filtro', () => {
    const plan = (density: number, width: number, height: number) =>
      canvasPlan('high', density, { width, height, samples: 4 });
    // Un monitor de 1080p al 100 %: el MSAA aún cabe.
    expect(plan(1, 1105, 884)).toEqual({ pixelRatio: 1, samples: 4 });
    // Uno de 1440p al 100 y al 125 %, un portátil a 2× y un 4K al 150 %: ya no.
    expect(plan(1, 1474, 1180)).toEqual({ pixelRatio: 1, samples: 0 });
    expect(plan(1.25, 1260, 1008)).toEqual({ pixelRatio: 1.25, samples: 0 });
    expect(plan(2, 946, 757)).toEqual({ pixelRatio: 2, samples: 0 });
    expect(plan(1.5, 1474, 1180)).toEqual({ pixelRatio: 1.5, samples: 0 });
  });

  // Revisión de la fase 13, #4: la memoria de §5 se cumple en todas las pantallas densas.
  it('si tampoco así caben, se pinta lo que cabe; a 1×, no: se vería borroso', () => {
    // Un 4K al 200 y al 125 %, y un 5K a 2×.
    for (const [density, width, height] of [
      [2, 1171, 937],
      [1.25, 1836, 1468],
      [2, 1474, 1180],
    ] as const) {
      for (const level of QUALITY_LEVELS) {
        const { pixelRatio, samples } = canvasPlan(level, density, { width, height, samples: 4 });
        const bytes = drawingBufferBytes(width * pixelRatio, height * pixelRatio, samples);
        expect(bytes / 2 ** 20, `${level}, ${width}`).toBeLessThanOrEqual(
          QUALITY[level].maxCanvasMb + 1e-6,
        );
      }
    }
    expect(canvasPlan('high', 2, { width: 1171, height: 937, samples: 4 }).pixelRatio).toBeCloseTo(
      1.924,
      3,
    );
    // Un 4K al 100 %: todos sus píxeles, aunque se pase.
    const large = { width: 2374, height: 1899, samples: 4 };
    expect(canvasPlan('high', 1, large)).toEqual({ pixelRatio: 1, samples: 0 });
  });

  it('se baja de uno en uno y el bajo no tiene nada debajo', () => {
    expect(lowerQuality('high')).toBe('medium');
    expect(lowerQuality('medium')).toBe('low');
    expect(lowerQuality('low')).toBeNull();
  });
});

describe('FrameMonitor', () => {
  it('a 60 fps no baja nunca', () => {
    const monitor = new FrameMonitor('high');
    expect(run(monitor, 10 * MONITOR_FRAMES, 1000 / 60)).toBeNull();
    expect(monitor.level).toBe('high');
  });

  it('a 30 fps baja de alto a medio tras una ventana entera, y de medio a bajo tras otra', () => {
    const monitor = new FrameMonitor('high');
    expect(run(monitor, MONITOR_FRAMES - 1, 1000 / 30)).toBeNull();
    expect(monitor.frame(MONITOR_FRAMES * (1000 / 30))).toBe('medium');
    expect(run(monitor, MONITOR_FRAMES, 1000 / 30, 10_000)).toBe('low');
    // En bajo ya no hay a dónde ir.
    expect(run(monitor, 3 * MONITOR_FRAMES, 1000 / 10, 20_000)).toBeNull();
    expect(monitor.level).toBe('low');
  });

  it('a 45 fps, el alto baja pero el medio aguanta', () => {
    const high = new FrameMonitor('high');
    expect(run(high, MONITOR_FRAMES, 1000 / 45)).toBe('medium');
    const medium = new FrameMonitor('medium');
    expect(run(medium, 5 * MONITOR_FRAMES, 1000 / 45)).toBeNull();
  });

  it('los huecos entre animaciones no cuentan como fotogramas lentos', () => {
    const monitor = new FrameMonitor('high');
    let time = 0;
    for (let burst = 0; burst < 20; burst++) {
      for (let i = 0; i < 30; i++) {
        expect(monitor.frame(time)).toBeNull();
        time += 1000 / 60;
      }
      // Una pausa larga (nada se mueve) y luego otra animación.
      monitor.pause();
      time += 5000;
    }
    // Una pestaña oculta tampoco: un salto de varios segundos no se mide.
    expect(monitor.frame(time + 60_000)).toBeNull();
    expect(monitor.level).toBe('high');
  });

  it('al cambiar el nivel a mano se empieza a medir de cero', () => {
    const monitor = new FrameMonitor('high');
    run(monitor, MONITOR_FRAMES - 5, 1000 / 20);
    monitor.reset('medium');
    expect(run(monitor, MONITOR_FRAMES - 5, 1000 / 20, 50_000)).toBeNull();
    expect(monitor.level).toBe('medium');
  });
});

describe('memoria de vídeo', () => {
  it('una textura RGBA de 1024 con mipmaps ocupa un tercio más', () => {
    expect(textureBytes({ width: 1024, height: 1024, bytesPerTexel: 4, mipmaps: false })).toBe(
      4 * 1024 * 1024,
    );
    expect(textureBytes({ width: 1024, height: 1024, bytesPerTexel: 4, mipmaps: true })).toBe(
      Math.round((4 * 4 * 1024 * 1024) / 3),
    );
  });

  it('el lienzo: el suyo, dos veces, y el del destino, con su profundidad; con MSAA, el triple', () => {
    expect(drawingBufferBytes(100, 100, 0)).toBe(4 * 4 * 10_000);
    expect(drawingBufferBytes(100, 100, 4)).toBe(3 * 4 * 4 * 10_000);
  });
});
