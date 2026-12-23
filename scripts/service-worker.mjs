// Torno sin conexión (fase 13.c). Tras el build, y después de scripts/pages.mjs, escribe lo que
// necesita el service worker de Angular: la lista de lo que guarda (`ngsw.json`) y su código
// (`ngsw-worker.js`, tal como viene en `@angular/service-worker`). Lo registra la web cuando alguien
// toca (src/app/core/offline-app.ts): quien solo la mira no se descarga nada de más.
//
// Que una publicación llegue siempre a quien ya lo tenía instalado no depende de que el service
// worker se renueve a tiempo. Lo da cómo está montado:
// - El HTML sale siempre de la red (`freshness`), y las páginas no están en la lista. La copia solo
//   se abre sin red: es la página de reserva (`sin-conexion.html`), que pinta cualquier ruta con los
//   archivos de su misma versión.
// - Lo demás de la lista lleva en el nombre el hash de su contenido: una URL nunca cambia de
//   contenido, y una versión nueva pide URLs nuevas.
// - La lista y el código se revalidan siempre (scripts/pages.mjs comprueba que no tienen caché).
// - Para retirarlo basta con publicar sin `ngsw.json`: con un 404, el service worker borra lo que
//   guardaba y se da de baja solo. Lo mismo si se vuelve a una versión anterior a la 1.3.
//
// Con red, siempre la publicada. Sin ella, dos casos raros (revisión de la fase 13, #5):
// - Si la descarga de una versión nueva se corta porque se va la red, la web no abre (504) hasta que
//   el navegador para el service worker (Chrome, a los 30 s sin usarlo). Después, la anterior, entera.
// - Si se vuelve a una versión que el navegador aún guarda, sin red se abre la retirada durante un par
//   de visitas más. En una, el service worker borra lo que ya no usa: solo lo hace al arrancar, con 5 s
//   sin peticiones. En la siguiente, la publicada es nueva para él y se la baja.
//
// La lista lleva las URLs como las sirve Pages (`/sin-conexion`: `/sin-conexion.html` redirige) y el
// SHA-1 de cada archivo, con el que el service worker comprueba lo que descarga. En `appData.files`
// van los archivos principales de la portada: la página los compara con los suyos y así sabe si lo
// publicado ya es otra versión.
//
// Uso: node scripts/service-worker.mjs [carpeta]   (lo lanza `npm run build`; sin carpeta, su build)
import { createHash } from 'node:crypto';
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Generator } from '@angular/service-worker/config';
import { filesIn, isHashed, servedPath } from './pages-files.mjs';
import { OFFLINE_PAGE, SERVICE_WORKER, SERVICE_WORKER_LIST } from './pages.mjs';

const ROOT = fileURLToPath(new URL('../dist/torno/browser/', import.meta.url));
const require = createRequire(import.meta.url);

/**
 * Lo que se guarda para tocar sin red: la página de reserva y todo lo que lleva hash (el JS, el CSS,
 * los workers, el worklet, las fuentes y las imágenes), menos la imagen para compartir, que la web
 * no enseña. Fuera lo que no lleva hash (el favicon, los iconos y las licencias): si una publicación
 * cambiara uno, su copia ya no casaría con la lista.
 * @param {string[]} files rutas relativas al build, con `/`
 */
export function offlineFiles(files) {
  return files
    .filter((file) => file === OFFLINE_PAGE || (isHashed(file) && !file.startsWith('media/og-')))
    .sort();
}

/**
 * Los archivos que dicen de qué versión es una página: su JS y su CSS principales. El nombre del JS
 * cambia con cualquier cosa que cargue (los trozos, los workers, las imágenes); el CSS va aparte.
 * @param {string} html el de la portada
 */
export function versionFiles(html) {
  const script = /<script\b[^>]*\bsrc="(main-[\w-]+\.js)"/.exec(html)?.[1];
  const styles = /<link\b[^>]*\bhref="(styles-[\w-]+\.css)"/.exec(html)?.[1];
  if (!script || !styles) throw new Error('La portada no carga main-….js y styles-….css');
  return [script, styles];
}

/**
 * Escribe la lista y el código del service worker en un build ya preparado para Pages.
 * @param {{ root?: string }} [options]
 */
export async function buildServiceWorker({ root = ROOT } = {}) {
  const files = offlineFiles(await filesIn(root));
  if (!files.includes(OFFLINE_PAGE)) {
    throw new Error(`Falta ${OFFLINE_PAGE} (scripts/pages.mjs): sin red no habría qué abrir`);
  }
  /** De la URL en la que lo sirve Pages al contenido del archivo. */
  const contents = new Map(
    await Promise.all(
      files.map(async (file) => [servedPath(file), await readFile(path.join(root, file))]),
    ),
  );
  const generator = new Generator(
    {
      list: async () => [...contents.keys()],
      read: async (url) => contents.get(url).toString('utf8'),
      hash: async (url) => createHash('sha1').update(contents.get(url)).digest('hex'),
      write: () => Promise.reject(new Error('La lista la escribe este script')),
    },
    '/',
  );
  const list = await generator.process({
    index: servedPath(OFFLINE_PAGE),
    appData: { files: versionFiles(await readFile(path.join(root, 'index.html'), 'utf8')) },
    navigationRequestStrategy: 'freshness',
    assetGroups: [{ name: 'torno', installMode: 'prefetch', resources: { files: ['/**'] } }],
  });
  // Sin la fecha: publicar otra vez lo mismo no es una versión nueva.
  const undated = { ...list, timestamp: 0 };
  await writeFile(path.join(root, SERVICE_WORKER_LIST), `${JSON.stringify(undated, null, 2)}\n`);
  await copyFile(
    require.resolve(`@angular/service-worker/${SERVICE_WORKER}`),
    path.join(root, SERVICE_WORKER),
  );
  const bytes = [...contents.values()].reduce((total, content) => total + content.length, 0);
  return { files: files.length, bytes };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const { files, bytes } = await buildServiceWorker({ root: process.argv[2] });
    console.log(
      `✔ Sin conexión: ${files} archivos en ${SERVICE_WORKER_LIST} (${(bytes / 1e6).toFixed(2)} MB) y ${SERVICE_WORKER}`,
    );
  } catch (error) {
    console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
