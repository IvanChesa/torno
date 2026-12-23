import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { settleReveal } from './support/reveal';

// Solo contra el build estático: el HTML prerenderizado, la accesibilidad y la privacidad de las tres
// rutas.

/** Baja hasta el final de la página poco a poco (lo de abajo llega al acercarse) y espera a la red. */
async function scrollThrough(page: Page): Promise<void> {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(60);
  }
  await page.waitForLoadState('networkidle');
  await settleReveal(page);
}

const ROUTES = [
  // El h1 de la portada: la marca (oculta) y el titular de «Marfil» (fase 11).
  { path: '/', h1: 'Torno: Modela. Toca. Repite.', title: 'Torno' },
  { path: '/sobre-el-proyecto', h1: 'Sobre el proyecto', title: 'Sobre el proyecto · Torno' },
  { path: '/404', h1: 'Página no encontrada', title: 'Página no encontrada · Torno' },
];

test.describe('build estático', () => {
  for (const route of ROUTES) {
    test(`${route.path} llega prerenderizado, con su h1 y su título, sin ejecutar JS`, async ({
      request,
    }) => {
      const response = await request.get(route.path);
      // /404 es un archivo real (404.html, que Pages sirve en /404): 200 si se pide directamente;
      // el 404 lo da cualquier URL desconocida (último test).
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).toContain(`<title>${route.title}</title>`);
      // El texto del h1, sin sus etiquetas (los renglones del titular van en su span).
      const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '';
      expect(
        h1
          .replace(/<[^>]*>/g, '')
          .replace(/\s+/g, ' ')
          .trim(),
      ).toBe(route.h1);
      expect(html).toContain('<html lang="es"');
      // Desde el lanzamiento (indexable: true), solo la 404 se queda fuera de los buscadores.
      expect(html).toContain(
        route.path === '/404'
          ? 'name="robots" content="noindex"'
          : 'name="robots" content="index, follow"',
      );
    });

    test(`${route.path} pasa axe sin violaciones graves ni críticas`, async ({ page }) => {
      await page.goto(route.path);
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
        .analyze();
      const serious = results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
      expect(
        serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
      // Las leves y moderadas también se cuentan: en la fase 0 no debe haber ninguna.
      expect(results.violations.map((v) => v.id)).toEqual([]);
    });
  }

  for (const route of ROUTES) {
    // Privacidad (PLAN fase 7): recorrida entera (lo de abajo llega al acercarse), sin peticiones a
    // otros sitios, sin cookies y sin nada en el almacenamiento salvo las preferencias de Torno.
    test(`${route.path}: 0 cookies y 0 peticiones a terceros, recorrida entera`, async ({
      page,
    }) => {
      const external: string[] = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.hostname !== 'localhost') external.push(url.href);
      });
      await page.goto(route.path);
      await scrollThrough(page);
      expect(external).toEqual([]);
      expect(await page.context().cookies()).toEqual([]);
      const keys = await page.evaluate(() => Object.keys(localStorage));
      expect(keys.filter((key) => !key.startsWith('torno.'))).toEqual([]);
    });
  }

  test('la portada, recorrida entera (con sus secciones hidratadas), pasa axe', async ({
    page,
  }) => {
    await page.goto('/?sin3d=1');
    await scrollThrough(page);
    // La anatomía llega al verse: al bajar deprisa puede no haberse visto (revisión de la fase 7, #2).
    await page.locator('section[aria-labelledby="anatomia"]').scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Escuchar las cuatro' })).toBeVisible();
    await settleReveal(page);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    expect(
      results.violations.map(
        (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
  });

  test('cada página lleva sus etiquetas para compartir, con la imagen absoluta', async ({
    request,
  }) => {
    // La imagen lleva el hash de su contenido en el nombre: al cambiarla, las redes piden la nueva.
    const IMAGE =
      /property="og:image" content="https:\/\/torno\.ivanchesa\.com(\/media\/og-[A-Z0-9]{8}\.jpg)"/;
    let imagePath = '';
    for (const path of ['/', '/sobre-el-proyecto']) {
      const html = await (await request.get(path)).text();
      imagePath = IMAGE.exec(html)?.[1] ?? '';
      expect(imagePath, path).not.toBe('');
      expect(html).toContain('name="twitter:card" content="summary_large_image"');
      expect(html).toContain(`property="og:url" content="https://torno.ivanchesa.com${path}"`);
    }
    const image = await request.get(imagePath);
    expect(image.status()).toBe(200);
    expect(image.headers()['content-type']).toBe('image/jpeg');
    expect(image.headers()['cross-origin-resource-policy']).toBeUndefined();
    // La de hasta la 1.2.1 lleva a ella: la piden las vistas previas que ya se compartieron.
    const old = await request.get('/img/og.jpg?v=1.2', { maxRedirects: 0 });
    expect(old.status()).toBe(302);
    expect(old.headers()['location']).toBe(`${imagePath}?v=1.2`);
    expect(old.headers()['cross-origin-resource-policy']).toBeUndefined();
  });

  test('una URL desconocida devuelve la página 404', async ({ page }) => {
    const response = await page.goto('/no-existe');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Página no encontrada');
  });

  test('las fuentes son solo las tres del subconjunto latino y no hay peticiones a terceros', async ({
    page,
  }) => {
    const external: string[] = [];
    const fonts: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.hostname !== 'localhost') external.push(url.href);
      if (url.pathname.endsWith('.woff2')) fonts.push(url.pathname);
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
    expect(external).toEqual([]);
    expect(fonts.map((font) => font.replace(/-[A-Z0-9]+\.woff2$/, ''))).toEqual(
      expect.arrayContaining([
        '/media/barlow-condensed-latin-700-normal',
        '/media/dm-sans-latin-wght-normal',
        '/media/ibm-plex-mono-latin-500-normal',
      ]),
    );
    expect(fonts).toHaveLength(3);
    expect(await page.context().cookies()).toEqual([]);
  });

  test('los textos de las licencias de terceros se publican con la web', async ({ request }) => {
    const thirdParty = await request.get('/licencias/terceros.txt');
    expect(thirdParty.status()).toBe(200);
    expect(await thirdParty.text()).toContain('@angular/core');
    for (const font of ['barlow-condensed', 'dm-sans', 'ibm-plex-mono']) {
      const license = await request.get(`/licencias/${font}-OFL.txt`);
      expect(license.status()).toBe(200);
      expect(await license.text()).toContain('SIL Open Font License, Version 1.1');
    }
  });
});
