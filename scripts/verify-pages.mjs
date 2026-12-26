// Comprueba un sitio servido por Cloudflare Pages, como con `curl` (PLAN fase 4, tarea 4):
// - las tres rutas, la barra final (y `.html`) redirigida a la URL sin ella, y la 404;
// - las cabeceras de seguridad (CSP con sus hashes, Permissions-Policy…), sin COOP ni COEP;
// - la caché (el HTML se revalida; lo que lleva hash, inmutable) y el tipo de los módulos JS, del
//   worklet, de los workers, de las fuentes y de las imágenes;
// - lo que hace falta para instalarlo y tocarlo sin conexión (fase 13): el service worker, su lista,
//   la página de reserva, el manifiesto y los iconos;
// - sin cookies y sin Cloudflare Web Analytics; en *.pages.dev, `noindex`; en HTTPS, que http://
//   redirige;
// - con --build, que cada archivo que se sirve es, byte a byte, el de ese build, y la CSP, la de su
//   _headers: lo publicado es lo que probó el CI. Un solo byte distinto en la lista del service
//   worker, y quien ya lo tenía instalado se quedaría sin la versión nueva para tocar sin red.
//
// Lo usan el despliegue (.github/workflows/deploy.yml), tras subir, y un e2e contra
// `wrangler pages dev` (e2e/headers.spec.ts). Solo hace GET y HEAD, sin datos ni credenciales.
//
// Uso: node scripts/verify-pages.mjs https://staging.torno.pages.dev [--build dist/torno/browser]
//        [--esperar 120]   (un despliegue recién hecho no llega a la vez a todos los servidores: si
//        algo falla, lo repite todo mientras no pasen 120 s; con --build, antes espera a que la
//        portada sea la del build, y desde entonces da al menos 30 s a lo demás)
// Sale con código 1 si alguna comprobación falla (en la última vuelta).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { filesIn, isHashed, servedPath } from './pages-files.mjs';
import { headersFor, parseHeaders } from './pages-headers.mjs';
import { OFFLINE_PAGE, SERVICE_WORKER, SERVICE_WORKER_LIST } from './pages.mjs';

/** Las páginas prerenderizadas y su archivo en el build (scripts/pages.mjs). */
const PAGES = [
  { path: '/', file: 'index.html' },
  { path: '/sobre-el-proyecto', file: 'sobre-el-proyecto.html' },
  { path: '/404', file: '404.html' },
];
/** Redirecciones de Pages: de la URL con barra final, `.html` o `index.html` a la buena. */
const REDIRECTS = [
  ['/sobre-el-proyecto/', '/sobre-el-proyecto'],
  ['/sobre-el-proyecto.html', '/sobre-el-proyecto'],
  ['/sobre-el-proyecto/?diagnostico=1', '/sobre-el-proyecto?diagnostico=1'],
  ['/index.html', '/'],
  ['/404.html', '/404'],
];
const NOT_FOUND_H1 = /<h1[^>]*>\s*Página no encontrada\s*<\/h1>/;
const IMMUTABLE = 'public, max-age=31536000, immutable';
/** Lo que inyecta Cloudflare si se activan sus añadidos (Web Analytics, Rocket Loader…). */
const INJECTED = /cloudflareinsights|beacon\.min\.js|data-cf-beacon|\/cdn-cgi\//;
const TIMEOUT_MS = 20_000;
/** Intentos de cada petición ante un corte de red o de TLS, con 3, 6, 9… s de espera. */
const FETCH_ATTEMPTS = 5;
const RETRY_DELAY_MS = 3000;
/** Entre una vuelta y la siguiente, y entre dos miradas a la portada (`--esperar`). */
const ROUND_DELAY_MS = 5000;
/** Lo que se da a lo demás desde que llega la portada, aunque ella apure el plazo. */
const SETTLE_MS = 30_000;

/** El tipo MIME que tiene que llevar cada clase de archivo con hash. */
const TYPES = [
  { extension: /\.js$/, label: 'JavaScript', type: /javascript/ },
  { extension: /\.css$/, label: 'CSS', type: /^text\/css/ },
  { extension: /\.woff2$/, label: 'font/woff2', type: /^font\/woff2/ },
  { extension: /\.webp$/, label: 'image/webp', type: /^image\/webp/ },
  { extension: /\.jpg$/, label: 'image/jpeg', type: /^image\/jpeg/ },
  { extension: /\.png$/, label: 'image/png', type: /^image\/png/ },
  { extension: /\.svg$/, label: 'image/svg+xml', type: /^image\/svg\+xml/ },
];
const ANY_TYPE = { label: 'con su tipo', type: /./ };

/** Lo de tocar sin conexión, que no lleva hash: su tipo. Todo se revalida siempre. */
const OFFLINE = [
  { file: SERVICE_WORKER_LIST, type: /^application\/json/ },
  { file: SERVICE_WORKER, type: /javascript/ },
  { file: OFFLINE_PAGE, type: /^text\/html/ },
  { file: 'manifest.webmanifest', type: /^application\/manifest\+json/ },
];

/**
 * @typedef {{ name: string, ok: boolean, detail: string }} Check
 * @typedef {{ url: string, label: string, type: RegExp }} Asset
 */

/**
 * `fetch` que reintenta los cortes de red y de TLS (no las respuestas de error): el certificado de
 * un subdominio de Pages recién creado tarda unos minutos en llegar a todos los nodos de Cloudflare.
 * Así falló la comprobación del primer despliegue (27-10), con un `handshake failure`.
 * @param {URL | string} url
 * @param {RequestInit} init
 */
async function fetchWithRetries(url, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (error) {
      if (attempt >= FETCH_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt));
    }
  }
}

/** Un archivo del build como recurso que comprobar, con el tipo que le toca. */
function asset(file) {
  const { label, type } = TYPES.find((kind) => kind.extension.test(file)) ?? ANY_TYPE;
  return { url: `/${file}`, label, type };
}

/**
 * Hace todas las comprobaciones contra `base` y devuelve cada una con su resultado.
 * @param {string} base dirección del sitio (https://… o, en local, http://localhost:…)
 * @param {{ build?: string }} [options] carpeta del build publicado, para compararlo
 * @returns {Promise<Check[]>}
 */
export async function verifyPages(base, { build } = {}) {
  const site = new URL(base);
  const remote = site.protocol === 'https:';
  const pagesDev = site.hostname.endsWith('.pages.dev');
  /** @type {Check[]} */
  const checks = [];
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail });
  const cookies = [];
  /** GET o HEAD sin seguir redirecciones; apunta las cookies que lleguen. */
  const request = async (url, method = 'GET') => {
    const response = await fetchWithRetries(new URL(url, site.origin), {
      method,
      redirect: 'manual',
    });
    const cookie = response.headers.get('set-cookie');
    if (cookie) cookies.push(`${url}: ${cookie}`);
    return response;
  };

  // --- Las páginas: código, tipo, caché y, con --build, el mismo HTML -----------------------------
  /** @type {Record<string, string>} */
  const html = {};
  for (const page of PAGES) {
    const response = await request(page.path);
    const body = await response.text();
    html[page.path] = body;
    const type = response.headers.get('content-type') ?? '';
    const cache = response.headers.get('cache-control') ?? '';
    check(
      `${page.path} → 200, text/html`,
      response.status === 200 && /^text\/html/.test(type),
      `${response.status} · ${type}`,
    );
    check(
      `${page.path}: el HTML se revalida siempre`,
      !cache.includes('immutable') && /\b(no-cache|max-age=0)\b/.test(cache),
      cache,
    );
    if (build) {
      const local = await readFile(path.join(build, page.file), 'utf8');
      check(
        `${page.path}: el HTML es el del build`,
        body === local,
        `${body.length} caracteres servidos y ${local.length} en el build`,
      );
    }
  }

  // --- La barra final, `.html` e `index.html` redirigen a la URL buena, con la consulta ---------
  for (const [from, to] of REDIRECTS) {
    const response = await request(from, 'HEAD');
    const location = response.headers.get('location') ?? '';
    const target = location ? new URL(location, site.origin) : null;
    check(
      `${from} → ${to}`,
      [301, 308].includes(response.status) &&
        target?.origin === site.origin &&
        `${target.pathname}${target.search}` === to,
      `${response.status} → ${location || 'sin Location'}`,
    );
  }

  // --- 404: cualquier URL desconocida, con la página de error ------------------------------------
  for (const url of ['/no-existe', '/sobre-el-proyecto/no-existe']) {
    const response = await request(url);
    const body = await response.text();
    check(
      `${url} → 404 con la página de error`,
      response.status === 404 && NOT_FOUND_H1.test(body) && (!build || body === html['/404']),
      `${response.status}`,
    );
  }
  // La configuración de Pages no se publica (wrangler no la sube como archivo): Pages da 404. En
  // Linux, `wrangler pages dev` responde 502 a /_headers (busca _headers/index.html y falla).
  for (const url of ['/_headers', '/_redirects']) {
    const response = await request(url);
    const body = await response.text();
    check(
      `${url} no se sirve`,
      response.status >= 400 && !body.includes('Content-Security-Policy:'),
      `${response.status}`,
    );
  }

  // --- Cabeceras de seguridad (en la portada; la CSP, también en la 404) -------------------------
  const home = await request('/', 'HEAD');
  const missing = await request('/no-existe', 'HEAD');
  const header = (name) => home.headers.get(name) ?? '';
  const csp = header('content-security-policy');
  check(
    'CSP: scripts del sitio y los en línea por su hash',
    /script-src 'self'( 'sha256-[A-Za-z0-9+/]+=*')+;/.test(csp) && !csp.includes('__SCRIPT'),
    csp.length > 90 ? `${csp.slice(0, 89)}…` : csp,
  );
  check(
    "CSP: worker-src 'self', object-src y frame-ancestors 'none', sin eval",
    ["worker-src 'self'", "object-src 'none'", "frame-ancestors 'none'"].every((part) =>
      csp.includes(part),
    ) &&
      !csp.includes('unsafe-eval') &&
      !/script-src[^;]*unsafe-inline/.test(csp),
  );
  check('La 404 lleva la misma CSP', missing.headers.get('content-security-policy') === csp);
  if (build) {
    const rules = parseHeaders(await readFile(path.join(build, '_headers'), 'utf8'));
    check(
      'La CSP es la del _headers del build',
      csp === headersFor(rules, '/').get('content-security-policy'),
    );
  }
  check(
    'Permissions-Policy: el micrófono, solo para el sitio',
    header('permissions-policy').includes('microphone=(self)'),
    header('permissions-policy'),
  );
  check('X-Content-Type-Options: nosniff', header('x-content-type-options') === 'nosniff');
  check('X-Frame-Options: DENY', header('x-frame-options') === 'DENY');
  check(
    'Referrer-Policy: strict-origin-when-cross-origin',
    header('referrer-policy') === 'strict-origin-when-cross-origin',
    header('referrer-policy'),
  );
  check(
    'Strict-Transport-Security',
    /max-age=\d+/.test(header('strict-transport-security')),
    header('strict-transport-security'),
  );
  check(
    'Sin COOP ni COEP (no hay SharedArrayBuffer)',
    !header('cross-origin-opener-policy') && !header('cross-origin-embedder-policy'),
  );
  if (pagesDev) {
    check(
      'X-Robots-Tag: noindex',
      header('x-robots-tag').includes('noindex'),
      header('x-robots-tag') || 'ninguna',
    );
  }

  // --- Lo que lleva hash: tipo MIME y caché inmutable -------------------------------------------
  // Sin --build, lo que carga la portada; con él, todos los archivos con hash del build, y que estén
  // el worklet, los dos workers, las fuentes y las imágenes (si cambiara el formato de sus nombres,
  // se notaría).
  const homeHtml = html['/'] ?? '';
  check('Sin Cloudflare Web Analytics ni scripts inyectados', !INJECTED.test(homeHtml));
  const main = /<script src="(main-[A-Za-z0-9_-]+\.js)"/.exec(homeHtml)?.[1];
  const styles = /href="(styles-[A-Za-z0-9_-]+\.css)"/.exec(homeHtml)?.[1];
  check('La portada carga main-….js y styles-….css', main && styles, `${main} · ${styles}`);
  /** @type {Asset[]} */
  let assets = [main, styles].filter((file) => file !== undefined).map(asset);
  if (build) {
    const hashed = (await filesIn(build)).filter(isHashed);
    const count = (pattern) => hashed.filter((file) => pattern.test(file)).length;
    const parts = {
      worklet: count(/^audio\/processor\.[^/]+\.js$/),
      workers: count(/^worker-[^/]+\.js$/),
      fonts: count(/^media\/[^/]+\.woff2$/),
      images: count(/^media\/[^/]+\.(webp|jpg)$/),
    };
    check(
      'El build lleva con hash el worklet, los dos workers, las fuentes y las imágenes',
      parts.worklet === 1 && parts.workers >= 2 && parts.fonts >= 1 && parts.images >= 1,
      `${parts.worklet} worklet, ${parts.workers} workers, ${parts.fonts} fuentes y ${parts.images} imágenes, de ${hashed.length} archivos con hash`,
    );
    assets = hashed.map(asset);
    // La imagen para redes, desde la dirección que tenía hasta la 1.2.1 (_redirects).
    const shared = await request('/img/og.jpg?v=1.2', 'HEAD');
    const location = shared.headers.get('location') ?? '';
    check(
      '/img/og.jpg → la imagen para redes del build',
      shared.status === 302 &&
        hashed.includes(new URL(location, site.origin).pathname.slice(1)) &&
        !shared.headers.has('cross-origin-resource-policy'),
      `${shared.status} → ${location || 'sin Location'}`,
    );
  }
  /** Si lo que se sirve es el archivo del build, byte a byte (Cloudflare podría retocarlo). */
  const compare = async (response, file) => {
    if (!build) return { same: true, sizes: '' };
    const served = Buffer.from(await response.arrayBuffer());
    const local = await readFile(path.join(build, file));
    const same = served.equals(local);
    const sizes = `${served.length} bytes servidos y ${local.length} en el build`;
    return { same, sizes: same ? '' : ` · no es el del build: ${sizes}` };
  };
  for (const { url, label, type } of assets) {
    const response = await request(url, build ? 'GET' : 'HEAD');
    const contentType = response.headers.get('content-type') ?? '';
    const cache = response.headers.get('cache-control') ?? '';
    const { same, sizes } = await compare(response, url);
    check(
      `${url}: ${label}, inmutable`,
      response.status === 200 && type.test(contentType) && cache === IMMUTABLE && same,
      `${response.status} · ${contentType} · ${cache}${sizes}`,
    );
  }
  const favicon = await request('/favicon.svg', 'HEAD');
  const faviconType = favicon.headers.get('content-type') ?? '';
  const faviconCache = favicon.headers.get('cache-control') ?? '';
  check(
    '/favicon.svg: image/svg+xml, un día',
    favicon.status === 200 &&
      /^image\/svg\+xml/.test(faviconType) &&
      faviconCache === 'public, max-age=86400',
    `${faviconType} · ${faviconCache}`,
  );

  // --- Instalable y sin conexión (fase 13) -------------------------------------------------------
  for (const { file, type } of OFFLINE) {
    const url = servedPath(file);
    const response = await request(url, build ? 'GET' : 'HEAD');
    const contentType = response.headers.get('content-type') ?? '';
    const cache = response.headers.get('cache-control') ?? '';
    const { same, sizes } = await compare(response, file);
    // El código del service worker lo pide el navegador saltándose su caché: en un dominio propio,
    // Cloudflare puede ponerle unas horas (la «Browser Cache TTL» de la zona) sin que cambie nada.
    const fresh = file === SERVICE_WORKER || /\b(no-cache|max-age=0)\b/.test(cache);
    check(
      `${url}: siempre el último`,
      response.status === 200 &&
        type.test(contentType) &&
        fresh &&
        !cache.includes('immutable') &&
        same,
      `${response.status} · ${contentType} · ${cache}${sizes}`,
    );
  }
  const manifest = await (await request('/manifest.webmanifest')).json().catch(() => null);
  const icons = (manifest?.icons ?? []).map((icon) => icon.src);
  for (const url of [...icons, '/iconos/apple-touch-icon.png']) {
    const response = await request(url, 'HEAD');
    const contentType = response.headers.get('content-type') ?? '';
    check(
      `${url}: image/png`,
      response.status === 200 && /^image\/png/.test(contentType),
      `${response.status} · ${contentType}`,
    );
  }

  // --- Sin cookies; en HTTPS, http:// redirige ---------------------------------------------------
  check('Sin cookies (ningún Set-Cookie)', cookies.length === 0, cookies.join(' · '));
  if (remote) {
    const http = await fetchWithRetries(`http://${site.host}/`, { redirect: 'manual' }).catch(
      () => null,
    );
    const location = http?.headers.get('location') ?? '';
    check(
      'http:// → https://',
      http && [301, 302, 307, 308].includes(http.status) && location.startsWith('https://'),
      http ? `${http.status} → ${location}` : 'sin respuesta',
    );
  }
  return checks;
}

/**
 * La comprobación entera, repetida mientras algo falle y no se pase `deadline` (de `Date.now()`; con
 * uno ya pasado, una sola vuelta). Con la portada ya nueva, la 404 o un chunk pueden ser todavía los
 * de antes, y una sola vuelta daba la alarma sin motivo: 62 de 63 en la 1.1.1 y 64 de 67 en staging
 * con la 1.2.0. Devuelve la última vuelta y qué número hace.
 * @param {() => Promise<Check[]>} verify
 * @param {number} deadline
 */
export async function verifyUntil(verify, deadline) {
  for (let round = 1; ; round++) {
    let problem;
    try {
      const checks = await verify();
      const failed = checks.filter((item) => !item.ok).map((item) => item.name);
      if (failed.length === 0 || Date.now() >= deadline) return { checks, round };
      problem = `${failed.length} sin pasar (${failed.join(' · ')})`;
    } catch (error) {
      // Sin respuesta ni con los reintentos: mientras quede plazo, es otra vuelta fallida.
      if (Date.now() >= deadline) throw error;
      problem = reason(error);
    }
    console.error(`Vuelta ${round}: ${problem}; se repite`);
    await new Promise((resolve) => setTimeout(resolve, ROUND_DELAY_MS));
  }
}

/** Por qué ha fallado una petición (Node guarda el motivo en `cause`). */
function reason(error) {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  return cause instanceof Error ? cause.message : String(cause);
}

/**
 * Espera a que la portada servida sea la del build: un alias como `staging` puede tardar un poco en
 * apuntar al despliegue nuevo. Devuelve si lo ha conseguido antes de `deadline`.
 */
async function waitForBuild(base, build, deadline) {
  const local = await readFile(path.join(build, 'index.html'), 'utf8');
  for (;;) {
    const served = await fetch(new URL('/', base), { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .then((response) => response.text())
      .catch(() => '');
    if (served === local) return true;
    if (Date.now() > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, ROUND_DELAY_MS));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  /** @type {Record<string, string | undefined>} */
  const options = {};
  const positional = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg.startsWith('--')) options[arg.slice(2)] = args[++i];
    else positional.push(arg);
  }
  const [base] = positional;
  const wait = Number(options['esperar'] ?? 0);
  if (!base || !/^https?:\/\//.test(base) || !(wait >= 0)) {
    console.error(
      'Uso: node scripts/verify-pages.mjs https://staging.torno.pages.dev [--build dist/torno/browser] [--esperar 120]',
    );
    process.exit(2);
  }
  const build = options['build'];
  let deadline = Date.now() + wait * 1000;
  if (build && wait > 0) {
    if (await waitForBuild(base, build, deadline)) {
      deadline = Math.max(deadline, Date.now() + SETTLE_MS);
    } else {
      console.error(`✖ ${base} no sirve todavía el build de ${build} (tras ${wait} s)`);
    }
  }
  /** @type {Check[]} */
  let checks;
  let round;
  try {
    ({ checks, round } = await verifyUntil(() => verifyPages(base, { build }), deadline));
  } catch (error) {
    // Ni con los reintentos: se dice qué ha pasado y la comprobación falla.
    console.error(`✖ No se ha podido comprobar ${base}: ${reason(error)}`);
    process.exit(1);
  }
  console.log(`Comprobaciones de ${base}${build ? `, con el build de ${build}` : ''}:\n`);
  for (const { name, ok, detail } of checks) {
    console.log(`${ok ? '✔' : '✖'} ${name}${detail ? `: ${detail}` : ''}`);
  }
  const failed = checks.filter((item) => !item.ok).length;
  const late = round > 1 ? `, a la ${round}.ª vuelta` : '';
  console.log(`\n${checks.length - failed} de ${checks.length} bien${late}`);
  if (failed > 0) process.exitCode = 1;
}
