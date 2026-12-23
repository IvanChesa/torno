// Lo que se guarda para tocar sin conexión (fase 13.c): la lista que lee el service worker de Angular.
// Que con ella se toca sin red, y que una versión nueva llega a quien tenía la anterior, lo prueba
// e2e/offline.spec.ts en un navegador.
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildServiceWorker, offlineFiles, versionFiles } from './service-worker.mjs';

/** Un build ya preparado para Pages, con un archivo de cada clase. */
const BUILD = {
  'index.html':
    '<link rel="stylesheet" href="styles-ABCDEFGH.css"><script src="main-ABCDEFGH.js" type="module"></script>',
  'sobre-el-proyecto.html': 'sobre',
  '404.html': 'no encontrada',
  'sin-conexion.html': 'reserva',
  'main-ABCDEFGH.js': 'main',
  'chunk-DJVAsKa_.js': 'chunk',
  'worker-YAR6FGUI.js': 'worker',
  'styles-ABCDEFGH.css': 'css',
  'audio/processor.JUKLXABX.js': 'worklet',
  'media/dm-sans-latin-wght-normal-2NUMMRN6.woff2': 'fuente',
  'media/escenario-56FKGA76.webp': 'imagen',
  'media/og-XCN435NQ.jpg': 'compartir',
  'favicon.svg': 'icono',
  'iconos/torno-192.png': 'icono',
  'licencias/terceros.txt': 'licencias',
  'manifest.webmanifest': '{}',
  _headers: '/*',
};
/** Lo que se guarda, con la URL en la que lo sirve Pages. */
const SAVED = [
  '/audio/processor.JUKLXABX.js',
  '/chunk-DJVAsKa_.js',
  '/main-ABCDEFGH.js',
  '/media/dm-sans-latin-wght-normal-2NUMMRN6.woff2',
  '/media/escenario-56FKGA76.webp',
  '/sin-conexion',
  '/styles-ABCDEFGH.css',
  '/worker-YAR6FGUI.js',
];

interface List {
  timestamp: number;
  index: string;
  navigationRequestStrategy: string;
  appData: { files: string[] };
  assetGroups: { installMode: string; updateMode: string; urls: string[]; patterns: string[] }[];
  dataGroups: unknown[];
  hashTable: Record<string, string>;
}

describe('la lista del service worker', () => {
  const dirs: string[] = [];
  afterEach(async () => {
    for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
  });

  /** Escribe un build, le pasa el script y devuelve la lista, tal cual y leída. */
  async function build(files: Record<string, string>) {
    const root = await mkdtemp(path.join(tmpdir(), 'torno-sw-'));
    dirs.push(root);
    for (const [name, content] of Object.entries(files)) {
      await mkdir(path.dirname(path.join(root, name)), { recursive: true });
      await writeFile(path.join(root, name), content);
    }
    const summary = await buildServiceWorker({ root });
    const text = await readFile(path.join(root, 'ngsw.json'), 'utf8');
    return { root, summary, text, list: JSON.parse(text) as List };
  }

  it('guarda lo que lleva hash y la página de reserva, y nada más', async () => {
    const { list, summary } = await build(BUILD);
    expect(Object.keys(list.hashTable)).toEqual(SAVED);
    expect(list.assetGroups).toHaveLength(1);
    // Entero y de una vez, también al renovarse: sin red no puede faltar un trozo.
    expect(list.assetGroups[0]).toMatchObject({
      installMode: 'prefetch',
      updateMode: 'prefetch',
      urls: SAVED,
      patterns: [],
    });
    expect(list.dataGroups).toEqual([]);
    expect(summary).toEqual({ files: SAVED.length, bytes: 44 });
  });

  it('el HTML sale siempre de la red: las páginas no están y la de reserva es solo para sin red', async () => {
    const { list } = await build(BUILD);
    expect(list.navigationRequestStrategy).toBe('freshness');
    expect(list.index).toBe('/sin-conexion');
    for (const url of ['/', '/index.html', '/sobre-el-proyecto', '/404']) {
      expect(list.hashTable[url], url).toBeUndefined();
    }
  });

  it('cada archivo, con el SHA-1 de su contenido', async () => {
    const { list } = await build(BUILD);
    const sha1 = (content: string) => createHash('sha1').update(content).digest('hex');
    expect(list.hashTable['/main-ABCDEFGH.js']).toBe(sha1('main'));
    expect(list.hashTable['/sin-conexion']).toBe(sha1('reserva'));
  });

  it('lleva los archivos principales de la portada, para saber de qué versión es una página', async () => {
    const { list } = await build(BUILD);
    expect(list.appData).toEqual({ files: ['main-ABCDEFGH.js', 'styles-ABCDEFGH.css'] });
    expect(() => versionFiles('<script src="otro.js"></script>')).toThrow(/La portada no carga/);
  });

  it('el mismo build da la misma lista; con un archivo distinto, otra', async () => {
    const { text } = await build(BUILD);
    expect((await build(BUILD)).text).toBe(text);
    expect((await build({ ...BUILD, 'chunk-DJVAsKa_.js': 'otro' })).text).not.toBe(text);
    // Lo que no se guarda no cuenta como versión nueva.
    expect((await build({ ...BUILD, 'favicon.svg': 'otro' })).text).toBe(text);
  });

  it('el código del service worker es el de Angular, tal cual', async () => {
    const { root } = await build(BUILD);
    const source = new URL(
      '../node_modules/@angular/service-worker/ngsw-worker.js',
      import.meta.url,
    );
    expect(await readFile(path.join(root, 'ngsw-worker.js'))).toEqual(await readFile(source));
    // Y no se guarda a sí mismo ni a su lista: se piden siempre a la red.
    expect(offlineFiles(['ngsw-worker.js', 'ngsw.json'])).toEqual([]);
  });

  it('sin la página de reserva, el build falla', async () => {
    const rest = Object.entries(BUILD).filter(([file]) => file !== 'sin-conexion.html');
    await expect(build(Object.fromEntries(rest))).rejects.toThrow(/Falta sin-conexion\.html/);
  });
});
