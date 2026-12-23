import { computed, DOCUMENT, inject, linkedSignal, Service, signal } from '@angular/core';
import {
  FIRST_LOOP_STEPS,
  firstLoopCue,
  nextFirstLoop,
  startFirstLoop,
  watchFirstLoop,
  type FirstLoop,
  type FirstLoopCue,
  type InstrumentState,
  type InstrumentStatus,
} from '../../instrument';
import { SessionStore } from '../../state';

const STORAGE_KEY = 'torno.guia';
const SEEN = 'vista';
/**
 * La marca del documento con la guía abierta: con ella, la portada le reserva su sitio desde el
 * primer fotograma (`StagePlaceholder`). La pone el script de `src/index.html`, antes de pintar, si
 * es la primera visita (no hay `torno.guia`): así no se mueve nada al llegar el instrumento. En las
 * capturas (`?captura=1`), solo con `&guia=1`.
 */
const FLAG = 'data-guia';

/** El `id` del texto de la guía: la descripción del instrumento mientras está abierta. */
export const FIRST_LOOP_TEXT_ID = 'trn-guia-texto';

/**
 * «Tu primer bucle» (PLAN fase 13.a): por dónde va la guía de la primera visita. Mira el instrumento
 * y el audio (`SessionStore`) con las reglas de `instrument/first-loop.ts` y avanza sola con los
 * gestos de quien toca. **Nunca suena, ni graba, ni cambia nada por su cuenta.**
 *
 * No vuelve a salir en cuanto se completa o se salta un paso, o se cierra (`localStorage`; sin él,
 * dura lo que la página). Se relanza desde la chuleta de atajos.
 */
@Service()
export class FirstLoopProgress {
  readonly #store = inject(SessionStore);
  readonly #root = inject(DOCUMENT).documentElement;

  readonly #open = signal(this.#root.hasAttribute(FLAG));
  readonly #focusWanted = signal(false);
  readonly #now = computed(() => ({ state: this.#store.state(), status: this.#store.audio() }));
  /** Va sumando lo que pasa en el instrumento; `next()` y `restart()` la mueven a mano. */
  readonly #loop = linkedSignal<Now, FirstLoop>({
    source: this.#now,
    computation: ({ state, status }, previous) =>
      watchFirstLoop(previous?.value ?? startFirstLoop(state, status), state, status),
  });
  /** Lo que dice. Con el gesto hecho se queda como estaba, hasta el paso siguiente. */
  readonly #cue = linkedSignal<Now & { readonly loop: FirstLoop }, FirstLoopCue>({
    source: () => ({ ...this.#now(), loop: this.#loop() }),
    computation: ({ loop, state, status }, previous) =>
      loop.done && previous ? previous.value : firstLoopCue(loop, state, status),
    equal: (a, b) => a.id === b.id && a.control === b.control && a.layer === b.layer,
  });

  readonly open = this.#open.asReadonly();
  /** Se ha relanzado desde la chuleta: el foco tiene que pasar a ella. */
  readonly focusWanted = this.#focusWanted.asReadonly();
  readonly total = FIRST_LOOP_STEPS.length;
  /** El paso, desde 0; `total` es el final. */
  readonly index = computed(() => this.#loop().index);
  readonly ended = computed(() => this.index() >= this.total);
  /** El gesto del paso ya está hecho. */
  readonly done = computed(() => this.#loop().done);
  readonly cue = this.#cue.asReadonly();
  /** El control que señala, o `null` si está cerrada o en el final. */
  readonly control = computed(() => (this.#open() ? this.cue().control : null));

  /** El paso siguiente (con este hecho, o saltado). */
  next(): void {
    const { state, status } = this.#now();
    this.#loop.update((loop) => nextFirstLoop(loop, state, status));
    this.#remember();
  }

  close(): void {
    this.#open.set(false);
    this.#root.removeAttribute(FLAG);
    this.#remember();
  }

  /** Desde la chuleta de atajos: otra vez, desde el primer paso que falte. */
  restart(): void {
    const { state, status } = this.#now();
    this.#loop.set(startFirstLoop(state, status));
    this.#root.setAttribute(FLAG, '');
    this.#open.set(true);
    this.#focusWanted.set(true);
  }

  /** La guía ya ha recibido el foco que se pidió. */
  focused(): void {
    this.#focusWanted.set(false);
  }

  #remember(): void {
    try {
      localStorage.setItem(STORAGE_KEY, SEEN);
    } catch {
      // Sin almacenamiento (modo privado, cuota): cerrada, dura lo que dure la página.
    }
  }
}

/** Lo que mira la guía. */
interface Now {
  readonly state: InstrumentState;
  readonly status: InstrumentStatus;
}
