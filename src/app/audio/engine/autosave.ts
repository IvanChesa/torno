/**
 * Autoguardado local (PLAN §4.8, D16): la última sesión, como un `.torno`, en IndexedDB de este
 * navegador. Nunca sale del dispositivo. Todo va con `try/catch`: sin IndexedDB (modo privado,
 * navegador antiguo) el autoguardado simplemente no está, y la cuota llena se avisa.
 *
 * Dos huecos (decisión de Iván, 26-10): `main` es la sesión de siempre; `pending`, lo que se toca
 * mientras el panel de recuperar sigue sin contestar, para no pisar la sesión anterior. Al
 * contestar, queda solo `main`.
 *
 * La fecha va en su propia clave: saber si hay algo que recuperar no lee el archivo entero.
 *
 * Si la canción es un archivo del equipo, aquí se guarda también el archivo original (PLAN fase 12):
 * al recuperar la sesión no hay que volver a elegirlo. Es lo único que puede ocupar mucho, así que
 * solo se escribe cuando cambia, y nunca se queda con más de la mitad del sitio libre. Si no cabe, la
 * sesión se guarda sin él, y el motor no lo vuelve a intentar con ese archivo.
 */

const DATABASE = 'torno';
const STORE = 'autoguardado';

export type AutosaveSlot = 'main' | 'pending';

const KEYS = {
  main: { bytes: 'sesion', date: 'fecha', song: 'cancion' },
  pending: { bytes: 'sesion-nueva', date: 'fecha-nueva', song: 'cancion-nueva' },
} as const satisfies Record<AutosaveSlot, object>;

export interface Autosave {
  /** El `.torno` entero. */
  readonly bytes: ArrayBuffer;
  /** Cuándo se guardó (ms desde 1970). */
  readonly savedAt: number;
  /** El archivo de su canción, si es del equipo y cupo. */
  readonly song: File | null;
}

/** El archivo de una canción, con los datos que dicen si es el mismo sin tener que leerlo. */
interface StoredSong {
  readonly name: string;
  readonly size: number;
  readonly modified: number;
  readonly data: Blob;
}

/** Parte del sitio libre que puede ocupar, como mucho, el archivo de una canción. */
const SONG_SHARE = 0.5;

/** Cuándo se autoguardó cada hueco (ms desde 1970), o `null` si está vacío. */
export interface AutosaveDates {
  readonly main: number | null;
  readonly pending: number | null;
}

export type AutosaveResult =
  | 'saved'
  /** La sesión sí; el archivo de la canción, no: no cabe o el navegador no lo guarda. */
  | 'saved-without-song'
  | 'quota'
  | 'unavailable';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexedDB'));
    request.onblocked = () => reject(new Error('indexedDB bloqueada'));
  });
}

/** Una transacción sobre el almacén; resuelve con lo que devuelva `action` al completarse. */
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => () => T,
): Promise<T> {
  const database = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = database.transaction(STORE, mode);
      const result = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result());
      tx.onerror = () => reject(tx.error ?? new Error('indexedDB'));
      tx.onabort = () => reject(tx.error ?? new Error('abortada'));
    });
  } finally {
    database.close();
  }
}

/** Guarda la sesión en `slot` y, si su canción es del equipo, también su archivo. */
export async function saveAutosave(
  bytes: ArrayBuffer,
  slot: AutosaveSlot,
  song: File | null,
): Promise<AutosaveResult> {
  // Sin sitio, o sin poder guardar o leer el archivo, falla sin haber cambiado nada.
  const withSong = async () => {
    const written = song && write(bytes, slot, song);
    return !!written && written.then(() => true).catch(() => false);
  };
  if (await withSong()) return 'saved';
  try {
    // Al menos, la sesión. Si así se va otro archivo, puede que ahora quepa este.
    const freed = await write(bytes, slot, null);
    if (freed && (await withSong())) return 'saved';
    return song ? 'saved-without-song' : 'saved';
  } catch (error) {
    return error instanceof DOMException && error.name === 'QuotaExceededError'
      ? 'quota'
      : 'unavailable';
  }
}

/**
 * Todo en una transacción: la sesión y el archivo que quedan guardados son siempre de la misma. Si el
 * archivo ya estaba, no se vuelve a escribir; si no cabe, no se guarda nada. Dice si había otro.
 */
async function write(bytes: ArrayBuffer, slot: AutosaveSlot, song: File | null): Promise<boolean> {
  const keys = KEYS[slot];
  const room = song ? await roomForSong() : 0;
  return transaction('readwrite', (store) => {
    store.put(bytes, keys.bytes);
    store.put(Date.now(), keys.date);
    let stored: StoredSong | undefined;
    const request = store.get(keys.song);
    request.onsuccess = () => {
      stored = request.result as StoredSong | undefined;
      if (!song) {
        store.delete(keys.song);
        return;
      }
      const { name, size, lastModified: modified } = song;
      if (stored?.name === name && stored.size === size && stored.modified === modified) return;
      try {
        if (size > room) throw new Error('no cabe');
        store.put({ name, size, modified, data: song } satisfies StoredSong, keys.song);
      } catch {
        // Tampoco si es un navegador que no guarda archivos.
        store.transaction.abort();
      }
    };
    return () => stored !== undefined;
  });
}

/**
 * Lo más que puede ocupar un archivo aquí. Si no se puede saber, se intenta igual. Chrome da una
 * cifra fija (lo usado más 10 GB, por privacidad): ahí es la escritura la que dice que no cabe.
 */
async function roomForSong(): Promise<number> {
  try {
    const { quota, usage } = await navigator.storage.estimate();
    return quota === undefined ? Infinity : SONG_SHARE * (quota - (usage ?? 0));
  } catch {
    return Infinity;
  }
}

/** Las fechas de los dos huecos (las dos `null` si no hay nada o no hay IndexedDB). */
export async function autosaveDates(): Promise<AutosaveDates> {
  try {
    const { main, pending } = await transaction('readonly', (store) => {
      const mainRequest = store.get(KEYS.main.date);
      const pendingRequest = store.get(KEYS.pending.date);
      return () => ({
        main: mainRequest.result as unknown,
        pending: pendingRequest.result as unknown,
      });
    });
    return {
      main: typeof main === 'number' ? main : null,
      pending: typeof pending === 'number' ? pending : null,
    };
  } catch {
    return { main: null, pending: null };
  }
}

export async function loadAutosave(slot: AutosaveSlot = 'main'): Promise<Autosave | null> {
  try {
    const { bytes, savedAt, song } = await transaction('readonly', (store) => {
      const bytesRequest = store.get(KEYS[slot].bytes);
      const dateRequest = store.get(KEYS[slot].date);
      const songRequest = store.get(KEYS[slot].song);
      return () => ({
        bytes: bytesRequest.result as unknown,
        savedAt: dateRequest.result as unknown,
        song: songRequest.result as StoredSong | undefined,
      });
    });
    if (!(bytes instanceof ArrayBuffer) || typeof savedAt !== 'number') return null;
    return { bytes, savedAt, song: song?.data instanceof Blob ? fileOf(song) : null };
  } catch {
    return null;
  }
}

/** Otra vez un archivo, con su nombre y su fecha (hay navegadores que lo devuelven sin ellos). */
function fileOf({ data, name, modified }: StoredSong): File {
  return new File([data], name, { type: data.type, lastModified: modified });
}

/** Borra un hueco, o los dos si no se dice cuál. */
export async function clearAutosave(slot?: AutosaveSlot): Promise<boolean> {
  try {
    await transaction('readwrite', (store) => {
      for (const key of slot ? [slot] : (['main', 'pending'] as const)) {
        for (const stored of Object.values(KEYS[key])) store.delete(stored);
      }
      return () => undefined;
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Pasa el hueco `pending` a `main` en una sola transacción (si `pending` está vacío, no cambia
 * nada). Para cuando solo queda el hueco nuevo.
 */
export async function promotePendingAutosave(): Promise<boolean> {
  try {
    await transaction('readwrite', (store) => {
      const bytesRequest = store.get(KEYS.pending.bytes);
      const songRequest = store.get(KEYS.pending.song);
      const dateRequest = store.get(KEYS.pending.date);
      dateRequest.onsuccess = () => {
        const bytes = bytesRequest.result as unknown;
        const song = songRequest.result as unknown;
        const savedAt = dateRequest.result as unknown;
        if (!(bytes instanceof ArrayBuffer) || typeof savedAt !== 'number') return;
        store.put(bytes, KEYS.main.bytes);
        store.put(savedAt, KEYS.main.date);
        if (song === undefined) store.delete(KEYS.main.song);
        else store.put(song, KEYS.main.song);
        for (const stored of Object.values(KEYS.pending)) store.delete(stored);
      };
      return () => undefined;
    });
    return true;
  } catch {
    return false;
  }
}
