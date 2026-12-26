// Lo común a los dos instrumentos (el 3D y el HTML): los selectores de archivos, el atajo de la
// canción, el aviso de los auriculares y la canción que le falta a una sesión (PLAN fase 12). Los
// demás atajos, en instrument/keyboard.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SavedSong } from '../../audio/engine';
import { initialState, type InstrumentInput } from '../../instrument';
import { SESSION_CONTENT, SessionStore, type PickedFile } from '../../state';
import { InstrumentShell } from './instrument-shell';

@Component({
  imports: [InstrumentShell],
  template: `
    <trn-instrument-shell (focusLost)="lost = lost + 1">
      <button type="button" data-control="main">Tempo y menú</button>
      <button type="button" data-control="play">Reproducir</button>
      <button type="button" data-sin-atajos class="fuera">Pantalla completa</button>
    </trn-instrument-shell>
  `,
})
class Host {
  lost = 0;
}

class FakeStore {
  readonly inputs: InstrumentInput[] = [];
  readonly opened: string[] = [];
  picker: ((kind: PickedFile) => void) | null = null;

  readonly state = signal(initialState());
  readonly engineState = signal('ready');
  readonly engineError = signal(null);
  readonly needsGesture = signal(false);
  readonly message = signal(null);
  readonly recovery = signal(null);
  readonly confirmRecover = signal(null);
  readonly announcement = signal('');
  readonly headphones = signal(false);
  readonly missingSong = signal<SavedSong | null>(null);
  readonly audio = signal<{ song: { source: string } | null }>({ song: null });

  input(input: InstrumentInput): void {
    this.inputs.push(input);
  }
  preload(): void {
    return;
  }
  async checkAutosave(): Promise<void> {
    return;
  }
  setFilePicker(open: ((kind: PickedFile) => void) | null): void {
    this.picker = open;
  }
  openSong(file: File): void {
    this.opened.push(`canción: ${file.name}`);
  }
  askForMissingSong(): void {
    this.picker!('missing-song');
  }
  findMissingSong(file: File): void {
    this.opened.push(`la que falta: ${file.name}`);
    this.missingSong.set(null);
  }
  forgetMissingSong(): void {
    this.opened.push('sin ella');
    this.missingSong.set(null);
  }
  async openFile(file: File): Promise<void> {
    this.opened.push(`sesión: ${file.name}`);
  }
}

async function setup() {
  const store = new FakeStore();
  TestBed.configureTestingModule({ providers: [{ provide: SessionStore, useValue: store }] });
  const fixture = TestBed.createComponent(Host);
  const root = fixture.nativeElement as HTMLElement;
  document.body.append(root);
  await fixture.whenStable();
  const input = (accept: RegExp) =>
    [...root.querySelectorAll<HTMLInputElement>('input[type="file"]')].find((each) =>
      accept.test(each.accept),
    )!;
  return { fixture, root, store, song: input(/^audio/), session: input(/^\.torno/) };
}

/** Elige un archivo en un selector, como al aceptar su ventana. */
function choose(input: HTMLInputElement, name: string): void {
  Object.defineProperty(input, 'files', { configurable: true, value: [new File(['x'], name)] });
  input.dispatchEvent(new Event('change'));
}

describe('lo común a los dos instrumentos', () => {
  it('dos selectores de archivos: el de la sesión y el de la canción, cada uno con lo suyo', async () => {
    const { store, song, session, fixture } = await setup();
    const clicked: string[] = [];
    song.click = () => clicked.push('canción');
    session.click = () => clicked.push('sesión');
    store.picker!('song');
    store.picker!('session');
    expect(clicked).toEqual(['canción', 'sesión']);
    // Los formatos del plan: el tipo no basta (algunos sistemas no se lo dan a un .m4a o un .ogg).
    for (const extension of ['.mp3', '.wav', '.m4a', '.ogg']) {
      expect(song.accept).toContain(extension);
    }
    // Se vacía al elegir: si no, el navegador no avisa al elegir otra vez el mismo archivo.
    const emptied: string[] = [];
    Object.defineProperty(song, 'value', { set: (value: string) => emptied.push(value) });
    choose(song, 'maqueta.mp3');
    choose(session, 'ayer.torno');
    expect(store.opened).toEqual(['canción: maqueta.mp3', 'sesión: ayer.torno']);
    expect(emptied).toEqual(['']);
    // Al irse, el almacén no se queda con un selector que ya no está.
    fixture.destroy();
    expect(store.picker).toBeNull();
  });

  it('al elegir una canción, el foco pasa del botón de la lista a «Reproducir»', async () => {
    const { root, song } = await setup();
    const play = root.querySelector<HTMLElement>('[data-control="play"]')!;
    // Desde el menú del aparato, sigue en el dial.
    const main = root.querySelector<HTMLElement>('[data-control="main"]')!;
    main.focus();
    choose(song, 'maqueta.mp3');
    expect(document.activeElement).toBe(main);
    root.querySelector<HTMLElement>('.fuera')!.focus();
    choose(song, 'maqueta.mp3');
    expect(document.activeElement).toBe(play);
  });

  it('con el foco en el instrumento, `0` lleva el disco y el brazo a la canción', async () => {
    const { root, store } = await setup();
    const press = (selector: string, key: string) =>
      root
        .querySelector(selector)!
        .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    press('[data-control="play"]', '0');
    press('[data-control="play"]', '2');
    expect(store.inputs).toEqual([{ type: 'select-song' }, { type: 'select', layer: 1 }]);
    // Desde un botón que no es del aparato (la barra, la lista de canciones), no.
    press('.fuera', '0');
    expect(store.inputs).toHaveLength(2);
  });

  it('mientras se graba con una canción puesta, el aviso de los auriculares', async () => {
    const { root, store, fixture } = await setup();
    const status = async () => {
      await fixture.whenStable();
      // Sin la región del aviso de versión nueva, que va aparte (`.update`).
      const live = root.querySelectorAll('[role="status"]:not(.update [role="status"])');
      return [...live].map((each) => each.textContent?.trim());
    };
    // La región está desde el principio: si no, un lector podría no leer su primer aviso.
    expect(await status()).toEqual(['']);
    store.headphones.set(true);
    expect(await status()).toEqual([SESSION_CONTENT.headphones]);
    // Si el audio se interrumpe, eso es lo primero.
    store.engineState.set('interrupted');
    expect(await status()).toEqual([SESSION_CONTENT.engine.interrupted]);
    store.engineState.set('ready');
    store.headphones.set(false);
    expect(await status()).toEqual(['']);
  });

  describe('la canción que le falta a una sesión', () => {
    const SAVED: SavedSong = {
      source: 'file',
      id: 'Mi tema.mp3',
      seconds: 221.9,
      level: 0.8,
      filter: 0,
      repeat: false,
      startBeat: 0,
      bpm: 0,
      barSeconds: 0,
    };
    const text = SESSION_CONTENT.missingSong;

    async function missing() {
      const shell = await setup();
      const button = (label: string) =>
        [...shell.root.querySelectorAll('button')].find(
          (each) => each.textContent?.trim() === label,
        );
      expect(button(text.choose)).toBeUndefined();
      shell.store.missingSong.set(SAVED);
      await shell.fixture.whenStable();
      return { ...shell, button };
    }

    it('dice cuál es y, al elegir su archivo, el foco pasa a «Reproducir»', async () => {
      const { root, store, song, session, fixture, button } = await missing();
      expect(root.textContent).toContain('«Mi tema.mp3» (3:42)');
      const clicked: string[] = [];
      song.click = () => clicked.push('canción');
      session.click = () => clicked.push('sesión');
      const choosing = button(text.choose)!;
      choosing.focus();
      choosing.click();
      expect(clicked).toEqual(['canción']);
      // El sonido se activa con el propio toque: el archivo se elige después.
      expect(choosing.closest('[data-audio-unlock]')).not.toBeNull();
      choose(song, 'copia.mp3');
      await fixture.whenStable();
      expect(store.opened).toEqual(['la que falta: copia.mp3']);
      expect(button(text.choose)).toBeUndefined();
      expect(document.activeElement).toBe(root.querySelector('[data-control="play"]'));
      // La siguiente que se elija desde el menú es una canción nueva.
      store.picker!('song');
      choose(song, 'otra.mp3');
      expect(store.opened.at(-1)).toBe('canción: otra.mp3');
    });

    it('se puede seguir sin ella, y el foco no se pierde', async () => {
      const { root, store, fixture, button } = await missing();
      const skip = button(text.skip)!;
      skip.focus();
      skip.click();
      await fixture.whenStable();
      expect(store.opened).toEqual(['sin ella']);
      expect(button(text.skip)).toBeUndefined();
      expect(document.activeElement).toBe(root.querySelector('[data-control="play"]'));
    });
  });

  it('con un archivo propio puesto, la nota del autoguardado dice que también se copia', async () => {
    const { root, store, fixture } = await setup();
    const note = async (source: string | null) => {
      store.audio.set({ song: source ? { source } : null });
      await fixture.whenStable();
      return root.querySelector('.autosave')!.textContent;
    };
    expect(await note(null)).not.toContain(SESSION_CONTENT.autosaveSong);
    expect(await note('library')).not.toContain(SESSION_CONTENT.autosaveSong);
    expect(await note('file')).toContain(SESSION_CONTENT.autosaveSong);
  });
});

describe('a pantalla completa, el foco de un aviso que se va', () => {
  beforeEach(() =>
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: document.body,
    }),
  );
  afterEach(() => Reflect.deleteProperty(document, 'fullscreenElement'));

  it('pasa a «Reproducir» y, si no se ve, avisa a quien sepa dónde ponerlo', async () => {
    const { fixture, root, store } = await setup();
    const play = root.querySelector<HTMLButtonElement>('[data-control="play"]')!;
    const closeHelp = async () => {
      store.state.set({ ...initialState(), help: true });
      await fixture.whenStable();
      [...root.querySelectorAll<HTMLElement>('trn-instrument-notices section button')]
        .at(-1)!
        .focus();
      store.state.set(initialState());
      await fixture.whenStable();
    };
    await closeHelp();
    expect(document.activeElement).toBe(play);
    expect(fixture.componentInstance.lost).toBe(0);
    // Como despiezado, sin poder recibir el foco.
    play.disabled = true;
    await closeHelp();
    expect(fixture.componentInstance.lost).toBe(1);
    root.remove();
  });
});
