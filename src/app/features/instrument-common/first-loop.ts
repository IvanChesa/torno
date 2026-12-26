import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  viewChild,
} from '@angular/core';
import type { ControlId } from '../../instrument';
import { FIRST_LOOP_AWAY, FIRST_LOOP_CONTENT, FIRST_LOOP_CUES } from './first-loop.content';
import { FIRST_LOOP_TEXT_ID, FirstLoopProgress } from './first-loop-progress';

/** Lo que se ve el paso hecho antes de pasar al siguiente. */
const DONE_MS = 900;

/**
 * «Tu primer bucle» (PLAN fase 13.a): una fila más debajo del aparato, entre la lectura y la barra
 * (en el plato, bajo la lectura). Está en el flujo de la página: no tapa ningún control. Dice un paso
 * cada vez y avanza sola con el gesto; el control que toca lo señalan el 3D (su anillo de luz,
 * `StageControls`) y el plato (`data-guiado`).
 *
 * - Cinco tramos dicen por dónde va: el del paso, en tinta, pasa a cobalto al hacer el gesto.
 * - «Saltar paso» y «Cerrar» (también con Esc). Al cerrarla, el foco no se pierde: pasa al control
 *   que señalaba.
 * - En voz: su texto es la descripción del instrumento (se oye al entrar en él) y una región viva
 *   (`polite`), así que se oye al cambiar. El paso y la frase van aparte: si solo cambia la frase,
 *   solo se lee ella, y entera (`aria-atomic`).
 *
 * Lleva `data-sin-atajos`: dentro del instrumento, Espacio e Intro pulsan sus botones.
 */
@Component({
  selector: 'trn-first-loop',
  host: { 'data-sin-atajos': '', '(keydown.escape)': 'close()' },
  template: `
    <section
      #panel
      class="guide"
      tabindex="-1"
      aria-labelledby="trn-guia-titulo"
      [attr.aria-describedby]="textId"
    >
      <div class="track" aria-hidden="true">
        @for (step of steps; track step) {
          <span
            [class.is-current]="step === guide.index()"
            [class.is-done]="step < filled()"
          ></span>
        }
      </div>
      <h2 id="trn-guia-titulo">{{ text.title }}</h2>
      <p class="count" aria-hidden="true">{{ count() }}</p>
      <div class="cue" [id]="textId" aria-live="polite">
        <p class="visually-hidden">{{ spokenStep() }}</p>
        <p aria-atomic="true">
          {{ cue()[0] }}<strong>{{ cue()[1] }}</strong
          >{{ cue()[2] }}
        </p>
      </div>
      <div class="actions">
        @if (!guide.ended()) {
          <button #skip type="button" (click)="next()">{{ text.skip }}</button>
        }
        <button #closeButton type="button" [attr.aria-label]="text.closeLabel" (click)="close()">
          {{ text.close }}
        </button>
      </div>
    </section>
  `,
  styles: `
    :host {
      container: guia / inline-size;
      display: block;
      inline-size: min(100%, var(--stage-reading-width));
      min-block-size: var(--stage-guide-height);
    }

    .guide {
      display: grid;
      grid-template: 'track track track' auto 'title count actions' auto 'cue cue cue' auto / auto 1fr auto;
      align-items: center;
      column-gap: var(--space-3);
    }

    .track {
      grid-area: track;
      display: grid;
      grid-auto-flow: column;
      grid-auto-columns: 1fr;
      align-items: end;
      gap: var(--space-1);
      block-size: 3px;
    }

    /* Bordes y no fondos: se ven también con los colores forzados del sistema. */
    .track span {
      border-block-end: 1px solid var(--color-line-strong);
    }

    .track .is-current {
      border-block-end: 3px solid var(--color-ink);
    }

    .track .is-done {
      border-block-end: 3px solid var(--color-accent);
    }

    /* Con ellos, el paso de ahora y los hechos serían del mismo. */
    @media (forced-colors: active) {
      .track .is-current {
        border-color: Highlight;
      }
    }

    h2,
    .count {
      font-family: var(--font-mono);
      font-size: var(--text-label);
      font-weight: var(--weight-medium);
      line-height: var(--leading-text);
      letter-spacing: var(--tracking-label);
      text-transform: uppercase;
    }

    .count {
      color: var(--color-ink-muted);
    }

    .cue {
      grid-area: cue;
      line-height: 1.5;
    }

    .actions {
      grid-area: actions;
      display: flex;
      gap: var(--space-4);
    }

    button {
      min-inline-size: var(--target-min);
      min-block-size: var(--target-min);
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-ink);
      font-size: var(--text-s);
      text-decoration: underline var(--color-accent) 0.08em;
      text-underline-offset: 0.2em;
      cursor: pointer;
    }

    button:hover {
      text-decoration-color: currentColor;
    }

    /* Donde no caben el título y los botones (320 px, o al lado del aparato con el móvil tumbado). */
    @container guia (width < 20.5rem) {
      h2 {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }

      .count {
        grid-column: 1 / span 2;
      }
    }
  `,
})
export class FirstLoopGuide {
  /** El control que señala no se ve desde donde está la cámara del 3D: dice cómo verlo. */
  readonly away = input(false);

  protected readonly guide = inject(FirstLoopProgress);
  protected readonly text = FIRST_LOOP_CONTENT;
  protected readonly textId = FIRST_LOOP_TEXT_ID;
  protected readonly steps = Array.from({ length: this.guide.total }, (_, i) => i);

  /** Los tramos llenos: los pasos de antes y, con el gesto hecho, el de ahora. */
  protected readonly filled = computed(() => this.guide.index() + (this.guide.done() ? 1 : 0));
  protected readonly count = computed(() => (this.guide.ended() ? '' : this.step('count')));
  protected readonly spokenStep = computed(() => (this.guide.ended() ? '' : this.step('step')));
  protected readonly cue = computed(() => {
    const { id, layer } = this.guide.cue();
    return this.away() ? FIRST_LOOP_AWAY : FIRST_LOOP_CUES[id](layer);
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly skip = viewChild<ElementRef<HTMLElement>>('skip');
  private readonly closeButton = viewChild.required<ElementRef<HTMLElement>>('closeButton');

  constructor() {
    // El paso hecho se ve un momento y llega el siguiente.
    effect((onCleanup) => {
      if (!this.guide.done()) return;
      const timer = setTimeout(() => this.next(), DONE_MS);
      onCleanup(() => clearTimeout(timer));
    });
    // Relanzada desde la chuleta: el foco pasa a la guía (el botón que se pulsó ya no está), ya
    // pintada. Sin `afterRenderEffect`, que sube 1,8 kB el JavaScript inicial.
    const injector = inject(Injector);
    effect(() => {
      if (!this.guide.focusWanted()) return;
      const focus = () => {
        this.panel().nativeElement.focus();
        this.guide.focused();
      };
      afterNextRender({ write: focus }, { injector });
    });
  }

  protected next(): void {
    // En el final, «Saltar paso» ya no está: el foco pasa a «Cerrar».
    const focused = this.skip()?.nativeElement === document.activeElement;
    this.guide.next();
    if (focused && this.guide.ended()) this.closeButton().nativeElement.focus();
  }

  protected close(): void {
    const { control } = this.guide.cue();
    const focused = this.host.contains(document.activeElement);
    this.guide.close();
    if (focused) this.returnFocus(control ?? 'play');
  }

  /** El foco, al control que señalaba o, si no se ve en este encuadre, al primero que se vea. */
  private returnFocus(id: ControlId): void {
    const instrument = this.host.closest('.instrument');
    const controls = instrument?.querySelectorAll<HTMLElement>('[data-control]') ?? [];
    const wanted = instrument?.querySelector<HTMLElement>(`[data-control="${id}"]`);
    for (const element of [wanted, ...controls]) {
      element?.focus({ preventScroll: true });
      if (element && document.activeElement === element) return;
    }
  }

  private step(kind: 'count' | 'step'): string {
    return this.text[kind](this.guide.index() + 1, this.guide.total);
  }
}
