// Capturas deterministas (`?captura=1`) de las páginas para los informes de fase, en escritorio
// y en móvil, del build estático servido como en Cloudflare Pages (CLAUDE.md, «Capturas»).
//
// Uso: npm run capturas -- --fase=2   (después de `npm run build`)
//      → docs/informes/img/fase-2/<página>-<escritorio|movil>.png
//        y, desde la fase 2, el instrumento HTML de cerca (con `?sin3d=1`), con sus avisos: en
//        reposo, con el menú abierto, con la chuleta de atajos, cargando el audio, con el error de
//        «Reintentar» y ofreciendo recuperar la sesión anterior; desde la fase 3, el menú SONIDO con
//        la colección, MARCAR TEMPO, un cambio EN COLA y el panel de recuperar con los dos huecos y
//        su confirmación; desde la fase 4, el panel de diagnóstico (`?diagnostico=1`).
//
//      npm run capturas -- --fase=5 --solo=escenario
//      → solo el escenario 3D (fase 5.b): el aparato desde 4 ángulos, en JPEG, con una hoja de
//        contactos. Escribe en la consola lo que cuesta pintarlo, por nivel de calidad. Desde la
//        fase 6, también el instrumento 3D entero en cada encuadre de «Tocar» (completo, capas y
//        controles) y en «Inspeccionar», con su hoja de contactos.
//
//      npm run capturas -- --fase=12 --solo=canciones
//      → las canciones (fase 12), en JPEG y con su hoja de contactos: la lista abierta, una puesta
//        en el 3D y en el plato HTML, la sesión a la que le falta su archivo y la guía. Paradas al
//        principio, para que salgan siempre iguales.
//
//      npm run capturas -- --medir
//      → las cifras de PLAN §5 del escenario 3D con la GPU de verdad (Chromium, modo nuevo sin
//        interfaz): tres primeras visitas en frío (un navegador nuevo cada vez, sin caché de
//        shaders) con el primer fotograma, la tarea más larga, la generación del modelo y la VRAM;
//        el peso de la primera visita con el 3D y sin él (?sin3d=1); y los FPS pintando seguido, con
//        el panel de la escena (?diagnostico=1). Las de la fase 5 son de un PC con una RTX 3060.
/* global document, AudioWorklet, PerformanceObserver, window, innerWidth, scrollX, scrollY -- se usan dentro de page.evaluate() y addInitScript(), en la página */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';
import { choose, closeMenu, goTo, LOOP, MENU, SESSION, SOUND } from './instrument-menu.mjs';
import { startPagesServer } from './serve-pages.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PAGES = [
  { name: 'inicio', path: '/' },
  { name: 'sobre-el-proyecto', path: '/sobre-el-proyecto' },
  { name: '404', path: '/404' },
];
const VIEWPORTS = [
  { name: 'escritorio', options: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  { name: 'movil', options: { ...devices['Pixel 7'], deviceScaleFactor: 2 } },
];

/** Las vistas del escenario 3D (fase 5.b), con sus nombres para la hoja de contactos. */
const STAGE_VIEWS = [
  ['frente', 'Frente'],
  ['tres-cuartos', 'Tres cuartos'],
  ['cenital', 'Cenital'],
  ['perfil', 'Perfil'],
];
/** Los encuadres del instrumento 3D (fase 6), con sus nombres para la hoja de contactos. */
const STAGE_SHOTS = [
  ['completo', 'Completo'],
  ['capas', 'Capas'],
  ['controles', 'Controles'],
  ['inspeccionar', 'Inspeccionar'],
];

const onlyArg = process.argv.find((arg) => arg.startsWith('--solo='))?.slice('--solo='.length);
const measureArg = process.argv.includes('--medir');
const phaseArg = process.argv.find((arg) => arg.startsWith('--fase='));
if (!phaseArg && !measureArg) {
  console.error('Indica la fase: npm run capturas -- --fase=N (o --medir)');
  process.exit(1);
}
const outDir = path.join(ROOT, 'docs/informes/img', `fase-${phaseArg?.slice('--fase='.length)}`);
if (phaseArg) await mkdir(outDir, { recursive: true });

/**
 * Espera a que la página esté quieta: fuentes cargadas y, en la portada, el instrumento y (sin
 * `?sin3d=1`) el primer fotograma del escenario 3D. Antes la recorre entera: desde la fase 7, lo de
 * abajo (secciones, imágenes) llega al acercarse.
 */
async function settle(page, url) {
  await page.waitForLoadState('networkidle');
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 600) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(40);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForLoadState('networkidle');
  const { pathname, searchParams } = new URL(url);
  if (pathname === '/') {
    await page.locator('[data-control="main"]').waitFor();
    if (searchParams.get('sin3d') !== '1') {
      await page.locator('.stage3d[data-listo]').waitFor({ timeout: 60_000 });
    }
  }
  await page.evaluate(() => document.fonts.ready);
}

/** El instrumento de cerca (la sección, con sus avisos), sin el anillo de foco. */
async function shootInstrument(page, state, viewport) {
  await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.blur());
  const file = path.join(outDir, `instrumento-${state}-${viewport}.png`);
  await page
    .locator('#instrumento')
    .screenshot({ path: file, animations: 'disabled', caret: 'hide' });
  console.log(`✔ ${path.relative(ROOT, file)}`);
}

/** Abre la portada y espera al instrumento. */
async function openHome(page, url) {
  await page.goto(url);
  await settle(page, url);
  return page.locator('[data-control="main"]');
}

/**
 * El escenario 3D con `?captura=1` y lo elegido en la URL (vista y calidad): se espera a su primer
 * fotograma (`data-listo`). Devuelve el escenario y lo que costó pintarlo (`data-estadisticas`).
 */
async function openStage(page, base, params) {
  await page.goto(`${base}/?${new URLSearchParams({ captura: '1', ...params })}`);
  await page.evaluate(() => document.fonts.ready);
  const stage = page.locator('.stage3d[data-listo]');
  await stage.waitFor({ timeout: 60_000 });
  await stage.scrollIntoViewIfNeeded();
  return { stage, stats: await stage.getAttribute('data-estadisticas') };
}

/**
 * Hoja de contactos: las imágenes en una rejilla, con su nombre encima, pintada por el propio
 * navegador (sin dependencias para componer imágenes).
 */
/** El valor de un color de tokens.css (`#rrggbb`), como en render-poster.mjs. */
async function token(name) {
  const tokens = await readFile(path.join(ROOT, 'src/styles/tokens.css'), 'utf8');
  const match = new RegExp(`${name}: *(#[0-9a-f]{6});`, 'i').exec(tokens);
  if (!match) throw new Error(`No está ${name} en tokens.css`);
  return match[1];
}

async function contactSheet(browser, cells, columns, file) {
  const [ground, ink] = await Promise.all([token('--color-bg'), token('--color-ink')]);
  const images = await Promise.all(
    cells.map(async ({ file: image, label }) => ({
      label,
      src: `data:image/jpeg;base64,${(await readFile(image)).toString('base64')}`,
    })),
  );
  const page = await browser.newPage({
    viewport: { width: 1800, height: 600 },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<!doctype html>
    <style>
      /* El fondo y la tinta de la web (--color-bg y --color-ink de tokens.css). */
      body { margin: 0; padding: 24px; background: ${ground}; color: ${ink};
        font: 500 20px ui-monospace, Consolas, monospace; }
      main { display: grid; grid-template-columns: repeat(${columns}, 1fr); gap: 24px 16px; }
      figure { margin: 0; display: grid; gap: 8px; }
      img { inline-size: 100%; display: block; }
    </style>
    <main>${images.map(({ label, src }) => `<figure><figcaption>${label}</figcaption><img src="${src}"></figure>`).join('')}</main>`);
  await page.locator('main').screenshot({ path: file, type: 'jpeg', quality: 86 });
  await page.close();
  console.log(`✔ ${path.relative(ROOT, file)}`);
}

/**
 * El instrumento 3D entero: la caja (en el móvil, más ancha que él: de borde a borde), la lectura y
 * la barra. Con la página ya quieta.
 */
async function shootStage(page, file) {
  await page.locator('trn-instrument-stage').scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => {
    const boxes = ['trn-instrument-stage', '.stage3d'].map((selector) =>
      document.querySelector(selector).getBoundingClientRect(),
    );
    // En coordenadas de la página (la captura es de la página entera): arriba, sin limitar a la
    // ventana, para no cortar nada; a lo ancho, la caja del móvil llega al borde.
    const left = Math.max(0, Math.min(...boxes.map((box) => box.left)));
    const top = Math.min(...boxes.map((box) => box.top));
    const right = Math.min(innerWidth, Math.max(...boxes.map((box) => box.right)));
    const bottom = Math.max(...boxes.map((box) => box.bottom));
    return { x: left + scrollX, y: top + scrollY, width: right - left, height: bottom - top };
  });
  await page.screenshot({
    path: file,
    type: 'jpeg',
    quality: 88,
    animations: 'disabled',
    fullPage: true,
    clip,
  });
  console.log(`✔ ${path.relative(ROOT, file)}`);
}

/** El escenario 3D en un tamaño de pantalla: el aparato desde 4 ángulos y su hoja de contactos. */
async function captureStage(browser, context, base, viewport) {
  const page = await context.newPage();
  const cells = [];
  for (const [view, viewName] of STAGE_VIEWS) {
    const { stage, stats } = await openStage(page, base, { vista: view });
    const file = path.join(outDir, `escenario-${view}-${viewport}.jpg`);
    await stage.screenshot({ path: file, type: 'jpeg', quality: 88, animations: 'disabled' });
    console.log(`✔ ${path.relative(ROOT, file)}`);
    if (view === 'frente') console.log(`  Coste de pintarlo (${viewport}, alta): ${stats}`);
    cells.push({ file, label: viewName });
  }
  await contactSheet(browser, cells, 2, path.join(outDir, `escenario-vistas-${viewport}.jpg`));
  const shots = [];
  for (const [shot, shotName] of STAGE_SHOTS) {
    const { stats } = await openStage(page, base, { encuadre: shot });
    const file = path.join(outDir, `instrumento3d-${shot}-${viewport}.jpg`);
    await shootStage(page, file);
    const { screenFontPx } = JSON.parse(stats ?? '{}');
    console.log(`  La pantalla del 3D (${viewport}, ${shot}): ${screenFontPx} px de cuerpo`);
    shots.push({ file, label: shotName });
  }
  await contactSheet(
    browser,
    shots,
    2,
    path.join(outDir, `instrumento3d-encuadres-${viewport}.jpg`),
  );
  for (const quality of ['medium', 'low']) {
    const { stats } = await openStage(page, base, { calidad: quality });
    console.log(`  Coste de pintarlo (${viewport}, ${quality}): ${stats}`);
  }
  await captureStagePose(page, base, viewport);
  await page.close();
}

/**
 * El aparato con pose (revisión de la fase 5, #9), tocado con el plato de debajo: a 40 BPM (un
 * compás de 6 s, para que la cola se vea), ALFAR suena en la capa 1 (piloto encendido y la tecla de
 * reproducir hundida) y un bajo espera EN COLA en la capa 2 (su piloto en aviso y su anillo).
 */
async function captureStagePose(page, base, viewport) {
  const { stage } = await openStage(page, base, {});
  const main = page.locator('[data-control="main"]');
  const says = (text) => page.locator('trn-instrument-screen').getByText(text).waitFor();
  await main.focus();
  await main.press('Home');
  await says('40 BPM');
  // SONIDO → BATERÍA → ALFAR, y fuera del menú.
  await choose(main, MENU.sound, SOUND.drums, 0);
  await closeMenu(main);
  await says('BATERÍA · ALFAR');
  await page.locator('[data-control="play"]').click();
  await says('EN MARCHA');
  // La capa 2 y su bajo: espera al compás siguiente.
  await main.focus();
  await main.press('2');
  await choose(main, MENU.sound, SOUND.bass, 0);
  await closeMenu(main);
  await says('EN COLA');
  await page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.blur());
  // El 3D se repinta con la pose nueva en el fotograma siguiente.
  await page.waitForTimeout(400);
  await stage.scrollIntoViewIfNeeded();
  const file = path.join(outDir, `escenario-sonando-${viewport}.jpg`);
  await stage.screenshot({ path: file, type: 'jpeg', quality: 88, animations: 'disabled' });
  console.log(`✔ ${path.relative(ROOT, file)}`);
}

/** Un WAV de 20 s (un tono), para la canción propia de las capturas. */
function toneWav() {
  const rate = 44_100;
  const frames = 20 * rate;
  const wav = Buffer.alloc(44 + frames * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + frames * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    wav.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / rate)), 44 + i * 2);
  }
  return wav;
}

/**
 * Las canciones (fase 12): la lista, una puesta, la sesión sin su archivo y la guía. Cada parte, en un
 * navegador sin nada guardado: si no, la siguiente ofrecería recuperar la sesión de la anterior.
 */
async function captureSongs(browser, _context, base, viewport, options) {
  let page = await browser.newPage(options);
  const cells = [];
  const fileFor = (name, label) => {
    const file = path.join(outDir, `canciones-${name}-${viewport}.jpg`);
    cells.push({ file, label });
    return file;
  };
  const shoot = async (target, name, label, style = '') => {
    const file = fileFor(name, label);
    const image = { type: 'jpeg', quality: 88, animations: 'disabled', style };
    await target.screenshot({ path: file, ...image });
    console.log(`✔ ${path.relative(ROOT, file)}`);
  };
  const screen = () => page.locator('trn-instrument-screen');
  const button = () => page.getByRole('button', { name: 'Poner una canción' });
  const list = () => page.getByRole('group', { name: 'Canciones' });
  const row = async (name) => {
    await button().click();
    await list().getByRole('button', { name }).click();
  };
  const fresh = async () => {
    await page.close();
    page = await browser.newPage(options);
  };
  /** El aparato parado, y pintado así (su estado llega hasta 10 veces por segundo). */
  const stopped = async () => {
    await screen().getByText('PAUSA').first().waitFor();
    await page.waitForTimeout(200);
  };
  /** La pone, espera a tenerla entera y la para al principio (mantener «Reproducir»). */
  const putStopped = async (name, time) => {
    await row(name);
    await screen().getByText(`/ ${time}`).first().waitFor({ timeout: 30_000 });
    await screen().getByText('PREPARANDO').waitFor({ state: 'hidden', timeout: 60_000 });
    await page.locator('[data-control="play"]').press('Shift+Enter');
    await stopped();
    await screen().getByText(`0:00 / ${time}`).first().waitFor();
  };
  const blur = () =>
    page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.blur());

  // Con el 3D: la lista abierta, tal como se ve en la pantalla, y Candil puesta.
  await openStage(page, base, {});
  await page.locator('trn-instrument-stage').scrollIntoViewIfNeeded();
  await button().click();
  await list().waitFor();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await shoot(page, 'lista', 'La lista');
  await page.keyboard.press('Escape');
  await putStopped('Candil', '1:54');
  await blur();
  await page.waitForTimeout(400);
  await shootStage(page, fileFor('puesta', 'Una canción puesta'));

  // El plato HTML, con otra.
  await fresh();
  await openHome(page, `${base}/?captura=1&sin3d=1`);
  await putStopped('Ribera', '1:52');
  await blur();
  await shoot(page.locator('#instrumento'), 'plato', 'Sin WebGL');

  // Un archivo propio guardado en un .torno y vuelto a abrir: la sesión lo pide.
  const chooseFile = async (open, file) => {
    const chooser = page.waitForEvent('filechooser');
    await open();
    await (await chooser).setFiles(file);
  };
  await fresh();
  const main = await openHome(page, `${base}/?captura=1&sin3d=1`);
  await chooseFile(() => row('Tu archivo'), {
    name: 'Mi maqueta.wav',
    mimeType: 'audio/wav',
    buffer: toneWav(),
  });
  await screen().getByText('/ 0:20').first().waitFor({ timeout: 30_000 });
  const saved = page.waitForEvent('download');
  await choose(main, MENU.session, SESSION.save);
  const session = await readFile(await (await saved).path());
  await chooseFile(() => choose(main, MENU.session, SESSION.open), {
    name: 'sesion.torno',
    mimeType: 'application/octet-stream',
    buffer: session,
  });
  await closeMenu(main);
  await page.getByRole('button', { name: 'Elegir el archivo' }).waitFor();
  await stopped();
  await blur();
  await shoot(page.locator('#instrumento'), 'falta', 'Falta su archivo');

  // La guía, con su entrada.
  await page.getByRole('radio', { name: 'Canciones' }).check();
  await page.locator('#guia figure img').waitFor();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  // Es más alta que la ventana: la cabecera, que va fija, la taparía.
  await shoot(page.locator('#guia'), 'guia', 'La guía', '.site-header { visibility: hidden; }');

  await contactSheet(browser, cells, 3, path.join(outDir, `canciones-${viewport}.jpg`));
  await page.close();
}

/** Chromium con la GPU de verdad (el de las capturas pinta por software). */
function launchWithGpu() {
  return chromium.launch({
    channel: 'chromium',
    args: [
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
    ],
  });
}

/** El peso de lo descargado (Resource Timing, sin comprimir) y la tarea más larga, en la página. */
async function pageCosts(page) {
  return page.evaluate(() => {
    const entries = [
      ...performance.getEntriesByType('navigation'),
      ...performance.getEntriesByType('resource'),
    ];
    const kB = entries.reduce((sum, entry) => sum + (entry.decodedBodySize || 0), 0) / 1000;
    return { kB: Math.round(kB * 10) / 10, longest: Math.max(0, ...window.__long) };
  });
}

/** Anota las tareas largas desde el principio de la página. */
const LONG_TASKS = () => {
  window.__long = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__long.push(Math.round(entry.duration));
  }).observe({ type: 'longtask', buffered: true });
};

/** Las cifras de PLAN §5 del escenario 3D (`--medir`). */
async function measureStage(base) {
  const viewport = { width: 1440, height: 900 };
  for (let run = 1; run <= 3; run++) {
    const browser = await launchWithGpu();
    const page = await browser.newPage({ viewport });
    await page.addInitScript(LONG_TASKS);
    await page.goto(`${base}/?captura=1`);
    const stage = page.locator('.stage3d[data-listo]');
    await stage.waitFor({ timeout: 60_000 });
    const ready = await page.evaluate(() => Math.round(performance.now()));
    await page.waitForTimeout(1000);
    const stats = JSON.parse((await stage.getAttribute('data-estadisticas')) ?? '{}');
    const { kB, longest } = await pageCosts(page);
    if (run === 1) {
      const gpu = await page.evaluate(() => {
        const gl = document.createElement('canvas').getContext('webgl2');
        const info = gl?.getExtension('WEBGL_debug_renderer_info');
        return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'desconocida';
      });
      console.log(`GPU: ${gpu}`);
    }
    console.log(
      `En frío ${run}: primer fotograma a los ${ready} ms; tarea más larga, ${longest} ms; ` +
        `generación ${stats.buildMs} ms; VRAM ${stats.vramMb} MB; con el 3D, ${kB} kB`,
    );
    await browser.close();
  }
  // Cada nivel de calidad en frío (fase 8, la tabla de §5 por nivel): generación, VRAM y tarea larga.
  for (const level of ['high', 'medium', 'low']) {
    const browser = await launchWithGpu();
    const page = await browser.newPage({ viewport });
    await page.addInitScript(LONG_TASKS);
    await page.goto(`${base}/?captura=1&calidad=${level}`);
    const stage = page.locator('.stage3d[data-listo]');
    await stage.waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1000);
    const stats = JSON.parse((await stage.getAttribute('data-estadisticas')) ?? '{}');
    const { longest } = await pageCosts(page);
    console.log(
      `Nivel ${level}, en frío: generación ${stats.buildMs} ms; VRAM ${stats.vramMb} MB; ` +
        `tarea más larga, ${longest} ms`,
    );
    await browser.close();
  }
  const browser = await launchWithGpu();
  try {
    const page = await browser.newPage({ viewport });
    await page.addInitScript(LONG_TASKS);
    await page.goto(`${base}/?sin3d=1`);
    await page.locator('[data-control="main"]').waitFor();
    await page.waitForLoadState('networkidle');
    console.log(`Sin el 3D (?sin3d=1): ${(await pageCosts(page)).kB} kB`);
    await page.goto(`${base}/?diagnostico=1`);
    await page.locator('#instrumento').scrollIntoViewIfNeeded();
    // Desde la fase 8, el 3D llega con un gesto (o con la página quieta).
    await page.mouse.move(10, 10);
    await page.locator('.stage3d[data-listo]').waitFor({ timeout: 60_000 });
    const panel = page.locator('trn-stage-dev .dev');
    for (const level of ['Alta', 'Media', 'Baja']) {
      await panel
        .getByRole('group', { name: 'Calidad' })
        .getByRole('button', { name: level })
        .click();
      await page.waitForTimeout(2000);
      await panel.getByRole('button', { name: 'Medir 5 s' }).click();
      await page.waitForTimeout(5800);
      const result = (await panel.locator('[data-medida]').textContent())?.trim();
      const canvas = await page
        .locator('.stage3d canvas')
        .evaluate((c) => `${c.width}×${c.height}`);
      console.log(`FPS en ${level.toLowerCase()} (lienzo de ${canvas} px): ${result}`);
    }
  } finally {
    await browser.close();
  }
}

const server = await startPagesServer();
/** @type {import('@playwright/test').Browser | undefined} */
let browser;
try {
  // Dentro del `try`: si el navegador no arranca, el servidor también se cierra.
  browser = await chromium.launch();
  if (measureArg) {
    await measureStage(server.url);
  }
  for (const viewport of phaseArg ? VIEWPORTS : []) {
    const options = {
      ...viewport.options,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
      reducedMotion: 'reduce',
      colorScheme: 'light',
    };
    const context = await browser.newContext(options);
    const only = { escenario: captureStage, canciones: captureSongs }[onlyArg];
    if (only) {
      await only(browser, context, server.url, viewport.name, options);
      await context.close();
      continue;
    }
    const page = await context.newPage();
    for (const target of PAGES) {
      const url = `${server.url}${target.path}?captura=1`;
      await page.goto(url);
      await settle(page, url);
      const file = path.join(outDir, `${target.name}-${viewport.name}.png`);
      await page.screenshot({ path: file, fullPage: true, animations: 'disabled', caret: 'hide' });
      console.log(`✔ ${path.relative(ROOT, file)}`);
    }
    // El instrumento HTML de cerca (sin el 3D): en reposo, con el menú abierto (BUCLE) y con la
    // chuleta de atajos.
    const home = `${server.url}/?captura=1&sin3d=1`;
    let main = await openHome(page, home);
    await shootInstrument(page, 'reposo', viewport.name);
    await choose(main, MENU.loop);
    await page.locator('trn-instrument-screen').getByText('DURACIÓN').waitFor();
    await shootInstrument(page, 'menu', viewport.name);
    main = await openHome(page, home);
    await main.focus();
    await page.keyboard.press('?');
    await page.getByRole('heading', { name: 'Atajos de teclado' }).waitFor();
    await shootInstrument(page, 'atajos', viewport.name);

    // El panel de diagnóstico, antes de tocar (sin cifras que cambien de una vez a otra).
    await openHome(page, `${home}&diagnostico=1`);
    await page.getByRole('region', { name: 'Diagnóstico del audio' }).waitFor();
    await shootInstrument(page, 'diagnostico', viewport.name);

    // SONIDO → BATERÍA: los tres bucles y APAGADO.
    main = await openHome(page, home);
    await choose(main, MENU.sound, SOUND.drums);
    await page.locator('trn-instrument-screen').getByText('HORNO').waitFor();
    await shootInstrument(page, 'sonido', viewport.name);
    // BUCLE → MARCAR TEMPO.
    main = await openHome(page, home);
    await choose(main, MENU.loop);
    await goTo(main, LOOP.tapTempo);
    await page.locator('trn-instrument-screen').getByText('MARCAR TEMPO').waitFor();
    await shootInstrument(page, 'marcar-tempo', viewport.name);

    // El módulo de audio que no llega: «Preparando el audio…» y, a los 5 s, el error.
    const stuck = await context.newPage();
    await stuck.addInitScript(() => {
      AudioWorklet.prototype.addModule = () => new Promise(() => undefined);
    });
    await openHome(stuck, home);
    await stuck.locator('[data-control="play"]').click();
    await stuck.getByText('Preparando el audio…').waitFor();
    await shootInstrument(stuck, 'cargando', viewport.name);
    await stuck.getByText('El audio no ha cargado en 5 segundos.').waitFor({ timeout: 10_000 });
    await shootInstrument(stuck, 'error', viewport.name);
    await stuck.close();

    // Una sesión autoguardada (con la fecha fija) que se ofrece recuperar al volver.
    await page.clock.setFixedTime(new Date('2026-10-24T19:30:00+02:00'));
    main = await openHome(page, home);
    // SONIDO → BATERÍA → ALFAR, y fuera del menú.
    await choose(main, MENU.sound, SOUND.drums, 0);
    await closeMenu(main);
    await page.locator('trn-instrument-screen').getByText('BATERÍA · ALFAR').waitFor();
    // El autoguardado espera 1,5 s tras la última edición.
    await page.waitForTimeout(2500);
    await openHome(page, home);
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).waitFor();
    await shootInstrument(page, 'recuperar', viewport.name);

    // Sin contestar, un cambio en marcha: ALFAR suena y el bajo de la capa 2 espera EN COLA.
    main = page.locator('[data-control="main"]');
    await page.locator('[data-control="play"]').click();
    await page.locator('trn-instrument-screen').getByText('EN MARCHA').waitFor();
    await main.focus();
    await main.press('2');
    await choose(main, MENU.sound, SOUND.bass, 0);
    await closeMenu(main);
    await page.locator('trn-instrument-screen').getByText('EN COLA').waitFor();
    await shootInstrument(page, 'en-cola', viewport.name);
    // Lo tocado va al segundo hueco: al volver, el panel ofrece las dos sesiones.
    await page.locator('[data-control="play"]').click();
    await page.waitForTimeout(4000);
    await openHome(page, home);
    await page.getByRole('button', { name: 'Recuperar lo que tocaste después' }).waitFor();
    await shootInstrument(page, 'recuperar-dos', viewport.name);
    // Con sonido en la sesión actual, «Recuperar» pide confirmación («Cancelar» primero).
    main = page.locator('[data-control="main"]');
    await choose(main, MENU.sound, SOUND.drums, 0);
    await closeMenu(main);
    await page.locator('trn-instrument-screen').getByText('BATERÍA · ALFAR').waitFor();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).click();
    await page.getByRole('button', { name: 'Cancelar' }).waitFor();
    await shootInstrument(page, 'recuperar-confirmar', viewport.name);
    await context.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
