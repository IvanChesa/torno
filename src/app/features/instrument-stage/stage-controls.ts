import {
  Component,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  viewChildren,
} from '@angular/core';
import { control, isKey, type ControlId, type ControlKind } from '../../instrument';
import type { ControlBox } from '../../scene';
import { ControlDirective, type ScreenAxis } from '../instrument-common/control.directive';
import { controlHintId } from '../instrument-common/instrument-shell';

/**
 * El orden del tabulador: el del plato HTML. Las teclas, de izquierda a derecha como en el aparato
 * desde la fase 11 (grabar, reproducir, deshacer).
 */
const ORDER: readonly ControlId[] = [
  'main',
  'layer-0',
  'layer-1',
  'layer-2',
  'layer-3',
  'record',
  'play',
  'undo',
  'disc',
  'arm',
  'volume',
  'standby',
];

/** Hacia arriba o hacia la derecha, sube (lo de siempre, mientras no llega la proyección). */
const DEFAULT_AXIS: ScreenAxis = { x: 1, y: -1 };

interface ZoneItem {
  readonly id: ControlId;
  readonly name: string;
  readonly kind: ControlKind;
  readonly button: boolean;
  readonly hint: string;
  /** El eje del arrastre que da la cámara (el brazo y la rueda); `null`: el de siempre. */
  readonly axis: (() => ScreenAxis) | null;
}

/**
 * La capa de controles del 3D (PLAN §4.7, D10): un elemento nativo por control, encima de su pieza,
 * con la misma directiva que el plato HTML (los mismos gestos, el mismo teclado y los mismos
 * nombres). Las teclas son `button` y lo demás `role="slider"`.
 *
 * Las posiciones las escribe `place()` directamente en el DOM, fuera de los signals, solo cuando
 * cambian la cámara o el tamaño. Cada zona es la cara de su pieza proyectada y nunca menos de
 * 44×44 px; la del disco es una elipse (redonda también para el puntero). Hasta la primera
 * proyección no se ven. La capa recorta lo que se sale del lienzo (si no, la página se ensanchaba en
 * «Capas»), y se ocultan, y dejan de recibir el foco, los controles a los que no les quedan 44 px
 * dentro y los que tapa otra pieza en «Inspeccionar». En la órbita, el disco no se agarra con el
 * puntero: arrastrar encima gira el aparato (con el teclado, sí). Y el reposo, que va en la trasera,
 * se pulsa con el puntero solo cuando se ve su cara (`away`); con el teclado, siempre.
 *
 * Los controles no dejan desplazar la página (`touch-action: none`); el lienzo de debajo, sí.
 */
@Component({
  selector: 'trn-stage-controls',
  imports: [ControlDirective],
  host: { '[class.is-orbit]': 'orbit()' },
  template: `
    @for (item of items; track item.id) {
      @if (item.button) {
        <button
          #zone
          type="button"
          class="zone zone--{{ item.kind }}"
          [trnControl]="item.id"
          [attr.aria-describedby]="item.hint"
          (focus)="onFocus(item.id, $event)"
          (blur)="onBlur(item.id)"
          (pointerenter)="onEnter(item.id, $event)"
          (pointerleave)="onLeave(item.id)"
        >
          <span class="visually-hidden">{{ item.name }}</span>
        </button>
      } @else {
        <div
          #zone
          class="zone zone--{{ item.kind }}"
          [trnControl]="item.id"
          [trnAxisSource]="item.axis"
          [attr.aria-describedby]="item.hint"
          (focus)="onFocus(item.id, $event)"
          (blur)="onBlur(item.id)"
          (pointerenter)="onEnter(item.id, $event)"
          (pointerleave)="onLeave(item.id)"
        ></div>
      }
    }
  `,
  styles: `
    :host {
      position: absolute;
      inset: 0;
      overflow: clip;
      pointer-events: none;
    }

    :host(.is-orbit) .zone--disc,
    .zone.is-away {
      pointer-events: none;
    }

    :host(:not(.is-placed)) .zone {
      visibility: hidden;
    }

    .zone {
      position: absolute;
      inset-inline-start: var(--x, 0);
      inset-block-start: var(--y, 0);
      box-sizing: border-box;
      /* Los 44 px como poco los pone la proyección (scene/projection.ts). */
      inline-size: var(--w, 0);
      block-size: var(--h, 0);
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      translate: -50% -50%;
      pointer-events: auto;
      touch-action: none;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
      /* Mantener con el dedo no abre la selección de texto ni el menú del sistema (iOS). */
      -webkit-touch-callout: none;
      user-select: none;
    }

    .zone--dial,
    .zone--disc,
    .zone--button {
      border-radius: 50%;
    }

    .zone--key,
    .zone--wheel,
    .zone--arm {
      border-radius: var(--radius-s);
    }

    .zone--dial,
    .zone--wheel,
    .zone--arm {
      cursor: grab;
    }

    .zone--disc {
      cursor: grab;
    }

    /*
     * El foco, encima del 3D: el anillo cobalto con un halo crema por fuera. Sobre el marfil se ve el
     * cobalto; sobre el vinilo y sobre las teclas, el crema (técnica C40). Rodea la pieza y no su
     * zona, que no se ve: la de una tecla, de 44 px, llega a la pantalla, y el anillo la tapaba.
     */
    .zone:focus-visible {
      outline: none;
    }

    .zone:focus-visible::after {
      content: '';
      position: absolute;
      inset-inline-start: calc(50% + var(--ring-x, 0px));
      inset-block-start: calc(50% + var(--ring-y, 0px));
      inline-size: max(1.5rem, var(--ring-w, 0px));
      block-size: max(1.5rem, var(--ring-h, 0px));
      translate: -50% -50%;
      border-radius: inherit;
      outline: var(--instrument-focus-ring);
      outline-offset: 2px;
      box-shadow: 0 0 0 7px var(--instrument-focus-halo);
      pointer-events: none;
      /*
       * Con los colores forzados del sistema, el aparato (una imagen) sigue siendo marfil: con los del
       * tema, el anillo podía no verse encima. Se queda con los suyos.
       */
      forced-color-adjust: none;
    }
  `,
})
export class StageControls {
  /** En «Inspeccionar»: el disco no se agarra con el puntero (arrastrar gira el aparato). */
  readonly orbit = input(false);
  /** El control que señala la guía «Tu primer bucle»: mientras señale uno, el anillo de luz es suyo. */
  readonly guided = input<ControlId | null>(null);
  /**
   * El control del anillo de luz del 3D: el que señala la guía, el enfocado con el teclado (salvo una
   * tecla: le basta el anillo del elemento) o el que está bajo el puntero, o ninguno.
   */
  readonly highlight = output<ControlId | null>();
  /** El control enfocado ha quedado tapado (en «Inspeccionar»): el foco tiene que ir a otro sitio. */
  readonly focusLost = output<void>();

  protected readonly items: readonly ZoneItem[] = ORDER.map((id) => {
    const spec = control(id);
    const projected = id === 'arm' || id === 'volume';
    return {
      id,
      name: spec.name,
      kind: spec.kind,
      button: spec.role === 'button',
      hint: controlHintId(id),
      axis: projected ? () => this.axes.get(id) ?? DEFAULT_AXIS : null,
    };
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly zones = viewChildren<ElementRef<HTMLElement>>('zone');
  private readonly axes = new Map<ControlId, ScreenAxis>();
  private focused: ControlId | null = null;
  private hovered: ControlId | null = null;
  private shown: ControlId | null = null;

  constructor() {
    // La guía pasa a otro control (o se cierra): el anillo del 3D (sistema externo), con ella.
    effect(() => {
      this.guided();
      untracked(() => this.update());
    });
  }

  /** Pone cada control encima de su pieza (en píxeles del lienzo). Fuera de los signals. */
  place(boxes: readonly ControlBox[]): void {
    const byId = new Map(boxes.map((box) => [box.id, box]));
    for (const zone of this.zones()) {
      const element = zone.nativeElement;
      const box = byId.get(element.dataset['control'] as ControlId);
      if (!box) continue;
      const px = (name: string, value: number) =>
        element.style.setProperty(name, `${value.toFixed(1)}px`);
      px('--x', box.zoneX);
      px('--y', box.zoneY);
      px('--w', box.zoneWidth);
      px('--h', box.zoneHeight);
      // La pieza dentro de su zona, para el anillo de foco.
      px('--ring-x', box.x - box.zoneX);
      px('--ring-y', box.y - box.zoneY);
      px('--ring-w', box.width);
      px('--ring-h', box.height);
      const hide = !box.visible;
      if (hide && element.style.visibility !== 'hidden' && element === document.activeElement) {
        this.focusLost.emit();
      }
      element.style.visibility = hide ? 'hidden' : '';
      element.classList.toggle('is-away', box.away);
      this.axes.set(box.id, box.axis);
    }
    this.host.nativeElement.classList.toggle('is-placed', boxes.length > 0);
  }

  protected onFocus(id: ControlId, event: FocusEvent): void {
    // El anillo del 3D acompaña al del elemento: solo con el teclado (`:focus-visible`).
    this.focused = (event.target as HTMLElement).matches(':focus-visible') ? id : null;
    this.update();
  }

  protected onBlur(id: ControlId): void {
    if (this.focused === id) this.focused = null;
    this.update();
  }

  protected onEnter(id: ControlId, event: PointerEvent): void {
    if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
    this.hovered = id;
    this.update();
  }

  protected onLeave(id: ControlId): void {
    if (this.hovered === id) this.hovered = null;
    this.update();
  }

  private update(): void {
    // Con el teclado, el anillo del elemento rodea la cara de la tecla: el del 3D, que va por el
    // mismo sitio, sobra.
    const wanted = this.guided() ?? this.focused ?? this.hovered;
    const next = wanted && wanted === this.focused && isKey(wanted) ? null : wanted;
    if (next === this.shown) return;
    this.shown = next;
    this.highlight.emit(next);
  }
}
