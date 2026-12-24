import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { songLength, songOn, SONGS } from '../../instrument';
import { SessionStore } from '../../state';
import { InstrumentShell } from './instrument-shell';
import { SONG_PICKER_CONTENT } from './song-picker.content';

/** La lista en la capa de arriba, sobre todo y sin recortes (en los navegadores que la tienen). */
const NATIVE_POPOVER =
  typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

/**
 * «Poner una canción» (PLAN fase 12): la entrada a la vista para lo mismo que hace el menú CANCIÓN,
 * junto a la barra de vistas del 3D y debajo del plato HTML. Con dos toques suena una canción: el
 * botón abre la lista y cada fila la pone. La que está puesta va en negativo, como los conmutadores
 * pulsados, y el disco del icono lleva su etiqueta del color de la del aparato.
 *
 * La lista es un `popover` del navegador: se abre y se cierra con el botón (sin JS), con Esc o
 * tocando fuera, va por encima de todo (también en pantalla completa) y devuelve el foco al botón.
 * Con una canción puesta, el foco pasa a «Reproducir» (`InstrumentShell`): ahí Espacio la pausa y
 * valen los demás atajos. Y si el tabulador sale de ella, se cierra, que taparía lo que viene detrás.
 *
 * Son botones normales, que se recorren con el tabulador, y no un `role="menu"`: ese promete las
 * flechas y su foco. En un navegador sin `popover`, la enseñan y la esconden el botón y Esc.
 *
 * Al ancho del móvil sube desde abajo, a lo ancho de la pantalla. En el resto va en dos columnas, las
 * de Torno y los clásicos, encima de su botón; si no cabe, debajo, y si tampoco, sobre él (donde no
 * haya anclas de CSS, en el centro de la pantalla).
 */
@Component({
  selector: 'trn-song-picker',
  host: {
    'data-sin-atajos': '',
    '(keydown.escape)': 'onEscape()',
    '(focusout)': 'onFocusOut($event)',
  },
  template: `
    <button
      #trigger
      type="button"
      class="toggle trigger"
      popovertarget="trn-canciones"
      [attr.aria-expanded]="open()"
      (click)="onTrigger()"
    >
      <!-- Un disco con su etiqueta. -->
      <svg class="record" [class.has-song]="hasSong()" viewBox="0 0 20 20" aria-hidden="true">
        <circle class="record__vinyl" cx="10" cy="10" r="9.5" />
        <circle class="record__label" cx="10" cy="10" r="4.5" />
        <circle class="record__spindle" cx="10" cy="10" r="1" />
      </svg>
      {{ text.open }}
    </button>
    <div
      #list
      id="trn-canciones"
      class="list"
      popover
      role="group"
      [attr.aria-label]="text.list"
      [class.is-open]="!native && open()"
      (toggle)="open.set($event.newState === 'open')"
    >
      <p class="intro">{{ text.intro }}</p>
      <ul class="songs" role="list">
        @for (song of songs; track song.id) {
          <li>
            <button
              type="button"
              class="row"
              [attr.aria-current]="library() === song.id ? 'true' : null"
              (click)="choose(song.id)"
            >
              <span class="row__title">{{ song.title }}</span
              >&ngsp;<span class="row__note">{{ song.note }}</span
              >&ngsp;<span class="row__time">{{ song.time }}</span>
            </button>
          </li>
        }
        <li class="file">
          <button
            type="button"
            class="row"
            [attr.aria-current]="file() === null ? null : 'true'"
            (click)="chooseFile()"
          >
            <span class="row__title">{{ text.file.title }}</span
            >&ngsp;<span class="row__note">{{ file() ?? text.file.hint }}</span>
          </button>
        </li>
      </ul>
      @if (hasSong()) {
        <button type="button" class="remove" (click)="remove()">{{ text.remove }}</button>
      }
    </div>
  `,
  styleUrl: './song-picker.css',
})
export class SongPicker {
  protected readonly store = inject(SessionStore);
  protected readonly text = SONG_PICKER_CONTENT;
  protected readonly native = NATIVE_POPOVER;
  protected readonly songs = SONGS.map(({ id, title, composer, seconds }) => ({
    id,
    title,
    note: composer ?? SONG_PICKER_CONTENT.notes[id] ?? '',
    time: songLength(seconds),
  }));

  protected readonly open = signal(false);
  /** La que se prepara o, si no, la que está puesta (el estado del audio cambia hasta 10 veces/s). */
  private readonly current = computed(() => songOn(this.store.audio()));
  protected readonly hasSong = computed(() => this.current() !== null);
  /** El `id` de la incluida que está puesta, o `null`. */
  protected readonly library = computed(() => {
    const current = this.current();
    return current?.source === 'library' ? current.id : null;
  });
  /** El nombre del archivo propio que está puesto, entero, o `null`. */
  protected readonly file = computed(() => {
    const current = this.current();
    return current?.source === 'file' ? current.id : null;
  });

  private readonly shell = inject(InstrumentShell);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  /** Sin `popover`, el botón enseña y esconde la lista; con él, lo hace el navegador. */
  protected onTrigger(): void {
    if (!this.native) this.open.update((open) => !open);
  }

  protected onEscape(): void {
    if (!this.native && this.open()) this.close();
  }

  /** El tabulador ha salido de la lista (si no se sabe adónde va el foco, nada). */
  protected onFocusOut({ relatedTarget }: FocusEvent): void {
    if (!(relatedTarget instanceof Node) || !this.isOpen()) return;
    if (!this.host.nativeElement.contains(relatedTarget)) this.hide();
  }

  protected choose(song: string): void {
    this.close();
    this.shell.focusPlay();
    this.store.input({ type: 'choose-song', song });
  }

  /**
   * Abre el selector de archivos (en el propio gesto: el navegador no lo abre después). El foco
   * espera en el botón: si se elige uno, pasa a «Reproducir» (`InstrumentShell`).
   */
  protected chooseFile(): void {
    this.close();
    this.store.input({ type: 'open-song' });
  }

  protected remove(): void {
    this.close();
    this.store.input({ type: 'remove-song' });
  }

  /** Se le pregunta al navegador: su aviso (`toggle`) llega un instante después de abrirla. */
  private isOpen(): boolean {
    return this.native ? this.list().nativeElement.matches(':popover-open') : this.open();
  }

  /** Cierra la lista, y el foco vuelve al botón (con `popover`, lo devuelve el navegador). */
  private close(): void {
    this.hide();
    if (!this.native) this.trigger().nativeElement.focus();
  }

  private hide(): void {
    if (this.native) this.list().nativeElement.hidePopover();
    else this.open.set(false);
  }
}
