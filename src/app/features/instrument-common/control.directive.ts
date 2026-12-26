import { computed, Directive, ElementRef, inject, input, type OnDestroy } from '@angular/core';
import {
  accelerated,
  CIRCULAR_SWEEP,
  circularSteps,
  control,
  controlValue,
  gesture,
  HOLD_MS,
  IDLE,
  keyDown,
  keyUp,
  PX_PER_STEP,
  wrapAngle,
  type ControlId,
  type GestureOutput,
  type GestureState,
  type KeyAction,
  type KeyInput,
} from '../../instrument';
import { SessionStore } from '../../state';
import { FirstLoopProgress } from './first-loop-progress';

/** El `click` que llega tras soltar el puntero, como mucho este tiempo después. */
const CLICK_AFTER_POINTER_MS = 600;
/** Lo que se puede acercar o alejar del centro de un dial un arrastre en círculo. */
const CIRCLE_TOLERANCE = 0.3;

/** Una dirección en la pantalla (x a la derecha, y hacia abajo). */
export interface ScreenAxis {
  readonly x: number;
  readonly y: number;
}

/**
 * Un control del instrumento (PLAN §4.7, D10): el mismo elemento recibe el puntero, el táctil, el
 * teclado y el lector de pantalla, en el plato HTML y encima del 3D. En las teclas (`button`
 * nativo), pulsar es su `click` (también con Intro, Espacio o el clic virtual de un lector) y
 * mantener sale del puntero o de Mayús+Intro. En los diales, el disco, el brazo y la rueda
 * (`role="slider"`), los gestos van por la máquina de `instrument/gestures` y el teclado por
 * `instrument/keyboard`.
 *
 * Arrastrar deprisa mueve más (aceleración). Un dial también se gira en círculo: tras dar 45° de
 * vuelta alrededor de su centro, el arrastre sigue al ángulo (270° son todo su recorrido).
 *
 * El que señala la guía «Tu primer bucle» lleva `data-guiado`: el plato le pone su anillo
 * (`plate-controls.css`); en el 3D es el de luz.
 */
@Directive({
  selector: '[trnControl]',
  host: {
    '[attr.role]': 'isButton() ? null : "slider"',
    '[attr.tabindex]': 'isButton() ? null : 0',
    '[attr.aria-label]': 'spec().name',
    '[attr.aria-valuemin]': 'value()?.min',
    '[attr.aria-valuemax]': 'value()?.max',
    '[attr.aria-valuenow]': 'value()?.now',
    '[attr.aria-valuetext]': 'value()?.text',
    '[attr.aria-pressed]': 'pressed()',
    '[attr.data-control]': 'trnControl()',
    '[attr.data-guiado]': 'guide.control() === trnControl() ? "" : null',
    '[style.--value]': 'fraction()',
    '(pointerdown)': 'onPointerDown($event)',
    '(pointermove)': 'onPointerMove($event)',
    '(pointerup)': 'onPointerUp($event)',
    '(pointercancel)': 'onPointerCancel()',
    '(lostpointercapture)': 'onPointerCancel()',
    '(click)': 'onClick($event)',
    '(keydown)': 'onKeyDown($event)',
    '(keyup)': 'onKeyUp($event)',
    '(focusout)': 'release()',
    '(window:blur)': 'release()',
  },
})
export class ControlDirective implements OnDestroy {
  readonly trnControl = input.required<ControlId>();
  /**
   * Hacia dónde sube el valor al arrastrar, en la pantalla (x a la derecha, y hacia abajo). Por
   * defecto, hacia arriba o hacia la derecha; el brazo y la rueda del plato redondo lo cambian para
   * seguir su recorrido.
   */
  readonly trnAxis = input<ScreenAxis>({ x: 1, y: -1 });
  /**
   * Si está, el eje se pide al arrastrar (y manda sobre `trnAxis`): encima del 3D, el del brazo y el
   * de la rueda dependen de la cámara, y cambian sin pasar por los signals.
   */
  readonly trnAxisSource = input<(() => ScreenAxis) | null>(null);

  private readonly store = inject(SessionStore);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly guide = inject(FirstLoopProgress);
  protected readonly spec = computed(() => control(this.trnControl()));
  protected readonly isButton = computed(() => this.spec().role === 'button');
  protected readonly value = computed(() =>
    controlValue(this.trnControl(), this.store.state(), this.store.audio()),
  );
  /** Posición del valor entre 0 y 1 (para dibujar la aguja del dial). */
  protected readonly fraction = computed(() => {
    const value = this.value();
    return value && value.max > value.min ? (value.now - value.min) / (value.max - value.min) : 0;
  });
  protected readonly pressed = computed(() => {
    const audio = this.store.audio();
    if (this.trnControl() === 'play') return audio.transport === 'playing';
    if (this.trnControl() === 'record') return audio.recording !== 'idle';
    if (this.trnControl() === 'standby') return audio.standby;
    return null;
  });

  private gestureState: GestureState = IDLE;
  private holdTimer: ReturnType<typeof setTimeout> | undefined;
  /** Hasta cuándo el `click` que sigue a un gesto de puntero ya está atendido. */
  private suppressClickUntil = 0;
  private remainder = 0;
  /** Disco y diales: ángulo del puntero alrededor del centro; el disco, vueltas desde que se agarró. */
  private angle = 0;
  private turns = 0;
  /**
   * Diales: lo que ha girado el puntero alrededor del centro sin acercarse ni alejarse de él, a qué
   * distancia empezó y si ya se sigue al ángulo.
   */
  private swept = 0;
  private startDistance = 0;
  private circular = false;
  /** El último movimiento del puntero: su ángulo, su distancia al centro y su momento. */
  private pointerAngle = 0;
  private pointerDistance = 0;
  private pointerTime = 0;
  private lastTurnTime = 0;

  ngOnDestroy(): void {
    clearTimeout(this.holdTimer);
    if (this.gestureState.phase === 'grabbed') this.store.input({ type: 'drop' });
  }

  protected onPointerDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    this.element.nativeElement.setPointerCapture?.(event.pointerId);
    const spec = this.spec();
    this.remainder = 0;
    this.swept = 0;
    this.circular = false;
    this.track(event);
    this.angle = this.pointerAngle;
    this.startDistance = this.pointerDistance;
    this.lastTurnTime = event.timeStamp;
    this.feed({ type: 'down', time: event.timeStamp, x: event.clientX, y: event.clientY });
    if (spec.kind === 'disc') {
      this.turns = 0;
    } else if (spec.gestures.includes('hold')) {
      clearTimeout(this.holdTimer);
      const start = event.timeStamp;
      this.holdTimer = setTimeout(
        () => this.feed({ type: 'tick', time: start + HOLD_MS }),
        HOLD_MS,
      );
    }
  }

  protected onPointerMove(event: PointerEvent): void {
    if (this.gestureState.phase === 'idle') return;
    this.track(event);
    if (this.spec().kind === 'disc' && this.gestureState.phase === 'grabbed') {
      // El disco sigue al ángulo del puntero alrededor de su centro: una vuelta, un compás.
      const delta = wrapAngle(this.pointerAngle - this.angle);
      this.angle = this.pointerAngle;
      this.turns += delta / (2 * Math.PI);
      this.store.input({ type: 'drag', turns: this.turns });
      return;
    }
    this.feed({ type: 'move', time: event.timeStamp, x: event.clientX, y: event.clientY });
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.gestureState.phase === 'idle') return;
    clearTimeout(this.holdTimer);
    const outputs = this.feed({ type: 'up', time: event.timeStamp });
    // En los botones, una pulsación es su `click`, que llega justo después; lo demás (mantener,
    // arrastrar, los diales) ya está atendido y ese `click` se ignora.
    const buttonPress = this.isButton() && outputs.some((output) => output.type === 'press');
    this.suppressClickUntil = buttonPress ? 0 : event.timeStamp + CLICK_AFTER_POINTER_MS;
  }

  protected onPointerCancel(): void {
    if (this.gestureState.phase === 'idle') return;
    clearTimeout(this.holdTimer);
    this.feed({ type: 'cancel' });
  }

  /**
   * El disco no se queda agarrado si el foco se va del control o de la ventana (Tab, Alt+Tab, otra
   * pestaña): el `keyup` de Espacio, o el `pointerup`, llegaría a otro sitio.
   */
  protected release(): void {
    if (this.spec().kind !== 'disc') return;
    this.onPointerCancel();
    this.store.input({ type: 'drop' });
  }

  protected onClick(event: MouseEvent): void {
    // Un clic sin gesto de puntero: Intro o Espacio en un botón, o el clic de un lector de pantalla.
    if (event.timeStamp < this.suppressClickUntil) {
      this.suppressClickUntil = 0;
      return;
    }
    if (this.spec().gestures.includes('press')) {
      this.store.input({ type: 'press', control: this.trnControl(), at: event.timeStamp });
    }
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const menu = this.store.state().menu;
    const listNavigation = this.trnControl() === 'main' && menu.open && !menu.edit && !menu.confirm;
    const action = keyDown(this.spec(), keyInput(event), listNavigation);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    this.run(action, event.timeStamp);
  }

  protected onKeyUp(event: KeyboardEvent): void {
    const action = keyUp(this.spec(), keyInput(event));
    if (!action) return;
    event.preventDefault();
    this.run(action, event.timeStamp);
  }

  /** `at`: el momento de la tecla (`event.timeStamp`), para las pulsaciones. */
  private run(action: KeyAction, at: number): void {
    const id = this.trnControl();
    const spec = this.spec();
    switch (action.type) {
      case 'press':
        this.store.input({ type: 'press', control: id, at });
        return;
      case 'hold':
        this.store.input({ type: 'hold', control: id });
        return;
      case 'step':
        this.store.input({ type: 'turn', control: id, steps: action.steps });
        return;
      case 'min':
      case 'max':
        this.store.input({
          type: 'set',
          control: id,
          value: action.type === 'min' ? spec.min : spec.max,
        });
        return;
      case 'escape':
        this.store.input({ type: 'escape' });
        return;
      case 'grab':
      case 'drop':
        this.store.input({ type: action.type });
        return;
      case 'none':
        return;
    }
  }

  private feed(input: Parameters<typeof gesture>[1]): readonly GestureOutput[] {
    const spec = this.spec();
    const step = gesture(this.gestureState, input, {
      grab: spec.kind === 'disc',
      hold: spec.gestures.includes('hold'),
      turn: spec.gestures.includes('turn'),
    });
    this.gestureState = step.state;
    const at = 'time' in input ? input.time : undefined;
    for (const output of step.outputs) this.handle(output, at);
    return step.outputs;
  }

  /** `at`: el momento del evento que ha dado la salida (`event.timeStamp`), para las pulsaciones. */
  private handle(output: GestureOutput, at: number | undefined): void {
    const id = this.trnControl();
    switch (output.type) {
      case 'press':
        // En los botones, pulsar es su `click` (que llega justo después).
        if (!this.isButton()) this.store.input({ type: 'press', control: id, at });
        return;
      case 'hold':
        this.store.input({ type: 'hold', control: id });
        return;
      case 'turn': {
        this.remainder += this.turnSteps(output.dx, output.dy);
        const steps = Math.trunc(this.remainder);
        if (steps !== 0) {
          this.remainder -= steps;
          this.store.input({ type: 'turn', control: id, steps });
        }
        return;
      }
      case 'grab':
        this.store.input({ type: 'grab' });
        return;
      case 'drop':
        this.store.input({ type: 'drop' });
        return;
      default:
        return;
    }
  }

  /**
   * Los pasos de un tramo de arrastre. En el sentido de su eje (hacia arriba o hacia la derecha, si
   * no dice otro), con aceleración. En un dial que ya ha dado 45° de vuelta alrededor de su centro,
   * los del ángulo que ha girado (a favor de las agujas del reloj, sube).
   */
  private turnSteps(dx: number, dy: number): number {
    const spec = this.spec();
    const elapsed = this.pointerTime - this.lastTurnTime;
    this.lastTurnTime = this.pointerTime;
    if (spec.kind === 'dial') {
      const delta = wrapAngle(this.pointerAngle - this.angle);
      this.angle = this.pointerAngle;
      // En círculo, el puntero va alrededor del centro a la misma distancia (±30 %), y no muy cerca
      // de él (ahí el ángulo salta con cualquier temblor). Un arrastre en vertical que empieza a un
      // lado también gira alrededor del centro, pero se aleja de él: sigue en vertical.
      const radius = this.element.nativeElement.getBoundingClientRect().width / 2;
      const around =
        this.startDistance > radius / 2 &&
        Math.abs(this.pointerDistance - this.startDistance) <=
          CIRCLE_TOLERANCE * this.startDistance;
      this.swept = around ? this.swept + delta : 0;
      if (!this.circular && Math.abs(this.swept) >= CIRCULAR_SWEEP) this.circular = true;
      if (this.circular) {
        const menu = spec.id === 'main' && this.store.state().menu.open;
        return circularSteps(delta, spec.max - spec.min, menu);
      }
    }
    const axis = this.trnAxisSource()?.() ?? this.trnAxis();
    return accelerated(dx * axis.x + dy * axis.y, elapsed) / PX_PER_STEP;
  }

  /** El ángulo y la distancia del puntero al centro del control, y su momento. */
  private track(event: PointerEvent): void {
    const box = this.element.nativeElement.getBoundingClientRect();
    const x = event.clientX - (box.left + box.width / 2);
    const y = event.clientY - (box.top + box.height / 2);
    this.pointerAngle = Math.atan2(y, x);
    this.pointerDistance = Math.hypot(x, y);
    this.pointerTime = event.timeStamp;
  }
}

function keyInput(event: KeyboardEvent): KeyInput {
  return {
    key: event.key,
    shiftKey: event.shiftKey,
    ctrlKey: event.ctrlKey,
    altKey: event.altKey,
    metaKey: event.metaKey,
    repeat: event.repeat,
  };
}
