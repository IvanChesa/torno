// El ajuste de métricas de las fuentes de reserva (DISENO.md §3, PLAN fases 8 y 11): mide en
// Chromium el ancho de los textos de la portada en cada fuente de la web y en cada reserva local, a
// sus tamaños, y escribe el `size-adjust` y los `ascent-override` y `descent-override` de cada una.
// Mientras llega la fuente, la reserva ocupa casi lo mismo: el texto no cambia de líneas al llegar y
// no mueve la página (el CLS de 0,098 del CI de la fase 8, con una reserva más ancha en Linux).
//
// - DM Sans (el texto), a 16, 17 y 19 px: Arial (Windows, el Mac y el iPhone), Liberation Sans y
//   DejaVu Sans (Linux).
// - Barlow Condensed 700 (los titulares, en mayúsculas), a 64 y 108 px: las mismas reservas, que
//   no son estrechas (una estrecha de sistema no está en todas partes) y se encogen más.
// - IBM Plex Mono 500 (los rótulos, en mayúsculas), a 12 px: Cascadia Mono y Consolas (Windows),
//   más estrechas que Plex Mono (0,6 em por letra). Menlo, DejaVu Sans Mono, Liberation Mono y
//   Courier New ya miden 0,6 em: van sin ajustar.
//
// Necesita las reservas instaladas en el equipo que lo ejecuta (en el PC de desarrollo, las tres).
// Las cifras se copian a src/styles/fonts.css.
//
// Uso: node scripts/font-fallbacks.mjs
/* global document, FontFace -- dentro de page.evaluate(), en la página */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const file = (path) => fileURLToPath(new URL(`../node_modules/${path}`, import.meta.url));

/** Las reservas de las pilas de `--font-text` y `--font-display`, con su nombre local. */
export const FALLBACKS = ['Arial', 'Liberation Sans', 'DejaVu Sans'];

/** Las de `--font-mono` que no miden 0,6 em por letra, como Plex Mono. */
export const MONO_FALLBACKS = ['Cascadia Mono', 'Consolas'];

/** Cada fuente de la web con sus textos de la portada, como se ven, y sus tamaños. */
const TARGETS = [
  {
    name: 'DM Sans',
    file: file('@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'),
    weight: 400,
    transform: 'none',
    samples: [
      'Un instrumento de bucles de cuatro capas que se toca en el navegador. Nada suena hasta que tocas.',
      'Cuatro capas que se repiten, un disco que arrastra el tiempo y lo que grabes, sin salir de tu navegador.',
      'Cada cifra está medida, con su informe en el repositorio: esto es lo que hace hoy en tu navegador.',
    ],
    sizes: [16, 17, 19],
  },
  {
    name: 'Barlow Condensed',
    file: file('@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'),
    weight: 700,
    transform: 'uppercase',
    samples: ['Modela. Toca. Repite.', 'Bien desde cualquier lado.', 'Los detalles hablan solos.'],
    sizes: [64, 108],
  },
  {
    name: 'IBM Plex Mono',
    file: file('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2'),
    weight: 500,
    transform: 'uppercase',
    samples: [
      'Doce bucles propios · Micrófono opcional · Nada sale de tu equipo',
      'T—01 / El torno de bucles',
      '02 / Conoce tu instrumento',
    ],
    sizes: [12],
    fallbacks: MONO_FALLBACKS,
  },
];

async function measure(target) {
  const font = (await readFile(target.file)).toString('base64');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><html><body></body></html>');
    return await page.evaluate(
      async ({ font, fallbacks, target }) => {
        const face = new FontFace('Medida', `url(data:font/woff2;base64,${font})`, {
          weight: String(target.weight),
        });
        await face.load();
        document.fonts.add(face);
        const span = document.createElement('span');
        span.style.cssText = `white-space: nowrap; font-weight: ${target.weight}; text-transform: ${target.transform}; font-kerning: normal`;
        document.body.append(span);
        const width = (family, size) => {
          span.style.fontFamily = family;
          span.style.fontSize = `${size}px`;
          let total = 0;
          for (const text of target.samples) {
            span.textContent = text;
            total += span.getBoundingClientRect().width;
          }
          return total;
        };
        const canvas = document.createElement('canvas').getContext('2d');
        const metrics = (family) => {
          canvas.font = `${target.weight} 100px "${family}"`;
          const m = canvas.measureText('Hxgé');
          return { ascent: m.fontBoundingBoxAscent / 100, descent: m.fontBoundingBoxDescent / 100 };
        };
        const reference = target.sizes.map((size) => width('"Medida"', size));
        return {
          target: metrics('Medida'),
          fallbacks: fallbacks.map((name) => {
            const available = document.fonts.check(`16px "${name}"`);
            const ratios = target.sizes.map(
              (size, i) => reference[i] / width(`"${name}", monospace`, size),
            );
            return { name, available, ratios, ...metrics(name) };
          }),
        };
      },
      { font, fallbacks: target.fallbacks ?? FALLBACKS, target: { ...target, file: undefined } },
    );
  } finally {
    await browser.close();
  }
}

const pct = (value) => `${(value * 100).toFixed(2)}%`;
for (const target of TARGETS) {
  const { target: metrics, fallbacks } = await measure(target);
  console.log(
    `${target.name}: ascenso ${metrics.ascent.toFixed(3)} em y descenso ${metrics.descent.toFixed(3)} em`,
  );
  for (const fallback of fallbacks) {
    const adjust = fallback.ratios.reduce((sum, ratio) => sum + ratio, 0) / fallback.ratios.length;
    console.log(
      `  ${fallback.name}${fallback.available ? '' : ' (no está instalada: cifras de otra)'}: ` +
        `size-adjust ${pct(adjust)} (${fallback.ratios.map(pct).join(', ')} a ${target.sizes.join(', ')} px) · ` +
        `ascent-override ${pct(metrics.ascent / adjust)} · descent-override ${pct(metrics.descent / adjust)}`,
    );
  }
}
