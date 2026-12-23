import { Component, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { SHOTS, type CameraGoal, type Shot } from '../../scene';
import { InstrumentTools } from '../instrument-common/instrument-tools';
import { INSTRUMENT_STAGE_CONTENT } from './instrument-stage.content';

/**
 * La barra del escenario 3D (PLAN fases 6 y 8; revisión del bloque D, #4), con las fichas de
 * «Marfil» (fase 11: «Despiezar» e «Inspeccionar» son las de la maqueta), en tres grupos:
 * - los encuadres de «Tocar» (completo, capas y controles), como un control segmentado;
 * - las otras dos maneras de mirar el aparato, «Inspeccionar» y «Despiezar», en otro (las cinco se
 *   excluyen: la cámara solo hace una cosa a la vez);
 * - la pantalla completa (si el navegador la tiene: en el iPhone no), «Pausar movimiento» y la
 *   chuleta de atajos (`InstrumentTools`, como en el plato HTML), como botones de icono con su
 *   nombre dentro (para los lectores de pantalla) y una etiqueta al pasar o con el foco.
 *
 * En el escritorio cabe en una fila; en el móvil, en horizontal y cuando la caja del instrumento no
 * da para ella (la portada en dos columnas, entre 860 y unos 1150 px de ancho), una por grupo. Son
 * botones con `aria-pressed` y el teclado de siempre (el tabulador recorre cada botón). Llevan
 * `data-sin-atajos`: dentro del instrumento, Espacio e Intro los pulsan a ellos y no reproducen.
 */
@Component({
  selector: 'trn-stage-toolbar',
  imports: [InstrumentTools],
  host: { 'data-sin-atajos': '' },
  template: `
    <div class="bar">
      <div class="segmented" role="group" [attr.aria-label]="text.framing">
        @for (item of shots; track item) {
          <button
            type="button"
            class="segment"
            [attr.aria-label]="text.shots[item]"
            [attr.aria-pressed]="isShot(item)"
            (click)="shotChange.emit(item)"
          >
            {{ text.shots[item] }}
          </button>
        }
      </div>
      <div class="segmented" role="group" [attr.aria-label]="text.look">
        <button
          type="button"
          class="segment"
          [attr.aria-label]="text.inspect"
          [attr.aria-pressed]="camera().kind === 'orbit'"
          (click)="inspect.emit()"
        >
          {{ text.inspect }}
        </button>
        <button
          #explodeButton
          type="button"
          class="segment"
          [attr.aria-label]="text.explode"
          [attr.aria-pressed]="camera().kind === 'exploded'"
          (click)="explode.emit()"
        >
          {{ text.explode }}
        </button>
      </div>
      <div class="tools" role="group" [attr.aria-label]="text.tools">
        @if (fullscreenAvailable()) {
          <button
            type="button"
            class="toggle toggle--icon"
            [attr.aria-pressed]="fullscreen()"
            (click)="fullscreenChange.emit()"
          >
            <!-- Las cuatro esquinas de la pantalla. -->
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5" />
            </svg>
            <span class="visually-hidden">{{ text.fullscreen }}</span>
            <span class="toggle__tip" aria-hidden="true">{{ text.fullscreen }}</span>
          </button>
        }
        <trn-instrument-tools [icons]="true" />
      </div>
    </div>
  `,
  styles: `
    /*
     * Filas fijas: una en el escritorio y tres en el móvil (una por grupo), lo que reserva el
     * marcador de la portada (StagePlaceholder, --stage-toolbar-height): nada salta al llegar el 3D.
     */
    :host {
      display: grid;
      justify-items: center;
      min-block-size: var(--stage-toolbar-height);
    }

    .bar {
      display: flex;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-3);
    }

    /*
     * Las fichas de «Marfil» (la maqueta): píldoras con su filo de tinta, separadas, en Plex Mono; la
     * puesta, en tinta. Miden 44 px de alto (el filo, por dentro: una sombra, no un borde).
     */
    .segmented {
      display: inline-flex;
      gap: var(--space-2);
    }

    .segment {
      min-block-size: var(--target-min);
      padding-inline: var(--space-3);
      border: 0;
      border-radius: var(--radius-pill);
      box-shadow: inset 0 0 0 1px var(--color-ink);
      background: transparent;
      color: var(--color-ink);
      font-family: var(--font-mono);
      font-size: var(--text-label);
      font-weight: var(--weight-medium);
      white-space: nowrap;
      cursor: pointer;
      transition:
        background-color var(--duration) var(--ease-out),
        color var(--duration) var(--ease-out);
    }

    .segment[aria-pressed='true'] {
      background: var(--color-ink);
      color: var(--color-bg);
    }

    .segment:hover:not([aria-pressed='true']) {
      background: var(--color-surface);
    }

    .segment:active:not([aria-pressed='true']) {
      background: var(--color-surface-2);
    }

    /*
     * En el modo de alto contraste desaparecen la sombra (un borde transparente devuelve el filo) y
     * el fondo de la puesta, que se quedaba igual que las demás (fase 13).
     */
    @media (forced-colors: active) {
      .segment {
        border: 1px solid transparent;
      }

      .segment[aria-pressed='true'] {
        background: SelectedItem;
        color: SelectedItemText;
        forced-color-adjust: none;
      }
    }

    .tools {
      display: flex;
      gap: var(--space-2);
    }

    /*
     * En el móvil, un grupo por fila; en horizontal, también (al lado de la caja, alineados). Las
     * etiquetas de los iconos, entonces, por debajo: encima taparían las fichas, y desde la fase 13
     * se quedan con el puntero que pasa por ellas.
     */
    @media (max-width: 47.99rem), (orientation: landscape) and (max-height: 32rem) {
      .bar {
        --tip-inset: calc(100% + var(--space-2)) auto;
        flex-direction: column;
        gap: var(--space-1);
      }
    }

    /*
     * Y si la caja del instrumento (el contenedor «instrumento» de la portada) no da para una fila:
     * por debajo de 37,5 rem (la barra mide unos 575 px con Plex Mono), en dos columnas, o con zum
     * (revisión de la fase 8, #1). El mismo umbral, en el marcador (home-page.ts).
     */
    @container instrumento (max-width: 37.49rem) {
      .bar {
        --tip-inset: calc(100% + var(--space-2)) auto;
        flex-direction: column;
        gap: var(--space-1);
      }
    }

    @media (orientation: landscape) and (max-height: 32rem) and (min-width: 40rem) {
      .bar {
        align-items: start;
      }
    }
  `,
})
export class StageToolbar {
  readonly camera = input.required<CameraGoal>();
  readonly fullscreen = input(false);
  readonly fullscreenAvailable = input(false);
  readonly shotChange = output<Shot>();
  readonly inspect = output<void>();
  readonly explode = output<void>();
  readonly fullscreenChange = output<void>();

  protected readonly text = INSTRUMENT_STAGE_CONTENT;
  protected readonly shots = SHOTS;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly explodeButton = viewChild<ElementRef<HTMLButtonElement>>('explodeButton');

  /** El foco, a «Despiezar» (cuando lo pide la sección de los detalles: revisión de la fase 7, #9). */
  focusExplode(): void {
    this.explodeButton()?.nativeElement.focus({ preventScroll: true });
  }

  /** El foco, al botón del encuadre que está puesto (cuando el control enfocado deja de verse). */
  focusCurrent(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.segmented [aria-pressed="true"]')?.focus();
  }

  protected isShot(shot: Shot): boolean {
    const camera = this.camera();
    return camera.kind === 'shot' && camera.shot === shot;
  }
}
