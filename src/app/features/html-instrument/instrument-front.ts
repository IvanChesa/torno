import { Component, computed, ElementRef, inject, viewChildren } from '@angular/core';
import { LAYER_CONTROLS, type ControlId } from '../../instrument';
import { SessionStore } from '../../state';
import { ControlDirective } from '../instrument-common/control.directive';
import { controlHintId } from '../instrument-common/instrument-shell';
import { HTML_INSTRUMENT_CONTENT } from './html-instrument.content';

/**
 * La fila de delante del plato (fase 11, «Marfil»): los cuatro diales de las capas, con su medidor y
 * su piloto, «TORNO» grabado y las tres teclas (grabar, reproducir y deshacer), en el orden del
 * aparato y del tabulador. Va aparte del plato para que los estilos de cada uno no pasen de los
 * 4 kB del presupuesto de Angular. Los medidores los pinta `HtmlInstrument` (fuera de los signals).
 */
@Component({
  selector: 'trn-instrument-front',
  imports: [ControlDirective],
  templateUrl: './instrument-front.html',
  styleUrls: ['./instrument-front.css', './plate-controls.css'],
})
export class InstrumentFront {
  protected readonly store = inject(SessionStore);
  protected readonly text = HTML_INSTRUMENT_CONTENT;
  protected readonly layers = LAYER_CONTROLS.map((id, layer) => ({
    id: id as `layer-${0 | 1 | 2 | 3}`,
    layer,
    label: HTML_INSTRUMENT_CONTENT.labels.layer(layer + 1),
  }));

  /** El relleno de cada medidor, para pintarlo desde el plato en `requestAnimationFrame`. */
  readonly meters = viewChildren<ElementRef<HTMLElement>>('meter');

  protected readonly selected = computed(() => this.store.state().selected);
  protected readonly pilots = computed(() => this.store.display().pilots);
  protected readonly playing = computed(() => this.store.audio().transport === 'playing');

  protected hintId(id: ControlId): string {
    return controlHintId(id);
  }
}
