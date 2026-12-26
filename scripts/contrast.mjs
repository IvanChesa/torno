// Contraste WCAG 2.1 de cada combinación de color de docs/DISENO.md, leída de tokens.css.
// Lo comprueba scripts/contrast.spec.ts; este script imprime la tabla en Markdown para DISENO.md.
//
// Uso: node scripts/contrast.mjs
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

/**
 * Texto o componente, fondo, mínimo AA y uso. 4,5 = texto; 3 = texto grande o componente.
 * @typedef {[fg: string, bg: string, min: number, use: string]} Pair
 */

/**
 * La web «Marfil» (fase 11): cada texto y cada control sobre cada fondo donde va, y el foco (3:1)
 * sobre el marfil, sus escalones, el cobalto, el azul hondo, la noche y la tinta del pie.
 * @type {Pair[]}
 */
export const WEB_PAIRS = [
  ['--color-ink', '--color-bg', 7, 'Texto principal'],
  ['--color-ink', '--color-surface-soft', 7, 'Texto en la sección de los controles'],
  ['--color-ink', '--color-surface', 7, 'Texto en la ficha técnica'],
  ['--color-ink', '--color-surface-2', 7, 'Texto en los detalles y teclas (`kbd`)'],
  ['--color-ink-muted', '--color-bg', 4.5, 'Texto secundario y rótulos'],
  ['--color-ink-muted', '--color-surface-soft', 4.5, 'Rótulos de la guía'],
  ['--color-ink-muted', '--color-surface', 4.5, 'Texto secundario en la ficha'],
  ['--color-ink-muted', '--color-surface-2', 4.5, 'Rótulos de los detalles'],
  ['--color-ink-soft', '--color-bg', 4.5, 'Respuestas de las preguntas'],
  ['--color-ink-soft', '--color-surface', 4.5, 'Valores de la ficha técnica'],
  ['--color-accent-text', '--color-bg', 4.5, 'Lo destacado de los titulares y los enlaces'],
  ['--color-accent-text', '--color-surface-soft', 4.5, 'Control elegido de la guía'],
  ['--color-accent-text', '--color-surface', 4.5, 'Enlaces de la ficha'],
  ['--color-accent-text', '--color-surface-2', 4.5, 'Cifras de los detalles'],
  ['--color-on-accent', '--color-accent', 4.5, 'Texto del botón principal y del cierre'],
  ['--color-on-accent', '--color-accent-hover', 4.5, 'Botón principal con el puntero encima'],
  ['--color-accent', '--color-bg', 3, 'Botón principal frente al fondo (WCAG 1.4.11)'],
  ['--color-accent', '--color-surface-soft', 3, 'Botón principal frente a los controles'],
  ['--color-accent', '--color-surface', 3, 'Botón principal frente a la ficha'],
  ['--color-accent', '--color-cream', 3, 'Botón principal de los avisos a pantalla completa'],
  ['--color-cream', '--color-accent', 3, 'Botón crema del cierre frente al cobalto'],
  [
    '--color-ink',
    '--color-cream',
    7,
    'Texto del botón crema del cierre, de la lista de canciones y de los avisos a pantalla completa',
  ],
  [
    '--color-ink-muted',
    '--color-cream',
    4.5,
    'Texto secundario de la lista de canciones y de los avisos a pantalla completa',
  ],
  ['--color-focus', '--color-bg', 3, 'Anillo de foco'],
  ['--color-focus', '--color-surface-soft', 3, 'Anillo de foco en los controles'],
  ['--color-focus', '--color-surface', 3, 'Anillo de foco en la ficha'],
  ['--color-focus', '--color-surface-2', 3, 'Anillo de foco en los detalles'],
  [
    '--color-focus',
    '--color-cream',
    3,
    'Anillo de foco en la lista de canciones y en los avisos a pantalla completa',
  ],
  ['--color-focus-on-dark', '--color-accent', 3, 'Anillo de foco sobre el cobalto (el cierre)'],
  ['--color-focus-on-dark', '--color-deep', 3, 'Anillo de foco sobre la banda azul'],
  ['--color-focus-on-dark', '--color-night', 3, 'Anillo de foco sobre la noche'],
  ['--color-focus-on-dark', '--color-ink', 3, 'Anillo de foco sobre el pie'],
  ['--color-focus-on-dark', '--color-panel', 3, 'Anillo de foco sobre el panel de la anatomía'],
  ['--color-bg', '--color-ink', 7, '«Saltar al contenido» y conmutadores pulsados (invertidos)'],
  [
    '--color-ink-faint',
    '--color-bg',
    3,
    'Borde de los controles y pulgar de la barra de desplazamiento',
  ],
  ['--color-ink-faint', '--color-surface-soft', 3, 'Borde de los controles en la guía'],
  ['--color-ink-faint', '--color-surface', 3, 'Borde de los controles en la ficha'],
  ['--color-ink-faint', '--color-surface-2', 3, 'Borde de los controles en los detalles'],
  ['--color-error', '--color-bg', 4.5, 'Mensajes de error'],
  ['--color-error', '--color-surface', 4.5, 'Mensajes de error en paneles'],
  ['--color-error', '--color-cream', 4.5, 'Mensajes de error a pantalla completa'],
  ['--color-warning', '--color-bg', 4.5, 'Avisos'],
  ['--color-warning', '--color-surface', 4.5, 'Avisos en paneles'],
  ['--color-on-deep', '--color-deep', 7, 'Texto de la banda azul'],
  ['--color-on-deep-muted', '--color-deep', 4.5, 'Rótulos de la banda azul'],
  ['--color-on-deep-accent', '--color-deep', 4.5, 'Lo destacado del titular de la banda azul'],
  ['--color-on-night', '--color-night', 7, 'Titular de la noche'],
  ['--color-on-night-muted', '--color-night', 4.5, 'Texto de la noche'],
  ['--color-on-ink', '--color-ink', 7, 'Texto del pie y etiquetas de los botones de icono'],
  ['--color-on-ink-muted', '--color-ink', 4.5, 'Rótulos del pie'],
  ['--color-on-panel', '--color-panel', 7, 'Texto del panel de la anatomía'],
  ['--color-on-panel-muted', '--color-panel', 4.5, 'Rótulos y tiempos del panel de la anatomía'],
  ['--color-wave', '--color-panel', 3, 'Las ondas de las capas'],
  ['--color-playhead', '--color-panel', 3, 'Cabezal de la anatomía'],
  ['--color-phosphor', '--color-screen', 7, 'Pantalla del aparato'],
  ['--color-on-screen', '--color-screen', 7, 'Texto sobre la pantalla (diagrama de los hilos)'],
  ['--color-on-screen-muted', '--color-screen', 4.5, 'Texto secundario sobre la pantalla'],
];

/**
 * El instrumento (el plato HTML y el foco del 3D): sus tokens `--instrument-*` frente a su cuerpo y
 * a la página.
 * @type {Pair[]}
 */
export const INSTRUMENT_PAIRS = [
  // El aparato «Marfil» (fase 11). Sus colores son de la sesión del aparato (tokens.css y
  // DISENO.md §7); los pares salen de sus comentarios y del CSS del plato HTML.
  ['--instrument-ink', '--instrument-plate', 4.5, 'Rótulos impresos en la cubierta y en el plato'],
  ['--instrument-key', '--instrument-plate', 3, 'Teclas cobalto sobre la cubierta (WCAG 1.4.11)'],
  ['--instrument-key-ink', '--instrument-key', 4.5, 'Iconos y rótulos de las teclas'],
  [
    '--instrument-recess',
    '--instrument-plate',
    3,
    'El pozo de los diales sobre la cubierta (WCAG 1.4.11)',
  ],
  ['--instrument-aluminium', '--instrument-recess', 3, 'Diales de aluminio en su pozo'],
  ['--instrument-focus', '--instrument-plate', 3, 'Foco sobre el plato HTML'],
  [
    '--instrument-focus',
    '--instrument-body',
    3,
    'Foco y su anillo de luz sobre la cubierta del 3D',
  ],
  ['--instrument-focus', '--color-bg', 3, 'Foco del 3D sobre el fondo de la página'],
  ['--instrument-focus', '--instrument-focus-halo', 3, 'Las dos bandas del foco (técnica C40)'],
  ['--instrument-focus-halo', '--instrument-vinyl', 3, 'El halo del foco sobre el disco'],
  ['--instrument-focus-halo', '--instrument-key', 3, 'El halo del foco sobre las teclas cobalto'],
  [
    '--color-phosphor',
    '--instrument-recess',
    3,
    'El anillo ámbar de la capa elegida, entre su perfil oscuro (WCAG 1.4.11)',
  ],
  ['--instrument-led-on', '--instrument-graphite', 3, 'Piloto de una capa con sonido (plato HTML)'],
  ['--instrument-led-rec', '--instrument-graphite', 3, 'Piloto grabando (plato HTML)'],
  [
    '--instrument-led-pending',
    '--instrument-graphite',
    3,
    'Piloto de un sonido en cola (plato HTML)',
  ],
  [
    '--instrument-led-on',
    '--instrument-recess',
    3,
    'Piloto de una capa con sonido, en el aro de la raya de su dial (3D)',
  ],
  ['--instrument-led-rec', '--instrument-recess', 3, 'Piloto de una capa grabando, en su aro (3D)'],
  [
    '--instrument-led-pending',
    '--instrument-recess',
    3,
    'Piloto de un sonido en cola, en su aro (3D)',
  ],
  [
    '--instrument-led-rec',
    '--instrument-key-ink',
    3,
    'Piloto de grabar, dentro del círculo crema del icono de su tecla (3D)',
  ],
  // La etiqueta del disco (fase 12): con una canción, cobalto; sin ella, marfil.
  [
    '--instrument-label-song',
    '--instrument-label',
    3,
    'La etiqueta del disco con una canción, frente a la de sin ella',
  ],
  ['--instrument-key-ink', '--instrument-label-song', 3, 'La marca de la etiqueta con una canción'],
];

/** @type {Pair[]} */
export const PAIRS = [...WEB_PAIRS, ...INSTRUMENT_PAIRS];

/**
 * Lee los colores `--nombre: #rrggbb;` de una hoja de estilos.
 * @param {string} css
 * @returns {Map<string, string>}
 */
export function parseColorTokens(css) {
  const tokens = new Map();
  for (const [, name, hex] of css.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens.set(name, hex.toLowerCase());
  }
  // Los alias de otro color (`--a: var(--b);`), con el valor de ese color.
  for (const [, name, target] of css.matchAll(/(--[\w-]+):\s*var\((--[\w-]+)\)\s*;/g)) {
    const hex = tokens.get(target);
    if (hex) tokens.set(name, hex);
  }
  return tokens;
}

/**
 * Luminancia relativa de un color sRGB (WCAG 2.1).
 * @param {string} hex `#rrggbb`
 */
export function relativeLuminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @param {string} a @param {string} b */
export function contrastRatio(a, b) {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Cada combinación con sus colores y su contraste. Falla si falta un token.
 * @param {Map<string, string>} tokens
 */
export function evaluatePairs(tokens, pairs = PAIRS) {
  return pairs.map(([fg, bg, min, use]) => {
    const fgHex = tokens.get(fg);
    const bgHex = tokens.get(bg);
    if (!fgHex || !bgHex) throw new Error(`Falta el token ${fgHex ? bg : fg} en tokens.css`);
    const ratio = contrastRatio(fgHex, bgHex);
    return { fg, bg, fgHex, bgHex, min, use, ratio, ok: ratio >= min };
  });
}

export async function readTokens() {
  return parseColorTokens(
    await readFile(new URL('../src/styles/tokens.css', import.meta.url), 'utf8'),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const rows = evaluatePairs(await readTokens());
  const ratio = (value) => value.toFixed(2).replace('.', ',');
  console.log('| Texto o componente | Fondo | Contraste | Mínimo | Uso |');
  console.log('|---|---|---|---|---|');
  for (const row of rows) {
    const mark = row.ok ? '✅' : '❌';
    console.log(
      `| \`${row.fg}\` ${row.fgHex} | \`${row.bg}\` ${row.bgHex} | ${mark} ${ratio(row.ratio)}:1 | ${ratio(row.min)}:1 | ${row.use} |`,
    );
  }
  if (rows.some((row) => !row.ok)) process.exit(1);
}
