import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { filesIn, isHashed, PAGES_CONFIG, servedPath } from '../../scripts/pages-files.mjs';
import { headersFor, parseHeaders } from '../../scripts/pages-headers.mjs';

/** El build de verdad, el que prueban los demás e2e del proyecto `estatico`. */
export const BUILD = path.resolve('dist/torno/browser');

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Un sitio que se puede publicar otra vez y desconectar (PLAN fase 13.c), en su propio puerto y con
 * las reglas de Cloudflare Pages que cuentan aquí: las URLs sin `.html`, el `_headers` del build y un
 * 404 de verdad para lo que ya no está. `wrangler pages dev` no vale: no deja cambiar de build ni
 * quedarse sin red a mitad de una prueba.
 */
export class Site {
  #server: Server | null = null;
  #port = 0;
  #files = new Map<string, { body: Buffer; headers: Record<string, string> }>();
  /** Las rutas pedidas desde la última vez que se vació. */
  readonly requests: string[] = [];

  /**
   * En `torno.localhost` y no en `localhost`, que el service worker de Angular reconoce: ahí baja la
   * web al momento, y en producción, cuando lleva 5 s sin peticiones (revisión de la fase 13, #2).
   */
  get url(): string {
    return `http://torno.localhost:${this.#port}`;
  }

  /** Publica un build: de golpe y entero, como Pages. Lo del anterior deja de estar. */
  async publish(root: string): Promise<void> {
    const rules = parseHeaders(await readFile(path.join(root, '_headers'), 'utf8'));
    const files = new Map<string, { body: Buffer; headers: Record<string, string> }>();
    for (const file of await filesIn(root)) {
      if (PAGES_CONFIG.has(file)) continue;
      const url = servedPath(file);
      files.set(url, {
        body: await readFile(path.join(root, file)),
        headers: {
          'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
          'cache-control': 'public, max-age=0, must-revalidate',
          ...Object.fromEntries(headersFor(rules, url)),
        },
      });
    }
    this.#files = files;
  }

  /** Con red (en el mismo puerto de siempre: es el mismo sitio para el navegador). */
  async connect(): Promise<void> {
    if (this.#server) return;
    const server = createServer((request, response) => {
      const { pathname } = new URL(request.url ?? '/', this.url);
      this.requests.push(pathname);
      const file = this.#files.get(pathname);
      const missing = this.#files.get('/404');
      if (file) response.writeHead(200, file.headers).end(file.body);
      else response.writeHead(404, missing?.headers).end(missing?.body);
    });
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.#port, 'localhost', resolve);
    });
    this.#port = (server.address() as AddressInfo).port;
    this.#server = server;
  }

  /** Sin red: el servidor se apaga y se cortan las conexiones abiertas. */
  async disconnect(): Promise<void> {
    const server = this.#server;
    this.#server = null;
    if (!server) return;
    const closed = new Promise((resolve) => server.close(resolve));
    server.closeAllConnections();
    await closed;
  }
}

/** Lo que cambia a la vista en la versión siguiente: el principio de la entradilla de la portada. */
const LEAD = 'Un instrumento de bucles de cuatro capas.';
export const NEXT_LEAD = 'Una versión nueva de cuatro capas.';

/** Una copia de un build en una carpeta temporal. */
async function copyBuild(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'torno-e2e-'));
  await cp(BUILD, root, { recursive: true });
  return root;
}

/**
 * La versión siguiente del build: otro texto en la portada y, como en un build de verdad en el que
 * todo ha cambiado, otro hash en el nombre de cada archivo que lo lleva. Los de antes ya no están.
 */
export async function nextBuild(): Promise<string> {
  const root = await copyBuild();
  const files = await filesIn(root);
  // El hash, al revés: otro nombre igual de único y con la misma forma.
  const renamed = new Map(
    files.filter(isHashed).map((file) => {
      const name = path.posix.basename(file);
      const [hash = ''] = /[A-Za-z0-9_-]{8}(?=\.\w+$)/.exec(name) ?? [];
      return [name, name.replace(hash, [...hash].reverse().join(''))];
    }),
  );
  const names = new RegExp([...renamed.keys()].join('|').replaceAll('.', '\\.'), 'g');
  for (const file of files) {
    const target = path.join(root, file);
    if (/\.(html|js|css)$/.test(file)) {
      const text = await readFile(target, 'utf8');
      await writeFile(
        target,
        text.replaceAll(LEAD, NEXT_LEAD).replace(names, (name) => renamed.get(name) ?? name),
      );
    }
    const next = renamed.get(path.posix.basename(file));
    if (next) await rename(target, path.join(path.dirname(target), next));
  }
  await promisify(execFile)(process.execPath, ['scripts/service-worker.mjs', root]);
  return root;
}

/** Un build como los de antes de la 1.3: sin service worker. */
export async function buildWithoutServiceWorker(): Promise<string> {
  const root = await copyBuild();
  for (const file of ['ngsw.json', 'ngsw-worker.js']) await rm(path.join(root, file));
  return root;
}
