import { Component } from '@angular/core';
import { SITE_CONFIG } from '../../core/site.config';
import { SPEC_SHEET_CONTENT } from './spec-sheet.content';

/**
 * La ficha técnica (PLAN fase 7; «Marfil», fase 11): a la izquierda, el titular, el enlace al
 * código y el aparato despiezado (fijos al bajar, en el escritorio); a la derecha, una lista de
 * definiciones: qué se midió y, en cada una, la cifra (en Plex Mono, son datos), cómo se midió y su
 * informe. En el móvil, una columna.
 */
@Component({
  selector: 'trn-spec-sheet',
  template: `
    <div class="spec wrap">
      <div class="spec__side">
        <h2 id="ficha" class="display" data-aparece>
          <span class="kicker"
            ><span aria-hidden="true">05 / </span>{{ text.title
            }}<span class="visually-hidden">: </span></span
          >
          <span class="line">{{ text.headline[0] }} </span
          ><b class="line">{{ text.headline[1] }}</b>
        </h2>
        <p class="spec__intro" data-aparece>{{ text.intro }}</p>
        <p data-aparece>
          <a class="text-link" [href]="site.repoUrl">{{ text.code }}</a>
        </p>
        <!--
          La imagen, al verse (no en la primera visita). Mientras, su hueco, del mismo tamaño.
        -->
        <figure class="spec__figure" data-aparece>
          @defer (on viewport) {
            <img
              [src]="text.image.src"
              [width]="text.image.width"
              [height]="text.image.height"
              [alt]="text.image.alt"
              loading="lazy"
              decoding="async"
            />
          } @placeholder {
            <div class="spec__slot"></div>
          }
        </figure>
      </div>
      <dl class="rows">
        @for (row of text.rows; track row.name) {
          <div class="row" data-aparece>
            <dt>{{ row.name }}</dt>
            <dd>
              <span class="row__value">{{ row.value }}</span>
              <span class="row__how">{{ row.how }}</span>
              <a class="row__report" [href]="reportUrl(row.phase)">{{ text.report(row.phase) }}</a>
            </dd>
          </div>
        }
      </dl>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .spec {
      display: grid;
      grid-template-columns: minmax(0, 4fr) minmax(0, 7fr);
      gap: clamp(1.75rem, 6vw, 6rem);
    }

    /* Fija al bajar por la lista, bajo la cabecera (la maqueta). */
    .spec__side {
      position: sticky;
      inset-block-start: calc(var(--header-height) + var(--space-7));
      align-self: start;
    }

    .spec__intro {
      max-inline-size: 40ch;
      margin-block: var(--space-6) var(--space-4);
      font-size: var(--text-m);
    }

    .spec__figure {
      margin-block-start: var(--space-7);
    }

    /*
     * El despiece, fundido con la banda por los bordes: la imagen lleva su mismo fondo
     * (scripts/render-poster.mjs) y la elipse esconde el canto.
     */
    .spec__figure img {
      inline-size: 100%;
      mask-image: radial-gradient(ellipse 50% 50% at 50% 50%, #000 88%, transparent 100%);
    }

    .spec__slot {
      aspect-ratio: 1120 / 895;
    }

    .rows {
      margin: 0;
      border-block-start: 1px solid var(--color-line);
    }

    .row {
      display: grid;
      grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
      gap: var(--space-5);
      padding-block: 1.0625rem;
      border-block-end: 1px solid var(--color-line);
    }

    dt {
      font-size: var(--text-s);
      font-weight: var(--weight-strong);
    }

    dd {
      display: grid;
      justify-items: start;
      gap: var(--space-1);
      margin: 0;
      color: var(--color-ink-soft);
      font-size: var(--text-s);
    }

    .row__value {
      color: var(--color-accent-text);
      font-family: var(--font-mono);
      font-size: var(--text-m);
      font-weight: var(--weight-medium);
      font-variant-numeric: tabular-nums;
    }

    /* Un enlace suelto, en su línea: con 24 px de alto como mínimo (WCAG 2.2, 2.5.8). */
    .row__report {
      display: inline-block;
      padding-block: var(--space-1);
      font-size: var(--text-xs);
    }

    @media (max-width: 53.74rem) {
      .spec {
        grid-template-columns: minmax(0, 1fr);
      }

      .spec__side {
        position: static;
      }
    }

    @media (max-width: 34.99rem) {
      .row {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-1);
      }
    }
  `,
})
export class SpecSheet {
  protected readonly text = SPEC_SHEET_CONTENT;
  protected readonly site = SITE_CONFIG;

  /** El informe de una fase, en el repositorio (público). */
  protected reportUrl(phase: number): string {
    return `${SITE_CONFIG.repoUrl}/blob/main/docs/informes/fase-${phase}.md`;
  }
}
