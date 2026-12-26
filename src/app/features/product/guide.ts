import { isPlatformServer } from '@angular/common';
import {
  afterNextRender,
  type AfterViewInit,
  Component,
  ElementRef,
  inject,
  PLATFORM_ID,
  Renderer2,
  viewChildren,
} from '@angular/core';
import { GUIDE_CONTENT } from './guide.content';

/**
 * «Conoce tu instrumento» (PLAN fase 7; «Marfil», fase 11): los controles, en pestañas como en la
 * maqueta. A la izquierda, el titular y la lista; a la derecha, el aparato de cerca y el panel del
 * control elegido, con sus gestos, sus teclas y «Ver en el instrumento». Ese botón lleva la página
 * al instrumento y le pide que señale el control (`InstrumentSpotlight`): la cámara viaja hasta él y
 * él recibe el foco.
 *
 * Las pestañas son un grupo de botones de opción nativos (una sola elección, flechas para moverse,
 * la selección sigue al foco) y los paneles se muestran con CSS (`:has(:checked)`): funcionan antes
 * de que la sección se hidrate y sin JS, sin saltos al hidratar. Cada opción lleva su panel como
 * descripción, para quien no lo ve.
 *
 * El estado inicial (la primera opción, marcada) lo pone el servidor en el HTML, y no la plantilla:
 * al hidratar, Angular vuelve a escribir los atributos de la plantilla, y un `checked` reescrito en
 * la primera opción le quitaba la elección a quien ya hubiera elegido otra (el navegador marca una
 * opción no tocada cuando se le pone `checked`). Si la guía se pinta en el navegador (al llegar a la
 * portada desde otra página), la primera se marca allí.
 *
 * El clic de «Ver en el instrumento» no lo escucha la guía, sino la portada (`guideTargetFor`), que
 * ya está hidratada desde el arranque: la guía se hidrata al verse, y un clic o un Intro en plena
 * hidratación no siempre llegaba a su botón (revisión del bloque D, #3).
 *
 * **Nunca inicia el audio ni pide el micrófono:** los botones no llevan `data-audio-unlock`, y
 * señalar un control solo mueve la cámara y el foco (lo comprueba un e2e).
 */
@Component({
  selector: 'trn-guide',
  template: `
    <div class="guide">
      <div class="guide__side">
        <h2 id="guia-titulo" class="display" data-aparece>
          <span class="kicker"
            ><span aria-hidden="true">02 / </span>{{ text.title
            }}<span class="visually-hidden">: </span></span
          >
          <span class="line">{{ text.headline[0] }} </span
          ><b class="line">{{ text.headline[1] }}</b>
        </h2>
        <p class="guide__intro" data-aparece>{{ text.intro }}</p>
        <fieldset class="tabs" data-aparece>
          <legend class="label">{{ text.pick }}</legend>
          <div class="tabs__list">
            @for (entry of text.entries; track entry.title; let i = $index) {
              <label class="tab">
                <!-- Sin checked en la plantilla: lo pone el servidor (ngAfterViewInit). -->
                <input
                  #choice
                  class="tab__input"
                  type="radio"
                  name="guia-control"
                  [attr.data-n]="i"
                  [attr.aria-describedby]="'guia-texto-' + i"
                />
                <span class="tab__number" aria-hidden="true">{{ pad(i) }}</span>
                {{ entry.title }}
              </label>
            }
          </div>
        </fieldset>
        <p class="guide__hint label">{{ text.hint }}</p>
      </div>

      <div class="guide__main">
        <!--
          La imagen, al verse (no en la primera visita). Mientras, su hueco, del mismo tamaño.
        -->
        <figure class="guide__picture">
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
            <div class="guide__slot"></div>
          }
        </figure>
        <div class="panels">
          @for (entry of text.entries; track entry.title; let i = $index) {
            <div class="panel" [attr.data-n]="i">
              <p class="label panel__place">{{ text.where(i, entry.place) }}</p>
              <h3>{{ entry.title }}</h3>
              <p class="panel__text" [id]="'guia-texto-' + i">{{ entry.text }}</p>
              <p class="panel__keys">
                @for (key of entry.keys; track key.text) {
                  <span class="key">
                    @for (name of key.keys; track name; let lastName = $last) {
                      <kbd>{{ name }}</kbd>
                      @if (!lastName) {
                        {{ key.combo ? '+' : ' ' }}
                      }
                    }
                    {{ key.text }}</span
                  >
                }
              </p>
              <button
                type="button"
                class="panel__show"
                [attr.aria-label]="text.showLabel(entry.title)"
                [attr.data-ver]="entry.control"
                [attr.data-encuadre]="entry.shot ?? null"
              >
                {{ text.show }} <span aria-hidden="true">↑</span>
              </button>
            </div>
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .guide {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
    }

    .guide__side {
      padding-block: clamp(3rem, 6vw, 5.625rem) var(--space-8);
      padding-inline: max(4vw, 1rem) clamp(1rem, 4vw, 3.5rem);
    }

    .guide__intro {
      max-inline-size: 40ch;
      margin-block: var(--space-6) var(--space-6);
    }

    .tabs {
      min-inline-size: 0;
      padding: 0;
      border: 0;
    }

    .tabs legend {
      margin-block-end: var(--space-2);
      padding: 0;
    }

    /* Dos columnas de opciones entre líneas, como un índice. */
    .tabs__list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      border-block-start: 1px solid var(--color-line);
    }

    .tab {
      position: relative;
      display: flex;
      align-items: baseline;
      gap: var(--space-3);
      min-block-size: var(--target-min);
      padding: 0.8rem var(--space-1);
      border-block-end: 1px solid var(--color-line);
      font-size: var(--text-s);
      cursor: pointer;
      transition: color var(--duration) var(--ease-out);
    }

    /*
     * La opción ocupa toda la pestaña (transparente): el clic, el dedo y las pruebas dan en ella. El
     * foco se dibuja en la pestaña.
     */
    .tab__input {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
      margin: 0;
      opacity: 0;
      cursor: pointer;
    }

    .tab:has(:focus-visible) {
      outline: var(--focus-width) solid var(--color-focus);
      outline-offset: calc(-1 * var(--focus-width));
    }

    .tab__number {
      color: var(--color-ink-muted);
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      font-weight: var(--weight-medium);
    }

    .tab:hover {
      color: var(--color-accent-text);
    }

    /*
     * La elegida: cobalto y una raya encima (con un borde, no con una sombra: el modo de alto
     * contraste las quita), sin cambiar el tamaño de la pestaña.
     */
    .tab:has(:checked) {
      color: var(--color-accent-text);
    }

    .tab:has(:checked)::before {
      content: '';
      position: absolute;
      inset: 0 0 auto;
      border-block-start: 2px solid var(--color-accent-text);
    }

    /*
     * Una frase entera: en Plex Mono, pero sin versalitas (92 caracteres en mayúsculas se leen mal
     * y «Intro» o «Mayús» se pierden; impeccable, «all-caps-body»).
     */
    .guide__hint {
      max-inline-size: 46ch;
      margin-block-start: var(--space-5);
      color: var(--color-ink-muted);
      letter-spacing: 0;
      text-transform: none;
    }

    .guide__main {
      display: grid;
      grid-template-rows: auto 1fr;
      border-inline-start: 1px solid var(--color-line);
    }

    .guide__picture img,
    .guide__slot {
      inline-size: 100%;
      aspect-ratio: 1152 / 864;
      object-fit: cover;
      background: var(--color-surface-2);
    }

    .guide__picture img {
      block-size: auto;
    }

    .panels {
      background: var(--color-bg);
    }

    /* Solo el panel de la opción elegida (el primero, en el HTML). */
    .panel {
      display: none;
      justify-items: start;
      gap: var(--space-3);
      padding: clamp(1.5rem, 3.4vw, 3rem);
    }

    .guide:has(.tab__input[data-n='0']:checked) .panel[data-n='0'],
    .guide:has(.tab__input[data-n='1']:checked) .panel[data-n='1'],
    .guide:has(.tab__input[data-n='2']:checked) .panel[data-n='2'],
    .guide:has(.tab__input[data-n='3']:checked) .panel[data-n='3'],
    .guide:has(.tab__input[data-n='4']:checked) .panel[data-n='4'],
    .guide:has(.tab__input[data-n='5']:checked) .panel[data-n='5'],
    .guide:has(.tab__input[data-n='6']:checked) .panel[data-n='6'],
    .guide:has(.tab__input[data-n='7']:checked) .panel[data-n='7'],
    .guide:has(.tab__input[data-n='8']:checked) .panel[data-n='8'],
    .guide:has(.tab__input[data-n='9']:checked) .panel[data-n='9'] {
      display: grid;
    }

    .panel__place {
      color: var(--color-ink-muted);
    }

    .panel h3 {
      font-size: clamp(1.625rem, 1.1rem + 1.3vw, 2.125rem);
      line-height: 1.1;
      letter-spacing: var(--tracking-heading);
    }

    .panel__text {
      max-inline-size: 52ch;
      font-size: var(--text-m);
    }

    .panel__keys {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-5);
      color: var(--color-ink-muted);
      font-size: var(--text-s);
    }

    /* «Ver en el instrumento»: un enlace cobalto que sube al aparato (es un botón: no navega). */
    .panel__show {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      min-block-size: var(--target-min);
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-accent-text);
      font-size: var(--text-s);
      font-weight: var(--weight-strong);
      cursor: pointer;
    }

    .panel__show:hover {
      text-decoration: underline;
      text-decoration-thickness: 0.08em;
      text-underline-offset: 0.2em;
    }

    /* En el modo de alto contraste no es cobalto: el subrayado dice que se pulsa. */
    @media (forced-colors: active) {
      .panel__show {
        text-decoration: underline;
      }
    }

    @media (max-width: 53.74rem) {
      .guide {
        grid-template-columns: minmax(0, 1fr);
      }

      .guide__side {
        padding-inline: var(--page-margin);
      }

      .guide__main {
        border-inline-start: 0;
        border-block-start: 1px solid var(--color-line);
      }
    }

    @media (max-width: 34.99rem) {
      .tabs__list {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class Guide implements AfterViewInit {
  protected readonly text = GUIDE_CONTENT;
  private readonly choices = viewChildren<ElementRef<HTMLInputElement>>('choice');
  private readonly renderer = inject(Renderer2);
  private readonly server = isPlatformServer(inject(PLATFORM_ID));

  constructor() {
    // En el navegador: si no hay ninguna elegida (la guía se ha pintado aquí, sin hidratar), la
    // primera. Si viene del servidor, ya hay una (la suya o la que se haya elegido).
    afterNextRender(() => {
      const choices = this.choices().map((choice) => choice.nativeElement);
      const first = choices[0];
      if (first && !choices.some((choice) => choice.checked)) first.checked = true;
    });
  }

  ngAfterViewInit(): void {
    // En el servidor: la primera opción, marcada en el HTML (el estado inicial, también sin JS).
    const first = this.choices()[0]?.nativeElement;
    if (this.server && first) this.renderer.setAttribute(first, 'checked', '');
  }

  /** El número de cada pestaña, con dos cifras («01»). */
  protected pad(index: number): string {
    return String(index + 1).padStart(2, '0');
  }
}
