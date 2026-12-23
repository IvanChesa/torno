import { Component } from '@angular/core';
import { SHOWCASE_CONTENT } from './showcase.content';

/**
 * La banda azul (fase 11, la maqueta): el aparato visto desde arriba, que flota despacio, y el sello
 * que gira en la esquina. Los dos movimientos son decorativos y se paran con movimiento reducido o
 * «Pausar movimiento» (base.css); el sello no está en el móvil.
 */
@Component({
  selector: 'trn-showcase',
  template: `
    <div class="showcase wrap">
      <h2 id="lados-titulo" class="display" data-aparece>
        <span class="kicker">{{ text.kicker }}<span class="visually-hidden">: </span></span>
        <span class="line">{{ text.title[0] }} </span><b class="line">{{ text.title[1] }}</b>
      </h2>
      <svg class="badge" viewBox="0 0 132 132" aria-hidden="true">
        <g class="badge__spin">
          <circle cx="66" cy="66" r="64" class="badge__ring" />
          <path id="trn-sello" d="M66 66m-48 0a48 48 0 1 1 96 0a48 48 0 1 1-96 0" fill="none" />
          <text class="badge__text">
            <textPath href="#trn-sello">{{ text.badge }}</textPath>
          </text>
        </g>
      </svg>
      <!--
        La imagen, al verse (no en la primera visita: Chromium carga las «lazy» que quedan a menos de
        unos 1250 px). Mientras, su hueco, del mismo tamaño.
      -->
      <figure class="showcase__figure" data-aparece>
        @defer (on viewport) {
          <img
            class="showcase__image"
            [src]="text.image.src"
            [width]="text.image.width"
            [height]="text.image.height"
            [alt]="text.image.alt"
            loading="lazy"
            decoding="async"
          />
        } @placeholder {
          <div class="showcase__slot"></div>
        }
      </figure>
      <p class="showcase__caption label" data-aparece>
        @for (part of text.caption; track part) {
          <span>{{ part }}</span>
        }
      </p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .showcase {
      position: relative;
    }

    .kicker {
      color: var(--color-on-deep-muted);
    }

    h2 b {
      color: var(--color-on-deep-accent);
    }

    .showcase__figure {
      max-inline-size: 47.5rem;
      margin-inline: auto;
    }

    /* Fundida con el azul por los bordes (la imagen lleva el mismo fondo). */
    .showcase__image {
      inline-size: 100%;
      mask-image: radial-gradient(closest-side, #000 88%, transparent);
      animation: float var(--duration-float) ease-in-out infinite;
    }

    .showcase__slot {
      aspect-ratio: 1;
    }

    @keyframes float {
      50% {
        translate: 0 calc(-1 * var(--float-distance));
      }
    }

    .showcase__caption {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-2) var(--space-5);
      margin-block-start: var(--space-4);
      color: var(--color-on-deep-muted);
    }

    /* El sello: arriba a la derecha, girando despacio (26 s la vuelta). */
    .badge {
      position: absolute;
      inset-block-start: 0;
      inset-inline-end: var(--page-margin);
      inline-size: 8.25rem;
      block-size: 8.25rem;
      color: var(--color-on-deep);
    }

    /* En el modo de alto contraste la banda no es azul: el sello, con el color del texto. */
    @media (forced-colors: active) {
      .badge {
        color: CanvasText;
      }
    }

    .badge__spin {
      transform-origin: 66px 66px;
      animation: spin var(--duration-spin) linear infinite;
    }

    .badge__ring {
      fill: none;
      stroke: currentColor;
      stroke-width: 1;
    }

    .badge__text {
      fill: currentColor;
      font-family: var(--font-mono);
      font-size: 10.5px;
      font-weight: var(--weight-medium);
      letter-spacing: 0.18em;
      text-transform: uppercase;
    }

    @keyframes spin {
      to {
        transform: rotate(1turn);
      }
    }

    @media (max-width: 53.74rem) {
      .badge {
        display: none;
      }
    }
  `,
})
export class Showcase {
  protected readonly text = SHOWCASE_CONTENT;
}
