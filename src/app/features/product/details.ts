import { Component, input } from '@angular/core';
import { DETAILS_CONTENT } from './details.content';

/**
 * «Los detalles» (PLAN fase 7; «Marfil», fase 11): tres columnas con su número, como en la maqueta,
 * y «Despiezar el instrumento», que lleva la página al 3D y le pide la vista despiezada. Sin el 3D
 * no hay piezas que separar: lo dice en lugar del botón.
 *
 * El clic de «Despiezar el instrumento» lo atiende la portada (como «Ver en el instrumento» de la
 * guía): la sección se hidrata al verse, y un clic en plena hidratación se perdía (fase 8).
 */
@Component({
  selector: 'trn-details',
  template: `
    <div class="wrap">
      <h2 id="detalles-titulo" class="display" data-aparece>
        <span class="kicker"
          ><span aria-hidden="true">03 / </span>{{ text.kicker
          }}<span class="visually-hidden">: </span></span
        >
        <span class="line">{{ text.title[0] }} </span><b class="line">{{ text.title[1] }}</b>
      </h2>
      <ol class="columns" role="list">
        @for (column of text.columns; track column.title; let i = $index) {
          <li class="column" data-aparece>
            <span class="column__number" aria-hidden="true">{{ pad(i) }}</span>
            <h3>{{ column.title }}</h3>
            <p>{{ column.text }}</p>
            <p class="label column__caption">{{ column.caption }}</p>
          </li>
        }
      </ol>
      @if (explodable()) {
        <p class="explode" data-aparece>
          <!-- data-despiezar: lo atiende la portada (isExplodeRequest, en guide-target.ts). -->
          <button type="button" class="button button--secondary" data-despiezar>
            {{ text.explode }}
          </button>
        </p>
      } @else {
        <p class="explode note">{{ text.noExplode }}</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .columns {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      margin-block-start: var(--space-8);
      padding: 0;
      list-style: none;
    }

    .column {
      padding-inline: clamp(1rem, 2.4vw, 2.125rem);
      border-inline-start: 1px solid var(--color-line-strong);
    }

    .column:first-child {
      padding-inline-start: 0;
      border-inline-start: 0;
    }

    .column__number {
      display: block;
      color: var(--color-accent-text);
      font-family: var(--font-display);
      font-size: var(--text-figure-l);
      font-weight: var(--weight-display);
      line-height: 1;
    }

    h3 {
      margin-block: var(--space-5) var(--space-2);
    }

    p {
      font-size: var(--text-s);
    }

    .column__caption {
      margin-block-start: var(--space-4);
      color: var(--color-ink-muted);
      font-size: var(--text-label);
    }

    .explode {
      margin-block-start: var(--space-8);
    }

    .note {
      color: var(--color-ink-muted);
    }

    @media (max-width: 53.74rem) {
      .columns {
        grid-template-columns: minmax(0, 1fr);
      }

      .column,
      .column:first-child {
        padding: var(--space-6) 0;
        border-inline-start: 0;
        border-block-start: 1px solid var(--color-line-strong);
      }

      .column:first-child {
        border-block-start: 0;
      }
    }
  `,
})
export class Details {
  /** Hay un 3D que despiezar (sin `?sin3d=1` y con WebGL). */
  readonly explodable = input(true);

  protected readonly text = DETAILS_CONTENT;

  /** El número de cada columna, con dos cifras («01»). */
  protected pad(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
