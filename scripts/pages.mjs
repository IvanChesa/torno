// Tras el build (postbuild): lo prepara para Cloudflare Pages (PLAN D19 y fase 4, tarea 2).
//
// 1. Las rutas prerenderizadas pasan de `ruta/index.html` a `ruta.html`. Pages sirve `ruta.html` en
//    `/ruta` y redirige `/ruta/` y `/ruta.html` a `/ruta`: URLs sin barra final (CLAUDE.md). Con
//    `ruta/index.html`, la URL buena para Pages sería `/ruta/`.
// 2. `404.html` en la raíz (la página prerenderizada de `/404`): sin él, Pages toma la web por una
//    aplicación de una sola página y responde con la portada, y un 200, a cualquier URL. La página sin
//    prerenderizar de Angular (`index.csr.html`) pasa a `sin-conexion.html`: la que abre el service
//    worker sin red (scripts/service-worker.mjs). Vale para cualquier ruta, que pinta el navegador.
// 3. El HTML prerenderizado lleva scripts en línea (el contrato de la repetición de eventos de
//    Angular, su arranque y el que activa el CSS no crítico de Beasties). La CSP solo deja pasar los
//    del propio sitio y los que tengan su hash: aquí se calculan (SHA-256 de cada script de todas las
//    páginas) y se escriben en el `_headers` del build, en lugar del marcador de la plantilla
//    (public/_headers). Un atributo de evento en línea (onclick…) o un enlace javascript: rompen el
//    build: la CSP los bloquearía.
// 4. Cada archivo tiene que caer en su regla de caché, por la URL en la que lo sirve Pages: el JS, el
//    CSS y las fuentes, con hash y `immutable`; el HTML y lo del service worker, sin caché (se
//    revalida siempre); nada sin hash, `immutable`. Y nada que empiece por punto: Pages lo publicaría.
// 5. El `_redirects` lleva a la imagen para redes de este build, que tiene el hash en el nombre.
//
// Es idempotente: las plantillas se leen de public/_headers y public/_redirects, no del build.
// Uso: node scripts/pages.mjs   (lo lanza `npm run build`)
import { createHash } from 'node:crypto';
import { readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { filesIn, isHashed, PAGES_CONFIG, servedPath } from './pages-files.mjs';
import { headersFor, parseHeaders } from './pages-headers.mjs';

export const PLACEHOLDER = '__SCRIPT_HASHES__';
const ROOT = fileURLToPath(new URL('../dist/torno/browser/', import.meta.url));
const TEMPLATE = fileURLToPath(new URL('../public/_headers', import.meta.url));
const REDIRECTS = fileURLToPath(new URL('../public/_redirects', import.meta.url));

/**
 * Límites de `_headers` en Pages (plan gratuito): 100 reglas y 2000 caracteres por línea. La CSP
 * crece con cada script en línea nuevo.
 */
export const HEADERS_LIMITS = { rules: 100, lineLength: 2000 };

/** La página que el service worker abre sin red, y la de Angular de la que sale. */
export const OFFLINE_PAGE = 'sin-conexion.html';
const CSR_PAGE = 'index.csr.html';

/** El código del service worker y la lista de lo que guarda (scripts/service-worker.mjs). */
export const SERVICE_WORKER = 'ngsw-worker.js';
export const SERVICE_WORKER_LIST = 'ngsw.json';

/**
 * Lo que se revalida siempre, como el HTML: lo del service worker y el manifiesto. Con una copia
 * vieja, una versión nueva tardaría en llegar a quien ya lo tiene instalado.
 */
const REVALIDATED = new Set([SERVICE_WORKER, SERVICE_WORKER_LIST, 'manifest.webmanifest']);

/** Tipos de <script> que el navegador ejecuta (los JSON de Angular, no). */
const EXECUTABLE = new Set(['', 'text/javascript', 'application/javascript', 'module']);

/**
 * El código de los scripts en línea ejecutables de una página, tal cual (sin los de `src`).
 * @param {string} html
 * @returns {string[]}
 */
export function inlineScripts(html) {
  const scripts = [];
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc\s*=/i.test(` ${attributes}`)) continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]+)/i.exec(` ${attributes}`)?.[1]?.toLowerCase() ?? '';
    if (EXECUTABLE.has(type)) scripts.push(body);
  }
  return scripts;
}

/**
 * Lo que la CSP bloquearía sin `'unsafe-inline'`: atributos de evento (`onclick="…"`) y enlaces
 * `javascript:`. Devuelve cada uno encontrado.
 * @param {string} html
 * @returns {string[]}
 */
export function inlineHandlers(html) {
  // Solo dentro de las etiquetas (no en el texto ni en los scripts).
  const tags = html.replace(/<script\b[\s\S]*?<\/script>/gi, '').match(/<[a-z][^>]*>/gi) ?? [];
  const found = [];
  for (const tag of tags) {
    for (const [attribute] of tag.matchAll(/\son[a-z]+\s*=\s*(["'])[\s\S]*?\1/gi)) {
      found.push(attribute.trim());
    }
    for (const [attribute] of tag.matchAll(/\s(?:href|src|action)\s*=\s*(["'])\s*javascript:/gi)) {
      found.push(attribute.trim());
    }
  }
  return found;
}

/**
 * Fuente de la CSP para un script en línea: `'sha256-…'` sobre sus bytes en UTF-8.
 * @param {string} code
 */
export function scriptHash(code) {
  return `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`;
}

/**
 * Escribe los hashes en el `_headers` (en lugar del marcador, que tiene que estar una sola vez).
 * @param {string} headers
 * @param {Iterable<string>} hashes
 */
export function applyScriptHashes(headers, hashes) {
  const count = headers.split(PLACEHOLDER).length - 1;
  if (count !== 1) {
    throw new Error(`El _headers tiene que llevar ${PLACEHOLDER} una vez (lleva ${count})`);
  }
  const sources = [...new Set(hashes)].sort();
  return headers.replace(` ${PLACEHOLDER}`, sources.map((hash) => ` ${hash}`).join(''));
}

/** El marcador de la imagen para redes en public/_redirects. */
export const IMAGE_PLACEHOLDER = '__OG_IMAGE__';

/**
 * Escribe la imagen para redes del build en el `_redirects` (en lugar del marcador). Tiene que haber
 * una y solo una: si no, `null`.
 * @param {string} redirects
 * @param {string[]} files los archivos del build
 * @returns {string | null}
 */
export function applyOgImage(redirects, files) {
  const images = files.filter((file) => /^media\/og-[A-Z0-9]{8}\.jpg$/.test(file));
  return images.length === 1 ? redirects.replaceAll(IMAGE_PLACEHOLDER, `/${images[0]}`) : null;
}

/**
 * Lo que el `_headers` pasa de los límites de Pages (más reglas o líneas más largas de la cuenta).
 * @param {string} headers
 * @returns {string[]}
 */
export function headersLimitProblems(headers) {
  const problems = [];
  const rules = parseHeaders(headers).length;
  if (rules > HEADERS_LIMITS.rules) {
    problems.push(`_headers: ${rules} reglas (Pages admite ${HEADERS_LIMITS.rules})`);
  }
  headers.split(/\r?\n/).forEach((line, index) => {
    if (line.length > HEADERS_LIMITS.lineLength) {
      problems.push(
        `_headers, línea ${index + 1}: ${line.length} caracteres (Pages admite ${HEADERS_LIMITS.lineLength})`,
      );
    }
  });
  return problems;
}

/**
 * El archivo del build de una ruta prerenderizada, ya preparado para Pages (`/ruta` → `ruta.html`).
 * @param {string} route
 */
export function routeFile(route) {
  const name = route.replace(/^\/+|\/+$/g, '');
  return name === '' ? 'index.html' : `${name}.html`;
}

/**
 * Qué caché le toca a un archivo del build, o el motivo por el que no vale.
 * @param {import('./pages-headers.mjs').HeaderRule[]} rules
 * @param {string} file ruta relativa al build, con `/`
 * @returns {string | null} el problema, o `null` si está bien
 */
export function cacheProblem(rules, file) {
  const cache = headersFor(rules, servedPath(file)).get('cache-control') ?? '';
  const immutable = /\bimmutable\b/.test(cache);
  if (file.endsWith('.html') || REVALIDATED.has(file)) {
    // Sin regla, Pages pone `public, max-age=0, must-revalidate`: se revalida siempre.
    return cache === '' || (!immutable && /\b(no-cache|max-age=0)\b/.test(cache))
      ? null
      : `${file}: no puede quedarse en caché (${cache})`;
  }
  // Todo lo que lleva hash, un año e inmutable; el JS, el CSS y las fuentes, siempre con hash.
  if (isHashed(file)) {
    return immutable && cache.includes('max-age=31536000')
      ? null
      : `${file}: con hash y sin caché inmutable de un año (${cache || 'la de Pages'})`;
  }
  if (/\.(js|css|woff2)$/.test(file)) return `${file}: sin hash en el nombre`;
  return immutable ? `${file}: sin hash y con caché inmutable` : null;
}

const exists = async (file) => (await stat(file).catch(() => null)) !== null;

/**
 * Las reglas `@font-face` de las reservas de una hoja de estilos ya minimizada: las que solo usan
 * fuentes del sistema (`local()`, sin `url()`), que no piden nada a la red.
 */
export function fallbackFontFaces(css) {
  return (css.match(/@font-face\{[^}]*\}/g) ?? []).filter(
    (rule) => rule.includes('local(') && !rule.includes('url('),
  );
}

/** Lo que se pone al principio del `<head>`: antes del primer `<link>` o `<style>`. */
function prependToHead(html, tags) {
  const at = html.search(/<(link|style)\b/);
  if (at < 0) return html.replace('</head>', `${tags}</head>`);
  return html.slice(0, at) + tags + html.slice(at);
}

/**
 * Las `@font-face` de las reservas en el `<head>` de cada página (fase 8). Angular carga la hoja
 * global sin bloquear y su CSS crítico en línea no las lleva: hasta que llegaba la hoja, el texto
 * se pintaba con la `serif` del sistema sin ajustar y, al llegar, la página saltaba (CLS de 0,096
 * en `/` y de 0,046 en `/sobre-el-proyecto` en el CI). Así, la reserva ajustada (`fonts.css`)
 * vale desde el primer pintado. Las de las fuentes de la web (DM Sans, Barlow Condensed e IBM
 * Plex Mono), no: pedirlas antes del primer pintado lo retrasaba (el FCP de Lighthouse, de 1,7 a
 * 2,6 s, con las de la fase 8). Una sola vez.
 * @param {string} html
 * @param {string[]} faces las reglas, de `fallbackFontFaces()`
 */
export function addFontFaces(html, faces) {
  if (faces.length === 0 || html.includes('<style data-fuentes>')) return html;
  return prependToHead(html, `<style data-fuentes>${faces.join('')}</style>`);
}

/**
 * La precarga del póster de la portada (el elemento del LCP, fase 8): el `<picture>` cuyo `<img>`
 * lleva `fetchpriority="high"`, con una `<source>` (el móvil) y el `<img>` (lo demás), cada uno
 * con su `media`. En el `<head>`, el póster se pide antes que el JS de la página, que se llevaba el
 * ancho de banda del 4G (LCP de 2,6 s en el CI). Una sola vez; sin ese `<picture>`, nada.
 * @param {string} html
 */
export function addPosterPreload(html) {
  if (html.includes('<link rel="preload" as="image"')) return html;
  const picture = html
    .match(/<picture\b[^>]*>([\s\S]*?)<\/picture>/g)
    ?.find((block) => /<img\b[^>]*\bfetchpriority="high"/.test(block));
  if (!picture) return html;
  const sources = [...picture.matchAll(/<source\b[^>]*>/g)].map(([tag]) => ({
    media: tag.match(/\bmedia="([^"]+)"/)?.[1],
    href: tag.match(/\bsrcset="([^"\s,]+)"/)?.[1],
  }));
  const img = picture.match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1];
  if (!img || sources.length > 1 || sources.some((source) => !source.media || !source.href)) {
    return html;
  }
  const link = (href, media) =>
    `<link rel="preload" as="image" href="${href}"${media ? ` media="${media}"` : ''} fetchpriority="high">`;
  const [source] = sources;
  const links = source
    ? link(source.href, source.media) + link(img, `not all and ${source.media}`)
    : link(img);
  return prependToHead(html, links);
}

/**
 * La página de reserva, a partir de la que Angular deja sin prerenderizar: fuera de los buscadores y
 * con su hoja de estilos bloqueando el primer pintado. Angular la carga después, para que la red no
 * lo retrase; aquí sale de la caché, y sin ella la página se vería un instante sin estilos.
 * @param {string} html
 */
export function offlinePage(html) {
  const page = html
    .replace(
      /<link rel="stylesheet" href="([^"]+)" media="print" data-beasties-media="all">\s*<noscript>.*?<\/noscript>/,
      '<link rel="stylesheet" href="$1">',
    )
    .replace('</head>', '<meta name="robots" content="noindex"></head>');
  if (/data-beasties-media="/.test(page)) {
    throw new Error(`${CSR_PAGE}: su hoja de estilos no está como se esperaba`);
  }
  return page;
}

/**
 * Pasa cada `ruta/index.html` a `ruta.html`, y `index.csr.html`, a la página de reserva. Devuelve las
 * rutas movidas.
 * @param {string} root
 */
export async function reorganizeRoutes(root) {
  const moved = [];
  for (const file of (await filesIn(root)).filter((name) => name.endsWith('/index.html'))) {
    const route = file.slice(0, -'/index.html'.length);
    if (await exists(path.join(root, `${route}.html`))) {
      throw new Error(`Ya existe ${route}.html: no puedo publicar ${file} en /${route}`);
    }
    await rename(path.join(root, file), path.join(root, `${route}.html`));
    // La carpeta de la ruta, si se ha quedado vacía (si tiene rutas hijas, sigue).
    await rmdir(path.join(root, route)).catch(() => undefined);
    moved.push(`/${route}`);
  }
  if (await exists(path.join(root, CSR_PAGE))) {
    const html = await readFile(path.join(root, CSR_PAGE), 'utf8');
    await writeFile(path.join(root, OFFLINE_PAGE), offlinePage(html));
    await rm(path.join(root, CSR_PAGE));
  }
  return moved;
}

/**
 * Prepara y comprueba un build para Pages. Devuelve un resumen para imprimirlo.
 * @param {{ root?: string, template?: string }} [options] la plantilla, como texto
 */
export async function processBuild({ root = ROOT, template } = {}) {
  const source = template ?? (await readFile(TEMPLATE, 'utf8'));
  if (!(await exists(path.join(root, 'index.html')))) {
    throw new Error(`No hay build en ${root}: ejecuta antes «ng build»`);
  }
  const moved = await reorganizeRoutes(root);
  const files = (await filesIn(root)).filter((file) => !PAGES_CONFIG.has(file));
  const problems = [];
  if (!files.includes('404.html')) {
    problems.push('Falta 404.html (la ruta /404 prerenderizada): Pages respondería 200 a todo');
  }
  const pages = files.filter((file) => file.endsWith('.html'));
  const styles = files.filter((file) => /^styles-[A-Z0-9]+\.css$/.test(file));
  const faces = [];
  for (const style of styles)
    faces.push(...fallbackFontFaces(await readFile(path.join(root, style), 'utf8')));
  const hashes = new Set();
  for (const page of pages) {
    const original = await readFile(path.join(root, page), 'utf8');
    const html = addPosterPreload(addFontFaces(original, faces));
    if (html !== original) await writeFile(path.join(root, page), html);
    for (const code of inlineScripts(html)) hashes.add(scriptHash(code));
    for (const handler of inlineHandlers(html))
      problems.push(`${page}: «${handler}» (la CSP lo bloquearía)`);
  }
  const redirects = applyOgImage(await readFile(REDIRECTS, 'utf8'), files);
  if (redirects === null)
    problems.push('media/: tiene que haber una imagen para redes (og-XXXXXXXX.jpg)');
  const headers = applyScriptHashes(source, hashes);
  problems.push(...headersLimitProblems(headers));
  const rules = parseHeaders(headers);
  for (const file of files) {
    if (file.split('/').some((part) => part.startsWith('.'))) {
      problems.push(`${file}: empieza por punto (Pages lo publicaría)`);
      continue;
    }
    const problem = cacheProblem(rules, file);
    if (problem) problems.push(problem);
  }
  if (problems.length > 0) {
    throw new Error(`El build no vale para Pages:\n  ${problems.join('\n  ')}`);
  }
  await writeFile(path.join(root, '_headers'), headers);
  await writeFile(path.join(root, '_redirects'), redirects);
  return {
    moved,
    pages: pages.length,
    hashes: hashes.size,
    files: files.length,
    fontFaces: faces.length,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const { moved, pages, hashes, files, fontFaces: faces } = await processBuild();
    console.log(
      `✔ Pages: ${moved.length === 0 ? 'rutas ya preparadas' : `${moved.join(', ')} como ruta.html`}; CSP con ${hashes} hash${hashes === 1 ? '' : 'es'} de scripts en línea (${pages} páginas); ${faces} @font-face en el <head>; caché comprobada en ${files} archivos`,
    );
  } catch (error) {
    console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
