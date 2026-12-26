import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  viewChild,
} from '@angular/core';
import {
  BEATS_PER_TURN,
  heldBeat,
  PLATE,
  type ControlId,
  type PlateLabel,
  type PlateLabelId,
} from '../../instrument';
import { isCaptureMode } from '../../core/capture-mode';
import { MotionPreference } from '../../core/motion';
import { SessionStore } from '../../state';
import { ControlDirective } from '../instrument-common/control.directive';
import { FirstLoopGuide } from '../instrument-common/first-loop';
import { FirstLoopProgress } from '../instrument-common/first-loop-progress';
import { InstrumentScreen } from '../instrument-common/instrument-screen';
import { controlHintId, InstrumentShell } from '../instrument-common/instrument-shell';
import { focusControl, InstrumentSpotlight } from '../instrument-common/spotlight';
import { InstrumentTools } from '../instrument-common/instrument-tools';
import { SongPicker } from '../instrument-common/song-picker';
import { HTML_INSTRUMENT_CONTENT } from './html-instrument.content';
import { InstrumentFront } from './instrument-front';
import { InstrumentTracks } from './instrument-tracks';

/**
 * Instrumento HTML (PLAN §4.7): todos los controles como elementos HTML enfocables, la pantalla, el
 * menú y el teclado. Desde la fase 6 es la alternativa al 3D: con `?sin3d=1` y sin WebGL. También
 * es la base de los e2e del audio. Lo común con el 3D (atajos, avisos, archivos y autoguardado)
 * está en `InstrumentShell`.
 *
 * Desde la fase 11 («Marfil») es un plato rectangular, la cubierta del aparato en 3D vista desde
 * arriba (`instrument/plate.ts`), con la lectura de su pantalla debajo (`InstrumentScreen`, como en
 * el 3D) y, en la primera visita, la guía «Tu primer bucle» (`FirstLoopGuide`). La fila de delante
 * (diales y teclas) es `InstrumentFront`, con sus rótulos bajo cada pieza;
 * los de arriba van junto a la suya y, en el móvil, en una leyenda debajo.
 *
 * Los medidores y la marca del disco se pintan fuera de los signals, en `requestAnimationFrame`,
 * y solo mientras el transporte está en marcha (0 fotogramas en reposo). Con «Pausar movimiento» o
 * movimiento reducido no se pintan: el disco no gira y los medidores se quedan a cero.
 */
@Component({
  selector: 'trn-html-instrument',
  imports: [
    ControlDirective,
    FirstLoopGuide,
    InstrumentFront,
    InstrumentScreen,
    InstrumentShell,
    InstrumentTools,
    InstrumentTracks,
    SongPicker,
  ],
  // Ya tiene sus datos: `@defer` lo inserta un tic antes (la reserva de la portada, HomePage).
  host: { '[attr.data-llegado]': "''" },
  templateUrl: './html-instrument.html',
  styleUrls: ['./html-instrument.css', './plate-controls.css'],
})
export class HtmlInstrument {
  protected readonly store = inject(SessionStore);
  protected readonly guide = inject(FirstLoopProgress);
  protected readonly text = HTML_INSTRUMENT_CONTENT;
  protected readonly plate = PLATE;
  protected readonly labels = (Object.entries(PLATE.labels) as [PlateLabelId, PlateLabel][]).map(
    ([id, label]) => ({ id, ...label, text: HTML_INSTRUMENT_CONTENT.labels[id] }),
  );

  private readonly motion = inject(MotionPreference);
  private readonly spotlight = inject(InstrumentSpotlight);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly front = viewChild.required(InstrumentFront);
  private readonly disc = viewChild.required<ElementRef<HTMLElement>>('disc');

  private readonly playing = computed(() => this.store.audio().transport === 'playing');
  private frame = 0;
  /** Solo se pinta en el navegador, tras el primer render. */
  private rendered = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.rendered = true;
      this.paint();
    });
    // Los medidores y el disco se animan solo con el transporte en marcha o el disco agarrado, y
    // sin la pausa de movimiento (sistema externo: requestAnimationFrame). En reposo, 0 fotogramas.
    effect(() => {
      const running = (this.playing() || this.store.state().discHeld) && !this.motion.still();
      if (!this.rendered) return;
      if (running && !this.frame && !isCaptureMode(location.search)) this.loop();
      if (!running) {
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.paint();
      }
    });
    // Con la pausa de movimiento, el disco agarrado sigue a la mano (no es movimiento automático):
    // se repinta con cada estado del audio (≤ 10/s), sin bucle.
    effect(() => {
      this.store.audio();
      const held = this.store.state().discHeld;
      if (this.rendered && held && this.motion.still()) this.paint();
    });
    // «Ver en el instrumento» (la guía): el foco, al control. Sin cámara que mover.
    let spotlightSerial = 0;
    effect(() => {
      const request = this.spotlight.request();
      if (!request || request.serial === spotlightSerial) return;
      spotlightSerial = request.serial;
      this.spotlight.attend(request.serial);
      const scroll = this.motion.still() ? 'auto' : 'smooth';
      afterNextRender(() => focusControl(this.host.nativeElement, request.id, scroll), {
        injector: this.injector,
      });
    });
    destroyRef.onDestroy(() => cancelAnimationFrame(this.frame));
  }

  protected hintId(id: ControlId): string {
    return controlHintId(id);
  }

  private loop(): void {
    this.frame = requestAnimationFrame(() => {
      this.paint();
      this.loop();
    });
  }

  /**
   * Medidores (RMS de cada capa) y marca del disco, directamente en el DOM. Con la pausa de
   * movimiento, los medidores a cero y el disco donde estaba.
   */
  private paint(): void {
    const still = this.motion.still();
    const status = this.store.latestStatus;
    const playing = status?.transport === 'playing' && !still;
    this.front()
      .meters()
      .forEach((meter, layer) => {
        const rms = playing ? (status?.layers[layer]?.rms ?? 0) : 0;
        // Escala de nivel en dB: −48 dBFS abajo, 0 dBFS arriba.
        const level = rms > 0 ? Math.min(1, Math.max(0, 1 + (20 * Math.log10(rms)) / 48)) : 0;
        meter.nativeElement.style.setProperty('--level', level.toFixed(3));
      });
    if (!status) return;
    const state = this.store.state();
    if (still && !state.discHeld) return;
    const beat = state.discHeld ? heldBeat(status, state.selected) : status.beat;
    this.disc().nativeElement.style.setProperty('--turn', ((beat / BEATS_PER_TURN) % 1).toFixed(4));
  }
}
