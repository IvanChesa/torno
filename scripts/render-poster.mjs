// Las imágenes de la web, renderizadas con el propio motor (PLAN fase 7, tarea 5; fase 11): el
// lienzo del escenario 3D en `?captura=1` (todo fijo) del build servido como en Cloudflare Pages.
// El motor no pinta a más de 2 píxeles por píxel CSS, y a partir de 1,5 sin suavizado: aquí la caja
// del escenario se agranda hasta el tamaño del render, a 1:1 y con su suavizado, y luego se reduce.
// - Los pósteres del escenario: el del escritorio (5:4) y el del móvil (1:1), con la proporción y el
//   encuadre de su lienzo, para que el fundido al primer fotograma no mueva nada.
// - Las imágenes de las secciones de la portada (fase 11, «Marfil»): el aparato visto desde arriba
//   (la banda azul), de cerca (la guía) y despiezado (la ficha técnica). Sustituyen a las de la
//   maqueta, con el mismo nombre y tamaño.
// - Cada imagen lleva pintado el fondo sobre el que se ve (`ground`, leído de tokens.css): el de la
//   página o el de su banda. El lienzo se captura transparente y el fondo se pone al pasarla a WebP:
//   con el alfa dentro, el póster del escritorio pesaba un 50 % más (fase 10).
// - La imagen Open Graph (D18), 1200×630: el aparato con su nombre al lado, en JPEG (la que leen
//   todas las apps al enseñar un enlace).
//
// Las codifica el propio navegador (WebP con un lienzo y JPEG con la captura de una página), sin
// dependencias para imágenes.
//
// Uso: node scripts/render-poster.mjs   (después de `npm run build`; luego, otro build para que
//      entren en dist/)
/* global document, Image, requestAnimationFrame -- dentro de page.evaluate(), en la página */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { startPagesServer } from './serve-pages.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** El tamaño del render: la caja del escenario en el escritorio (5:4), la del móvil (1:1) y de cerca. */
const WIDE = { width: 2400, height: 1920 };
const SQUARE = { width: 1600, height: 1600 };
const CLOSE = { width: 3840, height: 3072 };

/**
 * Cada imagen: su archivo y su tamaño, el del render (`box`), el fondo y, si hace falta:
 * - `params`: la vista o el encuadre de `?captura=1`;
 * - `mobile`: como en un móvil (el nivel de calidad y las teclas, separadas);
 * - `crop`: el trozo del lienzo que se usa, en fracciones (x, y, ancho y alto);
 * - `fit`: el ancho que ocupa el lienzo en la imagen, en fracción, centrado (el resto, fondo).
 */
const IMAGES = [
  {
    file: 'public/img/escenario.webp',
    width: 1200,
    height: 960,
    box: WIDE,
    ground: '--color-bg',
  },
  {
    file: 'public/img/escenario-movil.webp',
    width: 800,
    height: 800,
    box: SQUARE,
    mobile: true,
    ground: '--color-bg',
  },
  {
    // La banda azul (product/showcase.ts): el aparato desde arriba, flotando. La imagen se funde
    // con el azul en un círculo; el aparato, con su sombra, cabe dentro del 88 % de su radio.
    file: 'public/img/cenital.webp',
    width: 1024,
    height: 1024,
    box: WIDE,
    ground: '--color-deep',
    params: { vista: 'cenital' },
    fit: 0.74,
  },
  {
    // La guía (product/guide.ts): de cerca, el panel de la derecha (el dial del tempo, la pantalla y
    // las teclas), recortado de la vista de tres cuartos renderizada más grande.
    file: 'public/img/detalle.webp',
    width: 1152,
    height: 864,
    box: CLOSE,
    ground: '--color-surface-2',
    params: { vista: 'tres-cuartos' },
    // 4:3 de un lienzo de 5:4.
    crop: { x: 0.375, y: 0.37, width: 0.41, height: 0.41 * (5 / 4) * (3 / 4) },
  },
  {
    // La ficha técnica (product/spec-sheet.ts): el despiece, sobre el fondo de su banda. Se funde
    // con ella en una elipse; las piezas, dentro del 88 % de sus radios.
    file: 'public/img/despiece.webp',
    width: 1120,
    height: 895,
    box: WIDE,
    ground: '--color-surface',
    params: { encuadre: 'despiezado' },
    fit: 0.78,
  },
];
const WEBP_QUALITY = 0.8;
const SHARE = { file: 'public/img/og.jpg', width: 1200, height: 630, quality: 86 };

/** El lienzo del escenario en `?captura=1`, pintado al tamaño de `box` y sin nada más encima. */
async function renderStage(browser, base, { box, mobile = false, params = {} }) {
  const page = await browser.newPage({
    viewport: { width: box.width + 200, height: box.height + 200 },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  await page.goto(`${base}/?${new URLSearchParams({ captura: '1', ...params })}`);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const stage = page.locator('.stage3d[data-listo]');
  await stage.waitFor({ timeout: 120_000 });
  const canvas = stage.locator('canvas');
  await canvas.evaluate((element, { width, height }) => {
    const force = (node, name, value) => node.style.setProperty(name, value, 'important');
    // La caja, al tamaño del render y fuera de su columna, para que quepa entera en la ventana: el
    // motor la observa y pinta otra vez.
    const frame = element.parentElement;
    force(frame, 'position', 'fixed');
    force(frame, 'inset', '0 auto auto 0');
    force(frame, 'margin', '0');
    force(frame, 'inline-size', `${width}px`);
    force(frame, 'block-size', `${height}px`);
    // Solo el lienzo, con su transparencia: sin fondos ni la cabecera y el botón, que van fijos.
    for (let node = frame; node; node = node.parentElement)
      force(node, 'background', 'transparent');
    force(document.body, 'visibility', 'hidden');
    force(element, 'visibility', 'visible');
  }, box);
  await page.waitForFunction(
    ({ width, height }) => {
      const element = document.querySelector('.stage3d canvas');
      return element.width === width && element.height === height;
    },
    box,
    { timeout: 60_000 },
  );
  // Un fotograma pintado a ese tamaño, y otro ya en pantalla.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
  const png = await canvas.screenshot({
    type: 'png',
    animations: 'disabled',
    omitBackground: true,
    timeout: 120_000,
  });
  await page.close();
  return png;
}

/** El valor de un color de tokens.css (`#rrggbb`). */
async function token(name) {
  const tokens = await readFile(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
  const match = new RegExp(`${name}: *(#[0-9a-f]{6});`, 'i').exec(tokens);
  if (!match) throw new Error(`No está ${name} en tokens.css`);
  return match[1];
}

/**
 * Una imagen llevada a un tamaño (con su recorte y su encaje), sobre el color `ground`, y pasada a
 * WebP, en una página en blanco (sin la CSP de Torno).
 */
async function toWebp(browser, png, { width, height, ground, crop, fit }) {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>póster</title>');
  const webp = await page.evaluate(
    async ({ src, width, height, quality, ground, crop, fit }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.fillStyle = ground;
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = 'high';
      const [w, h] = [image.naturalWidth, image.naturalHeight];
      const from = crop ? [crop.x * w, crop.y * h, crop.width * w, crop.height * h] : [0, 0, w, h];
      // Encajado: el ancho que se pide, con la proporción del lienzo, en el centro.
      const to = fit
        ? [
            (width * (1 - fit)) / 2,
            (height - (width * fit * from[3]) / from[2]) / 2,
            width * fit,
            (width * fit * from[3]) / from[2],
          ]
        : [0, 0, width, height];
      context.drawImage(image, ...from, ...to);
      return canvas.toDataURL('image/webp', quality).split(',')[1];
    },
    {
      src: `data:image/png;base64,${png.toString('base64')}`,
      width,
      height,
      quality: WEBP_QUALITY,
      ground,
      crop: crop ?? null,
      fit: fit ?? null,
    },
  );
  await page.close();
  return Buffer.from(webp, 'base64');
}

async function save(file, bytes) {
  const target = path.join(ROOT, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, bytes);
  console.log(`✔ ${file} (${Math.round(bytes.length / 1024)} kB)`);
}

/** Una fuente del proyecto como `data:` (la página de la composición no tiene servidor). */
async function fontData(file) {
  const bytes = await readFile(path.join(ROOT, 'node_modules', file));
  return `data:font/woff2;base64,${bytes.toString('base64')}`;
}

/**
 * La imagen Open Graph: el aparato (el póster del escritorio) a la derecha y su nombre y lo que es
 * a la izquierda, con las fuentes y los colores de la web (tokens.css): el nombre en Barlow
 * Condensed, con su punto cobalto, y el texto en DM Sans.
 */
async function renderShare(browser, posterPng) {
  const tokens = await readFile(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
  const [display, text] = await Promise.all([
    fontData('@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'),
    fontData('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'),
  ]);
  const page = await browser.newPage({
    viewport: { width: SHARE.width, height: SHARE.height },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><style>
${tokens}
@font-face { font-family: 'Barlow Condensed'; font-weight: 700; src: url(${display}) format('woff2'); }
@font-face { font-family: 'DM Sans'; font-weight: 100 1000; src: url(${text}) format('woff2-variations'); }
* { margin: 0; box-sizing: border-box; }
body {
  display: grid; grid-template-columns: 420px 1fr; align-items: center; gap: 8px;
  inline-size: ${SHARE.width}px; block-size: ${SHARE.height}px; overflow: hidden;
  padding-inline: 64px 16px; background: var(--color-bg); color: var(--color-ink);
  font-family: var(--font-text);
}
h1 { font-family: var(--font-display); font-weight: 700;
  font-size: 176px; line-height: 0.86; letter-spacing: -0.01em; text-transform: uppercase; }
h1 span { color: var(--color-accent); }
p { margin-block-start: 30px; font-size: 30px; line-height: 1.25; text-wrap: balance; }
img { inline-size: 100%; block-size: ${SHARE.height}px; object-fit: contain; }
</style></head><body>
<div>
  <h1>Torno<span>.</span></h1>
  <p>Un instrumento de bucles que se toca en el navegador.</p>
</div>
<img src="data:image/png;base64,${posterPng.toString('base64')}" alt="">
</body></html>`);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const jpeg = await page.screenshot({ type: 'jpeg', quality: SHARE.quality });
  await page.close();
  return jpeg;
}

const only = process.argv.slice(2);
const server = await startPagesServer();
/** @type {import('@playwright/test').Browser | undefined} */
let browser;
try {
  browser = await chromium.launch();
  let desktop;
  for (const image of IMAGES) {
    const wanted = only.length === 0 || only.some((name) => image.file.includes(name));
    const isPoster = image.file === 'public/img/escenario.webp';
    if (!wanted && !(isPoster && only.includes('og'))) continue;
    const png = await renderStage(browser, server.url, image);
    if (isPoster) desktop = png;
    if (!wanted) continue;
    const ground = await token(image.ground);
    await save(image.file, await toWebp(browser, png, { ...image, ground }));
  }
  if (desktop) await save(SHARE.file, await renderShare(browser, desktop));
} finally {
  await browser?.close();
  await server.close();
}
