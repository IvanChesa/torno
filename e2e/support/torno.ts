import type { Page } from '@playwright/test';
import { clickTable } from '../../src/app/audio/core/metronome';
import { isTornoError, readTorno, type TornoFile } from '../../src/app/audio/files/torno-format';
import { downloadBytes } from './audio';
import { InstrumentDriver, MENU } from './instrument';

/** Una primera visita: sin `torno.guia` (los proyectos la traen puesta), sale «Tu primer bucle». */
export const FIRST_VISIT = { cookies: [], origins: [] };

/** Guarda la sesión desde el menú (SESIÓN → GUARDAR) y la lee con el formato del proyecto. */
export async function saveSession(
  driver: InstrumentDriver,
): Promise<{ bytes: Uint8Array; file: TornoFile }> {
  const download = driver.page.waitForEvent('download');
  await driver.menu(MENU.session, MENU.sessionItems.save);
  const result = await download;
  await driver.closeMenu();
  const bytes = await downloadBytes(result);
  const file = readTorno(bytes);
  if (isTornoError(file)) throw new Error(`El .torno guardado no vale: ${file}`);
  return { bytes, file };
}

/** Abre un archivo con SESIÓN → CARGAR. */
export async function openFile(
  driver: InstrumentDriver,
  name: string,
  bytes: Uint8Array,
): Promise<void> {
  const chooser = driver.page.waitForEvent('filechooser');
  await driver.menu(MENU.session, MENU.sessionItems.open);
  await (
    await chooser
  ).setFiles({
    name,
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(bytes),
  });
  await driver.closeMenu();
}

/**
 * Ataques de una señal: la primera muestra que llega al 30 % del pico de su entorno, tras al menos
 * `quietMs` por debajo de `floor`. Así se fecha igual un clic grabado que el de referencia.
 */
export function onsets(
  signal: Float32Array,
  sampleRate: number,
  { floor = 0.02, quietMs = 100, windowMs = 20 } = {},
): number[] {
  const quiet = Math.round((quietMs / 1000) * sampleRate);
  const window = Math.round((windowMs / 1000) * sampleRate);
  const found: number[] = [];
  let silent = quiet;
  for (let i = 0; i < signal.length; i++) {
    const a = Math.abs(signal[i]!);
    if (a < floor) {
      silent++;
      continue;
    }
    if (silent >= quiet) {
      let peak = 0;
      for (let j = i; j < Math.min(signal.length, i + window); j++) {
        peak = Math.max(peak, Math.abs(signal[j]!));
      }
      let onset = i;
      for (let j = Math.max(0, i - window); j < i + window; j++) {
        if (Math.abs(signal[j]!) >= 0.3 * peak) {
          onset = j;
          break;
        }
      }
      found.push(onset);
    }
    silent = 0;
  }
  return found;
}

/** Dónde fecha `onsets` el principio de un clic del metrónomo (en muestras desde que empieza). */
export function clickOnsetOffset(sampleRate: number, frequency: number, gain: number): number {
  const table = clickTable(sampleRate, frequency, gain);
  let peak = 0;
  for (const x of table) peak = Math.max(peak, Math.abs(x));
  return table.findIndex((x) => Math.abs(x) >= 0.3 * peak);
}

/**
 * La fecha de un hueco del autoguardado de la página (o `null`), leída de IndexedDB con los nombres
 * de `src/app/audio/engine/autosave.ts`. Si la base no existe, no la crea. Borrar es asíncrono:
 * los tests esperan con esto a que termine antes de recargar.
 */
export async function autosavedAt(
  page: Page,
  slot: 'main' | 'pending' = 'main',
): Promise<number | null> {
  const date = await stored(page, slot === 'main' ? 'fecha' : 'fecha-nueva');
  return typeof date === 'number' ? date : null;
}

/** El archivo de la canción de un hueco del autoguardado: su nombre y lo que ocupa (o `null`). */
export async function autosavedSong(
  page: Page,
  slot: 'main' | 'pending' = 'main',
): Promise<{ name: string; size: number } | null> {
  return stored(page, slot === 'main' ? 'cancion' : 'cancion-nueva') as Promise<{
    name: string;
    size: number;
  } | null>;
}

/** Lo que hay en una clave del autoguardado: un número o, de una canción, sus datos (o `null`). */
function stored(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    (key) =>
      new Promise<unknown>((resolve) => {
        const request = indexedDB.open('torno');
        request.onupgradeneeded = () => request.transaction?.abort();
        request.onerror = () => resolve(null);
        request.onsuccess = () => {
          const database = request.result;
          try {
            const get = database.transaction('autoguardado').objectStore('autoguardado').get(key);
            get.onsuccess = () => {
              const value = get.result as { name: string; data: Blob } | number | undefined;
              // El archivo se queda aquí: a Node solo van su nombre y lo que ocupa.
              if (typeof value !== 'object') resolve(value ?? null);
              else resolve({ name: value.name, size: value.data.size });
            };
            get.onerror = () => resolve(null);
          } catch {
            resolve(null);
          } finally {
            database.close();
          }
        };
      }),
    key,
  );
}

/** Simula que la pestaña se oculta (Playwright no puede ocultarla de verdad). */
export function hideTab(page: Page): Promise<void> {
  return page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}
