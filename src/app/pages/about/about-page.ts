import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SITE_CONFIG } from '../../core/site.config';
import { ABOUT_CONTENT } from './about.content';
import { ThreadsDiagram } from './threads-diagram';

/**
 * El caso de estudio (PLAN fase 7): la arquitectura con el diagrama de hilos, las decisiones, cómo
 * se ha medido, la accesibilidad, el autor y los créditos. Texto y un SVG: va entero en el HTML
 * prerenderizado. Con el sistema «Marfil» (fase 11): el titular en Barlow Condensed con su rótulo,
 * secciones separadas por una línea con su número y las decisiones en columnas, como los detalles
 * de la portada.
 */
@Component({
  selector: 'trn-about-page',
  imports: [RouterLink, ThreadsDiagram],
  template: `
    <header class="intro wrap">
      <p class="label">{{ text.eyebrow }}</p>
      <h1>{{ text.title }}</h1>
      <p class="lead">{{ text.lead }}</p>
      @for (paragraph of text.intro; track $index) {
        <p class="intro__text">{{ paragraph }}</p>
      }
    </header>

    <section class="architecture wrap" aria-labelledby="arquitectura">
      <div class="prose" data-aparece>
        <p class="label number" aria-hidden="true">01</p>
        <h2 id="arquitectura">{{ text.architecture.title }}</h2>
        @for (paragraph of text.architecture.text; track $index) {
          <p>{{ paragraph }}</p>
        }
      </div>
      <trn-threads-diagram data-aparece />
    </section>

    <section class="band" aria-labelledby="decisiones">
      <div class="wrap">
        <p class="label number" aria-hidden="true">02</p>
        <h2 id="decisiones">{{ text.decisions.title }}</h2>
        <dl class="decisions">
          @for (decision of text.decisions.items; track decision.title; let i = $index) {
            <div data-aparece>
              <dt>
                <span class="decisions__number" aria-hidden="true">{{ pad(i + 1) }}</span>
                {{ decision.title }}
              </dt>
              <dd>{{ decision.text }}</dd>
            </div>
          }
        </dl>
      </div>
    </section>

    <section class="split wrap" aria-labelledby="mediciones">
      <div>
        <p class="label number" aria-hidden="true">03</p>
        <h2 id="mediciones">{{ text.measurements.title }}</h2>
      </div>
      <div class="prose" data-aparece>
        @for (paragraph of text.measurements.text; track $index) {
          <p>{{ paragraph }}</p>
        }
        <p>
          <a class="text-link" routerLink="/" fragment="ficha-tecnica">{{
            text.measurements.link
          }}</a>
        </p>
      </div>
    </section>

    <section class="split wrap" aria-labelledby="accesibilidad">
      <div>
        <p class="label number" aria-hidden="true">04</p>
        <h2 id="accesibilidad">{{ text.accessibility.title }}</h2>
      </div>
      <ul class="prose checks" data-aparece>
        @for (item of text.accessibility.items; track $index) {
          <li>{{ item }}</li>
        }
      </ul>
    </section>

    <section class="split wrap" aria-labelledby="autor">
      <div>
        <p class="label number" aria-hidden="true">05</p>
        <h2 id="autor">{{ text.author.title }}</h2>
      </div>
      <div class="prose" data-aparece>
        <p>{{ text.author.text(site.author.name, site.author.role) }}</p>
        <ul class="links" role="list">
          <li>
            <a [href]="site.author.url">{{ text.author.web }}</a>
          </li>
          <li>
            <a [href]="site.author.projectUrl">{{ text.author.project }}</a>
          </li>
          <li>
            <a [href]="site.author.contactUrl">{{ text.author.contact }}</a>
          </li>
          <li>
            <a [href]="site.repoUrl">{{ text.author.code }}</a>
          </li>
        </ul>
      </div>
    </section>

    <section class="credits wrap" aria-labelledby="creditos">
      <div>
        <p class="label number" aria-hidden="true">06</p>
        <h2 id="creditos">{{ text.credits.title }}</h2>
      </div>
      <dl data-aparece>
        <div>
          <dt>{{ text.credits.sounds.title }}</dt>
          <dd>{{ text.credits.sounds.text }}</dd>
        </div>
        <div>
          <dt>{{ text.credits.songs.title }}</dt>
          <dd>{{ text.credits.songs.text }}</dd>
        </div>
        <div>
          <dt>{{ text.credits.fonts.title }}</dt>
          <dd>
            @for (font of text.credits.fonts.items; track font.name; let last = $last) {
              {{ font.name }}, de {{ font.author }} (<a [href]="font.license">{{
                text.credits.fonts.license
              }}</a
              >){{ last ? '.' : '; ' }}
            }
          </dd>
        </div>
        <div>
          <dt>{{ text.credits.images.title }}</dt>
          <dd>{{ text.credits.images.text }}</dd>
        </div>
        <div>
          <dt>{{ text.credits.libraries.title }}</dt>
          <dd>
            {{ text.credits.libraries.text }}
            <a [href]="text.credits.libraries.url">{{ text.credits.libraries.link }}</a
            >.
          </dd>
        </div>
        <div>
          <dt>{{ text.credits.inspiration.title }}</dt>
          <dd>
            {{ text.credits.inspiration.before }}
            <a [href]="text.credits.inspiration.url">{{ text.credits.inspiration.name }}</a
            >{{ text.credits.inspiration.after }}
          </dd>
        </div>
      </dl>
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--section-pad);
      padding-block: var(--space-8) var(--section-pad);
    }

    .wrap {
      inline-size: 100%;
      max-inline-size: var(--max-width);
      margin-inline: auto;
      padding-inline: var(--page-margin);
    }

    .intro {
      display: grid;
      gap: var(--space-5);
      justify-items: start;
    }

    .intro h1 {
      font-size: var(--text-hero);
    }

    /* En em y no en ch (los 34 ch de DM Sans): con la reserva, el texto no cambia de líneas. */
    .lead {
      max-inline-size: 23.25em;
      font-size: var(--text-lead);
      line-height: var(--leading-lead);
    }

    .intro__text,
    .prose {
      max-inline-size: var(--measure);
      font-size: var(--text-m);
    }

    .prose {
      display: grid;
      align-content: start;
      gap: var(--space-4);
    }

    .number {
      margin-block-end: var(--space-4);
      color: var(--color-accent-text);
    }

    h2 {
      margin-block-end: var(--space-6);
      font-size: var(--text-display-s);
    }

    .split h2,
    .prose h2 {
      margin-block-end: 0;
    }

    .architecture {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      gap: var(--space-8);
      align-items: center;
    }

    /* Un título a la izquierda y su texto a la derecha, sobre una línea: la misma retícula. */
    .split,
    .credits {
      display: grid;
      grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
      gap: var(--space-8);
      align-items: start;
    }

    .split > *,
    .credits > * {
      padding-block-start: var(--space-6);
      border-block-start: 1px solid var(--color-line);
    }

    /* Las decisiones: una banda de tono, en columnas con su número cobalto. */
    .band {
      padding-block: var(--section-pad);
      background: var(--color-surface-2);
    }

    .decisions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
      gap: var(--space-7) var(--space-6);
    }

    .decisions > div {
      padding-inline-start: var(--space-5);
      border-inline-start: 1px solid var(--color-line-strong);
    }

    .decisions__number {
      display: block;
      margin-block-end: var(--space-4);
      color: var(--color-accent-text);
      font-family: var(--font-display);
      font-size: var(--text-figure);
      font-weight: var(--weight-display);
      line-height: 1;
    }

    dt {
      font-size: 1.1875rem;
      font-weight: var(--weight-heading);
      line-height: 1.25;
    }

    dd {
      margin-block-start: var(--space-2);
      margin-inline-start: 0;
      font-size: var(--text-s);
    }

    .checks {
      padding-inline-start: 1.2em;
    }

    .checks li::marker {
      color: var(--color-accent-text);
    }

    .links {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-1) var(--space-6);
      padding: 0;
      list-style: none;
    }

    .links a {
      display: inline-flex;
      align-items: center;
      min-block-size: var(--target-min);
    }

    .credits dl {
      display: grid;
      gap: var(--space-5);
    }

    .credits dt {
      font-size: var(--text-m);
      font-weight: var(--weight-strong);
    }

    .credits dd {
      max-inline-size: var(--measure);
      margin-block-start: var(--space-1);
      color: var(--color-ink-muted);
    }

    @media (max-width: 53.74rem) {
      .architecture,
      .split,
      .credits {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-5);
      }

      .split > :not(:first-child),
      .credits > :not(:first-child) {
        padding-block-start: 0;
        border-block-start: 0;
      }
    }
  `,
})
export class AboutPage {
  protected readonly text = ABOUT_CONTENT;
  protected readonly site = SITE_CONFIG;

  /** Los números de las decisiones, con dos cifras («01»). */
  protected pad(value: number): string {
    return String(value).padStart(2, '0');
  }
}
