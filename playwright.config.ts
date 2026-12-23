import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

// e2e contra los dos sitios donde tiene que funcionar el audio (PLAN fases 0 y 2):
// - «dev»: `ng serve` (el worklet y el micrófono sintético los genera `npm run e2e` antes, en pree2e);
// - «estatico»: el build prerenderizado (`npm run build` antes), servido como en Cloudflare Pages
//   con `wrangler pages dev` (scripts/serve-pages.mjs): su _headers (CSP incluida), las URLs sin
//   barra final y la 404 de Pages (fase 4);
// - «webkit»: ese mismo build en WebKit de escritorio (reproducir, pausar y menú);
// - «escena-dev» y «escena-estatico»: el escenario 3D (fases 5.b y 6), en los dos sitios, y en el
//   segundo, también tocar sin conexión (offline.spec.ts, fase 13), que lo necesita; **después**
//   de los demás, uno detrás de otro y cada uno en un solo worker. El WebGL de Chromium sin interfaz
//   es por software y ocupa la máquina: a la vez que los e2e del audio, que miden tiempos, los
//   frenaría (una cola que entraba antes de verse), y dos escenarios a la vez, en el CI, se pasaban
//   de tiempo (cada tecla espera a un fotograma). En el CI, cada escenario va en su propia máquina
//   con --no-deps, a la vez que los demás (ci.yml, revisión del bloque C, #1).
// Chromium sin interfaz va con --mute-audio (lo pone Playwright): el audio se procesa y se mide,
// pero no suena por los altavoces. Su micrófono es un archivo propio (scripts/make-fake-mic.mjs).
// Puertos poco comunes y sin reutilizar un servidor que ya escuche en ellos: en local puede haber
// otro proyecto en el 4200 o el 4300, y un servidor ajeno con «fallback» de SPA responde 200 a todo.
// Con dos copias del repositorio trabajando a la vez (dos worktrees), cada una lleva los suyos (fase
// 13): E2E_DEV_PORT=4417 E2E_STATIC_PORT=4418 npm run e2e.
const DEV_PORT = Number(process.env['E2E_DEV_PORT'] || 4317);
const STATIC_PORT = Number(process.env['E2E_STATIC_PORT'] || 4318);
const CI = !!process.env['CI'];
// La regresión visual (e2e/visual.spec.ts): sus referencias son de Linux y se generan en el CI; en
// local, solo con VISUAL=1 (en Windows, las fuentes se pintan distinto y no casarían).
const VISUAL = CI || !!process.env['VISUAL'];
const FAKE_MIC = path.resolve('e2e/.generated/fake-mic.wav');

/**
 * Quien ya ha visto la guía «Tu primer bucle» (fase 13): en las pruebas de siempre no sale. Las de la
 * primera visita (first-loop.spec.ts y las suyas de stage.spec.ts) piden FIRST_VISIT
 * (support/torno.ts).
 */
const site = (port: number) => {
  const origin = `http://localhost:${port}`;
  const localStorage = [{ name: 'torno.guia', value: 'vista' }];
  return { baseURL: origin, storageState: { cookies: [], origins: [{ origin, localStorage }] } };
};

const chromium = {
  ...devices['Desktop Chrome'],
  permissions: ['microphone'],
  launchOptions: {
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${FAKE_MIC}`,
    ],
  },
};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // En el CI, «github» deja cada fallo como anotación del commit, visible sin abrir el registro, y
  // «blob» guarda el informe de cada grupo (E2E_GRUPO, ci.yml) para unirlos si algo falla.
  reporter: CI
    ? [
        ['list'],
        ['github'],
        ['blob', { fileName: `informe-${process.env['E2E_GRUPO'] ?? 'todo'}.zip` }],
      ]
    : 'list',
  use: {
    locale: 'es-ES',
    trace: 'retain-on-failure',
    // El service worker (fase 13), solo en sus pruebas (offline.spec.ts): en las demás se mide y se
    // toca la web tal como llega de la red, y Playwright no ve lo que él sirve.
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'dev',
      use: { ...chromium, ...site(DEV_PORT) },
      testIgnore: /(static|hydration|webkit|headers|stage|offline|budgets|a11y|visual)\.spec\.ts$/,
    },
    {
      name: 'estatico',
      use: { ...chromium, ...site(STATIC_PORT) },
      testIgnore: /(webkit|stage|offline|visual)\.spec\.ts$/,
    },
    ...(VISUAL
      ? [
          {
            name: 'visual',
            use: { ...chromium, ...site(STATIC_PORT) },
            testMatch: /visual\.spec\.ts$/,
            fullyParallel: false,
          },
        ]
      : []),
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], ...site(STATIC_PORT) },
      testMatch: /webkit\.spec\.ts$/,
    },
    {
      name: 'escena-dev',
      use: { ...chromium, ...site(DEV_PORT) },
      testMatch: /stage\.spec\.ts$/,
      fullyParallel: false,
      dependencies: ['dev', 'estatico'],
    },
    {
      name: 'escena-estatico',
      use: { ...chromium, ...site(STATIC_PORT) },
      testMatch: /(stage|offline)\.spec\.ts$/,
      fullyParallel: false,
      dependencies: ['escena-dev'],
    },
  ],
  webServer: [
    {
      command: `npx ng serve --port ${DEV_PORT}`,
      url: `http://localhost:${DEV_PORT}`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      // wrangler arranca workerd: unos segundos.
      command: `node scripts/serve-pages.mjs --port ${STATIC_PORT}`,
      url: `http://localhost:${STATIC_PORT}`,
      reuseExistingServer: false,
      timeout: 90_000,
    },
  ],
});
