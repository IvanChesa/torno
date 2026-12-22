import { Component } from '@angular/core';
import { INTRO_CONTENT } from './intro.content';

/**
 * «La idea» (fase 11, la maqueta): el titular a la izquierda y, a la derecha, lo que es Torno en
 * tres párrafos. Solo texto: llega entero en el HTML prerenderizado.
 */
@Component({
  selector: 'trn-product-intro',
  template: `
    <div class="intro wrap">
      <h2 id="idea-titulo" class="display" data-aparece>
        <span class="kicker"
          ><span aria-hidden="true">01 / </span>{{ text.kicker
          }}<span class="visually-hidden">: </span></span
        >
        <span class="line">{{ text.title[0] }} </span><b class="line">{{ text.title[1] }}</b>
      </h2>
      <div class="intro__text">
        @for (paragraph of text.paragraphs; track $index) {
          <p data-aparece>{{ paragraph }}</p>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .intro {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: clamp(1.75rem, 6vw, 6rem);
    }

    .intro__text {
      display: grid;
      align-content: start;
      gap: var(--space-4);
    }

    p {
      max-inline-size: 46ch;
      font-size: var(--text-m);
    }

    @media (max-width: 53.74rem) {
      .intro {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ProductIntro {
  protected readonly text = INTRO_CONTENT;
}
