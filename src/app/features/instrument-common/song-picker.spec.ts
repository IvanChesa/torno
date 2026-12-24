// «Poner una canción» (PLAN fase 12). jsdom no tiene `popover`: aquí se prueban la lista, lo que pide
// cada fila y el respaldo sin él; con el navegador de verdad, en e2e/songs.spec.ts.
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { SONGS, type InstrumentInput, type InstrumentStatus } from '../../instrument';
import { SessionStore } from '../../state';
import { InstrumentShell } from './instrument-shell';
import { SongPicker } from './song-picker';
import { SONG_PICKER_CONTENT } from './song-picker.content';

type SongState = Pick<InstrumentStatus, 'song' | 'songLoading'>;

const NONE: SongState = { song: null, songLoading: null };
const on = (source: 'library' | 'file', id: string): SongState => ({
  song: { source, id, bpm: 90, position: 0, duration: 100, pending: false, ended: false },
  songLoading: null,
});

function setup(initial: SongState = NONE) {
  const audio = signal<SongState>(initial);
  const inputs: InstrumentInput[] = [];
  const store = { audio, input: (input: InstrumentInput) => inputs.push(input) };
  // Lo que pone el instrumento alrededor: su «Reproducir».
  const play = document.createElement('button');
  TestBed.configureTestingModule({
    providers: [
      { provide: SessionStore, useValue: store },
      { provide: InstrumentShell, useValue: { focusPlay: () => play.focus() } },
    ],
  });
  const fixture = TestBed.createComponent(SongPicker);
  const root = fixture.nativeElement as HTMLElement;
  document.body.append(root, play);
  return { fixture, root, play, audio, inputs };
}

const trigger = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('[popovertarget]')!;
const list = (root: HTMLElement) => root.querySelector<HTMLElement>('[popover]')!;
const rows = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('li button')];
const current = (root: HTMLElement) =>
  rows(root)
    .filter((row) => row.getAttribute('aria-current') === 'true')
    .map((row) => row.querySelector('.row__title')!.textContent);

async function click(fixture: ComponentFixture<unknown>, element: HTMLElement): Promise<void> {
  element.click();
  await fixture.whenStable();
}

describe('«Poner una canción»', () => {
  it('el botón va unido a su lista, que tiene nombre, y enseña las seis y tu archivo', async () => {
    const { fixture, root } = setup();
    await fixture.whenStable();
    expect(trigger(root).textContent?.trim()).toBe('Poner una canción');
    expect(trigger(root).getAttribute('popovertarget')).toBe(list(root).id);
    expect(list(root).getAttribute('aria-label')).toBe('Canciones');
    expect(rows(root)).toHaveLength(SONGS.length + 1);
    // El título, quién la compuso o a qué suena, y lo que dura: con sus espacios, es su nombre.
    expect(rows(root).map((row) => row.textContent)).toEqual([
      'Candil Jazz de madrugada 1:54',
      'Ronda Electrónica de noche 1:40',
      'Ribera Guitarra y ocarina 1:52',
      'Preludio en do mayor Johann Sebastian Bach 2:12',
      'Para Elisa Ludwig van Beethoven 1:44',
      'Gymnopédie n.º 1 Erik Satie 1:39',
      `${SONG_PICKER_CONTENT.file.title} ${SONG_PICKER_CONTENT.file.hint}`,
    ]);
  });

  it('cada fila pone la suya; la última abre el selector de archivos', async () => {
    const { fixture, root, inputs } = setup();
    await fixture.whenStable();
    for (const row of rows(root)) await click(fixture, row);
    expect(inputs).toEqual([
      ...SONGS.map((song) => ({ type: 'choose-song', song: song.id })),
      { type: 'open-song' },
    ]);
  });

  it('la que está puesta va marcada, y entonces se puede quitar', async () => {
    const { fixture, root, audio, inputs } = setup();
    await fixture.whenStable();
    expect(current(root)).toEqual([]);
    expect(root.querySelector('.remove')).toBeNull();
    expect(root.querySelector('.record')?.classList).not.toContain('has-song');

    audio.set(on('library', 'elise'));
    await fixture.whenStable();
    expect(current(root)).toEqual(['Para Elisa']);
    expect(root.querySelector('.record')?.classList).toContain('has-song');

    // Mientras se prepara otra, la marcada ya es ella.
    audio.set({
      ...on('library', 'elise'),
      songLoading: { source: 'library', id: 'ronda', progress: 0.2 },
    });
    await fixture.whenStable();
    expect(current(root)).toEqual(['Ronda']);

    await click(fixture, root.querySelector<HTMLButtonElement>('.remove')!);
    expect(inputs).toEqual([{ type: 'remove-song' }]);
  });

  it('con un archivo propio, su fila lleva el nombre del archivo, entero', async () => {
    const name = '01 - Grupo de prueba - Título de la canción (directo).mp3';
    const { fixture, root, audio } = setup(on('file', name));
    await fixture.whenStable();
    expect(current(root)).toEqual(['Tu archivo']);
    expect(rows(root).at(-1)?.querySelector('.row__note')?.textContent).toBe(name);
    // Aunque se llame como una de las incluidas, no es ella.
    audio.set(on('file', 'candil'));
    await fixture.whenStable();
    expect(current(root)).toEqual(['Tu archivo']);
  });

  it('sin `popover` en el navegador, el botón y Esc enseñan y esconden la lista', async () => {
    const { fixture, root, play, audio, inputs } = setup();
    await fixture.whenStable();
    const shown = () => list(root).classList.contains('is-open');
    const expanded = () => trigger(root).getAttribute('aria-expanded');
    expect([shown(), expanded()]).toEqual([false, 'false']);
    await click(fixture, trigger(root));
    expect([shown(), expanded()]).toEqual([true, 'true']);
    await click(fixture, trigger(root));
    expect(shown()).toBe(false);

    await click(fixture, trigger(root));
    rows(root)[1]!.focus();
    rows(root)[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(shown()).toBe(false);
    expect(document.activeElement).toBe(trigger(root));

    // Elegir también la cierra, y el foco pasa a «Reproducir».
    await click(fixture, trigger(root));
    rows(root)[2]!.focus();
    await click(fixture, rows(root)[2]!);
    expect(shown()).toBe(false);
    expect(document.activeElement).toBe(play);
    expect(inputs).toEqual([{ type: 'choose-song', song: 'ribera' }]);

    // Con «Tu archivo» o al quitarla, el foco se queda en el botón: aún no hay nada que tocar.
    audio.set(on('library', 'ribera'));
    await fixture.whenStable();
    for (const row of [rows(root).at(-1)!, root.querySelector<HTMLButtonElement>('.remove')!]) {
      await click(fixture, trigger(root));
      expect(shown()).toBe(true);
      row.focus();
      await click(fixture, row);
      expect(shown()).toBe(false);
      expect(document.activeElement).toBe(trigger(root));
    }
  });

  it('si el tabulador sale de la lista, se cierra sin quedarse con el foco', async () => {
    const { fixture, root, play } = setup();
    await fixture.whenStable();
    const shown = () => list(root).classList.contains('is-open');
    await click(fixture, trigger(root));
    // Del botón a la lista, y de una fila a otra, sigue abierta.
    trigger(root).focus();
    rows(root)[0]!.focus();
    rows(root)[1]!.focus();
    await fixture.whenStable();
    expect(shown()).toBe(true);
    play.focus();
    await fixture.whenStable();
    expect(shown()).toBe(false);
    expect(document.activeElement).toBe(play);
  });
});
