import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
  initialState,
  type InstrumentLayerStatus,
  type InstrumentState,
  type InstrumentStatus,
} from '../../instrument';
import { SessionStore } from '../../state';
import { FirstLoopGuide } from './first-loop';
import { FIRST_LOOP_AWAY, FIRST_LOOP_CONTENT, FIRST_LOOP_CUES } from './first-loop.content';
import { FirstLoopProgress } from './first-loop-progress';

// La guía «Tu primer bucle» en Angular: cuándo sale, cuándo pasa de paso y qué recuerda. Las reglas
// de cada paso, en `instrument/first-loop.spec.ts`; con el instrumento de verdad, en
// `e2e/first-loop.spec.ts`.

const EMPTY: InstrumentLayerStatus = {
  hasContent: false,
  source: 'empty',
  soundId: '',
  pending: false,
  undo: 0,
  redo: 0,
  lengthBeats: 0,
  positionBeats: 0,
};

describe('«Tu primer bucle»', () => {
  const root = document.documentElement;
  const state = signal<InstrumentState>(initialState());
  const audio = signal<InstrumentStatus>({
    transport: 'stopped',
    recording: 'idle',
    recordLayer: -1,
    standby: false,
    layers: [EMPTY, EMPTY, EMPTY, EMPTY],
    song: null,
    songLoading: null,
  });
  const stopped = audio();

  beforeEach(() => {
    localStorage.clear();
    root.setAttribute('data-guia', '');
    state.set(initialState());
    audio.set(stopped);
    TestBed.configureTestingModule({
      providers: [{ provide: SessionStore, useValue: { state, audio } }],
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    root.removeAttribute('data-guia');
    localStorage.clear();
  });

  const play = () => audio.update((now) => ({ ...now, transport: 'playing' }));

  describe('el progreso', () => {
    it('sale con la marca del documento (la del script de index.html), y sin ella no', () => {
      expect(TestBed.inject(FirstLoopProgress).open()).toBe(true);
      TestBed.resetTestingModule();
      root.removeAttribute('data-guia');
      TestBed.configureTestingModule({
        providers: [{ provide: SessionStore, useValue: { state, audio } }],
      });
      const progress = TestBed.inject(FirstLoopProgress);
      expect(progress.open()).toBe(false);
      // Cerrada, no señala nada.
      expect(progress.control()).toBeNull();
    });

    it('con el gesto hecho, lo que dice no cambia hasta el paso siguiente', () => {
      const progress = TestBed.inject(FirstLoopProgress);
      expect(progress.control()).toBe('play');
      play();
      expect(progress.done()).toBe(true);
      expect(progress.cue().id).toBe('play-first');
      // Mirarla no la gasta; pasar de paso, sí.
      expect(localStorage.getItem('torno.guia')).toBeNull();
      progress.next();
      expect(progress.index()).toBe(1);
      expect(progress.control()).toBe('main');
      expect(localStorage.getItem('torno.guia')).toBe('vista');
    });

    it('al cerrarla deja de señalar y lo recuerda; relanzada, empieza otra vez y pide el foco', () => {
      const progress = TestBed.inject(FirstLoopProgress);
      progress.close();
      expect(progress.open()).toBe(false);
      expect(progress.control()).toBeNull();
      expect(root.hasAttribute('data-guia')).toBe(false);
      expect(localStorage.getItem('torno.guia')).toBe('vista');
      play();
      progress.restart();
      expect(progress.open()).toBe(true);
      expect(progress.focusWanted()).toBe(true);
      // Ya suena: reproducir está hecho.
      expect(progress.index()).toBe(1);
      progress.focused();
      expect(progress.focusWanted()).toBe(false);
    });

    it('sin almacenamiento se cierra igual', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new DOMException('Lleno', 'QuotaExceededError');
      });
      const progress = TestBed.inject(FirstLoopProgress);
      expect(() => progress.close()).not.toThrow();
      expect(progress.open()).toBe(false);
    });
  });

  describe('la fila', () => {
    const cue = (fixture: ComponentFixture<FirstLoopGuide>) =>
      element(fixture).querySelector('.cue p:last-child')?.textContent?.trim();
    const element = (fixture: ComponentFixture<FirstLoopGuide>) =>
      fixture.nativeElement as HTMLElement;
    const buttons = (fixture: ComponentFixture<FirstLoopGuide>) =>
      [...element(fixture).querySelectorAll('button')].map((button) => button.textContent?.trim());

    it('con el gesto hecho, pasa sola al paso siguiente al cabo de un momento', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      try {
        const fixture = TestBed.createComponent(FirstLoopGuide);
        TestBed.tick();
        expect(cue(fixture)).toBe(FIRST_LOOP_CUES['play-first'](1).join(''));
        play();
        TestBed.tick();
        vi.advanceTimersByTime(500);
        TestBed.tick();
        // Se ve el paso hecho: su tramo se llena.
        expect(element(fixture).querySelectorAll('.is-done')).toHaveLength(1);
        expect(element(fixture).textContent).toContain('1 de 5');
        vi.advanceTimersByTime(500);
        TestBed.tick();
        expect(element(fixture).textContent).toContain('2 de 5');
      } finally {
        vi.useRealTimers();
      }
    });

    it('si su control no se ve en el 3D, dice cómo verlo; en cuanto se ve, sigue donde iba', () => {
      const fixture = TestBed.createComponent(FirstLoopGuide);
      fixture.componentRef.setInput('away', true);
      TestBed.tick();
      expect(cue(fixture)).toBe(FIRST_LOOP_AWAY.join(''));
      expect(element(fixture).textContent).toContain('1 de 5');
      fixture.componentRef.setInput('away', false);
      TestBed.tick();
      expect(cue(fixture)).toBe(FIRST_LOOP_CUES['play-first'](1).join(''));
    });

    it('«Saltar paso» llega al final y ahí desaparece: el foco pasa a «Cerrar»', () => {
      const fixture = TestBed.createComponent(FirstLoopGuide);
      TestBed.tick();
      document.body.append(element(fixture));
      expect(buttons(fixture)).toEqual([FIRST_LOOP_CONTENT.skip, FIRST_LOOP_CONTENT.close]);
      for (let i = 0; i < 5; i++) {
        const [skip] = element(fixture).querySelectorAll('button');
        skip!.focus();
        skip!.click();
        TestBed.tick();
      }
      expect(buttons(fixture)).toEqual([FIRST_LOOP_CONTENT.close]);
      expect(document.activeElement?.textContent?.trim()).toBe(FIRST_LOOP_CONTENT.close);
      expect(cue(fixture)).toBe(FIRST_LOOP_CUES['end-empty'](1).join(''));
    });

    it('Esc la cierra', () => {
      const fixture = TestBed.createComponent(FirstLoopGuide);
      TestBed.tick();
      element(fixture).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(TestBed.inject(FirstLoopProgress).open()).toBe(false);
    });
  });

  describe('los textos', () => {
    const all = Object.values(FIRST_LOOP_CUES).map((text) => text(3));

    it('caben en dos líneas de escritorio y en tres del móvil, y destacan una cosa', () => {
      for (const parts of all) {
        const text = parts.join('');
        expect(text.length, text).toBeLessThanOrEqual(125);
        expect(text, text).toMatch(/^[A-ZÁÉÍÓÚ].*\.$/);
        expect(parts[1].trim(), text).not.toBe('');
      }
    });

    // Cuando Iván los dé por buenos, esto pasa a `true` (como en las fases 7 y 11).
    it('están pendientes de revisar', () => {
      expect(FIRST_LOOP_CONTENT.reviewed).toBe(false);
    });
  });
});
