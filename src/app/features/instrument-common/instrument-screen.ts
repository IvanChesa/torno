import { Component, computed, input } from '@angular/core';
import { menuWindow, type DisplayModel } from '../../instrument';

/** Filas del menú a la vista: la elegida y la siguiente. */
const VISIBLE_ROWS = 2;

/** Espacio sin ruptura delante de cada separador «·». */
const keepSeparator = (text: string) => text.replaceAll(' · ', '\u00a0· ');

/**
 * La lectura de la pantalla del aparato (fase 11): lo que dice, en texto que se lee a cualquier
 * tamaño. Es una franja fina en su propia fila, entre el aparato y la barra: no tapa nada. La usan
 * el escenario 3D y el plato HTML. No es una región viva: el resumen para los lectores de pantalla
 * va aparte, con antirrebote.
 *
 * - Lo normal son el tempo, la capa elegida y el estado: en una línea si la barra va en una fila, y
 *   en dos si va en tres (el móvil y las columnas estrechas), con la capa en la segunda.
 * - El menú, las preguntas y la ayuda ocupan una línea más: el título y el estado y, debajo, las dos
 *   filas o la explicación.
 *
 * El sitio de esa línea de más está siempre guardado (`--stage-reading-height`): al abrir el menú no
 * se mueve ni el aparato ni la barra.
 */
@Component({
  selector: 'trn-instrument-screen',
  template: `
    <div class="reading" [attr.data-mode]="display().mode">
      @if (display().title) {
        <p class="title">{{ display().title }}</p>
      }
      @for (line of lines(); track $index) {
        <p class="line">{{ line }}</p>
      }
      @if (rows().length > 0) {
        <ul class="rows">
          @for (row of rows(); track row.label) {
            <li
              class="row"
              [class.is-selected]="row.selected"
              [attr.aria-current]="row.selected ? 'true' : null"
            >
              <span>{{ row.label }}</span>
              @if (row.value) {
                <span>{{ row.editing ? '‹ ' + row.value + ' ›' : row.value }}</span>
              }
            </li>
          }
        </ul>
      }
      <p class="status">{{ status() }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
      inline-size: min(100%, var(--stage-reading-width));
      min-block-size: var(--stage-reading-height);
    }

    .reading {
      display: flex;
      flex-wrap: wrap;
      gap: 2px var(--space-4);
      padding-block: var(--space-1);
      border-block: 1px solid var(--color-line-strong);
      color: var(--color-ink);
      font-family: var(--font-mono);
      font-size: var(--text-xs);
      font-variant-numeric: tabular-nums;
      line-height: 1.5;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }

    p {
      margin: 0;
      text-wrap: balance;
    }

    /* En la primera línea, lo primero a la izquierda y el estado a la derecha; lo demás, debajo. */
    .reading > * {
      flex: 1 0 100%;
      order: 2;
    }

    .reading > :first-child,
    .reading > .status {
      flex: 0 1 auto;
      order: 0;
    }

    .reading > .status {
      order: 1;
      margin-inline-start: auto;
      text-align: end;
    }

    .title {
      color: var(--color-ink-muted);
    }

    .rows {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    /* Las dos respuestas de una pregunta, una al lado de la otra. */
    [data-mode='confirm'] > .rows {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      column-gap: var(--space-4);
    }

    .row {
      display: flex;
      justify-content: space-between;
      gap: var(--space-3);
      padding-inline: var(--space-1);
    }

    .row.is-selected {
      background: var(--color-ink);
      color: var(--color-bg);
    }

    @media (forced-colors: active) {
      .row.is-selected {
        background: SelectedItem;
        color: SelectedItemText;
        forced-color-adjust: none;
      }
    }

    /* Donde la barra va en una fila (los mismos umbrales que StageToolbar), en una línea. */
    @media (min-width: 48rem) and (not ((orientation: landscape) and (max-height: 32rem))) {
      @container instrumento (min-width: 37.5rem) {
        [data-mode='main'] > .line {
          flex: 0 1 auto;
          order: 0;
        }

        /* El tempo reserva su texto más largo: la capa no baila al reproducir. */
        [data-mode='main'] > :first-child {
          min-inline-size: 20ch;
        }

        [data-mode='menu'] > .rows {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          column-gap: var(--space-4);
        }
      }
    }
  `,
})
export class InstrumentScreen {
  readonly display = input.required<DisplayModel>();
  /**
   * Las líneas parten detrás del «·», nunca delante («CAPA 1 · BATERÍA ·» / «ALFAR»). Las de la
   * ayuda son una frase partida para la pantalla de puntos: aquí va seguida.
   */
  protected readonly lines = computed(() => {
    const { mode, lines } = this.display();
    return (mode === 'text' ? [lines.join(' ')] : lines).map(keepSeparator);
  });
  protected readonly status = computed(() => keepSeparator(this.display().status));

  /** Las filas visibles: una ventana alrededor de la elegida (la misma que la del 3D). */
  protected readonly rows = computed(() => menuWindow(this.display().rows, VISIBLE_ROWS));
}
