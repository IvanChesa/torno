// Niveles de calidad del 3D (PLAN §4.6 y §5): el nivel inicial, el DPR, las franjas, la bajada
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
  stripRows,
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

  it('la densidad tiene un techo por nivel, y en la página cabe de una vez', () => {
    // El aparato en la página: su caja no pasa de 637 × 510 px CSS en ninguna ventana.
    const page = { width: 637, height: 510 };
    expect(canvasPlan('high', 3, page)).toEqual({ pixelRatio: 2, strips: 1 });
    expect(canvasPlan('medium', 3, page)).toEqual({ pixelRatio: 1.5, strips: 1 });
    expect(canvasPlan('low', 3, page)).toEqual({ pixelRatio: 1.25, strips: 1 });
    expect(canvasPlan('high', 1.5, page)).toEqual({ pixelRatio: 1.5, strips: 1 });
    // Con la página alejada (menos de 1×) se pinta más de lo que se ve, como siempre.
    for (const density of [1, 0.5, 0]) {
      expect(canvasPlan('high', density, page)).toEqual({ pixelRatio: 1, strips: 1 });
    }
    // Sin tamaño aún, lo del nivel.
    expect(canvasPlan('high', 2, { width: 0, height: 0 })).toEqual({ pixelRatio: 2, strips: 1 });
  });

  // Revisión de la fase 13, #4 y #9: a pantalla completa, la memoria de §5 y todos los píxeles.
  it('a pantalla completa, las franjas justas para que quepa con todos los píxeles', () => {
    // El aparato, en px CSS, la densidad de la pantalla y las franjas en el nivel alto.
    const screens = [
      ['1080p al 100 %', 1105, 884, 1, 1],
      ['1440p al 100 %', 1474, 1180, 1, 2],
      ['portátil de 1440 × 900 a 2×', 946, 757, 2, 3],
      ['4K al 150 %', 1474, 1180, 1.5, 5],
      ['MacBook Pro de 16″ a 2×', 1143, 914, 2, 6],
      ['iMac de 24″ a 2×', 1290, 1032, 2, 10],
      ['5K a 2×', 1474, 1180, 2, 31],
    ] as const;
    for (const [screen, width, height, density, high] of screens) {
      expect(canvasPlan('high', density, { width, height }).strips, screen).toBe(high);
      for (const level of QUALITY_LEVELS) {
        const { maxPixelRatio, maxCanvasMb } = QUALITY[level];
        const { pixelRatio, strips } = canvasPlan(level, density, { width, height });
        expect(pixelRatio, `${screen}, ${level}`).toBe(Math.min(density, maxPixelRatio));
        const megabytes = (count: number) =>
          drawingBufferBytes(width * pixelRatio, height * pixelRatio, count) / 2 ** 20;
        expect(megabytes(strips), `${screen}, ${level}`).toBeLessThanOrEqual(maxCanvasMb);
        if (strips > 1) expect(megabytes(strips - 1)).toBeGreaterThan(maxCanvasMb);
      }
    }
  });

  it('si ni por franjas cabe, se pinta algo menos; a 1×, no: se vería borroso', () => {
    // Un 6K a 2×.
    const large = { width: 1733, height: 1387 };
    const { pixelRatio, strips } = canvasPlan('high', 2, large);
    expect(strips).toBe(32);
    expect(pixelRatio).toBeGreaterThan(1.65);
    expect(pixelRatio).toBeLessThan(1.75);
    // Un 4K al 100 % en el nivel bajo: todos sus píxeles, aunque se pase por 4 MB.
    const huge = { width: 2374, height: 1899 };
    expect(canvasPlan('low', 1, huge)).toEqual({ pixelRatio: 1, strips: 32 });
    expect(drawingBufferBytes(huge.width, huge.height, 32) / 2 ** 20).toBeLessThan(40);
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

  it('el lienzo: el suyo, dos veces, y el destino de una franja, con su profundidad y su MSAA', () => {
    expect(drawingBufferBytes(100, 100, 1)).toBe(4 * 100 * (200 + 10 * 100));
    expect(drawingBufferBytes(100, 100, 5)).toBe(4 * 100 * (200 + 10 * 20));
  });

  it('las franjas tapan todo el alto y sus filas son pares; de una vez, las que haya', () => {
    expect(stripRows(1181, 1)).toBe(1181);
    for (const height of [1180, 1181, 1769, 2360]) {
      for (let strips = 2; strips <= 32; strips++) {
        const rows = stripRows(height, strips);
        expect(rows % 2).toBe(0);
        expect(rows * strips).toBeGreaterThanOrEqual(height);
        expect((rows - 2) * strips).toBeLessThan(height);
      }
    }
  });
});
