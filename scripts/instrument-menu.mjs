// El menú del aparato para los scripts que lo tocan con el teclado (las capturas y el GIF del
// README). Los sitios son los del modelo (`src/app/instrument/menu.ts`): lo comprueba
// instrument-sync.spec.ts, para que un menú que cambia no deje una captura de otra cosa.

/** Dónde está cada lista del menú principal. */
export const MENU = { songs: 0, sound: 1, loop: 2, session: 4 };
/** Dentro de SONIDO, las baterías y los bajos; dentro de BUCLE, MARCAR TEMPO; en SESIÓN, guardar y abrir. */
export const SOUND = { drums: 0, bass: 1 };
export const LOOP = { tapTempo: 5 };
export const SESSION = { save: 0, open: 1 };

/** Sale del menú, esté donde esté. */
export async function closeMenu(main) {
  await main.focus();
  for (let i = 0; i < 5; i++) await main.press('Escape');
}

/** Abre el menú y baja por un camino de sitios; pulsa en cada uno (también en el último). */
export async function choose(main, ...path) {
  await closeMenu(main);
  await main.press('Enter');
  for (const index of path) {
    await goTo(main, index);
    await main.press('Enter');
  }
}

/** En la lista abierta, baja hasta un sitio sin pulsar. */
export async function goTo(main, index) {
  for (let i = 0; i < index; i++) await main.press('ArrowDown');
}
