// Los iconos de Torno instalado (fase 13.c), a partir del favicon (public/favicon.svg, el aparato
// visto desde arriba) y de los colores de tokens.css:
// - `torno-192.png` y `torno-512.png`: el aparato sin fondo, para el escritorio;
// - `torno-mascara-512.png`: para Android, que recorta el icono a su forma: el aparato sobre cobalto,
//   dentro de la zona segura (un círculo del 80 % del lado);
// - `apple-touch-icon.png`: para el iPhone y el iPad, que redondean las esquinas y no admiten
//   transparencias.
// Los dibuja Chromium (Playwright), como las demás imágenes (scripts/render-poster.mjs).
//
// Uso: node scripts/render-icons.mjs   (solo si cambia el favicon; deja los PNG en public/iconos/)
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = 'public/iconos';
/** Cada icono: su lado en píxeles, el fondo (un token) y lo que ocupa el aparato de ese lado. */
const ICONS = [
  { file: 'torno-192.png', size: 192, scale: 1 },
  { file: 'torno-512.png', size: 512, scale: 1 },
  { file: 'torno-mascara-512.png', size: 512, scale: 0.62, ground: '--color-accent' },
  { file: 'apple-touch-icon.png', size: 180, scale: 0.72, ground: '--color-accent' },
];

const tokens = await readFile(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
const svg = await readFile(path.join(ROOT, 'public/favicon.svg'));
const source = `data:image/svg+xml;base64,${svg.toString('base64')}`;
await mkdir(path.join(ROOT, OUT), { recursive: true });

const browser = await chromium.launch();
try {
  for (const { file, size, scale, ground } of ICONS) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<!doctype html><title>icono</title><style>
${tokens}
body { margin: 0; block-size: 100vh; display: grid; place-items: center;
  background: ${ground ? `var(${ground})` : 'transparent'}; }
img { inline-size: ${scale * 100}%; }
</style><img src="${source}" alt="">`);
    await page.locator('img').evaluate((image) => image.decode());
    const png = await page.screenshot({ type: 'png', omitBackground: !ground });
    await writeFile(path.join(ROOT, OUT, file), png);
    console.log(`✔ ${OUT}/${file} (${(png.length / 1000).toFixed(1)} kB)`);
    await page.close();
  }
} finally {
  await browser.close();
}
