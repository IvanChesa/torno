import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settleReveal } from './support/reveal';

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
 * El foco, si lo tapa la cabecera fija o «Pausar movimiento» (WCAG 2.4.11): lo que hay más arriba
 * en su centro o junto a sus bordes de arriba y de abajo. Lo que está dentro de ellos no cuenta.
 * `null` si el foco ha salido de la página.
 */
async function focusCovered(page: Page): Promise<{ name: string; covered: boolean } | null> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!(element instanceof HTMLElement) || element === document.body) return null;
    const label = element.getAttribute('aria-label') ?? element.textContent ?? '';
    const name = `${element.tagName.toLowerCase()} «${label.trim().slice(0, 40)}»`;
    const fixed = [
      document.querySelector('.site-header'),
      document.querySelector('.motion-toggle'),
    ];
    const box = element.getBoundingClientRect();
    if (fixed.some((cover) => cover?.contains(element)) || box.width * box.height === 0) {
      return { name, covered: false };
    }
    const x = box.left + box.width / 2;
    const covered = [box.top + 2, box.top + box.height / 2, box.bottom - 2].some((y) => {
      const hit = document.elementFromPoint(x, y);
      return fixed.some((cover) => cover !== null && hit !== null && cover.contains(hit));
    });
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
      // Ningún botón ni enlace con su texto recortado (más ancho o más alto que su caja).
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a.button')]
          .filter((element) => element.offsetParent !== null)
          .filter(
            (element) =>
              element.scrollWidth > element.clientWidth + 1 ||
              element.scrollHeight > element.clientHeight + 1,
          )
          .map((element) => element.textContent?.trim().slice(0, 40)),
      );
      expect(clipped).toEqual([]);
    });
  }

  // Revisión de la fase 11, #3: va fijo por encima de todas las secciones, y el anillo cobalto solo no
  // se veía sobre el cierre (1:1), la banda azul, la noche ni el pie. Los colores, en contrast.mjs.
  test('el foco de «Pausar movimiento» lleva dos bandas: cobalto y, alrededor, crema', async ({
    page,
  }) => {
    await page.goto('/?sin3d=1');
    const toggle = page.locator('.motion-toggle');
    await toggle.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveCSS('outline', 'rgb(37, 68, 219) solid 3px');
    await expect(toggle).toHaveCSS('box-shadow', 'rgb(244, 240, 230) 0px 0px 0px 9px');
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
  // a su fila. Ni el foco ni lo que se enseña al saltar a un ancla quedan debajo de ella ni de
  // «Pausar movimiento», fijo abajo (`scroll-padding`, en base.css y shell.css). Hacia atrás, el
  // navegador alinea cada foco arriba, junto a la cabecera; hacia delante, abajo, junto al botón.
  for (const width of [800, 1440]) {
    test(`/: a ${width} px, la cabecera y «Pausar movimiento» no tapan el foco ni las anclas`, async ({
      page,
    }) => {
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
});
