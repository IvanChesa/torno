// El build para Cloudflare Pages (PLAN D19 y fase 4, tarea 2): lo que dice public/_headers para cada
// URL, su analizador y el paso tras el build (scripts/pages.mjs), que reorganiza las rutas, completa
// la CSP con los hashes de los scripts en línea y comprueba la caché de cada archivo.
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isHashed, servedPath } from './pages-files.mjs';
import { headersFor, parseHeaders } from './pages-headers.mjs';
import {
  addFontFaces,
  addPosterPreload,
  applyOgImage,
  applyScriptHashes,
  cacheProblem,
  fallbackFontFaces,
  HEADERS_LIMITS,
  headersLimitProblems,
  IMAGE_PLACEHOLDER,
  inlineHandlers,
  inlineScripts,
  OFFLINE_PAGE,
  offlinePage,
  PLACEHOLDER,
  processBuild,
  routeFile,
  scriptHash,
} from './pages.mjs';

const SOURCE = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
const rules = parseHeaders(SOURCE);
const header = (url: string, name: string) => headersFor(rules, url).get(name);
const YEAR = 'public, max-age=31536000, immutable';

/** Archivos como los de un build real (los nombres con hash, de uno de verdad). */
const BUILD_FILES = [
  'index.html',
  'sobre-el-proyecto.html',
  '404.html',
  'main-XRTRA2B6.js',
  'chunk-DJVAsKa_.js',
  'chunk-U_8ZRXDg.js',
  'styles-6C34OBR7.css',
  'worker-YAR6FGUI.js',
  'audio/processor.JUKLXABX.js',
  'media/dm-sans-latin-wght-normal-2NUMMRN6.woff2',
  'favicon.svg',
  'licencias/terceros.txt',
  'licencias/dm-sans-OFL.txt',
  'iconos/torno-192.png',
  'manifest.webmanifest',
  'ngsw.json',
  'ngsw-worker.js',
  OFFLINE_PAGE,
];
/** El JS, el CSS y las fuentes, que van con hash (el código del service worker, no). */
const HASHED = BUILD_FILES.filter(
  (file) => /\.(js|css|woff2)$/.test(file) && file !== 'ngsw-worker.js',
);

describe('public/_headers', () => {
  it('cabeceras de seguridad para todo: CSP, Permissions-Policy, nosniff…', () => {
    const csp = header('/', 'content-security-policy') ?? '';
    expect(csp).toContain(`script-src 'self' ${PLACEHOLDER};`);
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toContain('unsafe-eval');
    // Los scripts nunca en línea sin hash; los estilos sí (los de los componentes de Angular).
    expect(/script-src[^;]*unsafe-inline/.test(csp)).toBe(false);
    expect(header('/', 'permissions-policy')).toContain('microphone=(self)');
    expect(header('/', 'x-content-type-options')).toBe('nosniff');
    expect(header('/', 'x-frame-options')).toBe('DENY');
    // La misma política en todo: el JS, el worklet, la 404 y cualquier URL desconocida.
    for (const url of ['/main-XRTRA2B6.js', '/audio/processor.JUKLXABX.js', '/404', '/no/existe']) {
      expect(header(url, 'content-security-policy'), url).toBe(csp);
    }
  });

  it('sin COOP ni COEP (no hay SharedArrayBuffer, CLAUDE.md)', () => {
    expect(header('/', 'cross-origin-opener-policy')).toBeUndefined();
    expect(header('/', 'cross-origin-embedder-policy')).toBeUndefined();
  });

  it('noindex en torno.pages.dev; las vistas previas lo llevan de Pages', () => {
    expect(header('https://torno.pages.dev/', 'x-robots-tag')).toBe('noindex');
    expect(header('https://torno.pages.dev/sobre-el-proyecto', 'x-robots-tag')).toBe('noindex');
    // `:project` no casa con «staging.torno»: el noindex de la vista previa lo pone Pages.
    expect(header('https://staging.torno.pages.dev/', 'x-robots-tag')).toBeUndefined();
    expect(header('https://torno.ivanchesa.com/', 'x-robots-tag')).toBeUndefined();
    expect(header('/', 'x-robots-tag')).toBeUndefined();
  });

  it('caché: un año e inmutable con hash, la de Pages en el HTML y un día el resto', () => {
    const cacheOf = (file: string) => header(servedPath(file), 'cache-control');
    for (const file of HASHED) expect(cacheOf(file), file).toBe(YEAR);
    for (const file of ['index.html', 'sobre-el-proyecto.html', '404.html', OFFLINE_PAGE]) {
      expect(cacheOf(file), file).toBeUndefined();
    }
    // Lo de tocar sin conexión, también la de Pages: una versión nueva no puede tardar en llegar.
    for (const file of ['ngsw.json', 'ngsw-worker.js', 'manifest.webmanifest']) {
      expect(cacheOf(file), file).toBeUndefined();
    }
    for (const file of ['favicon.svg', 'licencias/terceros.txt', 'licencias/dm-sans-OFL.txt']) {
      expect(cacheOf(file), file).toBe('public, max-age=86400');
    }
    for (const file of BUILD_FILES) expect(cacheProblem(rules, file), file).toBeNull();
  });

  it('cada cabecera sale de una sola regla (Pages uniría los valores con una coma)', () => {
    const urls = [...BUILD_FILES.map(servedPath), 'https://torno.pages.dev/', '/no-existe'];
    for (const url of urls) {
      const names = rules
        .filter((rule) => headersFor([rule], url).size > 0)
        .flatMap((rule) => rule.headers.map(([name]) => name.toLowerCase()));
      expect(names.length, url).toBe(new Set(names).size);
    }
  });

  it('cabe en los límites de Pages, también con muchos hashes en la CSP', () => {
    expect(headersLimitProblems(SOURCE)).toEqual([]);
    const hashes = Array.from({ length: 30 }, (_, i) => scriptHash(`script${i}()`));
    expect(headersLimitProblems(applyScriptHashes(SOURCE, hashes))).toEqual([]);
  });
});

describe('el analizador de _headers', () => {
  it('`*` casa con cualquier cosa; `:nombre`, con un trozo sin / (en el dominio, sin .)', () => {
    const parsed = parseHeaders(
      [
        '/a/*',
        '  X-Uno: a',
        '/p/:slug/fin',
        '  X-Dos: p',
        'https://:project.pages.dev/*',
        '  X-Tres: dominio',
      ].join('\n'),
    );
    expect(headersFor(parsed, '/a/b/c.js').get('x-uno')).toBe('a');
    expect(headersFor(parsed, '/ab').get('x-uno')).toBeUndefined();
    expect(headersFor(parsed, '/p/hola/fin').get('x-dos')).toBe('p');
    expect(headersFor(parsed, '/p/ho/la/fin').get('x-dos')).toBeUndefined();
    expect(headersFor(parsed, 'https://torno.pages.dev/x').get('x-tres')).toBe('dominio');
    expect(headersFor(parsed, 'https://a.torno.pages.dev/x').get('x-tres')).toBeUndefined();
    // Una ruta sola no casa con las reglas con dominio.
    expect(headersFor(parsed, '/x').get('x-tres')).toBeUndefined();
  });

  it('«! Nombre» quita la cabecera, la den las reglas que la den (como Pages)', () => {
    const lines = ['/*', '  X-Uno: a', '  X-Dos: b', '/og.jpg', '  ! X-Uno'];
    const parsed = parseHeaders(lines.join('\n'));
    expect(headersFor(parsed, '/og.jpg')).toEqual(new Map([['x-dos', 'b']]));
    expect(headersFor(parsed, '/otra.jpg').get('x-uno')).toBe('a');
    expect(() => parseHeaders(['/a', '  ! '].join('\n'))).toThrow(/! Nombre/);
  });

  it('la imagen Open Graph va sin CORP; lo demás, con `same-origin`', () => {
    expect(header('/media/og-XCN435NQ.jpg', 'cross-origin-resource-policy')).toBeUndefined();
    expect(header('/media/og-XCN435NQ.jpg', 'cache-control')).toBe(YEAR);
    // Tampoco su dirección de antes, que lleva a ella (_redirects).
    expect(header('/img/og.jpg', 'cross-origin-resource-policy')).toBeUndefined();
    expect(header('/media/escenario-56FKGA76.webp', 'cross-origin-resource-policy')).toBe(
      'same-origin',
    );
    expect(header('/media/escenario-56FKGA76.webp', 'cache-control')).toBe(YEAR);
  });

  it('une con una coma lo que dan dos reglas y respeta los nombres sin mayúsculas', () => {
    const parsed = parseHeaders('/*\n  X-Uno: a\n\n# comentario\n/b\n  x-uno: b\n');
    expect(headersFor(parsed, '/b')).toEqual(new Map([['x-uno', 'a, b']]));
    expect(headersFor(parsed, '/c')).toEqual(new Map([['x-uno', 'a']]));
  });

  it('rechaza lo que no entiende y lo que en Pages no casaría nunca', () => {
    expect(() => parseHeaders('  ! X-Uno')).toThrow(/sin patrón/);
    expect(() => parseHeaders('/*/*\n  X: y')).toThrow(/más de un \*/);
    expect(() => parseHeaders('  X: y')).toThrow(/sin patrón/);
    expect(() => parseHeaders('/*\n  sin dos puntos')).toThrow(/sin «:»/);
    expect(() => parseHeaders('main.js\n  X: y')).toThrow(/tiene que ser una ruta/);
    // Pages solo reconoce https:// y, en las reglas de dominio, con ruta.
    expect(() => parseHeaders('http://torno.pages.dev/*\n  X: y')).toThrow(/tiene que ser/);
    expect(() => parseHeaders('https://torno.pages.dev\n  X: y')).toThrow(/tiene que ser/);
  });
});

describe('public/_redirects', () => {
  it('la imagen para redes de hasta la 1.2.1 lleva a la de este build', async () => {
    const source = await readFile(new URL('../public/_redirects', import.meta.url), 'utf8');
    const rulesOf = (text: string) => text.split('\n').filter((line) => /^[^#]/.test(line));
    expect(rulesOf(source)).toEqual([`/img/og.jpg ${IMAGE_PLACEHOLDER} 302`]);
    const files = ['index.html', 'media/og-XCN435NQ.jpg', 'media/escenario-56FKGA76.webp'];
    expect(rulesOf(applyOgImage(source, files) ?? '')).toEqual([
      '/img/og.jpg /media/og-XCN435NQ.jpg 302',
    ]);
    // Sin ella, o con dos, no se sabe a cuál.
    expect(applyOgImage(source, ['index.html'])).toBeNull();
    expect(applyOgImage(source, [...files, 'media/og-ABCD1234.jpg'])).toBeNull();
  });
});

describe('CSP con hashes', () => {
  it('el hash de un script en línea es el de la especificación (ejemplo de MDN)', () => {
    expect(scriptHash("alert('Hello, world.');")).toBe(
      "'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='",
    );
  });

  it('solo cuenta los scripts en línea que se ejecutan', () => {
    const html = [
      '<script type="text/javascript" id="contrato">uno()</script>',
      '<script>dos()</script>',
      '<script type="module">tres()</script>',
      '<script src="main-ABC.js" type="module"></script>',
      '<script id="ng-state" type="application/json">{"a":1}</script>',
    ].join('');
    expect(inlineScripts(html)).toEqual(['uno()', 'dos()', 'tres()']);
  });

  it('detecta lo que la CSP bloquearía: atributos de evento y enlaces javascript:', () => {
    const html =
      '<p onclick="x()">texto onload="no"</p><a href="javascript:void 0">a</a>' +
      '<script>const s = "<b onmouseover=\'no\'>";</script><img src="a.svg" alt="">';
    expect(inlineHandlers(html)).toEqual(['onclick="x()"', 'href="javascript:']);
    expect(
      inlineHandlers('<link rel="stylesheet" media="print" data-beasties-media="all">'),
    ).toEqual([]);
  });

  it('escribe los hashes una vez, sin repetir y ordenados', () => {
    const csp = `script-src 'self' ${PLACEHOLDER}; worker-src 'self'`;
    expect(applyScriptHashes(csp, ["'sha256-b'", "'sha256-a'", "'sha256-b'"])).toBe(
      "script-src 'self' 'sha256-a' 'sha256-b'; worker-src 'self'",
    );
    expect(applyScriptHashes(csp, [])).toBe("script-src 'self'; worker-src 'self'");
    expect(() => applyScriptHashes('nada', [])).toThrow(/una vez/);
    expect(() => applyScriptHashes(`${PLACEHOLDER} ${PLACEHOLDER}`, [])).toThrow(/lleva 2/);
  });

  it('avisa si el _headers pasa de los límites de Pages', () => {
    const line = `  X-Larga: ${'a'.repeat(HEADERS_LIMITS.lineLength)}`;
    expect(headersLimitProblems(`/*\n${line}\n`)).toEqual([
      `_headers, línea 2: ${line.length} caracteres (Pages admite ${HEADERS_LIMITS.lineLength})`,
    ]);
    const many = Array.from({ length: HEADERS_LIMITS.rules + 1 }, (_, i) => `/r${i}\n  X: y`);
    expect(headersLimitProblems(many.join('\n'))).toEqual([
      `_headers: ${HEADERS_LIMITS.rules + 1} reglas (Pages admite ${HEADERS_LIMITS.rules})`,
    ]);
  });
});

describe('rutas y caché para Pages', () => {
  it('la URL de cada archivo: sin .html ni index.html', () => {
    expect(servedPath('index.html')).toBe('/');
    expect(servedPath('sobre-el-proyecto.html')).toBe('/sobre-el-proyecto');
    expect(servedPath('404.html')).toBe('/404');
    expect(servedPath('guia/index.html')).toBe('/guia/');
    expect(servedPath('audio/processor.JUKLXABX.js')).toBe('/audio/processor.JUKLXABX.js');
  });

  it('el archivo de cada ruta prerenderizada', () => {
    expect(routeFile('/')).toBe('index.html');
    expect(routeFile('/sobre-el-proyecto')).toBe('sobre-el-proyecto.html');
    expect(routeFile('/404')).toBe('404.html');
    expect(routeFile('/guia/paso')).toBe('guia/paso.html');
  });

  it('qué lleva hash: el JS y el CSS de Angular y esbuild, y los recursos de media/', () => {
    for (const file of HASHED) expect(isHashed(file), file).toBe(true);
    // Las imágenes que cite el CSS (o el póster de la fase 7) van a media/ con el mismo hash.
    expect(isHashed('media/poster-ABCD1234.webp')).toBe(true);
    for (const file of [
      'index.html',
      'sobre-el-proyecto.html',
      'favicon.svg',
      'licencias/terceros.txt',
      'licencias/dm-sans-OFL.txt',
      'app.js',
      'ngsw-worker.js',
      'media/logotipo.svg',
    ]) {
      expect(isHashed(file), file).toBe(false);
    }
  });

  it('la caché de cada archivo: lo que no cumple, sale', () => {
    expect(cacheProblem(rules, 'main-XRTRA2B6.js')).toBeNull();
    expect(cacheProblem(rules, 'media/poster-ABCD1234.webp')).toBeNull();
    expect(cacheProblem(rules, 'media/logotipo.svg')).toMatch(/sin hash y con caché inmutable/);
    // Con hash, fuera de una regla inmutable: también sale.
    expect(cacheProblem(rules, 'img/foto-ABCD1234.webp')).toMatch(/sin caché inmutable/);
    expect(cacheProblem(rules, 'app.js')).toMatch(/sin hash/);
    // Un archivo sin hash en una carpeta inmutable (audio/) no puede quedarse en caché un año.
    expect(cacheProblem(rules, 'audio/sin-hash.json')).toMatch(/sin hash y con caché inmutable/);
    const broken = parseHeaders(`/*\n  Cache-Control: ${YEAR}\n`);
    for (const file of ['index.html', 'ngsw.json', 'ngsw-worker.js', 'manifest.webmanifest']) {
      expect(cacheProblem(broken, file), file).toMatch(/no puede quedarse en caché/);
    }
    expect(cacheProblem(broken, 'favicon.svg')).toMatch(/sin hash y con caché inmutable/);
    const none = parseHeaders('/*\n  X-Uno: a\n');
    expect(cacheProblem(none, 'main-XRTRA2B6.js')).toMatch(/sin caché inmutable/);
    const revalidate = parseHeaders('/sobre\n  Cache-Control: no-cache\n');
    expect(cacheProblem(revalidate, 'sobre.html')).toBeNull();
  });
});

describe('el paso tras el build', () => {
  const dirs: string[] = [];
  afterEach(async () => {
    for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
  });

  async function build(files: Record<string, string>): Promise<string> {
    const root = await mkdtemp(path.join(tmpdir(), 'torno-pages-'));
    dirs.push(root);
    for (const [name, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, name)), { recursive: true });
      await writeFile(path.join(root, name), content);
    }
    return root;
  }

  async function list(root: string): Promise<string[]> {
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        path.relative(root, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'),
      )
      .sort();
  }

  /** Un build como el de Angular: rutas en carpetas, la CSR y la plantilla copiada de public/. */
  const ANGULAR = {
    _headers: SOURCE,
    'index.html': '<script>uno()</script><script src="main-ABCDEFGH.js" type="module"></script>',
    'index.csr.html': '<head></head><script>uno()</script><app-root></app-root>',
    'sobre-el-proyecto/index.html': '<script>uno()</script><script>dos()</script>',
    '404/index.html': '<h1>Página no encontrada</h1>',
    'main-ABCDEFGH.js': '',
    'media/og-ABCD1234.jpg': '',
    'favicon.svg': '',
  };

  it('reorganiza las rutas, prepara la página de reserva y escribe los hashes en el _headers', async () => {
    const root = await build(ANGULAR);
    expect(await processBuild({ root, template: SOURCE })).toEqual({
      moved: ['/404', '/sobre-el-proyecto'],
      pages: 4,
      hashes: 2,
      files: 7,
      fontFaces: 0,
    });
    expect(await list(root)).toEqual([
      '404.html',
      '_headers',
      '_redirects',
      'favicon.svg',
      'index.html',
      'main-ABCDEFGH.js',
      'media/og-ABCD1234.jpg',
      OFFLINE_PAGE,
      'sobre-el-proyecto.html',
    ]);
    expect(await readFile(path.join(root, '_redirects'), 'utf8')).toContain(
      '/img/og.jpg /media/og-ABCD1234.jpg 302',
    );
    const written = await readFile(path.join(root, '_headers'), 'utf8');
    expect(written).not.toContain(PLACEHOLDER);
    expect(written).toContain(
      `script-src 'self' ${[scriptHash('dos()'), scriptHash('uno()')].sort().join(' ')};`,
    );
    // Otra vez, con el build ya preparado: lo mismo (lee la plantilla, no el _headers del build).
    expect(await processBuild({ root, template: SOURCE })).toMatchObject({ moved: [], hashes: 2 });
    expect(await readFile(path.join(root, '_headers'), 'utf8')).toBe(written);
  });

  it('falla sin 404, sin la imagen para redes, con un atributo de evento, con un archivo sin hash o con uno oculto', async () => {
    const root = await build({
      ...Object.fromEntries(Object.entries(ANGULAR).filter(([name]) => !/^404|og-/.test(name))),
      'index.html': '<button onclick="x()">x</button>',
      'app.js': '',
      '.htaccess': '',
    });
    await expect(processBuild({ root, template: SOURCE })).rejects.toThrow(
      /Falta 404\.html[\s\S]*onclick="x\(\)"[\s\S]*una imagen para redes[\s\S]*\.htaccess: empieza por punto[\s\S]*app\.js: sin hash/,
    );
    // Si falla, el _headers del build no se completa.
    expect(await readFile(path.join(root, '_headers'), 'utf8')).toBe(SOURCE);
  });

  it('no pisa una página que ya existe con el mismo nombre', async () => {
    const root = await build({ ...ANGULAR, 'sobre-el-proyecto.html': 'otra' });
    await expect(processBuild({ root, template: SOURCE })).rejects.toThrow(
      /Ya existe sobre-el-proyecto\.html/,
    );
  });

  it('las @font-face de las reservas (solo local()), en el <head> de cada página y una vez', async () => {
    const css =
      '@font-face{font-family:A;src:url("./media/a.woff2") format("woff2")}' +
      '@font-face{font-family:B;src:local("DejaVu Serif");size-adjust:89%}body{margin:0}';
    expect(fallbackFontFaces(css)).toEqual([
      '@font-face{font-family:B;src:local("DejaVu Serif");size-adjust:89%}',
    ]);
    const root = await build({
      ...ANGULAR,
      'index.html': '<head><title>T</title><style>body{margin:0}</style></head>',
      'styles-ABCDEFGH.css': css,
    });
    expect(await processBuild({ root, template: SOURCE })).toMatchObject({ fontFaces: 1 });
    const html = await readFile(path.join(root, 'index.html'), 'utf8');
    expect(html).toBe(
      '<head><title>T</title><style data-fuentes>@font-face{font-family:B;src:local("DejaVu Serif");size-adjust:89%}</style><style>body{margin:0}</style></head>',
    );
    // Otra vez, sin repetirlas.
    await processBuild({ root, template: SOURCE });
    expect(await readFile(path.join(root, 'index.html'), 'utf8')).toBe(html);
    expect(addFontFaces('<head></head>', [])).toBe('<head></head>');
  });

  it('precarga el póster del <picture> con fetchpriority="high", cada imagen con su media', () => {
    const page =
      '<head><link rel="icon" href="favicon.svg"></head><body><picture><source media="(max-width: 47.99rem)" srcset="/img/movil.webp" width="800"><img fetchpriority="high" src="/img/escenario.webp"></picture></body>';
    const html = addPosterPreload(page);
    expect(html).toContain(
      '<link rel="preload" as="image" href="/img/movil.webp" media="(max-width: 47.99rem)" fetchpriority="high"><link rel="preload" as="image" href="/img/escenario.webp" media="not all and (max-width: 47.99rem)" fetchpriority="high"><link rel="icon"',
    );
    expect(addPosterPreload(html)).toBe(html);
    // Sin un <picture> con prioridad alta, nada.
    const other = '<head></head><picture><img src="/img/a.webp"></picture>';
    expect(addPosterPreload(other)).toBe(other);
  });

  it('la página de reserva: fuera de los buscadores y con sus estilos antes de pintar', () => {
    const style = '<link rel="stylesheet" href="styles-ABCDEFGH.css"';
    const csr =
      `<head>${style} media="print" data-beasties-media="all"><noscript>${style}></noscript></head>` +
      '<body><app-root></app-root></body>';
    expect(offlinePage(csr)).toBe(
      `<head>${style}><meta name="robots" content="noindex"></head><body><app-root></app-root></body>`,
    );
    // Si Angular cambiara cómo la carga, el build falla: se vería un instante sin estilos.
    expect(() =>
      offlinePage(csr.replace('media="print" ', '').replace('<noscript>', '<noscript >')),
    ).toThrow(/no está como se esperaba/);
  });

  it('falla si no hay build', async () => {
    await expect(processBuild({ root: await build({}), template: SOURCE })).rejects.toThrow(
      /No hay build/,
    );
  });
});
