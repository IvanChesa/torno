// Capturas del tono de la web (fases 10 y 11): el antes y el después a 1440, 375 y 320 px de ancho, con
// el foco puesto con el teclado (el tabulador, como lo haría alguien), del build estático servido
// como en Cloudflare Pages y en `?captura=1` (sin animaciones y con el 3D en un estado fijo).
//
// - Con el foco: la primera pantalla de la portada («Tocar»), el instrumento 3D (el dial principal),
//   el plato HTML (`?sin3d=1`, el dial principal), «Sobre el proyecto» (el primer enlace del texto),
//   los créditos (su primer enlace) y la 404 (el enlace a la portada).
// - Con `--paginas`, además, la portada y «Sobre el proyecto» enteras, sin foco.
// - Todas en JPEG (backlog #12: las PNG de la fase 10 pesaban 43 MB).
//
// Uso: node scripts/capture-tone.mjs --salida=docs/informes/img/fase-10/antes [--anchos=1440,375]
//      [--paginas] [--prefijo=a-] [--solo=inicio,instrumento]   (después de `npm run build`)
//      `--solo` elige capturas con el foco (inicio, instrumento, plato, sobre-el-proyecto,
//      creditos, 404); vacío (`--solo=`), ninguna.
/* global document, window -- dentro de page.evaluate(), en la página */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startPagesServer } from './serve-pages.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Los tres anchos: el escritorio, un móvil corriente y el más estrecho que se cuida (WCAG 1.4.10). */
const VIEWPORTS = {
  1440: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  375: {
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  320: {
    viewport: { width: 320, height: 568 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
};

const arg = (name) =>
  process.argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const out = arg('salida');
if (!out) {
  console.error('Indica la carpeta: node scripts/capture-tone.mjs --salida=docs/informes/img/…');
  process.exit(1);
}
const widths = (arg('anchos') ?? '1440,375,320').split(',').map(Number);
const prefix = arg('prefijo') ?? '';
const fullPages = process.argv.includes('--paginas');
const only = arg('solo')?.split(',').filter(Boolean);
/** Si toca esta captura con el foco (todas, sin `--solo`). */
const wanted = (name) => !only || only.includes(name);
// Relativa al repositorio o absoluta (una carpeta temporal de fuera, por ejemplo).
const outDir = path.resolve(ROOT, out);
await mkdir(outDir, { recursive: true });

/** Espera a que la página esté quieta: la red, las fuentes y, si lo hay, el instrumento. */
async function settle(page) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready.then(() => true));
  if (await page.locator('trn-instrument-stage').count()) {
    await page.locator('.stage3d[data-listo]').waitFor({ timeout: 60_000 });
  }
  if (await page.locator('trn-html-instrument').count()) {
    await page.locator('[data-control="main"]').waitFor();
  }
}

/** Lleva el foco con el tabulador hasta lo que case con el selector (desde el principio). */
async function tabTo(page, selector) {
  await page.evaluate(() => {
    /** @type {HTMLElement | null} */ (document.activeElement)?.blur();
    window.scrollTo(0, 0);
  });
  for (let i = 0; i < 150; i++) {
    await page.keyboard.press('Tab');
    const found = await page.evaluate(
      (wanted) => document.activeElement?.matches(wanted) ?? false,
      selector,
    );
    if (found) return;
  }
  throw new Error(`El tabulador no llega a ${selector}`);
}

async function save(target, file, options = {}) {
  const full = path.join(outDir, `${prefix}${file}`);
  await target.screenshot({
    path: full,
    animations: 'disabled',
    caret: 'hide',
    type: 'jpeg',
    quality: 85,
    ...options,
  });
  console.log(`✔ ${path.relative(ROOT, full)}`);
}

/** Las capturas con el foco puesto, en un ancho. */
async function shoot(page, base, width) {
  if (wanted('inicio') || wanted('instrumento')) {
    await page.goto(`${base}/?captura=1`);
    await settle(page);
  }
  // La portada: la primera pantalla, con el foco en «Tocar».
  if (wanted('inicio')) {
    await tabTo(page, '.hero__actions .button:not(.button--ghost)');
    await page.waitForTimeout(200);
    await save(page, `inicio-${width}.jpg`);
  }

  // El instrumento 3D, con el foco en el dial principal (su anillo de luz en el aparato).
  if (wanted('instrumento')) {
    await tabTo(page, '[data-control="main"]');
    await page.locator('#instrumento').scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await save(page.locator('#instrumento'), `instrumento-${width}.jpg`);
  }

  // El plato HTML (sin WebGL), con el foco en el dial principal.
  if (wanted('plato')) {
    await page.goto(`${base}/?captura=1&sin3d=1`);
    await settle(page);
    await tabTo(page, '[data-control="main"]');
    await page.locator('#instrumento').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await save(page.locator('#instrumento'), `plato-${width}.jpg`);
  }

  if (wanted('sobre-el-proyecto') || wanted('creditos')) {
    await page.goto(`${base}/sobre-el-proyecto?captura=1`);
    await settle(page);
  }
  // «Sobre el proyecto»: la primera pantalla, con el foco en el enlace de la cabecera.
  if (wanted('sobre-el-proyecto')) {
    await tabTo(page, '.site-header nav a');
    await page.waitForTimeout(200);
    await save(page, `sobre-el-proyecto-${width}.jpg`);
  }

  // Los créditos: la sección a la vista, con el foco en su primer enlace.
  if (wanted('creditos')) {
    await tabTo(page, '.credits a');
    await page
      .locator('#creditos')
      .evaluate((heading) => heading.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(200);
    await save(page, `creditos-${width}.jpg`);
  }

  // La 404, con el foco en el enlace que vuelve a la portada.
  if (wanted('404')) {
    await page.goto(`${base}/404?captura=1`);
    await settle(page);
    await tabTo(page, 'main a');
    await page.waitForTimeout(200);
    await save(page, `404-${width}.jpg`);
  }

  if (fullPages) {
    for (const [name, route] of [
      ['inicio-pagina', '/?captura=1'],
      ['sobre-el-proyecto-pagina', '/sobre-el-proyecto?captura=1'],
    ]) {
      await page.goto(`${base}${route}`);
      // Lo de abajo llega al acercarse (fase 7): se recorre la página entera antes.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= height; y += 600) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(40);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await settle(page);
      await save(page, `${name}-${width}.jpg`, { fullPage: true, type: 'jpeg', quality: 78 });
    }
  }
}

const server = await startPagesServer();
/** @type {import('@playwright/test').Browser | undefined} */
let browser;
try {
  browser = await chromium.launch();
  for (const width of widths) {
    const context = await browser.newContext({
      ...VIEWPORTS[width],
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await shoot(page, server.url, width);
    await context.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
