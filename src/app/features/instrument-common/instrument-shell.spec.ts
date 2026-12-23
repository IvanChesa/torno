// Lo común a los dos instrumentos (el 3D y el HTML): los selectores de archivos, el atajo de la
// canción y el aviso de los auriculares (PLAN fase 12). Los demás atajos, en instrument/keyboard.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { initialState, type InstrumentInput } from '../../instrument';
import { SESSION_CONTENT, SessionStore, type PickedFile } from '../../state';
import { InstrumentShell } from './instrument-shell';

@Component({
  imports: [InstrumentShell],
  template: `
    <trn-instrument-shell>
      <button type="button" data-control="play">Reproducir</button>
      <button type="button" data-sin-atajos class="fuera">Pantalla completa</button>
    </trn-instrument-shell>
  `,
})
class Host {}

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
    choose(song, 'maqueta.mp3');
    choose(session, 'ayer.torno');
    expect(store.opened).toEqual(['canción: maqueta.mp3', 'sesión: ayer.torno']);
    // Al irse, el almacén no se queda con un selector que ya no está.
    fixture.destroy();
    expect(store.picker).toBeNull();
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
      return [...root.querySelectorAll('[role="status"]')].map((each) => each.textContent?.trim());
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
});
