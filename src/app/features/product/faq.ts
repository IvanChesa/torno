import { Component } from '@angular/core';
import { FAQ_CONTENT } from './faq.content';

/**
 * Las preguntas frecuentes (PLAN fase 7; «Marfil», fase 11): un acordeón con `details` y `summary`
 * nativos, que se abre con el teclado y que los lectores de pantalla ya saben leer. Entre líneas,
 * como en la maqueta, con un «+» que gira al abrir.
 */
@Component({
  selector: 'trn-faq',
  template: `
    <div class="faq wrap">
      <h2 id="preguntas-titulo" class="display" data-aparece>
        <span class="kicker">{{ text.kicker }}<span class="visually-hidden">: </span></span>
        {{ text.title }}
      </h2>
      <div class="items" data-aparece>
        @for (item of text.items; track item.question; let first = $first) {
          <details [open]="first">
            <summary>{{ item.question }}</summary>
            <p>{{ item.answer }}</p>
          </details>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .faq {
      max-inline-size: 56.25rem;
    }

    h2 {
      margin-block-end: var(--space-7);
      font-size: clamp(2.75rem, 1.7rem + 4.4vw, 4.5rem);
    }

    details {
      border-block-end: 1px solid var(--color-line);
    }

    details:first-child {
      border-block-start: 1px solid var(--color-ink);
    }

    summary {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-5);
      min-block-size: var(--target-min);
      padding-block: var(--space-5);
      font-size: var(--text-m);
      font-weight: var(--weight-medium);
      cursor: pointer;
      list-style: none;
      transition: color var(--duration) var(--ease-out);
    }

    summary::-webkit-details-marker {
      display: none;
    }

    summary:hover {
      color: var(--color-accent-text);
    }

    /* La marca: un «+» que gira a «×» al abrir (solo transform), mudo para los lectores. */
    summary::after {
      content: '+';
      content: '+' / '';
      flex: none;
      font-size: 1.375rem;
      line-height: 1;
      transition: transform var(--duration) var(--ease-out);
    }

    details[open] summary::after {
      transform: rotate(45deg);
    }

    summary:focus-visible {
      outline-offset: calc(-1 * var(--focus-width));
    }

    details p {
      max-inline-size: var(--measure);
      padding-block-end: var(--space-5);
      color: var(--color-ink-soft);
    }
  `,
})
export class Faq {
  protected readonly text = FAQ_CONTENT;
}
