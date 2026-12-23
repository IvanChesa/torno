// Niveles de calidad del 3D (PLAN §4.6 y §5): el nivel inicial, el DPR, el MSAA, la bajada
// automática cuando los FPS no llegan y la memoria de vídeo estimada.
import { describe, expect, it } from 'vitest';
import {
  drawingBufferBytes,
  FrameMonitor,
  initialQuality,
  lowerQuality,
  MONITOR_FRAMES,
  pixelRatioFor,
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

  it('la densidad tiene un techo por nivel, y en la página el lienzo cabe con él', () => {
    // El aparato en la página: su caja no pasa de 637 × 510 px CSS en ninguna ventana.
    const page = { width: 637, height: 510, samples: 4 };
    expect(pixelRatioFor('high', 3, page)).toBe(2);
    expect(pixelRatioFor('medium', 3, page)).toBe(1.5);
    expect(pixelRatioFor('low', 3, page)).toBe(1.25);
    expect(pixelRatioFor('high', 1.5, page)).toBe(1.5);
    expect(pixelRatioFor('high', 1, page)).toBe(1);
    expect(pixelRatioFor('high', 0, page)).toBe(1);
  });

  it('a pantalla completa, en una pantalla grande y densa, se pinta lo que cabe en la memoria', () => {
    // 1920 × 1080 px CSS (un 4K al 200 %): el aparato, a 1171 × 937.
    const full = { width: 1171, height: 937, samples: 4 };
    for (const level of QUALITY_LEVELS) {
      const ratio = pixelRatioFor(level, 2, full);
      const bytes = drawingBufferBytes(full.width * ratio, full.height * ratio, full.samples);
      expect(bytes / 2 ** 20, level).toBeLessThanOrEqual(QUALITY[level].maxCanvasMb + 1e-6);
    }
    expect(pixelRatioFor('high', 2, full)).toBeCloseTo(1.22, 2);
    // Sin MSAA cabe entero.
    expect(pixelRatioFor('high', 2, { ...full, samples: 0 })).toBe(2);
    // Sin tamaño aún, el del nivel.
    expect(pixelRatioFor('high', 2, { width: 0, height: 0, samples: 4 })).toBe(2);
  });

  // Revisión de la fase 13, #4: el mismo 4K al 150 % se pasaba 2,4 MB del límite.
  it('en una pantalla densa baja de 1 si hace falta; en una a 1×, no: se vería borroso', () => {
    // 2560 × 1440 px CSS: un 4K al 150 %, un 5K al 200 %… o un monitor a 1×.
    const large = { width: 1474, height: 1180, samples: 4 };
    expect(pixelRatioFor('high', 1.5, large)).toBeCloseTo(0.967, 3);
    expect(pixelRatioFor('high', 1, large)).toBe(1);
    // Con la página alejada tampoco: se pinta más de lo que se ve, como siempre.
    expect(pixelRatioFor('high', 0.5, large)).toBe(1);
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

  it('el lienzo: tres búferes sin MSAA; con 4 muestras, color y profundidad por cuatro y la copia', () => {
    expect(drawingBufferBytes(100, 100, 0)).toBe(3 * 4 * 10_000);
    expect(drawingBufferBytes(100, 100, 4)).toBe(2 * 4 * 4 * 10_000 + 2 * 4 * 10_000);
  });
});
