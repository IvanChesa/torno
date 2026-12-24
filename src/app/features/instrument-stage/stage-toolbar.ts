import { Component, ElementRef, inject, input, output, viewChild } from '@angular/core';
import { SHOTS, type CameraGoal, type Shot } from '../../scene';
import { InstrumentTools } from '../instrument-common/instrument-tools';
import { SongPicker } from '../instrument-common/song-picker';
import { INSTRUMENT_STAGE_CONTENT } from './instrument-stage.content';

/**
 * La barra del escenario 3D (PLAN fases 6 y 8; revisión del bloque D, #4), con las fichas de
 * «Marfil» (fase 11: «Despiezar» e «Inspeccionar» son las de la maqueta):
 * - «Poner una canción» (`SongPicker`, fase 12), lo primero: lo que se toca, antes que cómo se mira;
 * - la pantalla completa (si el navegador la tiene: en el iPhone no), «Pausar movimiento» y la
 *   chuleta de atajos (`InstrumentTools`, como en el plato HTML), como botones de icono con su
 *   nombre dentro (para los lectores de pantalla) y una etiqueta al pasar o con el foco;
 * - los encuadres de «Tocar» (completo, capas y controles), como un control segmentado;
 * - las otras dos maneras de mirar el aparato, «Inspeccionar» y «Despiezar», en otro (las cinco se
 *   excluyen: la cámara solo hace una cosa a la vez).
 *
 * En el escritorio son dos filas: la canción con las opciones, y las cinco vistas. En el móvil y
 * cuando la caja del instrumento no da para las cinco (la portada en dos columnas, por debajo de
 * unos 920 px de ancho), tres; y con el móvil en horizontal, al lado de la caja, cuatro. Son botones
 * con `aria-pressed` y el teclado de siempre (el tabulador recorre cada botón). Llevan
 * `data-sin-atajos`: dentro del instrumento, Espacio e Intro los pulsan a ellos y no reproducen.
 */
@Component({
  selector: 'trn-stage-toolbar',
  imports: [InstrumentTools, SongPicker],
  host: { 'data-sin-atajos': '' },
  template: `
    <div class="bar">
      <div class="play">
        <trn-song-picker />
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
    </div>
  `,
  styles: `
    /*
     * Filas fijas (dos en el escritorio, tres en el móvil y cuatro en horizontal), lo que reserva el
     * marcador de la portada (StagePlaceholder, --stage-toolbar-height): nada salta al llegar el 3D.
     */
    :host {
      display: grid;
      justify-items: center;
      min-block-size: var(--stage-toolbar-height);
    }

    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: var(--space-2) var(--space-3);
    }

    /* La fila de «Poner una canción» y las opciones. */
    .play {
      display: flex;
      flex: 1 0 100%;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-1) var(--space-2);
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

      .play {
        flex: none;
      }
    }

    /*
     * Y si la caja del instrumento (el contenedor «instrumento» de la portada) no da para las cinco
     * vistas en una fila: por debajo de 30 rem (miden unos 466 px con Plex Mono), en dos columnas, o
     * con zum (revisión de la fase 8, #1). El mismo umbral, en el marcador (home-page.ts).
     */
    @container instrumento (max-width: 29.99rem) {
      .bar {
        --tip-inset: calc(100% + var(--space-2)) auto;
        flex-direction: column;
        gap: var(--space-1);
      }

      .play {
        flex: none;
      }
    }

    /* En un móvil estrecho (360 px), la canción y las tres opciones caben justas en su fila. */
    @container instrumento (max-width: 21.99rem) {
      .play,
      .tools {
        gap: var(--space-1);
      }
    }

    @media (orientation: landscape) and (max-height: 32rem) and (min-width: 40rem) {
      .bar {
        align-items: start;
      }

      /* La canción, en su fila: con las opciones al lado no cabe en la columna. */
      .play {
        flex-direction: column;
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
