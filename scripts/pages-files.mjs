// Los archivos del build y la URL en la que Cloudflare Pages sirve cada uno (PLAN D19). Lo usan los
// pasos tras el build (scripts/pages.mjs y scripts/service-worker.mjs), la comprobación de un
// despliegue (scripts/verify-pages.mjs) y los e2e sin conexión (e2e/support/site.ts). Aparte, como
// scripts/pages-headers.mjs, y sin `import.meta`: Playwright no lo entiende en lo que importan los e2e.
import { readdir } from 'node:fs/promises';
import path from 'node:path';

/** Los archivos de Pages que no se sirven: los lee al desplegar. */
export const PAGES_CONFIG = new Set(['_headers', '_redirects']);

/**
 * Los archivos de una carpeta, con `/` y ordenados (readdir no da el mismo orden en Linux).
 * @param {string} dir
 * @returns {Promise<string[]>}
 */
export async function filesIn(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(dir, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'),
    )
    .sort();
}

/**
 * Si un archivo del build lleva hash en el nombre. El JS y el CSS, el de Angular (`chunk-DJVAsKa_.js`,
 * con minúsculas y `_`) o el de esbuild (`processor.JUKLXABX.js`, el worklet); lo demás (fuentes e
 * imágenes que cita el CSS, en `media/`), el de Angular para los recursos, en mayúsculas
 * (`…-2NUMMRN6.woff2`): así una página como `sobre-el-proyecto.html` no pasa por tener hash.
 * @param {string} file ruta relativa al build, con `/`
 */
export function isHashed(file) {
  const name = file.split('/').pop() ?? file;
  return /\.(js|css)$/.test(name)
    ? /[.-][A-Za-z0-9_-]{8}\.(js|css)$/.test(name)
    : /[.-][A-Z0-9]{8}\.[a-z0-9]+$/.test(name);
}

/**
 * La URL en la que Pages sirve un archivo del build: sin `.html` y sin `index.html`.
 * @param {string} file ruta relativa al build, con `/`
 */
export function servedPath(file) {
  if (file === 'index.html') return '/';
  if (file.endsWith('/index.html')) return `/${file.slice(0, -'index.html'.length)}`;
  if (file.endsWith('.html')) return `/${file.slice(0, -'.html'.length)}`;
  return `/${file}`;
}
