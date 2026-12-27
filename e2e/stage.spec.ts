import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  FIRST_LOOP_AWAY,
  FIRST_LOOP_CUES,
} from '../src/app/features/instrument-common/first-loop.content';
import { DEFAULT_SETTINGS, writeTorno } from '../src/app/audio/files/torno-format';
import { audioCalls, instrumentAudio, streamCount } from './support/audio';
import { InstrumentDriver, MENU } from './support/instrument';
import { expectSeen, heard, look } from './support/seen';
import { expectTipBehaves } from './support/tips';
import { autosavedAt, FIRST_VISIT, openFile } from './support/torno';

// El escenario 3D de la portada (PLAN fases 5.b y 6): llega en `@defer` con su póster y se funde al
// primer fotograma; con `?sin3d=1` no se carga; sin WebGL, la portada pone el instrumento HTML. En el
// servidor de desarrollo, su panel deja probar la pérdida del contexto, 10 cambios de calidad sin
// fugas y 0 fotogramas en reposo. Desde la fase 6 es el instrumento: se toca con el ratón, el dedo y
// el teclado. El WebGL de Chromium sin interfaz es por software: se espera a `data-listo`.

const READY_MS = 60_000;
const stage = (page: Page) => page.locator('.stage3d');

/** Los errores de la consola, sin los avisos de rendimiento del WebGL por software (SwiftShader). */
function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && !/GPU stall|WebGL-/.test(message.text())) {
      errors.push(message.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

/**
 * Se acerca al instrumento como una persona: baja hasta él y mueve el ratón por encima. Desde la
 * fase 8, el 3D llega con el primer gesto en la página (o con la página quieta unos segundos).
 */
async function approach(page: Page): Promise<void> {
  await page.locator('#instrumento').scrollIntoViewIfNeeded();
  const box = await page.locator('#instrumento').boundingBox();
  if (box) await page.mouse.move(box.x + 4, box.y + 4);
}

/**
 * Llega con la rueda, como quien baja por la página, y vigila el sitio del instrumento fotograma a
 * fotograma hasta que el 3D está listo: comparar solo el antes y el después no veía que en medio
 * encogía y volvía (revisión de la fase 13, #1). Devuelve los altos por los que pasa y la suma de los
 * saltos de la página, también los de justo después de un gesto.
 */
async function scrollToStage(page: Page): Promise<{ heights: number[]; shift: number }> {
  const seen = await page.evaluateHandle(() => {
    const place = document.querySelector('#instrumento .stage')!;
    const result = { heights: new Set<number>(), shift: 0 };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        result.shift += (entry as PerformanceEntry & { value: number }).value;
      }
    }).observe({ type: 'layout-shift' });
    const frame = () => {
      result.heights.add(Math.round(place.getBoundingClientRect().height));
      requestAnimationFrame(frame);
    };
    frame();
    return result;
  });
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.wheel(0, 100);
  await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
  return seen.evaluate(({ heights, shift }) => ({ heights: [...heights], shift }));
}

async function openStage(page: Page, url = '/'): Promise<void> {
  await page.goto(url);
  await approach(page);
  await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
}

// Fase 13: con suavizado (MSAA) también en las pantallas densas. Antes se quitaba a partir de 1,5×
// para ahorrar memoria, y los cantos del aparato se veían dentados.
for (const density of [1.5, 2]) {
  test.describe(`en una pantalla a ${density}×`, () => {
    test.use({ deviceScaleFactor: density, viewport: { width: 1440, height: 900 } });

    test('el aparato se pinta a esa densidad, suavizado y sin pasarse de la memoria de vídeo', async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name === 'escena-dev', 'Con el build publicado basta');
      test.setTimeout(90_000);
      await page.goto('/?captura=1');
      await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
      const stats = JSON.parse((await stage(page).getAttribute('data-estadisticas'))!) as {
        quality: string;
        pixelRatio: number;
        samples: number;
        vramMb: number;
      };
      expect(stats.quality).toBe('high');
      expect(stats.pixelRatio).toBe(density);
      expect(stats.samples).toBeGreaterThanOrEqual(4);
      expect(stats.vramMb).toBeLessThanOrEqual(96);
    });
  });
}

/** Cada imagen, en una cuadrícula de 5 × 4: el color medio (RGB) de cada celda, de arriba abajo. */
async function averageColors(page: Page, files: readonly Buffer[]): Promise<number[][][]> {
  // En una página en blanco: en la web, la CSP no deja leer una imagen así.
  const blank = await page.context().newPage();
  const colors = await blank.evaluate(
    (images) =>
      Promise.all(
        images.map(async (image) => {
          const bytes = Uint8Array.from(atob(image), (char) => char.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes]));
          const { width, height } = bitmap;
          const context = new OffscreenCanvas(width, height).getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          const { data } = context.getImageData(0, 0, width, height);
          const cells = Array.from({ length: 20 }, () => ({ sum: [0, 0, 0], count: 0 }));
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              const cell = cells[Math.floor((4 * y) / height) * 5 + Math.floor((5 * x) / width)]!;
              const pixel = 4 * (y * width + x);
              for (let i = 0; i < 3; i++) cell.sum[i]! += data[pixel + i]!;
              cell.count++;
            }
          }
          return cells.map(({ sum, count }) => sum.map((value) => value / count));
        }),
      ),
    files.map((file) => file.toString('base64')),
  );
  await blank.close();
  return colors;
}

/**
 * Los píxeles sueltos de las dos filas que se tocan en la junta: los que se apartan mucho, y hacia el
 * mismo lado, de la fila de encima y de la de debajo. Son muchos si una franja se deja una fila sin
 * pintar o la copia corrida (revisión de la fase 13, #13). `strips` es en cuántas se ha pintado.
 */
async function seamPixels(page: Page, file: Buffer, strips: number): Promise<number> {
  const blank = await page.context().newPage();
  const count = await blank.evaluate(
    async ({ image, strips }) => {
      const bytes = Uint8Array.from(atob(image), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const { width, height } = bitmap;
      const context = new OffscreenCanvas(width, height).getContext('2d')!;
      context.drawImage(bitmap, 0, 0);
      // Las franjas van de abajo arriba: la junta, encima de la primera.
      const seam = height - 2 * Math.ceil(height / strips / 2);
      const { data } = context.getImageData(0, seam - 2, width, 4);
      const green = (x: number, y: number) => data[4 * (y * width + x) + 1]!;
      let loose = 0;
      for (const y of [1, 2]) {
        for (let x = 0; x < width; x++) {
          const above = green(x, y) - green(x, y - 1);
          const below = green(x, y) - green(x, y + 1);
          if (above * below > 0 && Math.min(Math.abs(above), Math.abs(below)) > 40) loose++;
        }
      }
      return loose;
    },
    { image: file.toString('base64'), strips },
  );
  await blank.close();
  return count;
}

/**
 * Lo que más se aparta del color de la página, en cualquier canal (0–255), algún píxel del marco de
 * 3 px de una imagen: casi nada, si a los bordes no llega nada pintado.
 */
async function edgeContrast(page: Page, file: Buffer): Promise<number> {
  const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const blank = await page.context().newPage();
  const contrast = await blank.evaluate(
    async ({ image, paper }) => {
      const bytes = Uint8Array.from(atob(image), (char) => char.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes]));
      const { width, height } = bitmap;
      const context = new OffscreenCanvas(width, height).getContext('2d')!;
      context.fillStyle = paper;
      context.fillRect(0, 0, 1, 1);
      const color = context.getImageData(0, 0, 1, 1).data;
      context.drawImage(bitmap, 0, 0);
      const sides = [
        [0, 0, width, 3],
        [0, height - 3, width, 3],
        [0, 0, 3, height],
        [width - 3, 0, 3, height],
      ] as const;
      let most = 0;
      for (const [x, y, w, h] of sides) {
        context.getImageData(x, y, w, h).data.forEach((value, i) => {
          most = Math.max(most, Math.abs(value - color[i % 4]!));
        });
      }
      return most;
    },
    { image: file.toString('base64'), paper },
  );
  await blank.close();
  return contrast;
}

// A pantalla completa, en una pantalla grande, el 3D no cabe de una vez en la memoria de §5 y se
// pinta por franjas (`scene/output.ts`). El póster, una captura del propio motor, dice de qué color
// tiene que verse cada parte del aparato en los dos sitios.
test.describe('a pantalla completa, a 2×', () => {
  test.use({ deviceScaleFactor: 2, viewport: { width: 1280, height: 720 } });

  test('el aparato se pinta por franjas, con todos los píxeles, y se ve como en la página y en su póster', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'escena-dev', 'Con el build publicado basta');
    test.setTimeout(120_000);
    await page.goto('/?captura=1&diagnostico=1');
    await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
    const poster = await stage(page)
      .locator('.stage3d__poster')
      .evaluate((image: HTMLImageElement) => image.currentSrc);
    const figures = page.locator('trn-stage-dev .dev__line').first();
    await expect(figures).toContainText('high 2× · MSAA 4 · 1 franja ·');
    const inPage = await stage(page).screenshot();

    await page.getByRole('button', { name: 'Pantalla completa' }).click();
    await page.waitForFunction(() => document.fullscreenElement !== null);
    await expect(figures).toContainText('high 2× · MSAA 4 · 2 franjas ·', { timeout: 15_000 });
    const memory = Number(/([\d.]+) MB/.exec((await figures.textContent())!)![1]);
    expect(memory).toBeLessThanOrEqual(96);
    const pixels = await stage(page)
      .locator('canvas')
      .evaluate((canvas: HTMLCanvasElement) => canvas.width / canvas.clientWidth);
    expect(pixels).toBeCloseTo(2, 2);
    const full = await stage(page).screenshot();
    await page.evaluate(() => document.exitFullscreen());
    expect(await seamPixels(page, full, 2), 'la junta de las dos franjas').toBeLessThan(20);

    const [reference, ...looks] = await averageColors(page, [
      await (await page.request.get(poster)).body(),
      inPage,
      full,
    ]);
    for (const [index, look] of looks.entries()) {
      for (const [cell, color] of look.entries()) {
        for (const [channel, value] of color.entries()) {
          const difference = Math.abs(value - reference![cell]![channel]!);
          expect(difference, `${['página', 'completa'][index]}, celda ${cell}`).toBeLessThan(4);
        }
      }
    }
  });
});

test.describe('escenario 3D', () => {
  test('llega con su póster, se funde al primer fotograma, pasa axe y no da errores', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors = collectErrors(page);
    await page.goto('/');
    // Antes del 3D, el póster en la misma caja (5:4).
    const poster = page.locator('trn-stage-placeholder img, .stage3d__poster').first();
    // Con el hash de su contenido en el nombre en el build; `ng serve` no lo pone.
    await expect(poster).toHaveAttribute('src', /^\/media\/escenario(-[A-Z0-9]{8})?\.webp$/);
    // Sin un gesto, el 3D no llega en la carga (fase 8): ni el escenario ni su trozo.
    await page.waitForLoadState('networkidle');
    await expect(page.locator('trn-instrument-stage')).toHaveCount(0);
    await approach(page);
    await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
    const canvas = stage(page).locator('canvas');
    await expect(canvas).toHaveAttribute('role', 'img');
    await expect(canvas).toHaveAttribute('aria-label', /Torno en 3D/);
    await expect(canvas).toHaveClass(/is-shown/);
    await expect(stage(page).locator('.stage3d__poster')).toHaveClass(/is-gone/);
    // La caja no cambia de tamaño al llegar el lienzo: 5:4.
    const box = (await stage(page).boundingBox())!;
    expect(box.width / box.height).toBeCloseTo(1.25, 2);
    const results = await new AxeBuilder({ page })
      .include('#instrumento')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    expect(results.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
    expect(errors).toEqual([]);
  });

  // Revisión de la fase 8, #2: NVDA, JAWS, Narrador o TalkBack activan un enlace con un `click` solo,
  // sin puntero ni tecla antes. Ese clic también es alguien delante: el 3D se pide al momento.
  test('un clic sin puntero (el de un lector de pantalla) en «Tocar» pide el 3D al momento', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('trn-instrument-stage')).toHaveCount(0);
    await page.getByRole('link', { name: 'Tocar' }).first().dispatchEvent('click');
    // Mucho antes de los 6 s de la página quieta.
    await expect(page.locator('trn-instrument-stage')).toHaveCount(1, { timeout: 3000 });
    await expect(page.locator('[data-control="play"]')).toBeFocused({ timeout: READY_MS });
  });

  // Revisión de la fase 8, #1: entre 1024 y unos 1100 px (la portada en dos columnas), la barra en
  // una fila no cabía en su columna y ensanchaba el escenario y la página.
  for (const [width, height] of [
    // A media pantalla (fase 12), el instrumento mide casi lo mismo que el titular, que va centrado
    // con él: lo que encoja uno mueve los dos.
    [960, 950],
    [1024, 768],
    [1440, 900],
    // Una ventana baja (un portátil con el zum al 175 %): la caja, en su tamaño mínimo.
    [1280, 540],
    // Un móvil (fase 11): la lectura, en dos líneas, y la barra, en tres filas.
    [375, 812],
    // Un móvil tumbado, grande y pequeño (fase 11): la lectura y la barra, al lado de la caja. Y donde
    // no caben las dos cosas, como de pie.
    [932, 430],
    [667, 375],
    [568, 320],
  ] as const) {
    test(`a ${width} × ${height}, el marcador mide lo mismo que el 3D y la página no se ensancha`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name === 'escena-dev',
        'En desarrollo, debajo del 3D va el panel de la escena, que el marcador no reserva',
      );
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      // La página se puede desplazar al acercarse: la lectura, medida desde el instrumento. La de la
      // reserva (.stage__reserve, escondida) no cuenta.
      const reads = page.locator('trn-stage-placeholder .reading, trn-instrument-screen');
      const boxes = async () => {
        const all = (await page.locator('#instrumento').boundingBox())!;
        const reading = (await reads.filter({ visible: true }).boundingBox())!;
        return { all, reading: { ...reading, x: reading.x - all.x, y: reading.y - all.y } };
      };
      const before = await boxes();
      // El póster, con la proporción de la caja: con el móvil pequeño tumbado salía el cuadrado.
      const poster = page.locator('trn-stage-placeholder .box img').filter({ visible: true });
      const [natural, shown] = await poster.evaluate((img: HTMLImageElement) => [
        img.naturalWidth / img.naturalHeight,
        img.clientWidth / img.clientHeight,
      ]);
      expect(shown).toBeCloseTo(natural!, 1);
      const { heights, shift } = await scrollToStage(page);
      // Ni un fotograma con otro alto (la línea del autoguardado llegaba tarde), y el CLS de §5.
      expect(heights).toEqual([Math.round(before.all.height)]);
      expect(shift).toBeLessThanOrEqual(0.05);
      const { all: after, reading } = await boxes();
      expect(after.width).toBeCloseTo(before.all.width, 0);
      expect(after.height).toBeCloseTo(before.all.height, 0);
      for (const side of ['x', 'y', 'width', 'height'] as const) {
        expect(reading[side], `la lectura, ${side}`).toBeCloseTo(before.reading[side], 0);
      }
      const toolbar = (await page.locator('trn-stage-toolbar').boundingBox())!;
      expect(toolbar.x + toolbar.width).toBeLessThanOrEqual(after.x + after.width + 0.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    });
  }

  // Fase 11: encima del aparato, la lectura tapaba su esquina, el reposo y el pie de las teclas, y en
  // el móvil era un bloque negro con una línea vacía (revisiones, #1; segunda de estrategia, punto 2).
  test('la lectura va debajo del aparato, sin líneas vacías, y al abrir el menú no se mueve nada', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openInstrument(page);
    const screen = page.locator('trn-instrument-screen');
    /** Todo medido desde la caja del 3D: la página se puede desplazar. */
    const layout = () =>
      page.evaluate(() => {
        const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
        const stage = box('.stage3d');
        const strip = box('trn-instrument-screen .reading');
        const text = document.querySelector('trn-instrument-screen .reading')!;
        const note = document.createRange();
        note.selectNodeContents(document.querySelector('trn-instrument-notices .autosave')!);
        return {
          stage: [stage.width, stage.height].map(Math.round),
          bar: Math.round(box('trn-stage-toolbar').top - stage.top),
          below: strip.top >= stage.bottom,
          fits: strip.bottom <= box('trn-stage-toolbar').top,
          // La línea del autoguardado empieza donde la lectura, a cualquier ancho y con cualquier
          // letra: en Linux es algo más ancha.
          aligned: Math.abs(note.getBoundingClientRect().left - strip.left) <= 1,
          lines: Math.floor(strip.height / parseFloat(getComputedStyle(text).lineHeight)),
        };
      });
    for (const [width, height, lines] of [
      [375, 812, 2],
      [768, 1024, 1],
      [1024, 768, 2],
      [1280, 540, 1],
      [1440, 900, 1],
    ] as const) {
      await page.setViewportSize({ width, height });
      const where = `a ${width} × ${height}`;
      const rest = await layout();
      expect(rest, where).toMatchObject({ below: true, fits: true, aligned: true, lines });
      await zone(page, 'main').press('Enter');
      await expect(screen).toContainText('SONIDO');
      // Una línea más, en el sitio que ya tenía.
      expect(await layout(), `${where}, con el menú`).toEqual({ ...rest, lines: lines + 1 });
      await zone(page, 'main').press('Escape');
      await expect(screen).toContainText('PAUSA');
    }
  });

  // Fase 13: al acercar la cámara de «Controles», el lienzo cortaba la carcasa en una línea vertical,
  // al lado del titular (prueba de la sesión de estrategia, 24-12). En el escritorio el aparato cabe
  // entero, con su sombra: a los bordes no llega nada pintado. También en una ventana estrecha y baja
  // (media pantalla de un portátil), donde el lienzo es cuadrado y no llega a los lados.
  test('en el escritorio, «Controles» enseña el aparato entero: el lienzo no lo corta', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'escena-dev', 'Con el build publicado basta');
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStage(page);
    await page.getByRole('button', { name: 'Controles', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'controles');
    const contrast = async () => edgeContrast(page, await stage(page).screenshot());
    // A pantalla completa y con el 3D por software, en el CI, una sola captura pasa de los 5 s.
    const whole = (message: string) =>
      expect.poll(contrast, { message, timeout: 30_000 }).toBeLessThanOrEqual(3);
    // El primer plano, donde el lienzo llega de lado a lado, como en el móvil. Al ensanchar la
    // ventana, la caja mide lo mismo (la limita el alto), pero ya no llega.
    await page.setViewportSize({ width: 568, height: 600 });
    await expect.poll(contrast, { message: 'de lado a lado' }).toBeGreaterThan(100);
    for (const [width, height] of [
      [700, 600],
      [1024, 768],
      [1440, 900],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width, height });
      await whole(`a ${width} × ${height}`);
    }
    await page.getByRole('button', { name: 'Pantalla completa' }).click();
    await page.waitForFunction(() => document.fullscreenElement !== null);
    await whole('a pantalla completa');
  });

  // Fase 13: en ventanas de poca altura, la lectura llegaba a tapar las teclas en «Controles»
  // (fase 11, D-11.23): cada pieza, dentro de la caja y sin nada encima, en los tres encuadres de
  // tocar.
  test('en ventanas bajas, la lectura no pisa ninguna pieza en ningún encuadre', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'escena-dev', 'Con el build publicado basta');
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openStage(page);
    for (const [width, height] of [
      [1280, 515],
      [1024, 515],
      [1366, 600],
    ] as const) {
      await page.setViewportSize({ width, height });
      for (const shot of ['Completo', 'Capas', 'Controles']) {
        await page.getByRole('button', { name: shot, exact: true }).click();
        const covered = () =>
          page.evaluate(() => {
            const stage = document.querySelector('.stage3d')!.getBoundingClientRect();
            const screen = document.querySelector('trn-instrument-screen')!.getBoundingClientRect();
            const zones = [...document.querySelectorAll<HTMLElement>('.stage3d [data-control]')]
              .filter((zone) => zone.checkVisibility({ visibilityProperty: true }))
              // El disco se sale de la caja a propósito cuando la cámara se acerca.
              .filter((zone) => zone.dataset['control'] !== 'disc')
              .map((zone) => ({
                id: zone.dataset['control']!,
                box: zone.getBoundingClientRect(),
              }));
            return {
              some: zones.length > 0,
              below: screen.top >= stage.bottom,
              hit: zones
                .filter(({ box }) => box.bottom > screen.top || box.bottom > stage.bottom + 0.5)
                .map(({ id }) => id),
            };
          });
        await expect
          .poll(covered, { message: `«${shot}» a ${width} × ${height}` })
          .toEqual({ some: true, below: true, hit: [] });
      }
    }
  });

  test('sin ningún gesto, el 3D llega igual cuando la página lleva unos segundos quieta', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('trn-instrument-stage')).toHaveCount(0);
    // Ni el ratón, ni el dedo, ni el teclado: solo esperar.
    await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
  });

  test('«Ver en el instrumento» (la guía): la cámara viaja al control y le da el foco, sin audio', async ({
    page,
  }) => {
    await instrumentAudio(page);
    await openStage(page);
    // Desde la fase 11, la guía va en pestañas: cada botón se ve con su control elegido.
    const guide = page.locator('#guia');
    await guide.getByRole('radio', { name: 'Tempo' }).check();
    await guide.getByRole('button', { name: 'Ver en el instrumento: tempo' }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'cerca-main');
    await expect(page.locator('.stage3d [data-control="main"]')).toBeFocused();
    await guide.getByRole('radio', { name: 'Mezclar las capas' }).check();
    await guide.getByRole('button', { name: 'Ver en el instrumento: mezclar las capas' }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'capas');
    await expect(page.locator('.stage3d [data-control="layer-0"]')).toBeFocused();
    expect(await audioCalls(page)).toEqual([]);
    expect(await streamCount(page)).toBe(0);
  });

  test('«Despiezar»: las piezas se separan sin controles, y «Completo» lo monta otra vez', async ({
    page,
  }) => {
    await openStage(page);
    const visibleControls = page.locator('.stage3d [data-control]:visible');
    await expect(visibleControls).toHaveCount(12);
    await page.getByRole('button', { name: 'Despiezar', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'despiezado');
    await expect(page.getByRole('button', { name: 'Despiezar', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(visibleControls).toHaveCount(0);
    await page.getByRole('button', { name: 'Completo', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'completo');
    await expect(visibleControls).toHaveCount(12);
    // Desde la sección de los detalles, también.
    await page.getByRole('button', { name: 'Despiezar el instrumento' }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'despiezado');
  });

  test('con ?sin3d=1 no hay escenario ni lienzo: solo el instrumento HTML', async ({ page }) => {
    const driver = new InstrumentDriver(page);
    await driver.open('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('trn-instrument-stage')).toHaveCount(0);
    await expect(page.locator('.stage3d-placeholder')).toHaveCount(0);
    await expect(page.locator('canvas')).toHaveCount(0);
  });

  test('sin WebGL, la portada lo dice y pone el instrumento HTML, que funciona igual', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (/webgl/.test(type)) return null;
        return (original as (...args: unknown[]) => RenderingContext | null).call(
          this,
          type,
          ...rest,
        );
      } as typeof original;
    });
    await page.goto('/');
    await approach(page);
    await expect(page.getByText('Este navegador no puede mostrar el 3D')).toBeVisible({
      timeout: READY_MS,
    });
    await expect(page.locator('trn-instrument-stage')).toHaveCount(0);
    await expect(page.locator('trn-html-instrument')).toHaveCount(1);
    const driver = new InstrumentDriver(page);
    await driver.control('layer-1').focus();
    await page.keyboard.press('ArrowDown');
    await expect(driver.control('layer-1')).toHaveAttribute('aria-valuenow', '99');
  });

  test('las etiquetas de la barra aguantan el puntero encima y se cierran con Escape', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'escena-dev', 'Con el build publicado basta');
    test.setTimeout(90_000);
    await openStage(page);
    const bar = page.locator('trn-stage-toolbar');
    // Con la barra en dos filas y en tres (en una ventana estrecha), por encima: las opciones van en la
    // primera, y debajo están las vistas.
    for (const width of [1440, 1024, 600]) {
      await page.setViewportSize({ width, height: 800 });
      await bar.scrollIntoViewIfNeeded();
      for (const name of ['Pantalla completa', 'Atajos']) {
        const button = bar.getByRole('button', { name });
        const where = `«${name}» a ${width} px`;
        await expectTipBehaves(page, button, button.locator('.toggle__tip'), where);
      }
    }
  });

  test('axe en cada vista del 3D: «Inspeccionar», «Despiezar» y con la chuleta abierta', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openInstrument(page);
    const check = async (label: string) => {
      const results = await new AxeBuilder({ page })
        .include('#instrumento')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
        .analyze();
      expect(
        results.violations.map((v) => `${label}: ${v.id} (${v.impact})`),
        label,
      ).toEqual([]);
    };
    await page.getByRole('button', { name: 'Inspeccionar', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'inspeccionar');
    await check('inspeccionar');
    await page.getByRole('button', { name: 'Despiezar', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'despiezado');
    await check('despiezado');
    await page.getByRole('button', { name: 'Completo', exact: true }).click();
    await page.getByRole('button', { name: 'Atajos' }).click();
    await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeVisible();
    await check('chuleta');
    await page.keyboard.press('Escape');
    await new InstrumentDriver(page).openSongs();
    await check('canciones');
  });

  // Revisión de la fase 8, #6: sin WebGL, si el primer toque es «Tocar», su petición espera al
  // plato HTML (antes se borraba al fallar el 3D y el foco acababa en el `body`).
  test('sin WebGL, «Tocar» como primer toque deja el foco en la tecla de reproducir del plato', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (/webgl/.test(type)) return null;
        return (original as (...args: unknown[]) => RenderingContext | null).call(
          this,
          type,
          ...rest,
        );
      } as typeof original;
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.getByRole('link', { name: 'Tocar' }).first().click();
    await expect(page.getByText('Este navegador no puede mostrar el 3D')).toBeVisible({
      timeout: READY_MS,
    });
    await expect(page.locator('trn-html-instrument [data-control="play"]')).toBeFocused();
  });

  test('si el contexto se pierde y no vuelve, el plato HTML en su lugar, con el foco en su control', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await openInstrument(page);
    const driver = new InstrumentDriver(page);
    await driver.control('play').focus();
    // Se pierde sin volver (como cuando la GPU no lo devuelve): nadie llama a restoreContext().
    await page.evaluate(() => {
      const canvas = document.querySelector<HTMLCanvasElement>('.stage3d canvas')!;
      const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    });
    await expect(stage(page)).toHaveAttribute('data-contexto', 'perdido');
    await expect(page.getByText('El 3D se ha detenido. Si no vuelve')).toBeVisible();
    // A los 5 s, el plato, con su aviso, y el foco en la misma tecla.
    await expect(page.getByText('El 3D se ha detenido y no ha vuelto')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('trn-instrument-stage')).toHaveCount(0);
    await expect(page.locator('trn-html-instrument')).toHaveCount(1);
    await expect(driver.control('play')).toBeFocused();
    await driver.control('layer-1').focus();
    await page.keyboard.press('ArrowDown');
    await expect(driver.control('layer-1')).toHaveAttribute('aria-valuenow', '99');
  });

  test('el 3D sigue lo que se toca (pose) sin pintar en reposo', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'escena-dev',
      'El panel de la escena solo está en desarrollo',
    );
    test.setTimeout(90_000);
    await openStage(page);
    const panel = page.locator('trn-stage-dev .dev');
    const frames = async () => Number(await panel.getAttribute('data-fotogramas'));
    await expect.poll(frames).toBeGreaterThan(0);
    // En reposo: 0 fotogramas (el panel se lee dos veces por segundo).
    const before = await frames();
    await page.waitForTimeout(2000);
    expect(await frames()).toBe(before);
    // Un cambio que se ve (el nivel de una capa, y el anillo del foco) pinta; luego, nada más.
    const driver = new InstrumentDriver(page);
    await driver.control('layer-2').focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(frames).toBeGreaterThan(before);
    // Con el WebGL por software (el del CI), el anillo y la pose pueden ir en dos fotogramas
    // separados: se espera a que el contador se quede quieto.
    let after = await frames();
    for (let i = 0; i < 15; i++) {
      await page.waitForTimeout(700);
      const now = await frames();
      if (now === after) break;
      after = now;
    }
    await page.waitForTimeout(1500);
    expect(await frames()).toBe(after);
  });

  test('el contexto se pierde y se recupera, y 10 cambios de calidad no dejan memoria', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'escena-dev',
      'El panel de la escena solo está en desarrollo',
    );
    test.setTimeout(180_000);
    // Un lienzo pequeño: el WebGL por software pinta menos y no frena a los demás tests.
    await page.setViewportSize({ width: 560, height: 700 });
    const errors = collectErrors(page);
    await openStage(page);
    const panel = page.locator('trn-stage-dev .dev');
    const memory = async () => ({
      geometries: Number(await panel.getAttribute('data-geometrias')),
      textures: Number(await panel.getAttribute('data-texturas')),
    });
    const quality = (level: string) =>
      panel.getByRole('group', { name: 'Calidad' }).getByRole('button', { name: level });

    // Contexto: perdido (el lienzo se esconde y se ve el aviso) y recuperado (vuelve a pintar).
    await panel.getByRole('button', { name: 'Perder el contexto' }).click();
    await expect(stage(page)).toHaveAttribute('data-contexto', 'perdido');
    await expect(page.getByText('El 3D se ha detenido')).toBeVisible();
    await panel.getByRole('button', { name: 'Recuperarlo' }).click();
    // Al recuperarlo se vuelven a compilar los shaders: por software, varios segundos.
    await expect(stage(page)).toHaveAttribute('data-contexto', 'activo', { timeout: 30_000 });
    await expect(stage(page)).toHaveAttribute('data-listo', '');

    // Calidad: la de partida, 10 cambios y vuelta a ella; la memoria, igual que al principio.
    const start = (await stage(page).getAttribute('data-calidad'))!;
    const names = { low: 'Baja', medium: 'Media', high: 'Alta' } as const;
    const startName = names[start as keyof typeof names];
    await quality(startName).click();
    await expect.poll(async () => (await memory()).geometries).toBeGreaterThan(0);
    const initial = await memory();
    const cycle = [
      'Baja',
      'Media',
      'Alta',
      'Baja',
      'Alta',
      'Media',
      'Baja',
      'Media',
      'Alta',
      'Baja',
    ];
    for (const name of cycle) {
      await quality(name).click();
      await expect(quality(name)).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
    }
    await quality(startName).click();
    await expect(quality(startName)).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
    await expect.poll(memory, { timeout: 10_000 }).toEqual(initial);
    expect(errors).toEqual([]);
  });
});

// --- Fase 6: el instrumento 3D se toca ------------------------------------------------------------
//
// Los controles van encima de sus piezas (`trn-stage-controls`): con el ratón, con el dedo y con el
// teclado, todo llega al audio igual que en el plato HTML. Con `?diagnostico=1` (en desarrollo,
// siempre), el panel de la escena dice cuántos fotogramas lleva, cuánto ha girado el disco y qué
// control tiene el anillo de luz.

declare global {
  interface Window {
    __mensajes?: { type: string; t: number }[];
    __teclas?: number[];
  }
}

const zone = (page: Page, id: string) => page.locator(`trn-stage-controls [data-control="${id}"]`);
const panel = (page: Page) => page.locator('trn-stage-dev .dev');
const numberOf = async (locator: Locator, attribute: string) =>
  Number(await locator.getAttribute(attribute));

/** Abre la portada y espera al 3D con sus controles ya encima de las piezas. */
async function openInstrument(page: Page, url = '/'): Promise<void> {
  await page.goto(url);
  await approach(page);
  await expect(stage(page)).toHaveAttribute('data-listo', '', { timeout: READY_MS });
  await expect(page.locator('trn-stage-controls')).toHaveClass(/is-placed/);
}

/**
 * Abre el 3D con el panel de la escena (`?diagnostico=1`) y en calidad baja: el WebGL por software
 * del CI pinta mucho menos, y las pruebas que tocan mucho no se pasan de tiempo.
 */
async function openLight(page: Page): Promise<void> {
  await openInstrument(page, '/?diagnostico=1');
  await panel(page)
    .getByRole('group', { name: 'Calidad' })
    .getByRole('button', { name: 'Baja' })
    .click();
  await expect(stage(page)).toHaveAttribute('data-calidad', 'low', { timeout: 30_000 });
  await expect(page.locator('trn-stage-controls')).toHaveClass(/is-placed/);
  // Cambiar de calidad rehace el aparato y su entorno: hasta que el 3D se queda quieto, el hilo
  // principal está ocupado y un arrastre llegaría tarde (y se tomaría por «mantener»).
  const frames = () => numberOf(panel(page), 'data-fotogramas');
  let last = await frames();
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(600);
    const now = await frames();
    if (now === last) break;
    last = now;
  }
}

/** Arrastra con el ratón desde el centro de un control. */
async function drag(page: Page, target: Locator, dx: number, dy: number): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 12 });
  await page.mouse.up();
}

/**
 * Un punto de la zona de un control a `r` de su centro (en fracción de su media caja) que no tape
 * otra zona: la del brazo pisa la del disco a propósito (fase 11). Prueba alrededor, de 30 en 30°,
 * desde la izquierda; devuelve también el ángulo (en pantalla, hacia abajo es positivo).
 */
async function freePoint(
  page: Page,
  id: string,
  r: number,
): Promise<{ x: number; y: number; angle: number }> {
  const target = zone(page, id);
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  const at = (angle: number) => ({
    x: box.x + box.width / 2 + Math.cos(angle) * r * (box.width / 2),
    y: box.y + box.height / 2 + Math.sin(angle) * r * (box.height / 2),
  });
  for (let degrees = 180; degrees < 540; degrees += 30) {
    const angle = (degrees * Math.PI) / 180;
    const point = at(angle);
    const hit = await page.evaluate(
      ({ x, y }) =>
        document.elementFromPoint(x, y)?.closest('[data-control]')?.getAttribute('data-control'),
      point,
    );
    if (hit === id) return { ...point, angle };
  }
  throw new Error(`Ningún punto libre en la zona de ${id}`);
}

/** Mantiene pulsado un control con el ratón (más que los 500 ms de «mantener»). */
async function hold(page: Page, target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
}

/** Lo que la página se sale a lo ancho (0: nada). */
const overflowX = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Reproduce desde la tecla del 3D (la primera vez, ALFAR en la capa 1) y espera a que suene. */
async function play(page: Page, how: 'click' | 'tap' = 'click'): Promise<void> {
  const key = zone(page, 'play');
  await (how === 'tap' ? key.tap() : key.click());
  await expect(key).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
}

interface ZoneBox {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly visible: boolean;
}

const zoneBoxes = (page: Page): Promise<ZoneBox[]> =>
  page.$$eval('trn-stage-controls .zone', (zones) =>
    zones.map((element) => {
      const box = element.getBoundingClientRect();
      return {
        id: (element as HTMLElement).dataset['control'] ?? '',
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        width: box.width,
        height: box.height,
        visible: getComputedStyle(element).visibility !== 'hidden',
      };
    }),
  );

/**
 * Lo menos que mide de ancho una zona (PLAN §4.7): 44 px (menos una décima de redondeo). Las tres
 * teclas van juntas también en el móvil (decisión de Iván, 22-12): la de en medio, reproducir, mide
 * lo que hay de una tecla a la siguiente, 25 px a 320 de ancho, y nunca menos de los 24 de WCAG 2.2.
 */
const leastWidth = (id: string): number => (id === 'play' ? 24 : 43.9);

/** Dos zonas se pisan (la del disco es una elipse, también para el puntero). */
function overlap(a: ZoneBox, b: ZoneBox): boolean {
  if (a.id === 'disc' || b.id === 'disc') {
    const [disc, other] = a.id === 'disc' ? [a, b] : [b, a];
    const nearX = Math.max(other.x - other.width / 2, Math.min(disc.x, other.x + other.width / 2));
    const nearY = Math.max(
      other.y - other.height / 2,
      Math.min(disc.y, other.y + other.height / 2),
    );
    const dx = (nearX - disc.x) / (disc.width / 2);
    const dy = (nearY - disc.y) / (disc.height / 2);
    return dx * dx + dy * dy < 1;
  }
  // Medio píxel de tolerancia: las cajas vienen con decimales.
  return (
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 - 0.5 &&
    Math.abs(a.y - b.y) < (a.height + b.height) / 2 - 0.5
  );
}

// «Tu primer bucle» (PLAN fase 13.a): la guía de la primera visita, con el 3D. El recorrido entero, en
// first-loop.spec.ts (con el plato, que no depende del WebGL por software).
test.describe('la primera visita, en 3D', () => {
  test.use({ storageState: FIRST_VISIT });
  const guide = (page: Page) => page.getByRole('region', { name: 'Tu primer bucle' });

  test('el marcador le reserva su sitio: al llegar el 3D no se mueve nada, y no tapa el aparato', async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === 'escena-dev',
      'En desarrollo, debajo del 3D va el panel de la escena, que el marcador no reserva',
    );
    test.setTimeout(150_000);
    for (const [width, height] of [
      [1440, 900],
      [1024, 768],
      [375, 812],
      [667, 375],
    ] as const) {
      const where = `a ${width} × ${height}`;
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      /** Las filas de debajo del aparato, medidas desde él (la página se puede desplazar). */
      const rows = (selectors: Record<string, string>) =>
        page.evaluate((wanted) => {
          const top = document.querySelector('#instrumento')!.getBoundingClientRect().top;
          return Object.fromEntries(
            Object.entries(wanted).map(([name, selector]) => {
              const box = document.querySelector(selector)!.getBoundingClientRect();
              return [name, [Math.round(box.top - top), Math.round(box.height)]];
            }),
          );
        }, selectors);
      const marker = 'trn-stage-placeholder:not(.stage__reserve)';
      const before = await rows({
        stage: `${marker} .box`,
        reading: `${marker} .reading`,
        guide: `${marker} .guide`,
        bar: `${marker} .bar`,
        all: '#instrumento',
      });
      const { heights, shift } = await scrollToStage(page);
      expect(heights, `${where}, en cada fotograma`).toEqual([before['all']![1]]);
      expect(shift, `${where}, los saltos`).toBeLessThanOrEqual(0.05);
      await expect(guide(page)).toBeVisible();
      const after = await rows({
        stage: '.stage3d',
        reading: 'trn-instrument-screen',
        guide: 'trn-first-loop',
        bar: 'trn-stage-toolbar',
        all: '#instrumento',
      });
      expect(after, where).toEqual(before);
      expect(await overflowX(page), where).toBe(0);
    }
  });

  test('el anillo de luz es del control que señala; al cerrarla, vuelve al foco y al puntero', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'escena-dev', 'El panel de la escena, en desarrollo');
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 800, height: 600 });
    await openInstrument(page);
    const shown = () => panel(page).getAttribute('data-resaltado');
    await expect.poll(shown).toBe('play');
    // Ni el puntero ni el foco se lo quitan.
    await zone(page, 'arm').hover();
    await zone(page, 'layer-0').focus();
    await page.keyboard.press('Tab');
    await expect(zone(page, 'layer-1')).toBeFocused();
    await expect.poll(shown).toBe('play');
    // Reproducir lleva al paso siguiente: el dial principal (con el teclado; sin mover la página).
    await page.keyboard.press(' ');
    await expect.poll(shown, { timeout: 20_000 }).toBe('main');
    // Despiezado no hay anillo; al montarlo, vuelve.
    const explode = page.getByRole('button', { name: 'Despiezar', exact: true });
    await explode.click();
    await expect.poll(shown).toBe('');
    await explode.click();
    await expect.poll(shown, { timeout: 10_000 }).toBe('main');
    await guide(page).getByRole('button', { name: 'Cerrar la guía' }).click();
    await expect(guide(page)).toHaveCount(0);
    // El foco pasa al dial principal, que ya tiene su anillo; sin foco ni puntero, ninguno.
    await expect(zone(page, 'main')).toBeFocused();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.mouse.move(2, 2);
    await expect.poll(shown).toBe('');
  });

  // Revisión de la fase 13, #6: en el móvil, «Controles» deja fuera los diales de las capas 1 y 2.
  test('si el control del paso no se ve desde donde está la cámara, dice cómo verlo', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await openInstrument(page);
    const cue = guide(page).locator('.cue p').last();
    const view = (name: string) => page.getByRole('button', { name, exact: true });
    // El botón que dice la frase.
    const whole = view(FIRST_LOOP_AWAY[1].slice(1, -1));
    const skip = guide(page).getByRole('button', { name: 'Saltar paso' });
    await skip.click();
    await skip.click();
    const level = FIRST_LOOP_CUES['level'](1).join('');
    await expect(cue).toHaveText(level);
    await expect(zone(page, 'layer-0')).toBeVisible();
    // Fuera del cuadro; y despiezado, donde no hay ningún control.
    for (const name of ['Controles', 'Despiezar']) {
      await view(name).click();
      await expect(cue, name).toHaveText(FIRST_LOOP_AWAY.join(''), { timeout: 20_000 });
      await expect(zone(page, 'layer-0')).toBeHidden();
      await whole.click();
      await expect(cue).toHaveText(level, { timeout: 20_000 });
      await expect(zone(page, 'layer-0')).toBeVisible();
    }
    // Lo que sí se ve en «Controles» se dice como siempre.
    await skip.click();
    await view('Controles').click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'controles');
    await page.waitForTimeout(1500);
    await expect(cue).toHaveText(FIRST_LOOP_CUES['shape'](1).join(''));
  });

  test('en pantalla completa también cabe todo, y pasa axe', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    await openInstrument(page);
    const results = await new AxeBuilder({ page })
      .include('#instrumento')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    expect(results.violations.map((v) => `${v.id} (${v.impact})`)).toEqual([]);
    await page.getByRole('button', { name: 'Pantalla completa' }).click();
    await page.waitForFunction(() => document.fullscreenElement !== null);
    await page.waitForTimeout(300);
    let bottom = 0;
    for (const part of [
      stage(page),
      page.locator('trn-instrument-screen'),
      page.locator('trn-first-loop'),
      page.locator('trn-stage-toolbar'),
    ]) {
      const box = (await part.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(bottom - 0.5);
      bottom = box.y + box.height;
    }
    expect(bottom).toBeLessThanOrEqual(720.5);
    await page.evaluate(() => document.exitFullscreen());
  });
});

test.describe('el instrumento 3D: ratón y teclado', () => {
  // Una ventana más pequeña que la de siempre, aún de escritorio (desde 768 px): el WebGL por
  // software (el del CI, más lento) pinta la mitad de píxeles por fotograma y deja libre el hilo
  // principal; cada tecla espera a uno.
  test.use({ viewport: { width: 800, height: 600 } });

  test('cada control, con el ratón sobre su pieza', async ({ page }) => {
    test.setTimeout(180_000);
    await openLight(page);
    // Antes de reproducir: con el WebGL por software, pintar seguido ocupa el hilo principal y los
    // movimientos del ratón llegarían después de los 500 ms de «mantener».
    // Los diales: hacia abajo, menos nivel; hacia arriba, más tempo.
    await drag(page, zone(page, 'layer-0'), 0, 40);
    await expect.poll(() => numberOf(zone(page, 'layer-0'), 'aria-valuenow')).toBeLessThan(100);
    await drag(page, zone(page, 'main'), 0, -40);
    await expect.poll(() => numberOf(zone(page, 'main'), 'aria-valuenow')).toBeGreaterThan(90);
    // El brazo, por su recorrido: de fuera (sin filtro) hacia el disco, a la izquierda.
    await drag(page, zone(page, 'arm'), -70, 10);
    await expect.poll(() => numberOf(zone(page, 'arm'), 'aria-valuenow')).toBeGreaterThan(0);
    // La rueda, en el canto derecho: hacia abajo, menos volumen.
    await drag(page, zone(page, 'volume'), 10, 40);
    await expect.poll(() => numberOf(zone(page, 'volume'), 'aria-valuenow')).toBeLessThan(100);
    // Reproducir (la primera vez, ALFAR en la capa 1).
    await play(page);
    // El disco, con la capa 1 elegida (la de ALFAR): mantener y girar la congela; soltar, la suelta.
    await zone(page, 'layer-0').click();
    const disc = zone(page, 'disc');
    // Desde un punto del disco que no tape el brazo, un cuarto de vuelta en el sentido del reloj.
    const start = await freePoint(page, 'disc', 0.7);
    const box = (await disc.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const end = start.angle + Math.PI / 2;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(
      cx + Math.cos(end) * 0.35 * box.width,
      cy + Math.sin(end) * 0.35 * box.height,
      { steps: 10 },
    );
    await expect(disc).toHaveAttribute('aria-valuetext', /Congelado/);
    await page.mouse.up();
    await expect(disc).not.toHaveAttribute('aria-valuetext', /Congelado/);
    // Pausar. En pausa (sin pintar seguido: los clics no se confunden con «mantener»), deshacer
    // vacía la capa 1 y mantener deshacer la rehace.
    await zone(page, 'play').click();
    await expect(zone(page, 'play')).toHaveAttribute('aria-pressed', 'false');
    const screen = page.locator('trn-instrument-screen');
    await zone(page, 'undo').click();
    await expect(screen).toContainText('CAPA 1 · VACÍA');
    await hold(page, zone(page, 'undo'));
    await expect(screen).toContainText('CAPA 1 · BATERÍA');
    // Mantener reproducir, sonando: para y vuelve al principio.
    await zone(page, 'play').click();
    await expect(zone(page, 'play')).toHaveAttribute('aria-pressed', 'true');
    await hold(page, zone(page, 'play'));
    await expect(zone(page, 'play')).toHaveAttribute('aria-pressed', 'false');
    // El reposo va en la trasera: desde delante no se ve, y pulsar en su esquina no lo toca (con el
    // teclado, sí). De él se vuelve reproduciendo (revisión de la fase 11, #2).
    const standby = zone(page, 'standby');
    const corner = (await standby.boundingBox())!;
    await page.mouse.click(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.waitForTimeout(300);
    await expect(standby).toHaveAttribute('aria-pressed', 'false');
    await standby.press('Enter');
    await expect(standby).toHaveAttribute('aria-pressed', 'true');
    await zone(page, 'play').click();
    await expect(standby).toHaveAttribute('aria-pressed', 'false');
    await expect(zone(page, 'play')).toHaveAttribute('aria-pressed', 'true');
  });

  // PLAN fase 12: lo que en el plato HTML prueba songs.spec.ts, con el 3D.
  test('una canción con dos toques; el disco es suyo, y cada dial vuelve a su capa', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openLight(page);
    const driver = new InstrumentDriver(page);
    await driver.putSong('Candil');
    await expect(driver.screen).toContainText('/ 1:54', { timeout: 30_000 });
    await driver.expectScreen('CANCIÓN · CANDIL');
    // El foco, en «Reproducir»: Espacio la pausa y la sigue.
    await expect(zone(page, 'play')).toBeFocused();
    await page.keyboard.press(' ');
    await driver.expectScreen('PAUSA');
    await page.keyboard.press(' ');
    await driver.expectScreen('EN MARCHA');
    // El disco, con el ratón: mantenerlo la congela; soltarlo, la suelta.
    const disc = zone(page, 'disc');
    await expect(disc).toHaveAttribute('aria-valuetext', 'Canción, 1:54');
    const at = await freePoint(page, 'disc', 0.7);
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await expect(disc).toHaveAttribute('aria-valuetext', /^Congelada en \d:\d\d de 1:54$/);
    await page.mouse.up();
    await expect(disc).toHaveAttribute('aria-valuetext', 'Canción, 1:54');
    // Pulsar el dial de la capa 2 vuelve a ella; la tecla 0, a la canción.
    await zone(page, 'layer-1').click();
    await driver.expectScreen('CAPA 2');
    await zone(page, 'layer-1').press('0');
    await driver.expectScreen('CANCIÓN · CANDIL');
  });

  test('con el teclado: el orden de siempre, las teclas de cada control y lo de §0.1', async ({
    page,
  }) => {
    // Muchas teclas, y cada una repinta el 3D por software (en el servidor de desarrollo, más lento).
    test.setTimeout(240_000);
    const driver = new InstrumentDriver(page);
    await openLight(page);
    // El orden del tabulador: el del plato HTML.
    await zone(page, 'main').focus();
    const order: (string | null)[] = [];
    for (let i = 0; i < 11; i++) {
      await page.keyboard.press('Tab');
      order.push(
        await page.evaluate(() => document.activeElement?.getAttribute('data-control') ?? null),
      );
    }
    expect(order).toEqual([
      'layer-0',
      'layer-1',
      'layer-2',
      'layer-3',
      'record',
      'play',
      'undo',
      'disc',
      'arm',
      'volume',
      'standby',
    ]);
    // Un sonido desde el menú del dial principal (el primero se renderiza: con el WebGL por software
    // ocupando la máquina, puede tardar), reproducir, y otra capa con su sonido.
    const screen = (text: string) => expect(driver.screen).toContainText(text, { timeout: 20_000 });
    await driver.chooseSound(MENU.categories.drums);
    await screen('CAPA 1 · BATERÍA');
    await driver.key('play', 'Enter');
    await expect(zone(page, 'play')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
    await driver.key('main', '2');
    await screen('CAPA 2');
    await driver.chooseSound(MENU.categories.bass);
    // Entra en el compás siguiente (la cola, en sounds.spec).
    await screen('CAPA 2 · BAJO');
    // Deshacer: la capa vuelve a estar vacía.
    await driver.key('undo', 'Enter');
    await screen('CAPA 2 · VACÍA');
    // Mantener una capa la silencia; el tempo con las flechas; el filtro con el brazo.
    await driver.key('layer-0', 'Shift+Enter');
    await expect(zone(page, 'layer-0')).toHaveAttribute('aria-valuetext', /en silencio/);
    // De diez en diez (Re Pág): menos teclas, cada una con su fotograma.
    await driver.key('main', 'PageUp');
    await driver.expectScreen('100 BPM');
    await driver.key('main', '1');
    await driver.key('arm', 'PageUp');
    await expect(zone(page, 'arm')).toHaveAttribute('aria-valuetext', 'Filtro al 10 %');
    // Espacio en el disco lo mantiene; al soltarlo, se suelta.
    await zone(page, 'disc').focus();
    await page.keyboard.down(' ');
    await expect(zone(page, 'disc')).toHaveAttribute('aria-valuetext', /Congelado/);
    await page.keyboard.up(' ');
    await expect(zone(page, 'disc')).not.toHaveAttribute('aria-valuetext', /Congelado/);
    // El reposo.
    await driver.key('standby', 'Enter');
    await expect(zone(page, 'standby')).toHaveAttribute('aria-pressed', 'true');
  });

  test('grabar una toma con el micrófono desde la tecla del 3D', async ({ page }) => {
    test.setTimeout(150_000);
    await openLight(page);
    // Con la pausa de movimiento, el 3D no pinta seguido en la cuenta ni en la toma: los clics no se
    // confunden con «mantener» (que cancelaría la toma) con el WebGL por software.
    await page.getByRole('button', { name: 'Pausar movimiento' }).click();
    const screen = page.locator('trn-instrument-screen');
    // La capa 2 (vacía), grabar (cuenta previa y toma libre) y grabar otra vez para cerrarla.
    await zone(page, 'layer-1').click();
    await expect(screen).toContainText('CAPA 2');
    await zone(page, 'record').click();
    await expect(screen).toContainText('GRABANDO', { timeout: 30_000 });
    await page.waitForTimeout(1000);
    await zone(page, 'record').click();
    await expect(screen).toContainText('CAPA 2 · GRABACIÓN', { timeout: 20_000 });
    await expect(zone(page, 'record')).toHaveAttribute('aria-pressed', 'false');
  });

  test('el anillo de luz del 3D sigue al foco del teclado y al puntero', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'escena-dev', 'El panel de la escena, en desarrollo');
    test.setTimeout(90_000);
    await openInstrument(page);
    const shown = () => panel(page).getAttribute('data-resaltado');
    await zone(page, 'main').focus();
    await page.keyboard.press('Tab');
    await expect.poll(shown).toBe('layer-0');
    await page.keyboard.press('Tab');
    await expect.poll(shown).toBe('layer-1');
    // Con el ratón encima de otro, manda el foco del teclado; sin foco, el del puntero.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await zone(page, 'arm').hover();
    await expect.poll(shown).toBe('arm');
    await page.mouse.move(2, 2);
    await expect.poll(shown).toBe('');
  });

  test('los encuadres cambian la cámara; «Inspeccionar» gira y oculta lo que tapa otra pieza', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openInstrument(page);
    // El tamaño de la pieza proyectada (`--ring-w`), no el de su zona, que nunca baja de 44 px.
    const layer = () =>
      zone(page, 'layer-0').evaluate((element) =>
        parseFloat((element as HTMLElement).style.getPropertyValue('--ring-w')),
      );
    const before = await layer();
    // Ningún encuadre ensancha la página: lo que se sale del lienzo se recorta.
    for (const [name, camera] of [
      ['Controles', 'controles'],
      ['Inspeccionar', 'inspeccionar'],
      ['Completo', 'completo'],
    ] as const) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(stage(page)).toHaveAttribute('data-camara', camera);
      await expect.poll(() => overflowX(page)).toBe(0);
    }
    await page.getByRole('button', { name: 'Capas', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'capas');
    await expect.poll(() => overflowX(page)).toBe(0);
    // De cerca, los diales de las capas se ven (y se tocan) más grandes.
    await expect.poll(layer).toBeGreaterThan(before * 1.3);
    await page.getByRole('button', { name: 'Inspeccionar', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'inspeccionar');
    const orbit = page.getByRole('slider', { name: 'Girar el aparato' });
    await orbit.focus();
    // De frente (Inicio: 0° y 40°), el cuerpo tapa el reposo, que está en la trasera (como en
    // projection.spec.ts): su control se oculta (y deja de recibir el foco). La rueda asoma por el
    // canto derecho y se ve.
    await orbit.press('Home');
    await expect(orbit).toHaveAttribute('aria-valuetext', /De frente/);
    await expect(zone(page, 'standby')).toBeHidden();
    await expect(zone(page, 'volume')).toBeVisible();
    // Desde la izquierda y bajo (80° y 10°), el cuerpo tapa la rueda. Las flechas giran de 10 en 10
    // grados y suben y bajan de 5 en 5.
    for (let i = 0; i < 8; i++) await orbit.press('ArrowLeft');
    for (let i = 0; i < 6; i++) await orbit.press('ArrowDown');
    await expect(orbit).toHaveAttribute('aria-valuenow', '-80');
    await expect(orbit).toHaveAttribute('aria-valuetext', /10° de altura/);
    await expect(orbit).toHaveAttribute('aria-valuetext', /a la izquierda/);
    await expect(zone(page, 'volume')).toBeHidden();
    // Desde detrás (150° a la derecha, lo más que gira, y a 20° de altura), el reposo se ve.
    for (let i = 0; i < 23; i++) await orbit.press('ArrowRight');
    for (let i = 0; i < 2; i++) await orbit.press('ArrowUp');
    await expect(orbit).toHaveAttribute('aria-valuenow', '150');
    await expect(zone(page, 'standby')).toBeVisible();
    // Y ahí se pulsa con el ratón, para entrar y para salir.
    for (const pressed of ['true', 'false']) {
      await zone(page, 'standby').click();
      await expect(zone(page, 'standby')).toHaveAttribute('aria-pressed', pressed);
    }
    await orbit.press('Home');
    await expect(orbit).toHaveAttribute('aria-valuetext', /De frente/);
    await expect(zone(page, 'volume')).toBeVisible();
    await page.getByRole('button', { name: 'Completo', exact: true }).click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'completo');
  });

  test('el disco va a la velocidad del transporte y un gesto llega al audio en ≤ 20 ms', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      window.__mensajes = [];
      window.__teclas = [];
      const original = MessagePort.prototype.postMessage;
      MessagePort.prototype.postMessage = function (
        this: MessagePort,
        message: unknown,
        ...rest: unknown[]
      ) {
        const type = (message as { type?: unknown } | null)?.type;
        if (typeof type === 'string') window.__mensajes!.push({ type, t: performance.now() });
        return (original as (...args: unknown[]) => void).call(this, message, ...rest);
      } as typeof original;
      addEventListener('keydown', (event) => window.__teclas!.push(event.timeStamp), {
        capture: true,
      });
    });
    await openLight(page);
    await play(page);
    // La velocidad del disco frente a la del transporte, en el mismo rato (con el tempo no vale: en
    // una máquina cargada, el reloj del audio puede ir más despacio que el de la página). El panel
    // da el giro del disco con la hora de su fotograma y el pulso con la hora a la que suena; cada
    // velocidad es la pendiente de la recta que mejor pasa por una docena de lecturas, cada una
    // de una vez (con el hilo principal ocupado, cada vuelta al navegador cuesta).
    const read = () =>
      page.evaluate(() => {
        const dev = document.querySelector('trn-stage-dev .dev')!;
        const value = (name: string) => Number(dev.getAttribute(name));
        return {
          disc: value('data-disco'),
          discAt: value('data-disco-ms'),
          beat: value('data-pulso'),
          beatAt: value('data-pulso-ms'),
        };
      });
    await expect.poll(async () => (await read()).disc, { timeout: 20_000 }).toBeGreaterThan(0);
    const discs = new Map<number, number>();
    const beats = new Map<number, number>();
    for (let i = 0; i < 14; i++) {
      const sample = await read();
      discs.set(sample.discAt, sample.disc);
      beats.set(sample.beatAt, sample.beat);
      await page.waitForTimeout(520);
    }
    const slope = (points: Map<number, number>) => {
      const list = [...points];
      const mx = list.reduce((sum, [x]) => sum + x, 0) / list.length;
      const my = list.reduce((sum, [, y]) => sum + y, 0) / list.length;
      let num = 0;
      let den = 0;
      for (const [x, y] of list) {
        num += (x - mx) * (y - my);
        den += (x - mx) ** 2;
      }
      return num / den;
    };
    expect(discs.size).toBeGreaterThan(8);
    const ratio = slope(discs) / (slope(beats) / 4);
    // El criterio es ±1 % (§5): lo fijan el test de `InstrumentMotion` (con estados que llegan tarde)
    // y la medida con la GPU del informe (0,0–0,3 %). Aquí, con el WebGL por software a unos 6
    // fotogramas por segundo y la máquina cargada, cada lectura llega con su retraso: un 3 % de
    // margen. Un fallo de verdad (otra escala, una deriva, un disco que no vuelve) se sale de largo.
    expect(Math.abs(ratio - 1)).toBeLessThan(0.03);
    // La respuesta: de la tecla al mensaje del nivel al audio. En pausa: con el WebGL por software,
    // pintar seguido ocupa el hilo principal y la tecla esperaría su turno (con la GPU, no: medido
    // en el informe).
    await zone(page, 'play').click();
    await expect(zone(page, 'play')).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(500);
    await zone(page, 'layer-1').focus();
    await page.keyboard.press('ArrowDown');
    await expect
      .poll(() =>
        page.evaluate(() => window.__mensajes!.filter((m) => m.type === 'set-level').length),
      )
      .toBeGreaterThan(0);
    const delay = await page.evaluate(() => {
      const key = window.__teclas!.at(-1)!;
      const message = window.__mensajes!.find((m) => m.type === 'set-level' && m.t >= key);
      return message ? message.t - key : Infinity;
    });
    expect(delay).toBeLessThanOrEqual(20);
  });

  for (const mode of ['movimiento reducido', '«Pausar movimiento»'] as const) {
    test(`con ${mode}, nada se mueve solo: ni el disco ni un fotograma de más`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      if (mode === 'movimiento reducido') await page.emulateMedia({ reducedMotion: 'reduce' });
      await openInstrument(page, '/?diagnostico=1');
      if (mode === '«Pausar movimiento»') {
        const pause = page.getByRole('button', { name: 'Pausar movimiento' });
        await pause.click();
        await expect(pause).toHaveAttribute('aria-pressed', 'true');
      }
      await play(page);
      await page.waitForTimeout(1500);
      const frames = () => numberOf(panel(page), 'data-fotogramas');
      const disc = () => numberOf(panel(page), 'data-disco');
      const startFrames = await frames();
      const startDisc = await disc();
      await page.waitForTimeout(2500);
      expect((await frames()) - startFrames).toBeLessThanOrEqual(2);
      expect(await disc()).toBe(startDisc);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    });
  }
});

// --- A pantalla completa: los avisos, los paneles y «Atajos» ----------------------------------------
//
// Hasta la 1.3.0, a pantalla completa iba solo el marco del aparato, y todo esto, que va detrás, se
// quedaba en la página: tapado, sin poder recibir el foco y fuera del árbol de accesibilidad.

const notices = (page: Page) => page.locator('trn-instrument-notices');
const help = (page: Page) => page.getByRole('region', { name: 'Atajos de teclado' });
const closeHelp = (page: Page) => help(page).getByRole('button', { name: 'Cerrar', exact: true });
const errorNotice = (page: Page) => page.locator('trn-instrument-shell').getByRole('alert');
/** Con su texto: se mira en cuanto sale, porque a los seis segundos se va solo. */
const micError = (page: Page) =>
  errorNotice(page).filter({ hasText: 'El navegador no deja usar el micrófono.' });
const isFullscreen = (page: Page) => page.evaluate(() => document.fullscreenElement !== null);

async function goFullscreen(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pantalla completa' }).click();
  await page.waitForFunction(() => document.fullscreenElement !== null);
  await page.waitForTimeout(300);
}

/** El sitio del aparato, de la lectura y de la barra: ningún aviso los mueve. */
const places = (page: Page) =>
  page.evaluate(() =>
    ['.stage3d', 'trn-instrument-screen', 'trn-stage-toolbar .bar'].map((selector) => {
      const { x, y, width, height } = document.querySelector(selector)!.getBoundingClientRect();
      return [selector, ...[x, y, width, height].map(Math.round)].join(' ');
    }),
  );

/** La hoja de los avisos: si hay algo en ella, si está entera en la pantalla y si pisa el aparato. */
const sheet = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('trn-instrument-notices')!.getBoundingClientRect();
    const device = document.querySelector('.stage3d')!.getBoundingClientRect();
    const across = Math.min(box.right, device.right) - Math.max(box.left, device.left);
    const down = Math.min(box.bottom, device.bottom) - Math.max(box.top, device.top);
    const inside =
      box.left > -1 && box.top > -1 && box.right < innerWidth + 1 && box.bottom < innerHeight + 1;
    return { shown: box.height > 0, inside, overDevice: across > 1 && down > 1 };
  });
const APART = { shown: true, inside: true, overDevice: false };

/** Los botones de la barra: sin los de la lista de canciones, que está cerrada. */
const tools = (page: Page) => page.locator('trn-stage-toolbar button:visible');

/** Los botones de la barra que no se ven enteros. */
async function coveredTools(page: Page): Promise<string[]> {
  // Sin el puntero encima de ninguno: su etiqueta también tapa.
  await page.mouse.move(2, 2);
  const covered: string[] = [];
  for (const button of await tools(page).all()) {
    if ((await look(button)) !== 'se ve') covered.push((await button.innerText()).trim());
  }
  return covered;
}

/** Una sesión vacía a la que le falta el archivo de su canción. */
const WITHOUT_ITS_SONG = writeTorno(
  {
    sampleRate: 48_000,
    bpm: 90,
    layers: Array.from({ length: 4 }, () => ({
      pcm: null,
      lengthBeats: 0,
      offsetBeats: 0,
      source: null,
      level: 1,
      muted: false,
      pan: 0,
      reversed: false,
      filter: 0,
    })),
  },
  DEFAULT_SETTINGS,
  {
    source: 'file',
    id: 'Mi maqueta.wav',
    seconds: 20,
    level: 1,
    filter: 0,
    repeat: false,
    startBeat: null,
    bpm: 0,
    barSeconds: 0,
  },
);

test.describe('los avisos y «Atajos», a pantalla completa', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test.beforeEach(() => {
    test.skip(test.info().project.name === 'escena-dev', 'Con el build publicado basta');
    test.setTimeout(120_000);
  });

  test('la chuleta se ve al abrirla con su botón y con «?», y se cierra con el suyo', async ({
    page,
  }) => {
    await openInstrument(page);
    await goFullscreen(page);
    const before = await places(page);
    // Con el ratón.
    await page.getByRole('button', { name: 'Atajos' }).click();
    await expectSeen(help(page).getByRole('heading'), 'el título de la chuleta');
    await expectSeen(closeHelp(page), '«Cerrar»');
    expect(await heard(page, 'Con el foco dentro del instrumento')).toBe(true);
    expect(await sheet(page)).toEqual(APART);
    expect(await places(page)).toEqual(before);
    expect(await coveredTools(page)).toEqual([]);
    await closeHelp(page).click();
    await expect(help(page)).toHaveCount(0);

    // Con el teclado: va detrás de la barra, y se ve dónde está el foco.
    await zone(page, 'play').focus();
    await page.keyboard.press('?');
    await expectSeen(closeHelp(page), '«Cerrar», con «?»');
    await page.getByRole('button', { name: 'Despiezar', exact: true }).focus();
    for (const name of ['Ver la guía «Tu primer bucle»', 'Cerrar']) {
      await page.keyboard.press('Tab');
      const button = help(page).getByRole('button', { name, exact: true });
      await expect(button).toBeFocused();
      await expectSeen(button, name);
    }
    await expect(closeHelp(page)).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Enter');
    await expect(help(page)).toHaveCount(0);
    // Sigue a pantalla completa, y el foco no se pierde: vuelve a una tecla, donde valen los atajos.
    expect(await isFullscreen(page)).toBe(true);
    await expect(zone(page, 'play')).toBeFocused();
    expect(await zone(page, 'play').evaluate((key) => key.matches(':focus-visible'))).toBe(true);
    await page.keyboard.press('?');
    await expectSeen(closeHelp(page), '«Cerrar», otra vez con «?»');

    // Despiezado no hay teclas a la vista: el foco vuelve a la barra.
    const explode = page.getByRole('button', { name: 'Despiezar', exact: true });
    await explode.click();
    await expect(stage(page)).toHaveAttribute('data-camara', 'despiezado');
    await closeHelp(page).focus();
    await page.keyboard.press('Enter');
    await expect(help(page)).toHaveCount(0);
    await expect(explode).toBeFocused();
  });

  test('un error del micrófono se ve y, al irse, no deja nada encima', async ({ page }) => {
    await instrumentAudio(page, { micDenied: true });
    await openInstrument(page);
    await goFullscreen(page);
    const before = await places(page);
    await zone(page, 'record').click();
    await expectSeen(micError(page), 'el error');
    expect(await sheet(page)).toEqual(APART);
    expect(await places(page)).toEqual(before);
    await expect(errorNotice(page)).toBeEmpty({ timeout: 15_000 });
    await expect(notices(page)).toHaveCSS('block-size', '0px');
  });

  test('pasa axe con un error y con la chuleta abierta', async ({ page }) => {
    // El motor que no carga: su error se queda. El del micrófono se va solo antes de que axe acabe en
    // un equipo lento.
    await instrumentAudio(page, { moduleDelayMs: 90_000 });
    await openInstrument(page);
    await goFullscreen(page);
    // Solo lo que está a pantalla completa, y con el aviso dentro: axe no sabe qué tapa a qué, y daba
    // por bueno lo que se quedaba detrás.
    const shown = page.locator(':fullscreen');
    const audit = async () => {
      const { violations } = await new AxeBuilder({ page })
        .include(':fullscreen')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
        .analyze();
      return violations.map(({ id, impact }) => `${id} (${impact})`);
    };
    await zone(page, 'play').click();
    await expect(shown.getByRole('button', { name: 'Reintentar' })).toBeVisible({
      timeout: 15_000,
    });
    expect(await audit()).toEqual([]);
    await page.getByRole('button', { name: 'Atajos' }).click();
    await expect(shown.getByRole('heading', { name: 'Atajos de teclado' })).toBeVisible();
    expect(await audit()).toEqual([]);
  });

  test('las regiones vivas son las mismas al entrar y al salir; si el motor no carga, se dice y se reintenta', async ({
    page,
  }) => {
    await instrumentAudio(page, { moduleDelayMs: 7000, moduleDelayOnce: true });
    await openInstrument(page);
    // Con una marca en cada una: una copia, o una que se volviera a crear, no la llevaría.
    const regions = page
      .locator('trn-instrument-shell')
      .locator('[role="status"], [role="alert"], [aria-live]');
    const marks = () => regions.evaluateAll((all) => all.map((region) => region.dataset['marca']));
    await regions.evaluateAll((all) =>
      all.forEach((region, i) => (region.dataset['marca'] = `${i}`)),
    );
    const before = await marks();
    expect(before).toEqual(['0', '1', '2', '3']);
    await goFullscreen(page);
    expect(await marks()).toEqual(before);
    const still = await places(page);

    await zone(page, 'play').click();
    await expectSeen(notices(page).getByText('Preparando el audio…'), 'el estado del audio');
    const retry = page.getByRole('button', { name: 'Reintentar' });
    await expect(retry).toBeVisible({ timeout: 15_000 });
    await expectSeen(retry, '«Reintentar»');
    expect(await heard(page, 'El audio no ha cargado')).toBe(true);
    // Este error se queda: da tiempo a mirar que no mueve ni tapa nada.
    expect(await sheet(page)).toEqual(APART);
    expect(await places(page)).toEqual(still);
    expect(await coveredTools(page)).toEqual([]);
    await retry.click();
    await expect(retry).toHaveCount(0, { timeout: 15_000 });
    await expect(zone(page, 'play')).toBeFocused();

    await page.evaluate(() => document.exitFullscreen());
    await page.waitForFunction(() => document.fullscreenElement === null);
    expect(await marks()).toEqual(before);
  });

  test('lo que ya esperaba respuesta al entrar se ve y se contesta: la canción que falta y la sesión anterior', async ({
    page,
  }) => {
    await openInstrument(page);
    const driver = new InstrumentDriver(page);
    await openFile(driver, 'sesion.torno', WITHOUT_ITS_SONG);
    const skip = page.getByRole('button', { name: 'Seguir sin ella' });
    await expect(skip).toBeVisible();
    await goFullscreen(page);
    const before = await places(page);
    await expectSeen(page.getByRole('button', { name: 'Elegir el archivo' }), 'elegir el archivo');
    await expectSeen(skip, 'seguir sin la canción');
    expect(await sheet(page)).toEqual(APART);
    expect(await coveredTools(page)).toEqual([]);
    await skip.click();
    await expect(skip).toHaveCount(0);
    await expect(zone(page, 'play')).toBeFocused();
    expect(await places(page)).toEqual(before);
    await driver.chooseSound();
    await expect(driver.screen).not.toContainText('VACÍA');
    // En un equipo lento, lo de antes del sonido ya está autoguardado: hace falta una copia posterior.
    const chosen = await page.evaluate(() => Date.now());
    await driver.key('layer-0', 'ArrowDown');
    await expect.poll(async () => (await autosavedAt(page)) ?? 0).toBeGreaterThan(chosen);

    await openInstrument(page);
    await goFullscreen(page);
    const recover = page.getByRole('button', { name: 'Recuperar la sesión anterior' });
    await expectSeen(recover, 'recuperar la sesión');
    await expectSeen(page.getByRole('button', { name: 'Empezar de cero' }), 'empezar de cero');
    expect(await sheet(page)).toEqual(APART);
    expect(await places(page)).toEqual(before);
    expect(await coveredTools(page)).toEqual([]);
    await recover.click();
    await driver.expectScreen('SESIÓN RECUPERADA');
    await expect(recover).toHaveCount(0);
    await expect(zone(page, 'play')).toBeFocused();
  });
});

test.describe('el instrumento 3D en el móvil', () => {
  test.use({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });

  // De pie, la caja es cuadrada y de borde a borde; tumbado, 5:4 y con la barra al lado; y si no cabe
  // al lado, cuadrada y no más pequeña que la de 24 px por tecla. También a 320 px, el ancho mínimo de
  // WCAG 1.4.10 (320 × 256: un escritorio con el zum al 400 %): ahí la capa 1 y el volumen se apartan
  // un poco para no pisarse (revisión de la fase 6, #13). La tecla de en medio, tan ancha como el paso
  // entre teclas (`leastWidth`).
  test('zonas táctiles de 44 px, sin pisarse, de pie y tumbado', async ({ page }) => {
    test.setTimeout(120_000);
    await openInstrument(page);
    for (const [width, height, side, ratio] of [
      [360, 740, 360, 1],
      [320, 740, 320, 1],
      [320, 256, 320, 1],
      [568, 320, 336, 1],
      [640, 360, 342, 1.25],
      [667, 375, 368, 1.25],
    ] as const) {
      await page.setViewportSize({ width, height });
      const where = `a ${width} × ${height}`;
      // Las zonas se recolocan con el siguiente fotograma.
      await expect(async () => {
        const box = (await stage(page).boundingBox())!;
        expect(Math.abs(box.width - side), where).toBeLessThan(1);
        expect(box.width / box.height, where).toBeCloseTo(ratio, 2);
        const zones = await zoneBoxes(page);
        expect(zones, where).toHaveLength(12);
        for (const zone of zones) {
          expect(zone.visible, `${zone.id} ${where}`).toBe(true);
          expect(zone.width, `${zone.id} ${where}`).toBeGreaterThanOrEqual(leastWidth(zone.id));
          expect(zone.height, `${zone.id} ${where}`).toBeGreaterThanOrEqual(43.9);
          // Dentro de la caja: lo de fuera lo recorta la capa de controles.
          expect(zone.x - zone.width / 2, `${zone.id} ${where}`).toBeGreaterThan(box.x - 1);
          expect(zone.x + zone.width / 2, `${zone.id} ${where}`).toBeLessThan(
            box.x + box.width + 1,
          );
        }
        // El brazo acaba sobre el vinilo (fase 11): su zona pisa la del disco a propósito y queda
        // encima (projection.spec.ts).
        const pairs: string[] = [];
        for (let i = 0; i < zones.length; i++) {
          for (let j = i + 1; j < zones.length; j++) {
            const pair = `${zones[i]!.id}–${zones[j]!.id}`;
            if (pair !== 'disc–arm' && overlap(zones[i]!, zones[j]!)) pairs.push(pair);
          }
        }
        expect(pairs, where).toEqual([]);
      }).toPass({ timeout: 15_000 });
      // Con el 3D ya llegado, la página tampoco se desplaza a lo ancho (WCAG 1.4.10 a 320 px).
      expect(await overflowX(page), where).toBe(0);
    }
  });

  // Fase 11: con un móvil grande tumbado, la portada seguía en dos columnas y el escenario, que ahí
  // lleva la barra al lado, no cabía en la suya: a 932 × 430 la página se salía 249 px.
  for (const [width, height] of [
    [667, 375],
    [932, 430],
  ] as const) {
    test(`tumbado (${width} × ${height}), el aparato, la lectura y la barra caben en la página`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      await openInstrument(page);
      expect(await overflowX(page)).toBe(0);
      const box = (await stage(page).boundingBox())!;
      for (const [name, selector] of [
        ['la lectura', 'trn-instrument-screen'],
        ['la barra', 'trn-stage-toolbar .bar'],
      ] as const) {
        const side = (await page.locator(selector).boundingBox())!;
        // Al lado del aparato, sin pisarlo ni salirse, y con sitio para leerse.
        expect(side.x, name).toBeGreaterThanOrEqual(box.x + box.width);
        expect(side.x + side.width, name).toBeLessThanOrEqual(width);
        expect(side.width, name).toBeGreaterThan(200);
      }
    });
  }

  // Revisión de la fase 8, #5: en pantalla completa, en vertical la caja se salía por la derecha y
  // en horizontal se quedaba en 208 × 166 px (y en 55 × 44 a 667 × 375). Desde la fase 11, en un
  // móvil nunca es más pequeña que en la página: a 320 px, la tecla de reproducir bajaba de 24.
  for (const [orientation, width, height] of [
    ['vertical', 360, 740],
    ['vertical (pequeño)', 320, 640],
    ['horizontal', 844, 390],
    ['horizontal (pequeño)', 667, 375],
  ] as const) {
    test(`en pantalla completa, en ${orientation}, el aparato cabe y no se queda pequeño`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width, height });
      await openInstrument(page);
      const inPage = (await stage(page).boundingBox())!;
      await page.getByRole('button', { name: 'Pantalla completa' }).click();
      await page.waitForFunction(() => document.fullscreenElement !== null);
      await page.waitForTimeout(300);
      const box = (await stage(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(-0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(height + 0.5);
      expect(box.width).toBeGreaterThanOrEqual(inPage.width - 0.5);
      // En horizontal, la barra va al lado y la caja, centrada en el alto.
      if (width > height) expect(box.y * 2 + box.height).toBeCloseTo(height, 0);
      // También a pantalla completa, cada control con su zona.
      for (const zone of await zoneBoxes(page)) {
        expect(zone.width, zone.id).toBeGreaterThanOrEqual(leastWidth(zone.id));
        expect(zone.height, zone.id).toBeGreaterThanOrEqual(43.9);
      }
      // Y la lista de canciones: abajo, a lo ancho, y sin nada que la tape.
      const driver = new InstrumentDriver(page);
      await driver.openSongs();
      const list = (await driver.songList.boundingBox())!;
      expect([list.x, list.width, list.y + list.height]).toEqual([0, width, height]);
      expect(list.y).toBeGreaterThanOrEqual(0);
      for (const row of await driver.songList.getByRole('button').all()) {
        await row.click({ trial: true });
      }
      await page.evaluate(() => document.exitFullscreen());
    });
  }

  // Una pantalla de pie casi cuadrada (un plegable abierto): ahí la caja sí mide menos que en la
  // página, para que se vea todo a la vez (segunda revisión de la fase 11, #11).
  test('en pantalla completa y casi cuadrada, se ven a la vez el aparato, la lectura y la barra', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const [width, height] = [600, 800];
    await page.setViewportSize({ width, height });
    await openInstrument(page);
    await page.getByRole('button', { name: 'Pantalla completa' }).click();
    await page.waitForFunction(() => document.fullscreenElement !== null);
    await page.waitForTimeout(300);
    let bottom = 0;
    for (const part of [
      stage(page),
      page.locator('trn-instrument-screen'),
      page.locator('trn-stage-toolbar'),
    ]) {
      const box = (await part.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(bottom - 0.5);
      bottom = box.y + box.height;
    }
    expect(bottom).toBeLessThanOrEqual(height + 0.5);
    for (const zone of await zoneBoxes(page)) {
      expect(zone.width, zone.id).toBeGreaterThanOrEqual(leastWidth(zone.id));
      expect(zone.height, zone.id).toBeGreaterThanOrEqual(43.9);
    }
    await page.evaluate(() => document.exitFullscreen());
  });

  // Ahí no hay sitio libre para todo: los avisos salen por abajo, y lo que tapan de la barra se destapa
  // al desplazarse y al llegar con el foco.
  for (const [orientation, width, height] of [
    ['vertical', 360, 740],
    ['horizontal', 844, 390],
  ] as const) {
    test(`en pantalla completa, en ${orientation}, los avisos y «Atajos» se ven sin pisar el aparato`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name === 'escena-dev', 'Con el build publicado basta');
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height });
      await instrumentAudio(page, { micDenied: true });
      await openInstrument(page);
      await goFullscreen(page);
      const before = await places(page);
      // Como un dedo: `tap()` desplaza antes la pantalla, y aquí se mira que nada se mueva.
      const touch = async (target: Locator) => {
        const box = (await target.boundingBox())!;
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      };
      await touch(zone(page, 'record'));
      await expectSeen(micError(page), 'el error');
      expect(await sheet(page)).toEqual(APART);
      expect(await places(page)).toEqual(before);

      await touch(page.getByRole('button', { name: 'Atajos' }));
      await expectSeen(closeHelp(page), '«Cerrar»');
      expect(await sheet(page)).toEqual(APART);
      expect(await places(page)).toEqual(before);
      // Leída la chuleta hasta el final, otro error también se ve: la hoja vuelve arriba.
      await expect(errorNotice(page)).toBeEmpty({ timeout: 15_000 });
      await notices(page).evaluate((node) => node.scrollTo(0, node.scrollHeight));
      await touch(zone(page, 'record'));
      await expectSeen(micError(page), 'otro error, con la chuleta abierta');
      expect(await places(page)).toEqual(before);
      for (const button of await tools(page).all()) {
        await button.focus();
        await expectSeen(button, `«${(await button.innerText()).trim()}», con el foco`);
      }
      // Sin nada que decir, lo que el foco haya desplazado vuelve a su sitio.
      await touch(closeHelp(page));
      await expect(help(page)).toHaveCount(0);
      await expect(errorNotice(page)).toBeEmpty({ timeout: 15_000 });
      await expect.poll(() => places(page)).toEqual(before);

      // La guía, desde la chuleta: se lleva el foco y se ve, sin desplazar el aparato.
      await touch(page.getByRole('button', { name: 'Atajos' }));
      await touch(help(page).getByRole('button', { name: 'Ver la guía «Tu primer bucle»' }));
      const guide = page.locator('trn-first-loop section');
      await expect(guide).toBeFocused();
      await expectSeen(guide, 'la guía');
      expect(await page.evaluate(() => document.fullscreenElement?.scrollTop)).toBe(0);
    });
  }

  test('en el móvil, ningún encuadre ensancha la página', async ({ page }) => {
    test.setTimeout(90_000);
    await openInstrument(page);
    for (const [name, camera] of [
      ['Capas', 'capas'],
      ['Controles', 'controles'],
      ['Inspeccionar', 'inspeccionar'],
      ['Completo', 'completo'],
    ] as const) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect(stage(page)).toHaveAttribute('data-camara', camera);
      await expect.poll(() => overflowX(page)).toBe(0);
    }
  });

  test('con el dedo: tocar y arrastrar los controles; fuera de ellos, la página se desplaza', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await openInstrument(page);
    const cdp = await page.context().newCDPSession(page);
    const swipe = async (x: number, y: number, dx: number, dy: number) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: x + (dx * i) / 10, y: y + (dy * i) / 10 }],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    // Un dial con el dedo: hacia abajo, menos nivel, sin mover la página (antes de reproducir: ver
    // el test del ratón). Luego, una tecla con un toque; y después el desplazamiento: un toque
    // mientras la página aún se desliza solo la para.
    const scroll = () => page.evaluate(() => Math.round(window.scrollY));
    const before = await scroll();
    const dial = (await zone(page, 'layer-1').boundingBox())!;
    await swipe(dial.x + dial.width / 2, dial.y + dial.height / 2, 0, 50);
    await expect.poll(() => numberOf(zone(page, 'layer-1'), 'aria-valuenow')).toBeLessThan(100);
    expect(await scroll()).toBe(before);
    // Mantener una capa con el dedo la silencia (sin abrir la selección de texto).
    const layer = (await zone(page, 'layer-0').boundingBox())!;
    const point = { x: layer.x + layer.width / 2, y: layer.y + layer.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForTimeout(700);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(zone(page, 'layer-0')).toHaveAttribute('aria-valuetext', /en silencio/);
    expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe('');
    await play(page, 'tap');
    // Fuera de los controles (la esquina de abajo a la izquierda del lienzo), la página se desplaza.
    const box = (await stage(page).boundingBox())!;
    await swipe(box.x + 12, box.y + box.height - 12, 0, -150);
    await expect.poll(scroll).toBeGreaterThan(before + 50);
  });
});
