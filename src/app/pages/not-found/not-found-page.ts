import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NOT_FOUND_CONTENT } from './not-found.content';

/**
 * Página de error (`noindex`). Se prerenderiza en /404 para el `404.html` de Cloudflare Pages. Con
 * el sistema «Marfil» (fase 11): el rótulo, el titular grande y la vuelta a la portada.
 */
@Component({
  selector: 'trn-not-found-page',
  imports: [RouterLink],
  template: `
    <p class="label">{{ text.eyebrow }}</p>
    <h1>{{ text.title }}</h1>
    <p class="text">
      {{ text.text }} <a routerLink="/">{{ text.link }}</a
      >.
    </p>
  `,
  styles: `
    :host {
      display: grid;
      align-content: start;
      justify-items: start;
      gap: var(--space-5);
      inline-size: 100%;
      max-inline-size: var(--max-width);
      margin-inline: auto;
      padding: var(--space-9) var(--page-margin) var(--section-pad);
    }

    h1 {
      max-inline-size: 12ch;
      font-size: var(--text-hero);
    }

    .text {
      font-size: var(--text-lead);
    }
  `,
})
export class NotFoundPage {
  protected readonly text = NOT_FOUND_CONTENT;
}
