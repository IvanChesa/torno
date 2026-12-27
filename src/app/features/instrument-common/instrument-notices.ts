import {
  afterEveryRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { OfflineApp } from '../../core/offline-app';
import { songLength, songName } from '../../instrument';
import { SESSION_CONTENT, SessionStore } from '../../state';
import { FIRST_LOOP_CONTENT } from './first-loop.content';
import { FirstLoopProgress } from './first-loop-progress';
import { INSTRUMENT_COMMON_CONTENT } from './instrument-common.content';
import { focusControl } from './spotlight';
import { UPDATE_CONTENT } from './update.content';

/**
 * Avisos alrededor del instrumento: el estado del audio («Toca para activar el sonido», reposo…),
 * los auriculares mientras se graba con una canción puesta, los errores (en una región
 * `role="alert"` que siempre está), recuperar el autoguardado, elegir el archivo de la canción que
 * le falta a la sesión, la chuleta de atajos (con el botón que relanza la guía «Tu primer bucle»),
 * la versión nueva que se ha publicado con la página abierta (`OfflineApp`) y el aviso de que la
 * sesión se autoguarda en este navegador.
 *
 * Con el 3D a pantalla completa (`InstrumentStage`) salen en una hoja, encima de lo demás, que no pisa
 * el aparato ni lo mueve. Son los mismos elementos: ni se copian ni se vuelven a crear, y un lector de
 * pantalla no repite nada. El del autoguardado, que está siempre, ahí no se ve.
 */
@Component({
  selector: 'trn-instrument-notices',
  host: { '(focusin)': 'onFocus($event)', '(focusout)': 'onBlur()' },
  template: `
    @if (fatalError(); as error) {
      <p class="notice notice--error">
        {{ error.text }}
        @if (store.engineError() !== 'no-web-audio') {
          <button
            type="button"
            class="button button--secondary"
            data-audio-unlock
            (click)="store.retry()"
          >
            {{ engineText.retry }}
          </button>
        }
      </p>
    }
    <p class="notice" [class.notice--strong]="store.headphones()" role="status">
      @if (statusNotice(); as notice) {
        {{ notice }}
      }
    </p>
    <p class="notice notice--error" role="alert">
      @if (store.message(); as message) {
        @if (message.tone === 'error') {
          {{ message.text }}
        }
      }
    </p>
    @if (recoveryDates(); as dates) {
      <div class="panel">
        @if (store.confirmRecover(); as slot) {
          <p>{{ recoveryText.confirm }}</p>
          <div class="actions">
            <button
              #cancelRecover
              type="button"
              class="button button--secondary"
              (click)="store.cancelRecover()"
            >
              {{ recoveryText.cancel }}
            </button>
            <button type="button" class="button" data-audio-unlock (click)="store.recover(slot)">
              {{ recoveryText.confirmRecover }}
            </button>
          </div>
        } @else {
          <p>{{ recoveryText.question(dates.main) }}</p>
          @if (dates.pending; as pending) {
            <p>{{ recoveryText.pendingQuestion(pending) }}</p>
            <p>{{ recoveryText.waitNote }}</p>
          }
          <div class="actions">
            <button type="button" class="button" data-audio-unlock (click)="store.recover()">
              {{ recoveryText.recover }}
            </button>
            @if (dates.pending) {
              <button
                type="button"
                class="button"
                data-audio-unlock
                (click)="store.recover('pending')"
              >
                {{ recoveryText.recoverPending }}
              </button>
            }
            <button
              type="button"
              class="button button--secondary"
              (click)="store.discardAutosave()"
            >
              {{ recoveryText.discard }}
            </button>
          </div>
        }
      </div>
    }
    @if (missingSong(); as missing) {
      <div class="panel">
        <p>{{ missing }}</p>
        <div class="actions">
          <button
            type="button"
            class="button"
            data-audio-unlock
            (click)="store.askForMissingSong()"
          >
            {{ missingText.choose }}
          </button>
          <button type="button" class="button button--secondary" (click)="skipSong()">
            {{ missingText.skip }}
          </button>
        </div>
      </div>
    }
    @if (store.state().help) {
      <section class="panel" aria-labelledby="trn-atajos">
        <h2 id="trn-atajos">{{ text.help.title }}</h2>
        <p>{{ text.help.intro }}</p>
        <dl>
          @for (item of shortcuts; track item[0]) {
            <div>
              <dt>
                <kbd>{{ item[0] }}</kbd>
              </dt>
              <dd>{{ item[1] }}</dd>
            </div>
          }
        </dl>
        <div class="actions">
          <button type="button" class="button button--secondary" (click)="openGuide()">
            {{ guideText.open }}
          </button>
          <button type="button" class="button button--secondary" (click)="closeHelp()">
            {{ text.help.close }}
          </button>
        </div>
      </section>
    }
    <div class="update" [class.panel]="updateReady()">
      <p class="notice" role="status">
        @if (updateReady()) {
          {{ updateText.ready }}
        }
      </p>
      @if (updateReady()) {
        <div class="actions">
          <button type="button" class="button" (click)="reload()">{{ updateText.reload }}</button>
          <button type="button" class="button button--secondary" (click)="postponeUpdate()">
            {{ updateText.later }}
          </button>
        </div>
      }
    </div>
    <p class="autosave">
      {{ text.autosave.note }}
      @if (ownSong()) {
        {{ autosaveSong }}
      }
      <button type="button" class="link-button" (click)="store.clearAutosave()">
        {{ text.autosave.clear }}
      </button>
    </p>
  `,
  styles: `
    /* La chuleta va bajo el h1 de la portada (fase 7): un h2 con el tamaño de un h3. */
    #trn-atajos {
      font-size: var(--text-l);
    }

    :host {
      display: grid;
      gap: var(--space-3);
    }

    .notice {
      margin: 0;
      color: var(--color-ink-muted);
    }

    /*
     * Vacías, las regiones vivas siguen en el árbol de accesibilidad (con display: none, un lector
     * podría no anunciar su primer cambio): ocultas a la vista y fuera de la rejilla.
     */
    .notice:empty {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }

    .notice--strong {
      color: var(--color-ink);
      font-weight: var(--weight-strong);
    }

    .notice--error {
      color: var(--color-error);
    }

    .panel {
      display: grid;
      gap: var(--space-3);
      padding: var(--space-5);
      overflow-wrap: anywhere;
      border-radius: var(--radius-panel);
      background: var(--color-surface);
    }

    /* En el modo de alto contraste no hay fondos: el panel, con su filo. */
    @media (forced-colors: active) {
      .panel {
        border: 1px solid transparent;
      }
    }

    /* Sin versión nueva, solo queda su región viva: que no ocupe sitio en la rejilla. */
    .update:not(.panel) {
      display: contents;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-3);
    }

    dl {
      display: grid;
      gap: var(--space-2);
      margin: 0;
    }

    dl div {
      display: flex;
      gap: var(--space-3);
    }

    dd {
      margin: 0;
    }

    /*
     * El texto y el botón, como dos piezas que se envuelven: el botón (44 px de alto) no agranda la
     * línea del texto (en el móvil, la interlínea quedaba desigual; revisión de diseño de la fase 8).
     */
    .autosave {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: 0.5ch;
      margin: 0;
      color: var(--color-ink-muted);
      font-size: var(--text-s);
    }

    /*
     * Empieza donde la lectura, que va centrada, mida lo que mida su letra. Centrada también, las dos
     * coincidían solo porque el texto medía casi lo que la franja: en Linux empezaba 8 px antes. Con
     * el móvil en horizontal no: la caja va a la izquierda.
     */
    @media not ((orientation: landscape) and (max-height: 32rem)) {
      .autosave {
        padding-inline-start: max(0px, (100% - var(--stage-reading-width)) / 2);
      }
    }

    .link-button {
      min-block-size: var(--target-min);
      padding: 0;
      border: 0;
      background: none;
      color: var(--color-ink);
      text-decoration: underline var(--color-accent) 0.08em;
      text-underline-offset: 0.2em;
      cursor: pointer;
    }

    /*
     * A pantalla completa, una hoja como la de las canciones, pegada abajo: si no hay nada que decir,
     * ni se ve ni ocupa. Va en lo que queda libre debajo de la barra y, si no cabe, la tapa; se
     * destapa al desplazarse o al llegar a ella con el foco (base.css). Lo que puede subir lo dice
     * InstrumentStage.
     */
    :host-context(:fullscreen) {
      position: sticky;
      inset-block-end: 0;
      z-index: 3;
      flex: none;
      margin-block-start: auto;
      font-size: var(--text-s);
      line-height: 1.4;
    }

    :host-context(:fullscreen):has(.panel, .notice:not(:empty)) {
      max-block-size: var(--notices-room);
      padding: var(--notices-pad, var(--space-2)) var(--space-4);
      overflow: hidden auto;
      background: var(--color-cream);
      box-shadow: var(--shadow-float);
    }

    :host-context(:fullscreen) .notice:empty {
      inset-block-end: 0;
    }

    :host-context(:fullscreen) .autosave {
      display: none;
    }

    /* Los textos y los botones, en la misma fila si caben. */
    :host-context(:fullscreen) :is(.panel, .notice:has(button)) {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-3);
    }

    :host-context(:fullscreen) .panel {
      padding: 0;
      border: 0;
      background: none;
    }

    :host-context(:fullscreen) :is(.panel, .notice:not(:empty)) ~ .panel {
      padding-block-start: var(--space-3);
      border-block-start: 1px solid var(--color-line);
    }

    :host-context(:fullscreen) .panel > p {
      flex: 1 1 20rem;
    }

    :host-context(:fullscreen) .button {
      padding-inline: var(--space-3);
    }

    /* La chuleta, en las columnas que quepan. Es larga: sus botones, antes, siempre a la vista. */
    :host-context(:fullscreen) dl {
      order: 1;
      flex: 1 0 100%;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
    }

    :host-context(:fullscreen) dl div {
      display: block;
    }

    :host-context(:fullscreen) dt {
      display: inline-block;
      margin-inline-end: var(--space-2);
    }

    :host-context(:fullscreen) dd {
      display: inline;
    }

    /* Una tableta tumbada: lo que no lleva panel cabe en la esquina, al lado de la lectura. */
    @media (min-width: 64rem) and (orientation: landscape) and (max-aspect-ratio: 19/12) {
      :host-context(:fullscreen):not(:has(.panel)) {
        --notices-room: calc(100dvh - var(--stage-top) - var(--stage-height) - var(--space-5));
        --notices-pad: var(--space-3);
        position: fixed;
        inset: auto var(--space-4) var(--space-4)
          calc(50vw + var(--stage-reading-width) / 2 + var(--space-4));
      }
    }

    /* Una pantalla ancha: en el hueco de la derecha, sin tapar nada. */
    @media (min-width: 64rem) and (min-height: 32.01rem) and (min-aspect-ratio: 19/12) {
      :host-context(:fullscreen) {
        --notices-room: calc(100dvh - 2 * var(--space-4));
        --notices-pad: var(--space-3);
        position: fixed;
        inset: auto var(--space-4) var(--space-4)
          calc(50vw + max(var(--stage-width), var(--stage-reading-width)) / 2 + var(--space-4));
        max-inline-size: 24rem;
      }

      /* Aquí la chuleta cabe entera, menos en una ventana muy baja. */
      @media (min-height: 38rem) {
        :host-context(:fullscreen) dl {
          order: 0;
        }
      }
    }

    /* El móvil tumbado: en la columna de la barra, al lado del aparato. */
    @media (orientation: landscape) and (max-height: 32rem) and (min-width: 40rem) {
      :host-context(:fullscreen) {
        margin-inline-start: calc(
          min(var(--stage-edge) + var(--stage-width), var(--stage-beside)) + var(--space-4)
        );
      }
    }

    /* En el modo de alto contraste no hay ni fondo ni sombra: la hoja, con su filo. */
    @media (forced-colors: active) {
      :host-context(:fullscreen):has(.panel, .notice:not(:empty)) {
        border: 1px solid;
      }
    }
  `,
})
export class InstrumentNotices {
  /** Se ha ido el panel de la canción que falta, y con él, el botón que tenía el foco. */
  readonly songSkipped = output<void>();
  /** Un aviso se ha ido con el botón que tenía el foco: cómo hay que ponerlo en otro sitio. */
  readonly focusLost = output<FocusOptions>();

  protected readonly store = inject(SessionStore);
  protected readonly text = INSTRUMENT_COMMON_CONTENT;
  protected readonly guideText = FIRST_LOOP_CONTENT;
  protected readonly engineText = SESSION_CONTENT.engine;
  protected readonly recoveryText = SESSION_CONTENT.recovery;
  protected readonly updateText = UPDATE_CONTENT;
  protected readonly missingText = SESSION_CONTENT.missingSong;
  protected readonly autosaveSong = SESSION_CONTENT.autosaveSong;
  protected readonly shortcuts = [...this.text.help.shortcuts, ...this.text.help.controls];

  /**
   * El estado del audio, si no suena con normalidad; si no, los auriculares, mientras se graba con
   * una canción puesta; o nada.
   */
  protected readonly statusNotice = computed(() => {
    const state = this.store.engineState();
    if (this.store.needsGesture()) return this.engineText.needsGesture;
    if (state === 'loading') return this.engineText.loading;
    if (state === 'interrupted') return this.engineText.interrupted;
    if (state === 'standby') return this.engineText.standby;
    return this.store.headphones() ? SESSION_CONTENT.headphones : null;
  });

  protected readonly fatalError = computed(() => {
    const error = this.store.engineError();
    return this.store.engineState() === 'error' && error ? SESSION_CONTENT.problems[error] : null;
  });

  protected readonly recoveryDates = computed(() => {
    const recovery = this.store.recovery();
    if (!recovery) return null;
    const format = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeStyle: 'short' });
    return {
      main: format.format(recovery.main),
      pending: recovery.pending === null ? null : format.format(recovery.pending),
    };
  });

  /** La canción que le falta a la sesión, con el nombre de su archivo, entero, y lo que dura. */
  protected readonly missingSong = computed(() => {
    const song = this.store.missingSong();
    return song && this.missingText.text(songName(song.source, song.id), songLength(song.seconds));
  });
  protected readonly ownSong = computed(() => this.store.audio().song?.source === 'file');

  /**
   * Hay una versión nueva, y se puede decir: nunca mientras se graba o se guarda, ni con la pregunta
   * de recuperar sin contestar (primero una cosa y luego la otra).
   */
  protected readonly updateReady = computed(
    () =>
      this.offline.updateReady() &&
      this.store.audio().recording === 'idle' &&
      this.store.busy() === 'idle' &&
      this.store.recovery() === null,
  );

  private readonly offline = inject(OfflineApp);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly guide = inject(FirstLoopProgress);
  /** «Cancelar», el primero al pedir confirmación: el foco pasa a él (el botón pulsado se ha ido). */
  private readonly cancelRecoverButton = viewChild<ElementRef<HTMLButtonElement>>('cancelRecover');
  /** El botón que tiene el foco, su panel y si se ve el foco (con el teclado, y no con un toque). */
  private focused: {
    readonly button: Element;
    readonly panel: Element | null;
    readonly visible: boolean;
  } | null = null;

  constructor() {
    effect(() => this.cancelRecoverButton()?.nativeElement.focus());
    // La hoja de la pantalla completa se desplaza: un aviso nuevo, que va arriba, la lleva allí. Uno
    // que ya estaba no: el mismo mensaje se vuelve a poner a los 3 s, sin su rótulo de la pantalla.
    const errorId = computed(() => {
      const message = this.store.message();
      return message?.tone === 'error' ? message.id : null;
    });
    for (const notice of [this.fatalError, this.statusNotice, errorId]) {
      effect(() => {
        if (notice() !== null) this.host.nativeElement.scrollTop = 0;
      });
    }
    afterEveryRender(() => this.keepFocus());
  }

  protected onFocus({ target }: FocusEvent): void {
    const button = target as Element;
    this.focused = {
      button,
      panel: button.closest('.panel'),
      visible: button.matches(':focus-visible'),
    };
  }

  /** Si el foco se va a otro sitio, se olvida. Si lo que se va es el botón, no: es de `keepFocus`. */
  protected onBlur(): void {
    // Chromium avisa también al quitar el botón, y antes de quitarlo: se mira después.
    queueMicrotask(() => {
      const button = this.focused?.button;
      if (button?.isConnected && button !== document.activeElement) this.focused = null;
    });
  }

  /**
   * Si un aviso se va con el botón que tenía el foco, el foco no se pierde: pasa a lo que pregunta
   * ahora su panel (tras «Cancelar») o, si no queda nada, al aparato. Se mira al acabar de pintar y no
   * al pulsar, porque recuperar tarda y puede no salir. En la página, con el ratón o con el dedo, sin
   * desplazarla: quien cierra la chuleta no pide volver arriba.
   */
  private keepFocus(): void {
    if (!this.focused || this.focused.button.isConnected) return;
    const { panel, visible } = this.focused;
    this.focused = null;
    if (document.activeElement !== document.body) return;
    const options = { preventScroll: !visible && !document.fullscreenElement };
    const next = panel?.isConnected ? panel.querySelector('button') : null;
    if (next) next.focus(options);
    else this.focusLost.emit(options);
  }

  protected skipSong(): void {
    this.store.forgetMissingSong();
    this.songSkipped.emit();
  }

  protected closeHelp(): void {
    this.store.input({ type: 'toggle-help' });
  }

  /** «Recargar», con lo que haya en las capas ya autoguardado. Si no se puede guardar, no recarga. */
  protected async reload(): Promise<void> {
    if (await this.store.saveNow()) this.offline.reload();
  }

  /** «Ahora no»: el aviso se va y el foco pasa a la tecla de reproducir, para no perderse. */
  protected postponeUpdate(): void {
    this.offline.postpone();
    const instrument = this.host.nativeElement.parentElement;
    if (instrument) focusControl(instrument, 'play');
  }

  /** La guía, otra vez: la chuleta se cierra y el foco pasa a ella. */
  protected openGuide(): void {
    this.closeHelp();
    this.guide.restart();
  }
}
