import {
  afterNextRender,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { OfflineApp } from '../../core/offline-app';
import { CONTROLS, control, shortcutFor, type ControlId, type ControlSpec } from '../../instrument';
import { SessionStore } from '../../state';
import { FIRST_LOOP_TEXT_ID, FirstLoopProgress } from './first-loop-progress';
import { INSTRUMENT_COMMON_CONTENT } from './instrument-common.content';
import { InstrumentNotices } from './instrument-notices';

/** «Acercarse» con la vista: el instrumento está a media pantalla de entrar en ella. */
const APPROACH_MARGIN = '50% 0px';
/** Lo más que se espera a que el navegador esté libre para preparar la primera reproducción. */
const IDLE_TIMEOUT_MS = 2000;

/** El `id` de la pista (lo que hace cada gesto) de un control, para su `aria-describedby`. */
export function controlHintId(id: ControlId): string {
  return `trn-pista-${id}`;
}

/**
 * Lo común a los dos instrumentos, el 3D y el HTML (PLAN §4.7):
 * - el grupo con su nombre y las pistas de cada control (con la guía de la primera visita abierta, su
 *   texto es la descripción del grupo: un lector de pantalla lo dice al entrar);
 * - los atajos con el foco dentro (las teclas que no ha usado el control);
 * - los avisos y la región viva;
 * - los selectores de archivos (una sesión o una canción), que tienen que abrirse en el gesto;
 * - recuperar el autoguardado;
 * - guardar la web en este navegador en cuanto se toca, para poder tocar sin conexión (`OfflineApp`);
 * - preparar la primera reproducción en silencio al acercarse el puntero, el foco o la vista.
 *
 * Cada instrumento pone dentro lo suyo: la pantalla y el plato, o el escenario 3D.
 */
@Component({
  selector: 'trn-instrument-shell',
  imports: [InstrumentNotices],
  host: {
    '(pointerenter)': 'store.preload()',
    '(focusin)': 'store.preload()',
  },
  template: `
    <div
      class="instrument"
      data-audio-unlock
      role="group"
      [attr.aria-label]="text.label"
      [attr.aria-describedby]="guide.open() ? guideTextId : null"
      (keydown)="onKeydown($event)"
    >
      <ng-content />
      @for (spec of controls; track spec.id) {
        <span [id]="hintId(spec.id)" hidden>{{ spec.hint }}</span>
      }
    </div>

    <trn-instrument-notices (songSkipped)="focusPlay()" (focusLost)="onFocusLost($event)" />

    <p class="visually-hidden" aria-live="polite">{{ store.announcement() }}</p>
    <input
      #session
      type="file"
      accept=".torno,application/x-torno"
      class="visually-hidden"
      tabindex="-1"
      aria-hidden="true"
      [attr.aria-label]="text.fileInputLabel"
      (change)="onFile('session', $event)"
    />
    <input
      #song
      type="file"
      accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.opus"
      class="visually-hidden"
      tabindex="-1"
      aria-hidden="true"
      [attr.aria-label]="text.songInputLabel"
      (change)="onFile('song', $event)"
    />
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-4);
    }

    .instrument {
      display: grid;
      justify-items: center;
      gap: var(--space-5);
    }

    /*
     * El instrumento HTML va en un panel (DISENO.md §7.1): con el plato en --instrument-plate, los
     * rótulos y los controles cumplen AA (§2.1).
     */
    :host(.is-panel) .instrument {
      padding: var(--space-6) var(--space-4);
      border-radius: var(--radius-panel);
      background: var(--color-surface);
      color: var(--color-ink);
    }

    @media (max-width: 47.99rem) {
      :host(.is-panel) .instrument {
        padding: var(--space-4) 0 var(--space-5);
      }
    }
  `,
})
export class InstrumentShell {
  /** El foco de un aviso se queda sin sitio: «Reproducir» no se ve (el 3D, despiezado o girado). */
  readonly focusLost = output<FocusOptions>();

  protected readonly store = inject(SessionStore);
  protected readonly guide = inject(FirstLoopProgress);
  protected readonly guideTextId = FIRST_LOOP_TEXT_ID;
  protected readonly text = INSTRUMENT_COMMON_CONTENT;
  protected readonly controls = CONTROLS;
  protected readonly hintId = controlHintId;

  private readonly offline = inject(OfflineApp);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Lo que se está eligiendo es el archivo de la canción que le falta a la sesión. */
  private missingSong = false;
  private readonly sessionInput = viewChild.required<ElementRef<HTMLInputElement>>('session');
  private readonly songInput = viewChild.required<ElementRef<HTMLInputElement>>('song');

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.store.setFilePicker((kind) => {
        this.missingSong = kind === 'missing-song';
        const input = kind === 'session' ? this.sessionInput() : this.songInput();
        input.nativeElement.click();
      });
      void this.store.checkAutosave();
      void this.offline.resume();
      this.watchApproach(destroyRef);
    });
    destroyRef.onDestroy(() => this.store.setFilePicker(null));
    // Con el audio en marcha y sin grabar: quien solo mira la web no se la descarga entera. La
    // descarga llega algo después y puede coincidir con una toma (`OfflineApp`).
    effect(() => {
      if (this.store.engineState() === 'ready' && this.store.audio().recording === 'idle') {
        this.offline.enable();
      }
    });
  }

  /**
   * Acercarse al instrumento (PLAN §5, «Síntesis») es también verlo llegar: en el móvil no hay
   * puntero que se acerque, y el primer toque ya es el gesto. Cuando está a punto de entrar en
   * pantalla, la primera reproducción se prepara en silencio en cuanto el navegador está libre.
   */
  private watchApproach(destroyRef: DestroyRef): void {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        if (typeof requestIdleCallback === 'function') {
          requestIdleCallback(() => this.store.preload(), { timeout: IDLE_TIMEOUT_MS });
        } else {
          setTimeout(() => this.store.preload());
        }
      },
      { rootMargin: APPROACH_MARGIN },
    );
    observer.observe(this.host.nativeElement);
    destroyRef.onDestroy(() => observer.disconnect());
  }

  protected onFile(kind: 'session' | 'song', event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (kind === 'session') {
      void this.store.openFile(file);
    } else if (this.missingSong) {
      this.store.findMissingSong(file);
      this.focusPlay();
    } else {
      this.store.openSong(file);
      // Elegido desde «Poner una canción»; desde el menú del aparato, el foco sigue en el dial.
      if (document.activeElement?.closest('[data-sin-atajos]')) this.focusPlay();
    }
  }

  /**
   * El foco, a «Reproducir», que es lo que toca ahora: al irse un aviso con el botón que lo tenía, o
   * con una canción recién puesta (desde ahí valen los atajos, y Espacio la pausa).
   */
  focusPlay(options?: FocusOptions): void {
    this.host.nativeElement.querySelector<HTMLElement>('[data-control="play"]')?.focus(options);
  }

  protected onFocusLost(options: FocusOptions): void {
    this.focusPlay(options);
    if (document.activeElement === document.body) this.focusLost.emit(options);
  }

  /**
   * Atajos con el foco dentro del grupo de controles (las teclas que no ha usado el control). Los
   * botones de los avisos quedan fuera: ahí Espacio e Intro los pulsan, como a cualquier botón. Los
   * de la barra del escenario 3D, también (llevan `data-sin-atajos`).
   */
  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (target?.closest('[data-sin-atajos]')) return;
    const id = target?.closest<HTMLElement>('[data-control]')?.dataset['control'] as
      ControlId | undefined;
    const focused: ControlSpec | null = id ? control(id) : null;
    const shortcut = shortcutFor(event, focused);
    if (!shortcut) return;
    event.preventDefault();
    switch (shortcut.type) {
      case 'play':
      case 'record':
      case 'undo':
        this.store.input({ type: 'press', control: shortcut.type, at: event.timeStamp });
        return;
      case 'select':
        this.store.input({ type: 'select', layer: shortcut.layer });
        return;
      case 'select-song':
        this.store.input({ type: 'select-song' });
        return;
      case 'help':
        this.store.input({ type: 'toggle-help' });
        return;
    }
  }
}
