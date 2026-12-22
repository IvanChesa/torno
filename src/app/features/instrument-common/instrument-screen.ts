import { Component, computed, input } from '@angular/core';
import { menuWindow, type DisplayModel } from '../../instrument';

/** Filas del menú que caben en la pantalla a la vez (las de alrededor del cursor). */
const VISIBLE_ROWS = 4;
/** En el espejo del 3D (`compact`), dos: con el título y el estado, cuatro líneas siempre. */
const COMPACT_ROWS = 2;

/**
 * La pantalla del aparato (fósforo sobre negro): pinta el modelo de pantalla del instrumento. No es
 * una región viva: el resumen para los lectores de pantalla va aparte, con antirrebote.
 */
/** Espacio sin ruptura delante de cada separador «·». */
const keepSeparator = (text: string) => text.replaceAll(' · ', '\u00a0· ');

@Component({
  selector: 'trn-instrument-screen',
  host: { '[class.is-compact]': 'compact()' },
  template: `
    <div class="screen" [attr.data-mode]="display().mode">
      @if (display().title) {
        <p class="screen__title">{{ display().title }}</p>
      }
      @for (line of lines(); track $index) {
        <p class="screen__line">{{ line }}</p>
      }
      @if (rows().length > 0) {
        <ul class="screen__rows">
          @for (row of rows(); track row.label) {
            <li
              class="screen__row"
              [class.is-selected]="row.selected"
              [class.is-editing]="row.editing"
              [attr.aria-current]="row.selected ? 'true' : null"
            >
              <span>{{ row.label }}</span>
              @if (row.value) {
                <span class="screen__value">{{
                  row.editing ? '‹ ' + row.value + ' ›' : row.value
                }}</span>
              }
            </li>
          }
        </ul>
      }
      <p class="screen__status">{{ status() }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .screen {
      display: grid;
      align-content: start;
      gap: var(--space-1);
      min-block-size: 9.5rem;
      padding: var(--space-3) var(--space-4);
      border-radius: var(--radius-s);
      background: var(--color-screen);
      color: var(--color-phosphor);
      font-family: var(--font-mono);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      line-height: 1.5;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    /*
     * Encima del 3D, el espejo de su pantalla: siempre del mismo alto (cuatro líneas), para que al
     * abrir el menú el aparato no se mueva bajo el dedo. El marcador de la portada mide lo mismo.
     */
    :host(.is-compact) .screen {
      box-sizing: border-box;
      min-block-size: 0;
      block-size: var(--instrument-mirror-height);
      overflow: hidden;
    }

    /*
     * En el escritorio, una tira al pie del 3D: dos líneas, con el estado a la derecha de la primera.
     * El menú pone sus dos filas una al lado de la otra, y la ayuda, sus dos frases: con la tira más
     * alta, en «Controles» tapaba el pie de las teclas. Solo crece, hacia arriba, si algo no cabe.
     */
    @media (min-width: 48rem) and (min-height: 32.01rem) {
      :host(.is-compact) .screen {
        grid-template-columns: minmax(0, 1fr) auto;
        gap: 2px var(--space-5);
        min-block-size: var(--instrument-mirror-height);
        block-size: auto;
        padding-block: var(--space-2);
      }

      :host(.is-compact) .screen > * {
        grid-column: 1 / -1;
      }

      :host(.is-compact) .screen > :first-child {
        grid-area: 1 / 1;
      }

      :host(.is-compact) .screen > .screen__status {
        grid-area: 1 / 2;
        margin: 0;
        padding: 0;
      }

      :host(.is-compact) .screen__rows {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--space-5);
      }

      :host(.is-compact) [data-mode='text'] > .screen__line {
        grid-column: auto;
      }
    }

    p {
      margin: 0;
    }

    .screen__title {
      opacity: 0.8;
    }

    .screen__rows {
      display: grid;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .screen__row {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      padding-inline: var(--space-1);
    }

    .screen__row.is-selected {
      background: var(--color-phosphor);
      color: var(--color-screen);
    }

    .screen__status {
      margin-block-start: auto;
      padding-block-start: var(--space-1);
    }
  `,
})
export class InstrumentScreen {
  readonly display = input.required<DisplayModel>();
  /** Sin alto mínimo (el espejo de la pantalla encima del 3D). */
  readonly compact = input(false);
  /** Las líneas parten detrás del «·», nunca delante («CAPA 1 · BATERÍA ·» / «ALFAR»). */
  protected readonly lines = computed(() => this.display().lines.map(keepSeparator));
  protected readonly status = computed(() => keepSeparator(this.display().status));

  /** Las filas visibles: una ventana alrededor de la elegida (la misma que la del 3D). */
  protected readonly rows = computed(() =>
    menuWindow(this.display().rows, this.compact() ? COMPACT_ROWS : VISIBLE_ROWS),
  );
}
