import { expect, type Locator, type Page } from '@playwright/test';

/** Elementos del menú (índices desde la raíz), como los define src/app/instrument/menu.ts. */
export const MENU = {
  song: 0,
  sound: 1,
  loop: 2,
  input: 3,
  session: 4,
  help: 5,
  /** Las seis canciones y, detrás, lo demás de su menú. */
  songs: { candil: 0, ronda: 1, ribera: 2, prelude: 3, elise: 4, gymnopedie: 5 },
  songItems: { ownFile: 6, volume: 7, repeat: 8, tapTempo: 9, markBar: 10, remove: 11 },
  categories: { drums: 0, bass: 1, chords: 2, texture: 3 },
  loopItems: {
    takeLength: 0,
    countIn: 1,
    metronome: 2,
    reverse: 3,
    pan: 4,
    tapTempo: 5,
    fitTempo: 6,
  },
  inputItems: { gain: 0, latency: 1 },
  latencyItems: { auto: 0, calibrate: 1, manual: 2 },
  sessionItems: {
    save: 0,
    open: 1,
    exportMix: 2,
    exportStems: 3,
    clearLayer: 4,
    newSession: 5,
    clearAutosave: 6,
  },
  exportItems: { repeats: 0, fadeOut: 1, song: 2, export: 3 },
} as const;

/** Maneja el instrumento HTML con el teclado, como lo haría una persona. */
export class InstrumentDriver {
  constructor(readonly page: Page) {}

  control(id: string): Locator {
    return this.page.locator(`[data-control="${id}"]`);
  }

  get screen(): Locator {
    return this.page.locator('trn-instrument-screen');
  }

  /**
   * Abre la portada y espera a que el instrumento (diferido) esté listo. Sin el escenario 3D
   * (`?sin3d=1`): los e2e del audio no necesitan pintar el aparato, y el WebGL por software de
   * Chromium sin interfaz los haría más lentos. `{ stage: true }` lo deja.
   */
  async open(url = '/', { stage = false }: { stage?: boolean } = {}): Promise<void> {
    const target = new URL(url, 'http://torno.test');
    if (!stage && !target.searchParams.has('sin3d')) target.searchParams.set('sin3d', '1');
    await this.page.goto(`${target.pathname}${target.search}${target.hash}`);
    await this.control('main').waitFor();
  }

  /** Pulsa una tecla con el foco en un control. */
  async key(control: string, key: string, times = 1): Promise<void> {
    const element = this.control(control);
    await element.focus();
    for (let i = 0; i < times; i++) await element.press(key);
  }

  /** Abre el menú y entra en `path` (índices desde la raíz); la última entrada se pulsa. */
  async menu(...path: number[]): Promise<void> {
    const main = this.control('main');
    await this.closeMenu();
    await main.press('Enter');
    for (const [level, index] of path.entries()) {
      // La lista de canciones se abre por la que está puesta: antes, de vuelta a la primera.
      if (level === 1 && path[0] === MENU.song) await main.press('PageDown');
      for (let i = 0; i < index; i++) await main.press('ArrowDown');
      await main.press('Enter');
    }
  }

  /** Vuelve hasta cerrar el menú (Esc con el menú cerrado no hace nada). */
  async closeMenu(): Promise<void> {
    const main = this.control('main');
    await main.focus();
    for (let i = 0; i < 5; i++) await main.press('Escape');
  }

  /** Elige el primer sonido de una categoría para la capa elegida (SONIDO → categoría → el primero). */
  async chooseSound(category = 0): Promise<void> {
    await this.menu(MENU.sound, category, 0);
    await this.closeMenu();
  }

  /** «Poner una canción»: el botón y su lista. */
  get songButton(): Locator {
    return this.page.getByRole('button', { name: 'Poner una canción' });
  }

  get songList(): Locator {
    return this.page.getByRole('group', { name: 'Canciones' });
  }

  /** Abre la lista de canciones y espera a que se quede quieta. */
  async openSongs(): Promise<void> {
    await this.songButton.click();
    await this.songList.evaluate((list) =>
      Promise.all(list.getAnimations().map((animation) => animation.finished)),
    );
  }

  /** Pone una canción desde la lista: dos toques. */
  async putSong(name: string | RegExp): Promise<void> {
    await this.openSongs();
    await this.songList.getByRole('button', { name }).click();
  }

  /** Pone un archivo propio desde la lista. */
  async putFile(name: string, bytes: Uint8Array): Promise<void> {
    const chooser = this.page.waitForEvent('filechooser');
    await this.putSong('Tu archivo');
    await (
      await chooser
    ).setFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
  }

  /** Ajusta un elemento del menú: entra a editarlo, gira `steps` y lo deja. */
  async adjust(path: number[], steps: number): Promise<void> {
    await this.menu(...path);
    const main = this.control('main');
    for (let i = 0; i < Math.abs(steps); i++) await main.press(steps > 0 ? 'ArrowUp' : 'ArrowDown');
    await main.press('Enter');
    await this.closeMenu();
  }

  /** Confirma lo que pide confirmación (gira hacia la acción y pulsa). */
  async confirm(): Promise<void> {
    const main = this.control('main');
    await main.press('ArrowRight');
    await main.press('Enter');
  }

  async expectScreen(text: string | RegExp): Promise<void> {
    await expect(this.screen).toContainText(text);
  }
}
