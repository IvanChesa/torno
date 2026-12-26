import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { OfflineApp } from '../../core/offline-app';
import { initialState } from '../../instrument';
import { SESSION_CONTENT, SessionStore } from '../../state';
import { INSTRUMENT_COMMON_CONTENT } from './instrument-common.content';
import { InstrumentNotices } from './instrument-notices';
import { UPDATE_CONTENT } from './update.content';

// El aviso de versión nueva (PLAN fase 13.c): cuándo sale y qué hace. Que la versión llegue, con el
// service worker de verdad, en `e2e/offline.spec.ts`.

describe('el aviso de versión nueva', () => {
  const updateReady = signal(false);
  const recording = signal<'idle' | 'armed' | 'recording'>('idle');
  const busy = signal<'idle' | 'saving'>('idle');
  const recovery = signal<{ main: number; pending: null } | null>(null);
  const saveNow = vi.fn<() => Promise<boolean>>();
  const reload = vi.fn<() => void>();

  beforeEach(() => {
    updateReady.set(false);
    recording.set('idle');
    busy.set('idle');
    recovery.set(null);
    saveNow.mockReset().mockResolvedValue(true);
    reload.mockReset();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: OfflineApp,
          useValue: { updateReady, reload, postpone: () => updateReady.set(false) },
        },
        {
          provide: SessionStore,
          useValue: {
            state: signal(initialState()),
            audio: () => ({ transport: 'stopped', recording: recording(), layers: [], song: null }),
            engineState: signal('ready'),
            engineError: signal(null),
            needsGesture: signal(false),
            message: signal(null),
            headphones: signal(false),
            missingSong: signal(null),
            confirmRecover: signal(null),
            busy,
            recovery,
            saveNow,
          },
        },
      ],
    });
  });

  const update = (fixture: ComponentFixture<InstrumentNotices>) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.update')!;
  const button = (fixture: ComponentFixture<InstrumentNotices>, name: string) =>
    [...update(fixture).querySelectorAll('button')].find(
      (each) => each.textContent?.trim() === name,
    );

  it('sin versión nueva, solo está su región viva, vacía', async () => {
    const fixture = TestBed.createComponent(InstrumentNotices);
    await fixture.whenStable();
    const region = update(fixture).querySelector('[role="status"]')!;
    expect(region.textContent?.trim()).toBe('');
    expect(update(fixture).querySelectorAll('button')).toHaveLength(0);
    updateReady.set(true);
    await fixture.whenStable();
    // La misma región: así un lector de pantalla anuncia el cambio.
    expect(update(fixture).querySelector('[role="status"]')).toBe(region);
    expect(region.textContent?.trim()).toBe(UPDATE_CONTENT.ready);
  });

  it('no interrumpe: ni grabando, ni guardando, ni con la sesión anterior por recuperar', async () => {
    const fixture = TestBed.createComponent(InstrumentNotices);
    updateReady.set(true);
    const shown = async () => {
      await fixture.whenStable();
      return button(fixture, UPDATE_CONTENT.reload) !== undefined;
    };
    expect(await shown()).toBe(true);
    recording.set('recording');
    expect(await shown()).toBe(false);
    recording.set('idle');
    busy.set('saving');
    expect(await shown()).toBe(false);
    busy.set('idle');
    recovery.set({ main: 1_700_000_000_000, pending: null });
    expect(await shown()).toBe(false);
    recovery.set(null);
    expect(await shown()).toBe(true);
  });

  it('«Recargar» autoguarda antes y, si no se puede guardar, no recarga', async () => {
    const fixture = TestBed.createComponent(InstrumentNotices);
    updateReady.set(true);
    await fixture.whenStable();
    let saved: (value: boolean) => void = () => undefined;
    saveNow.mockReturnValueOnce(new Promise((resolve) => (saved = resolve)));
    button(fixture, UPDATE_CONTENT.reload)!.click();
    expect(saveNow).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    saved(true);
    await fixture.whenStable();
    expect(reload).toHaveBeenCalledOnce();

    saveNow.mockResolvedValueOnce(false);
    button(fixture, UPDATE_CONTENT.reload)!.click();
    await fixture.whenStable();
    expect(saveNow).toHaveBeenCalledTimes(2);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('«Ahora no» quita el aviso y pasa el foco a la tecla de reproducir', async () => {
    const fixture = TestBed.createComponent(InstrumentNotices);
    const play = document.createElement('button');
    play.dataset['control'] = 'play';
    const host = fixture.nativeElement as HTMLElement;
    host.before(play);
    updateReady.set(true);
    await fixture.whenStable();
    button(fixture, UPDATE_CONTENT.later)!.click();
    await fixture.whenStable();
    expect(button(fixture, UPDATE_CONTENT.reload)).toBeUndefined();
    expect(document.activeElement).toBe(play);
    play.remove();
  });
});

// Que a pantalla completa los avisos se vean, y dónde salen, en `e2e/stage.spec.ts`.
describe('el foco al contestar un aviso', () => {
  const { recovery: text } = SESSION_CONTENT;
  const state = signal(initialState());
  const recovery = signal<{ main: number; pending: null } | null>(null);
  const confirmRecover = signal<'main' | null>(null);
  let fullscreen: Element | null = null;
  let play: HTMLButtonElement;
  let fixture: ComponentFixture<InstrumentNotices>;

  beforeEach(async () => {
    state.set({ ...initialState(), help: true });
    recovery.set({ main: 1_700_000_000_000, pending: null });
    confirmRecover.set(null);
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => fullscreen,
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: OfflineApp, useValue: { updateReady: signal(false) } },
        {
          provide: SessionStore,
          useValue: {
            state,
            audio: () => ({ transport: 'stopped', recording: 'idle', layers: [], song: null }),
            engineState: signal('ready'),
            engineError: signal(null),
            needsGesture: signal(false),
            message: signal(null),
            headphones: signal(false),
            missingSong: signal(null),
            busy: signal('idle'),
            confirmRecover,
            recovery,
            input: () => state.set(initialState()),
            // Con algo ya tocado: antes de recuperar, pregunta.
            recover: () => confirmRecover.set('main'),
            cancelRecover: () => confirmRecover.set(null),
            discardAutosave: () => recovery.set(null),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(InstrumentNotices);
    play = document.createElement('button');
    play.dataset['control'] = 'play';
    (fixture.nativeElement as HTMLElement).before(play);
    await fixture.whenStable();
  });

  afterEach(() => {
    play.remove();
    Reflect.deleteProperty(document, 'fullscreenElement');
  });

  /** Pulsa un botón con el foco puesto, como con el teclado, y dice si sigue ahí. */
  const press = async (name: string) => {
    const button = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ].find((each) => each.textContent?.trim() === name)!;
    button.focus();
    button.click();
    await fixture.whenStable();
    return button.isConnected;
  };

  it('a pantalla completa, pasa a la tecla de reproducir: el botón pulsado ya no está', async () => {
    fullscreen = document.body;
    for (const name of [INSTRUMENT_COMMON_CONTENT.help.close, text.discard]) {
      play.blur();
      expect(await press(name)).toBe(false);
      expect(document.activeElement, name).toBe(play);
    }
  });

  it('a pantalla completa, si pide confirmación, pasa a «Cancelar» sin parar antes en otro sitio', async () => {
    fullscreen = document.body;
    const focused = vi.fn();
    play.addEventListener('focus', focused);
    await press(text.recover);
    expect(document.activeElement?.textContent?.trim()).toBe(text.cancel);
    expect(focused).not.toHaveBeenCalled();
    await press(text.cancel);
    expect(document.activeElement).toBe(play);
  });

  it('en la página, ningún aviso se lleva el foco al instrumento', async () => {
    fullscreen = null;
    for (const name of [INSTRUMENT_COMMON_CONTENT.help.close, text.discard]) {
      expect(await press(name)).toBe(false);
      expect(document.activeElement, name).not.toBe(play);
    }
  });
});
