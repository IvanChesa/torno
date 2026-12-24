import { Component, computed, effect, ElementRef, inject, output, viewChild } from '@angular/core';
import { songLength, songName } from '../../instrument';
import { SESSION_CONTENT, SessionStore } from '../../state';
import { INSTRUMENT_COMMON_CONTENT } from './instrument-common.content';

/**
 * Avisos alrededor del instrumento: el estado del audio («Toca para activar el sonido», reposo…),
 * los auriculares mientras se graba con una canción puesta, los errores (en una región
 * `role="alert"` que siempre está), recuperar el autoguardado, elegir el archivo de la canción que
 * le falta a la sesión, la chuleta de atajos y el aviso de que la sesión se autoguarda en este
 * navegador.
 */
@Component({
  selector: 'trn-instrument-notices',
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
        <button type="button" class="button button--secondary" (click)="closeHelp()">
          {{ text.help.close }}
        </button>
      </section>
    }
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
  `,
})
export class InstrumentNotices {
  /** Se ha ido el panel de la canción que falta, y con él, el botón que tenía el foco. */
  readonly songSkipped = output<void>();

  protected readonly store = inject(SessionStore);
  protected readonly text = INSTRUMENT_COMMON_CONTENT;
  protected readonly engineText = SESSION_CONTENT.engine;
  protected readonly recoveryText = SESSION_CONTENT.recovery;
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

  /** «Cancelar», el primero al pedir confirmación: el foco pasa a él (el botón pulsado se ha ido). */
  private readonly cancelRecoverButton = viewChild<ElementRef<HTMLButtonElement>>('cancelRecover');

  constructor() {
    effect(() => this.cancelRecoverButton()?.nativeElement.focus());
  }

  protected skipSong(): void {
    this.store.forgetMissingSong();
    this.songSkipped.emit();
  }

  protected closeHelp(): void {
    this.store.input({ type: 'toggle-help' });
  }
}
