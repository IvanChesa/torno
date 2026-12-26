import { Component, input } from '@angular/core';
import { INSTRUMENT_COMMON_CONTENT } from '../instrument-common/instrument-common.content';
import { STAGE_POSTER } from './stage-poster';

/**
 * El marcador del instrumento 3D: ocupa lo mismo que él (la caja con el póster, la lectura de la
 * pantalla, la guía si es la primera visita —el documento lleva `data-guia`, `FirstLoopProgress`—, la
 * barra y la línea del autoguardado), para que al llegar no se mueva nada. Lo usa la
 * portada mientras se cargan el instrumento y sus trozos (sin cargar nada del escenario: va en el
 * trozo de la portada). Desde la fase 8 el 3D llega tarde (con un gesto o con la página quieta), y
 * lo que no reservaba (esa línea: 60 px en el escritorio y 83 en el móvil) movía la página.
 */
@Component({
  selector: 'trn-stage-placeholder',
  template: `
    <div class="box">
      <!--
        Un <img> sin NgOptimizedImage: la directiva entra en el trozo común del bundle inicial
        (esbuild reparte por módulos) y lo pasaba de 300 kB. Los pósteres no la necesitan.
      -->
      <picture>
        <source
          [attr.media]="poster.mobileMedia"
          [attr.srcset]="poster.mobile.src"
          [attr.width]="poster.mobile.width"
          [attr.height]="poster.mobile.height"
        />
        <img
          [src]="poster.src"
          [width]="poster.width"
          [height]="poster.height"
          [alt]="alt()"
          fetchpriority="high"
          decoding="async"
        />
      </picture>
    </div>
    <div class="reading"></div>
    <div class="guide"></div>
    <div class="bar"></div>
    <!--
      El sitio de la línea del autoguardado (InstrumentNotices), con su mismo texto y sus mismos
      estilos para que ocupe lo mismo a cualquier ancho; invisible y fuera del árbol de accesibilidad
      (aún no hay nada que borrar).
    -->
    <p class="autosave" aria-hidden="true">
      {{ autosave.note }} <span class="link-button">{{ autosave.clear }}</span>
    </p>
  `,
  styles: `
    :host {
      --stage-width: min(100%, max(var(--stage-min-width), (100svh - 16rem) * 1.25));
      display: grid;
      justify-items: center;
      gap: var(--space-2);
    }

    .box {
      inline-size: var(--stage-width);
      aspect-ratio: 5 / 4;
    }

    /* La lectura (InstrumentScreen): su sitio y sus dos líneas, con una fila de texto menos. */
    .reading {
      inline-size: min(100%, var(--stage-reading-width));
      block-size: var(--stage-reading-height);
    }

    .reading::before {
      content: '';
      display: block;
      block-size: calc(100% - var(--stage-reading-line));
      border-block: 1px solid var(--color-line-strong);
    }

    .guide {
      display: none;
      block-size: var(--stage-guide-height);
    }

    :host-context([data-guia]) .guide {
      display: block;
    }

    /*
     * La barra: lo que reserva StageToolbar (dos filas en el escritorio; tres en el móvil y si la
     * caja del instrumento no da para las cinco vistas, y cuatro en horizontal:
     * --stage-toolbar-height).
     */
    .bar {
      block-size: var(--stage-toolbar-height);
    }

    @media (max-width: 47.99rem) {
      .box {
        inline-size: min(
          100% + 2 * var(--page-margin),
          max(var(--stage-min-width), 100svh - 2 * var(--space-4))
        );
        margin-inline: calc(-1 * var(--page-margin));
        aspect-ratio: 1;
      }
    }

    /* Como en InstrumentNotices: el mismo texto, el mismo tamaño y el botón de 44 px de alto. */
    .autosave {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: 0.5ch;
      justify-self: stretch;
      margin-block: var(--space-2) 0;
      font-size: var(--text-s);
      visibility: hidden;
    }

    .link-button {
      display: inline-block;
      min-block-size: var(--target-min);
    }

    /* El móvil en horizontal: como el escenario (InstrumentStage), la caja a la izquierda. */
    @media (orientation: landscape) and (max-height: 32rem) and (min-width: 40rem) {
      :host {
        --stage-width: min(
          var(--stage-beside),
          max(var(--stage-min-width), (100svh - 2 * var(--space-4)) * 1.25)
        );
        grid-template-columns: auto minmax(0, 1fr);
        grid-template-rows: auto 1fr auto;
        justify-items: start;
        align-items: start;
        column-gap: var(--space-4);
      }

      .box {
        grid-column: 1;
        grid-row: 1 / span 2;
        inline-size: var(--stage-width);
        margin-inline: min(0px, var(--stage-beside) - var(--page-margin) - var(--stage-width)) 0;
        aspect-ratio: 5 / 4;
      }

      .reading,
      .guide,
      .bar {
        grid-column: 2;
      }

      :host-context([data-guia]) {
        grid-template-rows: auto auto 1fr auto;
      }

      :host-context([data-guia]) .box {
        grid-row: 1 / span 3;
      }

      .autosave {
        grid-column: 1 / -1;
      }
    }

    img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: contain;
    }
  `,
})
export class StagePlaceholder {
  /** El texto alternativo del póster. */
  readonly alt = input.required<string>();
  protected readonly poster = STAGE_POSTER;
  protected readonly autosave = INSTRUMENT_COMMON_CONTENT.autosave;
}
