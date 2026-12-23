// El manifiesto con el que se instala Torno (PLAN fase 13.c). Repite lo que ya dice la web (el
// nombre, la descripción, el color): que no se separen. Y sus iconos (scripts/render-icons.mjs)
// existen y miden lo que dice. Que el navegador lo dé por instalable, en e2e/offline.spec.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url));
const text = (file: string) => read(file).toString('utf8');

interface Manifest {
  name: string;
  short_name: string;
  description: string;
  lang: string;
  start_url: string;
  scope: string;
  background_color: string;
  theme_color: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
}

const manifest = JSON.parse(text('public/manifest.webmanifest')) as Manifest;
const index = text('src/index.html');

/** El ancho y el alto de un PNG, de su cabecera. */
function pngSize(file: string): string {
  const bytes = read(file);
  expect(bytes.subarray(1, 4).toString('latin1'), file).toBe('PNG');
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

describe('el manifiesto', () => {
  it('dice lo mismo que la web: nombre, descripción, idioma y color', () => {
    expect(text('src/app/core/site.config.ts')).toContain(`name: '${manifest.name}'`);
    expect(manifest.short_name).toBe(manifest.name);
    expect(text('src/app/core/site.content.ts')).toContain(
      `description: '${manifest.description}'`,
    );
    expect(index).toContain(`<html lang="${manifest.lang}">`);
    expect(index).toContain(`<meta name="theme-color" content="${manifest.theme_color}" />`);
    expect(text('src/styles/tokens.css')).toContain(`--color-bg: ${manifest.theme_color};`);
    expect(manifest.background_color).toBe(manifest.theme_color);
  });

  it('abre en el instrumento, que está en la portada', () => {
    const anchor = /INSTRUMENT_ANCHOR = '(\w+)'/.exec(
      text('src/app/features/product/guide-target.ts'),
    )?.[1];
    expect(manifest).toMatchObject({ scope: '/', start_url: `/#${anchor}` });
  });

  it('sus iconos existen y miden lo que dice, y hay uno para recortar', () => {
    for (const icon of manifest.icons) expect(pngSize(`public${icon.src}`)).toBe(icon.sizes);
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(
      expect.arrayContaining(['192x192', '512x512']),
    );
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });

  it('la página enlaza el manifiesto y el icono de iOS', () => {
    expect(index).toContain('<link rel="manifest" href="manifest.webmanifest" />');
    const icon = /<link rel="apple-touch-icon" href="([^"]+)" \/>/.exec(index)?.[1];
    expect(pngSize(`public/${icon}`)).toBe('180x180');
  });
});
