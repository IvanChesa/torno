import { Component, output, signal } from '@angular/core';
import { SITE_CONFIG } from '../../core/site.config';
import { CLOSING_CONTENT } from './closing.content';
import { INSTRUMENT_ANCHOR } from './guide-target';

/**
 * El cierre de la portada (PLAN fase 7; «Marfil», fase 11): la banda cobalto de la maqueta, con el
 * titular, tres cifras del instrumento, volver a tocar y el código; debajo, el caso de estudio, el
 * contacto y compartir (D18). Compartir usa el menú del sistema si lo hay y, si no, copia el enlace;
 * nada sale a otro sitio que no elija quien comparte.
 */
@Component({
  selector: 'trn-closing',
  template: `
    <div class="closing wrap">
      <h2 id="cierre" class="display" data-aparece>
        <span class="kicker">{{ text.kicker }}<span class="visually-hidden">: </span></span>
        <span class="line">{{ text.title[0] }} </span><span class="line">{{ text.title[1] }}</span>
      </h2>
      <p class="closing__text" data-aparece>{{ text.text }}</p>
      <ul class="stats" role="list">
        @for (stat of text.stats; track stat.label) {
          <li data-aparece>
            <strong class="stats__value">{{ stat.value }}</strong>
            <span class="label"
              >{{ stat.label }} <span class="stats__detail">{{ stat.detail }}</span></span
            >
          </li>
        }
      </ul>
      <p class="actions" data-aparece>
        <a
          class="button button--cream"
          [href]="anchor"
          data-audio-unlock
          (click)="playRequest.emit()"
          >{{ text.play }}</a
        >
        <a class="button button--ghost" [href]="site.repoUrl">{{ text.code }}</a>
      </p>
      <ul class="links" role="list">
        <li>
          <a href="/sobre-el-proyecto">{{ text.about }}</a>
        </li>
        <li>
          <a [href]="site.author.contactUrl">{{ text.contact }}</a>
        </li>
        <li>
          <button type="button" class="link" (click)="share()">{{ text.share }}</button>
        </li>
      </ul>
      <p class="status" aria-live="polite">{{ status() }}</p>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .closing {
      display: grid;
      justify-items: center;
      text-align: center;
    }

    h2 {
      font-size: clamp(4rem, 2.1rem + 8.2vw, 8.75rem);
    }

    .kicker {
      margin-block-end: var(--space-5);
    }

    .closing__text {
      max-inline-size: 44ch;
      margin-block-start: var(--space-5);
      font-size: var(--text-lead);
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--space-5);
      inline-size: 100%;
      max-inline-size: 52.5rem;
      margin-block: var(--space-8) var(--space-7);
      padding: 0;
      list-style: none;
    }

    .stats__value {
      display: block;
      font-family: var(--font-display);
      font-size: var(--text-figure);
      font-weight: var(--weight-display);
      line-height: 1;
    }

    .stats__detail {
      display: block;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-2);
    }

    /* Sobre el cobalto, la tecla principal es crema y la otra, un enlace blanco. */
    .button--cream {
      background: var(--color-cream);
      color: var(--color-ink);
    }

    .button--cream:hover {
      background: var(--color-bg);
    }

    .button--ghost {
      color: var(--color-on-accent);
    }

    .links {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 0 var(--space-6);
      margin-block-start: var(--space-6);
      padding: 0;
      list-style: none;
    }

    .links a,
    .link {
      display: inline-flex;
      align-items: center;
      min-block-size: var(--target-min);
      color: var(--color-on-accent);
      text-decoration-color: currentColor;
    }

    /* Un botón que parece un enlace (compartir no lleva a ningún sitio). */
    .link {
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;
      text-decoration-line: underline;
      text-decoration-thickness: 0.08em;
      text-underline-offset: 0.2em;
    }

    .status {
      min-block-size: 1.5em;
      margin-block-start: var(--space-2);
      font-size: var(--text-s);
      overflow-wrap: anywhere;
    }

    @media (max-width: 34.99rem) {
      .stats {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class Closing {
  /** «Tocar»: la portada lleva al instrumento y deja el foco en la tecla de reproducir. */
  readonly playRequest = output<void>();

  protected readonly text = CLOSING_CONTENT;
  protected readonly site = SITE_CONFIG;
  protected readonly anchor = `#${INSTRUMENT_ANCHOR}`;
  protected readonly status = signal('');

  protected async share(): Promise<void> {
    const url = location.origin + '/';
    const data = { title: SITE_CONFIG.name, text: this.text.shareText, url };
    try {
      if (navigator.share && navigator.canShare?.(data) !== false) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(url);
      this.status.set(this.text.copied);
    } catch (error) {
      // Cerrar el menú del sistema no es un error.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.status.set(this.text.manual(url));
    }
  }
}
