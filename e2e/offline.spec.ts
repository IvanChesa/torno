import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { rm } from 'node:fs/promises';
import { InstrumentDriver, MENU } from './support/instrument';
import { BUILD, buildWithoutServiceWorker, NEXT_LEAD, nextBuild, Site } from './support/site';
import { autosavedAt } from './support/torno';

// Torno instalable y sin conexión (PLAN fase 13.c): el service worker de verdad, sobre el build, en un
// sitio propio que se puede publicar otra vez y desconectar (support/site.ts), y que va como en
// producción: la web se guarda unos segundos después de tocar. En los demás e2e va apagado
// (playwright.config.ts): aquí se prueba que sin red se toca y, sobre todo, que quien ya lo tenía
// instalado recibe cada versión nueva.
test.use({ serviceWorkers: 'allow', viewport: { width: 1280, height: 800 } });

const READY_MS = 60_000;
const lead = (page: Page) => page.locator('.hero__lead');
const updateNotice = (page: Page) => page.getByText('Hay una versión nueva de Torno.');

/** Los archivos de la última versión que ha guardado el service worker, y cuántos tiene que guardar. */
function saved(page: Page): Promise<{ files: string[]; missing: string[] }> {
  return page.evaluate(async () => {
    // Sin pasar por él (`ngsw-bypass`): cada petición que atiende alarga la espera de 5 s.
    const list = (await (await fetch('/ngsw.json?ngsw-bypass')).json()) as {
      hashTable: Record<string, string>;
    };
    const files: string[] = [];
    for (const name of await caches.keys()) {
      if (!name.endsWith(':assets:torno:cache')) continue;
      for (const request of await (await caches.open(name)).keys()) {
        files.push(new URL(request.url).pathname);
      }
    }
    return { files, missing: Object.keys(list.hashTable).filter((url) => !files.includes(url)) };
  });
}

/** Espera a que la versión publicada esté entera en el navegador. */
async function expectSaved(page: Page): Promise<void> {
  await expect.poll(async () => (await saved(page)).missing, { timeout: 60_000 }).toEqual([]);
}

/** La versión que se abre sin red, según el propio service worker. */
async function latest(page: Page): Promise<string> {
  const state = await page.evaluate(async () => (await fetch('/ngsw/state')).text());
  return /Latest manifest hash: (\w+)/.exec(state)?.[1] ?? '';
}

/** El navegador para el service worker cuando lleva un rato sin usarse; con lo siguiente, arranca. */
async function stopServiceWorker(page: Page): Promise<void> {
  const session = await page.context().newCDPSession(page);
  await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.stopAllWorkers');
  await session.detach();
}

/** Abre la portada con el plato y toca: al ponerse en marcha el audio, la web se guarda. */
async function playPlate(page: Page, site: Site): Promise<InstrumentDriver> {
  const driver = new InstrumentDriver(page);
  await page.goto(`${site.url}/?sin3d=1`);
  await driver.control('play').click();
  await driver.expectScreen('EN MARCHA');
  await expectSaved(page);
  return driver;
}

/** Graba una toma de un segundo en una capa, sin compás de cuenta. Devuelve cuándo la da por hecha. */
async function record(driver: InstrumentDriver, layer: number): Promise<number> {
  await driver.adjust([MENU.loop, MENU.loopItems.countIn], -1);
  await driver.key('main', String(layer));
  await driver.key('record', 'Enter');
  await driver.expectScreen('GRABANDO');
  await driver.page.waitForTimeout(1000);
  // Mientras se graba no se autoguarda: lo que se guarde desde aquí ya lleva la toma.
  const finished = await driver.page.evaluate(() => Date.now());
  await driver.key('record', 'Enter');
  await driver.expectScreen(`CAPA ${layer} · GRABACIÓN`);
  return finished;
}

/** La pestaña vuelve a primer plano dos horas después: toca mirar si hay una versión nueva. */
async function returnToTab(page: Page): Promise<void> {
  await page.clock.setFixedTime(Date.now() + 2 * 60 * 60 * 1000);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test.describe('instalable y sin conexión', () => {
  let site: Site;
  const builds: string[] = [];

  test.beforeEach(async () => {
    test.setTimeout(180_000);
    site = new Site();
    await site.publish(BUILD);
    await site.connect();
  });
  test.afterEach(async () => {
    await site.disconnect();
    for (const root of builds.splice(0)) await rm(root, { recursive: true, force: true });
  });

  const publish = async (build: Promise<string>) => {
    const root = await build;
    builds.push(root);
    await site.publish(root);
  };

  test('quien solo mira la web no se la descarga entera; al tocar, sí', async ({ page }) => {
    const driver = new InstrumentDriver(page);
    await page.goto(`${site.url}/?sin3d=1`);
    await driver.control('play').waitFor();
    await page.mouse.wheel(0, 3000);
    await page.waitForLoadState('networkidle');
    expect(site.requests.filter((url) => url.startsWith('/ngsw'))).toEqual([]);
    expect(await page.evaluate(() => navigator.serviceWorker.getRegistration())).toBeUndefined();
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    await expectSaved(page);
  });

  test('con la web ya guardada, grabar no pide nada', async ({ page }) => {
    const driver = await playPlate(page, site);
    site.requests.length = 0;
    await record(driver, 2);
    // El navegador, por su cuenta, comprueba de vez en cuando si el código del service worker ha
    // cambiado, y el service worker, si hay otra versión: sin datos, y toque quien toque.
    const checks = ['/ngsw-worker.js', '/ngsw.json'];
    expect(site.requests.filter((url) => !checks.includes(url))).toEqual([]);
  });

  test('sin red: la portada, el 3D, recuperar la sesión, tocar y la otra página', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const finished = await record(await playPlate(page, site), 2);
    await expect.poll(async () => (await autosavedAt(page)) ?? 0).toBeGreaterThan(finished);
    await site.disconnect();

    await page.goto(`${site.url}/#instrumento`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page).toHaveTitle(/Torno/);
    await expect(page.locator('#instrumento')).toBeInViewport();
    await page.mouse.move(640, 400);
    await expect(page.locator('.stage3d')).toHaveAttribute('data-listo', '', { timeout: READY_MS });
    // Con sus fuentes y sus imágenes.
    expect(await page.evaluate(() => document.fonts.check('700 40px "Barlow Condensed"'))).toBe(
      true,
    );
    expect(
      await page
        .locator('main img')
        .evaluateAll((images) =>
          images
            .filter((image) => image instanceof HTMLImageElement && image.complete)
            .every((image) => (image as HTMLImageElement).naturalWidth > 0),
        ),
    ).toBe(true);
    // Lo de antes sigue autoguardado, y suena.
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).click();
    const driver = new InstrumentDriver(page);
    await driver.key('main', '2');
    await driver.expectScreen('CAPA 2 · GRABACIÓN');
    await driver.key('play', 'Enter');
    await driver.expectScreen('EN MARCHA');

    // Cualquier otra dirección, también: la pinta el navegador.
    await page.goto(`${site.url}/sobre-el-proyecto`);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page).toHaveTitle(/Sobre el proyecto/);
    await page.goto(`${site.url}/no-existe`);
    await expect(page.locator('h1')).toHaveText('Página no encontrada');
    expect(errors).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });

  // Con el plato: con el 3D por software, en el CI, no cabía en la prueba anterior.
  test('sin red: se recupera la sesión y se graba otra toma', async ({ page }) => {
    const finished = await record(await playPlate(page, site), 2);
    await expect.poll(async () => (await autosavedAt(page)) ?? 0).toBeGreaterThan(finished);
    await site.disconnect();
    await page.goto(`${site.url}/?sin3d=1`);
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).click();
    const driver = new InstrumentDriver(page);
    await driver.key('main', '2');
    await driver.expectScreen('CAPA 2 · GRABACIÓN');
    await driver.key('play', 'Enter');
    await driver.expectScreen('EN MARCHA');
    await record(driver, 3);
  });

  test('sin red: una canción que no se había puesto nunca', async ({ page }) => {
    await playPlate(page, site);
    await site.disconnect();
    await page.goto(`${site.url}/?sin3d=1`);
    // El código de las canciones va aparte y nadie lo había pedido: también está guardado (fase 12).
    const driver = new InstrumentDriver(page);
    await driver.putSong('Ronda');
    await driver.expectScreen('CANCIÓN · RONDA');
    await expect(driver.screen).toContainText('/ 1:40', { timeout: 20_000 });
    await driver.expectScreen('EN MARCHA');
  });

  test('una versión nueva llega a la primera a quien ya lo tenía, y también sin red', async ({
    page,
  }) => {
    await playPlate(page, site);
    await publish(nextBuild());
    // Al volver, la portada ya es la nueva, sin recargar otra vez ni aviso que valga.
    await page.goto(`${site.url}/?sin3d=1`);
    await expect(lead(page)).toContainText(NEXT_LEAD);
    await expectSaved(page);
    await expect(updateNotice(page)).toHaveCount(0);
    // Y sin red se abre la nueva, no la de antes.
    await site.disconnect();
    await page.goto(`${site.url}/?sin3d=1`);
    await expect(lead(page)).toContainText(NEXT_LEAD);
    await new InstrumentDriver(page).control('play').click();
    await new InstrumentDriver(page).expectScreen('EN MARCHA');
  });

  test('con la página abierta: sigue con sus archivos, avisa y, al recargar, no se pierde nada', async ({
    page,
  }) => {
    const driver = await playPlate(page, site);
    await publish(nextBuild());
    await returnToTab(page);
    await expect(updateNotice(page)).toBeVisible({ timeout: 60_000 });
    // Lo que aún no había usado (el worker de exportar) ya no está publicado, pero lo tiene guardado.
    const download = page.waitForEvent('download');
    await driver.menu(MENU.session, MENU.sessionItems.exportMix, MENU.exportItems.export);
    expect((await download).suggestedFilename()).toMatch(/\.wav$/);
    await driver.closeMenu();
    // «Ahora no»: el aviso se va, el foco no se pierde y de esa versión no se vuelve a hablar.
    await page.getByRole('button', { name: 'Ahora no' }).click();
    await expect(updateNotice(page)).toHaveCount(0);
    await expect(driver.control('play')).toBeFocused();
    await returnToTab(page);
    await page.waitForTimeout(1500);
    await expect(updateNotice(page)).toHaveCount(0);
  });

  test('abierta sin red, avisa cuando vuelve la conexión y ya hay otra versión', async ({
    page,
  }) => {
    await playPlate(page, site);
    await expect.poll(() => autosavedAt(page)).not.toBeNull();
    await site.disconnect();
    await page.goto(`${site.url}/?sin3d=1`);
    await expect(lead(page)).not.toContainText(NEXT_LEAD);
    const recover = page.getByRole('button', { name: 'Recuperar la sesión anterior' });
    await expect(recover).toBeVisible();
    await publish(nextBuild());
    await site.connect();
    // Al abrirla no contestó nadie: al volver a la pestaña se pregunta otra vez, sin esperar una hora.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expectSaved(page);
    // Una cosa cada vez: primero, la sesión anterior.
    await expect(updateNotice(page)).toHaveCount(0);
    await recover.click();
    await expect(updateNotice(page)).toBeVisible();
  });

  test('«Recargar» autoguarda antes lo que hay y trae la versión nueva', async ({ page }) => {
    const driver = await playPlate(page, site);
    await publish(nextBuild());
    await returnToTab(page);
    await expect(updateNotice(page)).toBeVisible({ timeout: 60_000 });
    const { violations } = await new AxeBuilder({ page })
      .include('trn-instrument-notices')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(violations).toEqual([]);
    // Un cambio de última hora, que el autoguardado aún no ha escrito (espera 1,5 s).
    const level = driver.control('layer-0');
    const before = parseInt((await level.getAttribute('aria-valuetext')) ?? '', 10);
    await driver.key('layer-0', 'ArrowDown', 3);
    // Los tres pasos, ya pintados: leído antes, el valor es el de un paso menos que el que se guarda.
    const changed = `${before - 3} %`;
    await expect(level).toHaveAttribute('aria-valuetext', changed);
    await page.getByRole('button', { name: 'Recargar' }).click();
    await expect(lead(page)).toContainText(NEXT_LEAD);
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).click();
    await expect(level).toHaveAttribute('aria-valuetext', changed);
    await expect(updateNotice(page)).toHaveCount(0);
  });

  test('al volver a la versión anterior se abre esa a la primera y, en un par de visitas, también sin red', async ({
    page,
  }) => {
    await playPlate(page, site);
    const before = await latest(page);
    await publish(nextBuild());
    await page.goto(`${site.url}/?sin3d=1`);
    await expectSaved(page);
    expect(await latest(page)).not.toBe(before);
    await site.publish(BUILD);
    await page.goto(`${site.url}/?sin3d=1`);
    await expect(lead(page)).not.toContainText(NEXT_LEAD);
    // Sin red se abriría aún la retirada: antes, el service worker tiene que borrar lo que ya no usa
    // (al arrancar, con 5 s sin peticiones) y volver a encontrarse la publicada.
    await expect
      .poll(
        async () => {
          await stopServiceWorker(page);
          await page.goto(`${site.url}/?sin3d=1`);
          await expect(lead(page)).not.toContainText(NEXT_LEAD);
          await page.waitForTimeout(6000);
          return latest(page);
        },
        { timeout: 90_000 },
      )
      .toBe(before);
    await site.disconnect();
    await page.goto(`${site.url}/?sin3d=1`);
    await expect(lead(page)).not.toContainText(NEXT_LEAD);
    await new InstrumentDriver(page).control('play').click();
    await new InstrumentDriver(page).expectScreen('EN MARCHA');
  });

  test('si se publica sin service worker, el que había se retira solo', async ({ page }) => {
    await playPlate(page, site);
    await publish(buildWithoutServiceWorker());
    await page.goto(`${site.url}/?sin3d=1`);
    await expect
      .poll(
        () => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length),
        {
          timeout: 60_000,
        },
      )
      .toBe(0);
    // Lo que guardaba lo borra al irse y, lo que en ese momento aún se estaba usando, segundos después.
    await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 60_000 }).toEqual([]);
  });

  test('se puede instalar: manifiesto e iconos', async ({ page, context }) => {
    await playPlate(page, site);
    const session = await context.newCDPSession(page);
    const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
    // Cada prueba va en una ventana de incógnito, y en ellas Chrome no instala nada: solo eso vale.
    const problems = installabilityErrors.map(({ errorId }) => errorId);
    expect(problems.filter((id) => id !== 'in-incognito')).toEqual([]);
    const { errors, data } = await session.send('Page.getAppManifest');
    expect(errors).toEqual([]);
    const manifest = JSON.parse(data ?? '{}') as {
      start_url: string;
      display: string;
      icons: { src: string; sizes: string }[];
    };
    expect(manifest).toMatchObject({ start_url: '/#instrumento', display: 'standalone' });
    // Cada icono, del tamaño que dice.
    for (const { src, sizes } of manifest.icons) {
      const size = await page.evaluate(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return `${image.naturalWidth}x${image.naturalHeight}`;
      }, src);
      expect(size, src).toBe(sizes);
    }
  });

  test('abierto desde su icono, el instrumento llega sin esperar a un gesto', async ({ page }) => {
    await page.addInitScript(() => {
      const matchMedia = window.matchMedia.bind(window);
      window.matchMedia = (query) =>
        query === '(display-mode: standalone)'
          ? ({ ...matchMedia(query), matches: true } as MediaQueryList)
          : matchMedia(query);
    });
    await page.goto(`${site.url}/#instrumento`);
    await expect(page.locator('trn-instrument-stage')).toHaveCount(1, { timeout: 4000 });
    // Y se guarda para tocar sin red aunque aún no se haya tocado nada.
    await expectSaved(page);
  });
});
