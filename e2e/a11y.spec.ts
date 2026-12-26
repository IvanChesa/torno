import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settleReveal } from './support/reveal';
import { expectTipBehaves } from './support/tips';

// Accesibilidad de la fase 8 (PLAN, tarea 3), contra el build: axe en el móvil y con la chuleta
// abierta, la web a 320 px sin desplazarse a lo ancho (WCAG 1.4.10), con el zum al 200 % (1.4.4) y
// con el espaciado de texto de 1.4.12. Los estados del 3D (sus vistas, con su barra), en
// stage.spec.ts; las rutas de siempre, en static.spec.ts.

const ROUTES = ['/?sin3d=1', '/sobre-el-proyecto', '/404'];
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

/** Baja hasta el final poco a poco (lo de abajo llega al acercarse) y vuelve arriba. */
async function scrollThrough(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(40);
  }
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function axe(page: Page): Promise<string[]> {
  await settleReveal(page);
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
}

/**
 * El foco, si lo tapa la cabecera fija (WCAG 2.4.11): lo que hay más arriba en su centro o junto a
 * sus bordes de arriba y de abajo. Lo que está dentro de ella no cuenta. `null` si el foco ha salido
 * de la página.
 */
async function focusCovered(page: Page): Promise<{ name: string; covered: boolean } | null> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement) || element === document.body) return null;
    const label = element.getAttribute('aria-label') ?? element.textContent ?? '';
    const name = `${element.tagName.toLowerCase()} «${label.trim().slice(0, 40)}»`;
    const header = document.querySelector('.site-header')!;
    const box = element.getBoundingClientRect();
    if (header.contains(element) || box.width * box.height === 0) return { name, covered: false };
    const x = box.left + box.width / 2;
    const covered = [box.top + 2, box.top + box.height / 2, box.bottom - 2].some((y) =>
      header.contains(document.elementFromPoint(x, y)),
    );
    return { name, covered };
  });
}

/** Lo que se sale a lo ancho: la página y, si la hay, la primera caja que se pasa del borde. */
async function overflow(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= width) return null;
    const wide = [...document.querySelectorAll('body *')].find(
      (element) => element.getBoundingClientRect().right > width + 1,
    );
    return `${document.documentElement.scrollWidth} > ${width}: ${wide?.tagName.toLowerCase()}.${wide?.className}`;
  });
}

test.describe('accesibilidad (fase 8)', () => {
  test.describe('en el móvil', () => {
    test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

    for (const route of ROUTES) {
      test(`${route}: axe sin violaciones, recorrida entera`, async ({ page }) => {
        await page.goto(route);
        await scrollThrough(page);
        expect(await axe(page)).toEqual([]);
      });
    }
  });

  test('el plato HTML con la chuleta de atajos abierta pasa axe', async ({ page }) => {
    await page.goto('/?sin3d=1');
    const tools = page.getByRole('button', { name: 'Atajos' });
    await tools.click();
    await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  // WCAG 1.4.10: a 320 px de ancho, nada obliga a desplazarse a lo ancho. En `/`, con el marcador
  // del 3D (aún no llega: no hay gestos); con el 3D ya llegado, en stage.spec.ts (las zonas táctiles a
  // 320 px).
  for (const route of [...ROUTES, '/']) {
    test(`${route}: a 320 px no hay desplazamiento a lo ancho`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(route);
      await scrollThrough(page);
      expect(await overflow(page)).toBeNull();
    });
  }

  // WCAG 1.4.4: el zum del navegador al 200 % en una pantalla de 1280 × 800 es una ventana de 640 ×
  // 400 px CSS con el doble de densidad.
  for (const route of ROUTES) {
    test(`${route}: con el zum al 200 %, todo cabe y se llega a todo`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: 640, height: 400 },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();
      await page.goto(route);
      await scrollThrough(page);
      expect(await overflow(page)).toBeNull();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
      await context.close();
    });
  }

  // WCAG 1.4.12: con más interlínea y más espacio entre párrafos, letras y palabras, nada se corta
  // ni se sale (el texto de los botones tampoco).
  for (const route of ROUTES) {
    test(`${route}: con el espaciado de texto de WCAG 1.4.12, nada se corta`, async ({ page }) => {
      await page.goto(route);
      await page.addStyleTag({
        content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
          p { margin-block-end: 2em !important; }`,
      });
      await scrollThrough(page);
      expect(await overflow(page)).toBeNull();
      // Ningún botón ni enlace con su texto recortado (más ancho o más alto que su caja). El de un
      // botón de icono va fuera de él, en su etiqueta.
      const texts = 'button:not(.toggle--icon), .toggle__tip, a.button';
      const clipped = await page.evaluate(
        (selector) =>
          [...document.querySelectorAll<HTMLElement>(selector)]
            .filter((element) => element.offsetParent !== null)
            .filter(
              (element) =>
                element.scrollWidth > element.clientWidth + 1 ||
                element.scrollHeight > element.clientHeight + 1,
            )
            .map((element) => element.textContent?.trim().slice(0, 40)),
        texts,
      );
      expect(clipped).toEqual([]);
    });
  }

  // Fase 11, segunda revisión de estrategia, punto 5: fijo en una esquina, tapaba la franja de rasgos
  // y el autoguardado. En la cabecera no tapa nada y, a cualquier ancho, cabe sin pisar lo de al lado.
  test('«Pausar movimiento» va en la cabecera, sin pisar nada, y con su nombre a la vista con el foco', async ({
    page,
  }) => {
    await page.goto('/?sin3d=1');
    const pause = page.locator('.site-header').getByRole('button', { name: 'Pausar movimiento' });
    for (const width of [320, 344, 360, 375, 560, 600, 800, 980, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const where = `a ${width} px`;
      // Nada va fijo sobre la página: solo la cabecera, que es `sticky`. (La lista de canciones,
      // cerrada, no se pinta.)
      const { fixed, clashes, size } = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('.site-header a, .site-header button')]
          .map((element) => ({
            name: element.textContent!.trim(),
            box: element.getBoundingClientRect(),
          }))
          .filter(({ box }) => box.width > 0);
        const button = document.querySelector('.site-header button')!.getBoundingClientRect();
        return {
          fixed: [...document.querySelectorAll('body *')]
            .filter((element) => getComputedStyle(element).position === 'fixed')
            .filter((element) => element.getClientRects().length > 0)
            .map((element) => element.className),
          clashes: boxes.flatMap((a, i) =>
            boxes
              .slice(i + 1)
              .filter(
                (b) =>
                  a.box.left < b.box.right &&
                  b.box.left < a.box.right &&
                  a.box.top < b.box.bottom &&
                  b.box.top < a.box.bottom,
              )
              .map((b) => `${a.name} · ${b.name}`),
          ),
          size: [button.width, button.height],
        };
      });
      expect(fixed, where).toEqual([]);
      expect(clashes, where).toEqual([]);
      expect(Math.min(...size), where).toBeGreaterThanOrEqual(44);
      await pause.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(pause).toBeFocused();
      const tip = pause.locator('.toggle__tip');
      await expect(tip).toHaveCSS('opacity', '1');
      const box = (await tip.boundingBox())!;
      expect(box.x, where).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, where).toBeLessThanOrEqual(width);
      // Tampoco la etiqueta tapa ningún otro enlace de la cabecera, ni se queda a ras: donde la letra
      // sale algo más ancha (en Linux) lo taparía.
      const air = 8;
      for (const link of await page.locator('.site-header a').all()) {
        const other = await link.boundingBox();
        if (!other) continue;
        const covered =
          box.x < other.x + other.width + air &&
          other.x < box.x + box.width + air &&
          box.y < other.y + other.height &&
          other.y < box.y + box.height;
        expect(covered, `${where}: ${await link.textContent()}`).toBe(false);
      }
      expect(await overflow(page), where).toBeNull();
    }
  });

  // Fase 13 (WCAG 1.4.13): lo que sale al pasar el puntero o con el foco se puede cerrar sin moverlos
  // (Escape), aguanta el puntero encima y no se va solo. La de la cabecera, en sus cuatro sitios
  // (debajo, a la derecha, debajo otra vez y a la izquierda); las de la barra del 3D, en stage.spec.ts.
  test('la etiqueta de un icono aguanta el puntero encima y se cierra con Escape', async ({
    page,
  }) => {
    await page.goto('/?sin3d=1');
    const pause = page.locator('.site-header').getByRole('button', { name: 'Pausar movimiento' });
    const tip = pause.locator('.toggle__tip');
    for (const width of [340, 420, 800, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await expectTipBehaves(page, pause, tip, `a ${width} px`);
    }
    // Con el foco del teclado: Escape la cierra y el foco se queda donde estaba.
    await page.mouse.move(2, 700);
    await page.locator('.skip-link').focus();
    while (!(await pause.evaluate((button) => button === document.activeElement))) {
      await page.keyboard.press('Tab');
    }
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await expect(pause).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(tip).toBeVisible();
  });

  // Segunda revisión de la fase 11, #12: hasta 61,24 rem la navegación baja a su propia fila y el
  // tabulador iba y venía entre las dos. Sigue las filas que se ven (`reading-flow`); donde no se
  // admite, el orden del HTML, que sube una sola vez. Se carga a cada ancho, como quien entra: si la
  // ventana cambia con la página abierta, Chrome 156 a veces deja de seguirlo y va por el HTML.
  test('en la cabecera, el tabulador sigue las filas que se ven', async ({ page }) => {
    /** Cuántas veces se sube de fila, con la mitad del alto de cada control. */
    const climbs = (middles: number[]) =>
      middles.filter((middle, i) => i > 0 && middle < middles[i - 1]! - 12).length;
    for (const width of [320, 375, 560, 800, 980, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/sobre-el-proyecto');
      const where = `a ${width} px`;
      const inHtml = await page.evaluate(() =>
        [...document.querySelectorAll('.site-header a, .site-header button')]
          .map((element) => element.getBoundingClientRect())
          .filter((box) => box.width > 0)
          .map((box) => box.top + box.height / 2),
      );
      expect(climbs(inHtml), `${where}, en el HTML`).toBeLessThanOrEqual(1);
      await page.locator('.skip-link').focus();
      const focused: number[] = [];
      while (focused.length < inHtml.length) {
        await page.keyboard.press('Tab');
        const box = (await page.locator('.site-header :focus').boundingBox())!;
        focused.push(box.y + box.height / 2);
      }
      expect(climbs(focused), where).toBe(0);
      // Y se ha pasado por todos.
      expect(focused.toSorted((x, y) => x - y)).toEqual(inHtml.toSorted((x, y) => x - y));
    }
  });

  // En el móvil la cabecera se queda arriba al desplazarse: junto a lo que se mueve hay otro.
  test('en el móvil, «Pausar movimiento» también está junto al instrumento, y es el mismo', async ({
    page,
  }) => {
    await page.goto('/?sin3d=1');
    const header = page.locator('.site-header').getByRole('button', { name: 'Pausar movimiento' });
    const near = page.locator('#instrumento').getByRole('button', { name: 'Pausar movimiento' });
    for (const [width, height, shown] of [
      [1440, 900, false],
      [768, 1024, false],
      [375, 812, true],
      [844, 390, true],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(near, `a ${width} × ${height}`).toBeVisible({ visible: shown });
      await expect(page.locator('.site-header')).toHaveCSS('position', shown ? 'static' : 'sticky');
    }
    await near.click();
    await expect(near).toHaveAttribute('aria-pressed', 'true');
    await expect(header).toHaveAttribute('aria-pressed', 'true');
  });

  // Fase 11, segunda revisión de estrategia, punto 4: el titular y el párrafo pisaban la esquina del
  // aparato. Su canto izquierdo, en la foto (1280 × 800), va de (640, 210) a (433, 455).
  test('la noche: el texto no pisa el aparato a ningún ancho', async ({ page }) => {
    await page.goto('/?sin3d=1');
    for (const width of [861, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('trn-night').scrollIntoViewIfNeeded();
      await expect(page.locator('trn-night img')).toBeVisible();
      const gap = await page.evaluate(() => {
        const photo = document.querySelector('trn-night img')!.getBoundingClientRect();
        // La foto cubre su caja (`object-fit: cover`), pegada a la derecha y con un 60 % de lo que
        // sobra de alto por arriba (`object-position`).
        const scale = Math.max(photo.width / 1280, photo.height / 800);
        const left = photo.right - 1280 * scale;
        const top = photo.top - (800 * scale - photo.height) * 0.6;
        const edge = (y: number) => {
          const row = Math.min(Math.max((y - top) / scale, 210), 455);
          return left + scale * (640 - ((640 - 433) * (row - 210)) / (455 - 210));
        };
        const gaps: number[] = [];
        for (const element of document.querySelectorAll('trn-night h2 .line, trn-night p')) {
          const text = document.createRange();
          text.selectNodeContents(element);
          for (const line of text.getClientRects()) gaps.push(edge(line.bottom) - line.right);
        }
        return Math.min(...gaps);
      });
      expect(gap, `a ${width} px`).toBeGreaterThan(24);
    }
  });

  // WCAG 2.4.11: la cabecera es fija desde 48 rem (fase 11) y, hasta 61,24 rem, baja la navegación
  // a su fila. Ni el foco ni lo que se enseña al saltar a un ancla quedan debajo de ella
  // (`scroll-padding`, en base.css y shell.css). Hacia atrás, el navegador alinea cada foco arriba,
  // junto a la cabecera; hacia delante, abajo.
  for (const width of [800, 1440]) {
    test(`/: a ${width} px, la cabecera no tapa el foco ni las anclas`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/?sin3d=1');
      await scrollThrough(page);
      const covered: string[] = [];
      let steps = 0;
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let step = 0; step < 300; step++) {
          await page.keyboard.press(key);
          const focus = await focusCovered(page);
          if (!focus) break;
          steps++;
          if (focus.covered) covered.push(`${key}: ${focus.name}`);
        }
      }
      expect(steps).toBeGreaterThan(80);
      expect(covered).toEqual([]);
      // Las anclas de la cabecera, del pie y de la portada: su título, a la vista y sin tapar.
      for (const hash of ['#instrumento', '#guia', '#detalles', '#ficha-tecnica', '#preguntas']) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.evaluate((target) => (location.hash = target), hash);
        await expect
          .poll(() =>
            page.evaluate((target) => {
              const section = document.querySelector(target)!;
              const top = section.getBoundingClientRect().top;
              const header = document.querySelector('.site-header')!.getBoundingClientRect();
              return Math.round(top - header.bottom);
            }, hash),
          )
          .toBeGreaterThanOrEqual(0);
      }
    });
  }

  // Fase 13: los temas de contraste de Windows quitan fondos, degradados y sombras.
  for (const colorScheme of ['dark', 'light'] as const) {
    test(`con los colores forzados del sistema (${colorScheme}), todo botón tiene contorno y lo pulsado se distingue`, async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: 'active', colorScheme });
      await page.goto('/?sin3d=1');
      await scrollThrough(page);
      const help = page.getByRole('button', { name: 'Atajos' });
      const background = () => help.evaluate((button) => getComputedStyle(button).backgroundColor);
      const before = await background();
      await help.click();
      await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeVisible();
      await page.mouse.move(2, 2);
      await expect.poll(background).not.toBe(before);
      // El texto de lo pulsado, sin el recuadro que el navegador pinta detrás (lo tapaba).
      await expect(help).toHaveCSS('forced-color-adjust', 'none');
      const bare = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a.button, kbd, [data-control]')]
          .filter((element) => element.checkVisibility())
          .filter((element) => {
            const style = getComputedStyle(element);
            const bordered =
              style.borderTopStyle !== 'none' && parseFloat(style.borderTopWidth) > 0;
            // El brazo y la rueda son una ranura con su borde (`::before`) dentro de su zona de toque.
            const slot = getComputedStyle(element, '::before');
            const slotted = slot.content !== 'none' && parseFloat(slot.borderTopWidth) > 0;
            return !bordered && !slotted && !style.textDecorationLine.includes('underline');
          })
          .map((element) => element.getAttribute('aria-label') ?? element.textContent!.trim()),
      );
      expect(bare).toEqual([]);
    });
  }
});
