import { Component } from '@angular/core';
import { NIGHT_CONTENT } from './night.content';

/**
 * La noche (fase 11, la maqueta): el aparato en una mesa, de noche, con el texto a la izquierda. La
 * imagen va pegada a la derecha y su lado izquierdo, que es mesa, se funde con la noche: el texto se
 * lee ahí, sin pisar el aparato (segunda revisión de estrategia, punto 4). En el móvil, la imagen
 * arriba y el texto debajo, sin degradado.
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
    /*
     * El ancho de la imagen: con el 88 %, la esquina del aparato (a un tercio de la imagen) queda a la
     * derecha del titular a cualquier ancho. El alto de la sección, el suyo (16:10): no se recorta.
     */
    :host {
      --night-image: max(62%, min(88%, 80rem));
      position: relative;
      display: flex;
      align-items: center;
      min-block-size: clamp(28.75rem, 55vw, 48.75rem);
      overflow: hidden;
    }

    .night__image {
      position: absolute;
      inset-block: 0;
      inset-inline-end: 0;
      inline-size: var(--night-image);
      block-size: 100%;
      object-fit: cover;
      object-position: 100% 60%;
    }

    /* El lado izquierdo de la imagen se funde con la noche, y acaba antes de llegar al aparato. */
    :host::after {
      content: '';
      position: absolute;
      inset: 0;
      background: linear-gradient(
        90deg,
        var(--color-night) calc(100% - var(--night-image)),
        color-mix(in srgb, var(--color-night) 70%, transparent)
          calc(100% - 0.8 * var(--night-image)),
        transparent calc(100% - 0.6 * var(--night-image))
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
      max-inline-size: 24ch;
      margin-block-start: var(--space-5);
      color: var(--color-on-night-muted);
      font-size: var(--text-lead);
      text-wrap: balance;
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
        inline-size: 100%;
        block-size: auto;
        aspect-ratio: 16 / 10;
      }

      .night__copy {
        padding-block: var(--space-7) var(--space-8);
      }

      p {
        max-inline-size: 30ch;
      }
    }
  `,
})
export class Night {
  protected readonly text = NIGHT_CONTENT;
}
