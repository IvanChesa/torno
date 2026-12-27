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
describe('los avisos: el foco y la hoja de la pantalla completa', () => {
  const { recovery: text } = SESSION_CONTENT;
  const { close } = INSTRUMENT_COMMON_CONTENT.help;
  const state = signal(initialState());
  const engineState = signal<'ready' | 'standby'>('ready');
  const message = signal<ReturnType<SessionStore['message']>>(null);
  const recovery = signal<{ main: number; pending: null } | null>(null);
  const confirmRecover = signal<'main' | null>(null);
  const recover = vi.fn<() => void>();
  const lost = vi.fn<(options: FocusOptions) => void>();
  let fullscreen: Element | null;
  let fixture: ComponentFixture<InstrumentNotices>;
  let host: HTMLElement;

  beforeEach(async () => {
    fullscreen = document.body;
    state.set({ ...initialState(), help: true });
    engineState.set('ready');
    message.set(null);
    recovery.set({ main: 1_700_000_000_000, pending: null });
    confirmRecover.set(null);
    recover.mockReset();
    lost.mockReset();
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
            engineState,
            engineError: signal(null),
            needsGesture: signal(false),
            message,
            headphones: signal(false),
            missingSong: signal(null),
            busy: signal('idle'),
            confirmRecover,
            recovery,
            input: () => state.set(initialState()),
            recover,
            cancelRecover: () => confirmRecover.set(null),
            discardAutosave: () => recovery.set(null),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(InstrumentNotices);
    fixture.componentInstance.focusLost.subscribe(lost);
    host = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => Reflect.deleteProperty(document, 'fullscreenElement'));

  const button = (name: string) =>
    [...host.querySelectorAll('button')].find((each) => each.textContent?.trim() === name)!;

  /** Pulsa un botón con el foco puesto, como con el teclado. */
  const press = async (name: string) => {
    button(name).focus();
    button(name).click();
    await fixture.whenStable();
  };

  it('si un aviso se va con el botón que tenía el foco, avisa', async () => {
    for (const [i, name] of [close, text.discard].entries()) {
      await press(name);
      expect(button(name), name).toBeUndefined();
      expect(lost, name).toHaveBeenCalledTimes(i + 1);
    }
  });

  it('mientras el aviso sigue, el foco no se toca: recuperar tarda, y puede no salir', async () => {
    await press(text.recover);
    expect(document.activeElement).toBe(button(text.recover));
    message.set({ id: 1, tone: 'error', screen: '', text: 'Mientras grabas no se puede.' });
    await fixture.whenStable();
    expect(document.activeElement).toBe(button(text.recover));
    expect(lost).not.toHaveBeenCalled();
    recovery.set(null);
    await fixture.whenStable();
    expect(lost).toHaveBeenCalledOnce();
  });

  it('si el foco ya se había ido a otro sitio, ahí se queda', async () => {
    const other = document.createElement('button');
    host.before(other);
    await press(text.recover);
    other.focus();
    recovery.set(null);
    await fixture.whenStable();
    expect(document.activeElement).toBe(other);
    // O a ninguno, como al pulsar en un hueco; y la chuleta se cierra luego con «?».
    button(close).focus();
    button(close).blur();
    await fixture.whenStable();
    state.set(initialState());
    await fixture.whenStable();
    expect(button(close)).toBeUndefined();
    expect(document.activeElement).toBe(document.body);
    expect(lost).not.toHaveBeenCalled();
    other.remove();
  });

  it('si pide confirmación, pasa a «Cancelar», y al cancelar vuelve a la pregunta', async () => {
    recover.mockImplementation(() => confirmRecover.set('main'));
    await press(text.recover);
    expect(document.activeElement).toBe(button(text.cancel));
    await press(text.cancel);
    expect(document.activeElement).toBe(button(text.recover));
    expect(lost).not.toHaveBeenCalled();
  });

  it('en la página tampoco se pierde; con un toque, sin desplazarla', async () => {
    fullscreen = null;
    recover.mockImplementation(() => confirmRecover.set('main'));
    await press(text.recover);
    await press(text.cancel);
    expect(document.activeElement).toBe(button(text.recover));
    expect(lost).not.toHaveBeenCalled();
    for (const [name, visible] of [
      [close, true],
      [text.discard, false],
    ] as const) {
      vi.spyOn(button(name), 'matches').mockReturnValue(visible);
      await press(name);
      expect(lost, name).toHaveBeenLastCalledWith({ preventScroll: !visible });
    }
    expect(lost).toHaveBeenCalledTimes(2);
  });

  it('un aviso nuevo sube la hoja hasta él, aunque ya hubiera otro; uno que ya estaba, no', async () => {
    const error = { id: 1, tone: 'error', screen: 'NO SE PUEDE', text: 'No se puede.' } as const;
    /** Con la hoja desplazada, cambia algo y dice dónde queda. */
    const after = async (change: () => void) => {
      host.scrollTop = 40;
      change();
      await fixture.whenStable();
      return host.scrollTop;
    };
    expect(await after(() => engineState.set('standby'))).toBe(0);
    expect(await after(() => message.set(error))).toBe(0);
    // El mismo, a los 3 s, sin su rótulo de la pantalla; y lo que se va.
    expect(await after(() => message.set({ ...error, screen: '' }))).toBe(40);
    expect(await after(() => engineState.set('ready'))).toBe(40);
    expect(await after(() => message.set(null))).toBe(40);
    // Los que no son errores solo salen en la pantalla del aparato.
    expect(await after(() => message.set({ ...error, id: 2, tone: 'info' }))).toBe(40);
    expect(await after(() => message.set({ ...error, id: 3 }))).toBe(0);
  });
});
