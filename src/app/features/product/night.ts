import { Component } from '@angular/core';
import { NIGHT_CONTENT } from './night.content';

/**
 * La noche (fase 11, la maqueta): el aparato en una mesa, de noche, a todo el ancho, con el texto a
 * la izquierda sobre un degradado que lo deja leer (AA medido sobre el color de la noche). En el
 * móvil, la imagen arriba y el texto debajo, sin degradado.
 */
@Component({
  selector: 'trn-night',
  template: `
    <!--
      La imagen, al verse (no en la primera visita). Mientras, la noche sola: ocupa lo mismo, porque
      la caja tiene su alto mínimo y, en el móvil, el hueco la proporción de la imagen.
    -->
    @defer (on viewport) {
      <img
        class="night__image"
        [src]="text.image.src"
        [width]="text.image.width"
        [height]="text.image.height"
        [alt]="text.image.alt"
        loading="lazy"
        decoding="async"
      />
    } @placeholder {
      <div class="night__image night__slot"></div>
    }
    <div class="night__copy wrap">
      <h2 id="noche-titulo" class="display" data-aparece>
        <span class="kicker">{{ text.kicker }}<span class="visually-hidden">: </span></span>
        <span class="line">{{ text.title[0] }} </span><span class="line">{{ text.title[1] }}</span>
      </h2>
      <p data-aparece>{{ text.text }}</p>
    </div>
  `,
  styles: `
    :host {
      position: relative;
      display: flex;
      align-items: center;
      min-block-size: clamp(28.75rem, 62.5vw, 48.75rem);
      overflow: hidden;
    }

    .night__image {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
      object-position: 100% 60%;
    }

    /* El texto se lee sobre la noche: el degradado la oscurece por la izquierda. */
    :host::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(
        90deg,
        color-mix(in srgb, var(--color-night) 95%, transparent) 0%,
        color-mix(in srgb, var(--color-night) 80%, transparent) 30%,
        transparent 52%
      );
    }

    .night__copy {
      position: relative;
      z-index: 1;
      padding-block: var(--space-9);
    }

    h2 {
      font-size: clamp(2.75rem, 1.6rem + 3.6vw, 4.75rem);
    }

    .kicker {
      color: var(--color-on-night-muted);
    }

    p {
      max-inline-size: 30ch;
      margin-block-start: var(--space-5);
      color: var(--color-on-night-muted);
      font-size: var(--text-lead);
    }

    @media (max-width: 53.74rem) {
      :host {
        display: block;
        min-block-size: 0;
      }

      :host::after {
        display: none;
      }

      .night__image {
        position: static;
        block-size: auto;
        aspect-ratio: 16 / 10;
      }

      .night__copy {
        padding-block: var(--space-7) var(--space-8);
      }
    }
  `,
})
export class Night {
  protected readonly text = NIGHT_CONTENT;
}
