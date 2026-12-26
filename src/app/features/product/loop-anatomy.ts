import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { loadAudioEngine } from '../../audio/engine';
import { LOOP_ANATOMY_CONTENT } from './loop-anatomy.content';
import { LOOP_ANATOMY_WAVES } from './loop-anatomy.data';

/** La caja de cada onda (unidades del `viewBox`): 4 por tramo de los 96 y 40 de alto. */
const WAVE_STEP = 4;
const WAVE_HEIGHT = 40;
/** Los pulsos del bucle (2 compases de 4): las líneas del fondo de cada onda. */
const BEATS = 8;

/** La forma de onda de un sonido: un trazo vertical por tramo, centrado y tan alto como su pico. */
function wavePath(wave: readonly number[]): string {
  const middle = WAVE_HEIGHT / 2;
  return wave
    .map((peak, i) => {
      const x = (i + 0.5) * WAVE_STEP;
      const half = 0.6 + peak * (middle - 1.5);
      return `M${x.toFixed(1)} ${(middle - half).toFixed(2)}V${(middle + half).toFixed(2)}`;
    })
    .join('');
}

/** Las líneas de los pulsos (la del cambio de compás, aparte), a lo ancho de una onda. */
function beatLines(width: number): { readonly x: number; readonly bar: boolean }[] {
  return Array.from({ length: BEATS - 1 }, (_, i) => ({
    x: ((i + 1) * width) / BEATS,
    bar: i + 1 === BEATS / 2,
  }));
}

/**
 * «Anatomía de un bucle» (PLAN fase 7; «Marfil», fase 11): las cuatro capas como filas de un mismo
 * panel (pequeños múltiplos sobre un solo eje de tiempo: los dos compases del bucle), con la forma
 * de onda real de cada sonido de la portada (calculada con la misma síntesis:
 * `scripts/loop-anatomy.mjs`). Cada fila lleva su nombre: la identidad no va en el color, y las
 * ondas son de un solo tono (skill dataviz: los cuatro colores de la maqueta no pasaban su
 * validador). «Escuchar» suena una vuelta de su bucle, o de los cuatro a la vez, **solo tras
 * pulsar** y sin tocar la sesión del instrumento (`AudioEngine.preview`): el botón lleva
 * `data-audio-unlock`, así que el contexto se crea en el propio gesto.
 *
 * Mientras suena, el cabezal recorre el bucle (CSS, `translate`) y las capas que no suenan se
 * apagan; con movimiento reducido o «Pausar movimiento», el cabezal se queda quieto (`base.css`).
 * Lo que suena lo dice la región viva.
 */
@Component({
  selector: 'trn-loop-anatomy',
  template: `
    <div class="anatomy wrap">
      <div class="anatomy__text">
        <h2 id="anatomia" class="display" data-aparece>
          <span class="kicker"
            ><span aria-hidden="true">04 / </span>{{ text.kicker
            }}<span class="visually-hidden">: </span></span
          >
          <span class="line">{{ text.title[0] }} </span><b class="line">{{ text.title[1] }}</b>
        </h2>
        <p data-aparece>{{ text.intro }}</p>
        <p data-aparece>{{ text.more }}</p>
        <p data-aparece>
          <a class="text-link" href="#guia">{{ text.controls }}</a>
        </p>
      </div>

      <div class="panel" data-aparece>
        <p class="panel__head label">
          <span>{{ text.panel.title }}</span
          ><span>{{ text.panel.meta }}</span>
        </p>
        <figure class="panel__figure">
          <figcaption class="visually-hidden">{{ text.figure }}</figcaption>
          <div class="beats label" aria-hidden="true">
            @for (beat of text.panel.beats; track beat) {
              <span>{{ beat }}</span>
            }
          </div>
          <div class="lanes">
            <ul class="lanes__list" role="list">
              @for (lane of lanes; track lane.id; let i = $index) {
                <li class="lane" [class.is-quiet]="quiet(lane.id)">
                  <p class="lane__name">
                    <span class="lane__number" aria-hidden="true">{{ lane.number }}</span>
                    <span
                      >{{ lane.role }} <span class="lane__sound">{{ lane.name }}</span></span
                    >
                    <span class="visually-hidden">: {{ lane.text }}</span>
                  </p>
                  <svg
                    class="lane__wave"
                    [attr.viewBox]="viewBox"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    @for (line of beatLines; track line.x) {
                      <line
                        class="lane__beat"
                        [class.is-bar]="line.bar"
                        [attr.x1]="line.x"
                        [attr.x2]="line.x"
                        y1="0"
                        [attr.y2]="waveHeight"
                      />
                    }
                    <path class="lane__peaks" [attr.d]="lane.path" />
                  </svg>
                  <button
                    type="button"
                    class="lane__listen"
                    data-audio-unlock
                    [attr.aria-label]="
                      isPlaying([lane.id]) ? text.stop : text.listenLabel(lane.role, lane.name)
                    "
                    (click)="listen([lane.id])"
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      @if (isPlaying([lane.id])) {
                        <rect x="5.5" y="5.5" width="9" height="9" rx="1" />
                      } @else {
                        <path d="M7 4.8v10.4L15.2 10z" />
                      }
                    </svg>
                  </button>
                </li>
              }
            </ul>
            <!-- El cabezal: recorre los dos compases mientras suena (solo transform). -->
            <div class="track" aria-hidden="true">
              <span
                class="playhead"
                [class.is-turning]="turning()"
                [style.animation-delay.ms]="delay()"
              ></span>
            </div>
          </div>
        </figure>
        <div class="sum">
          <span class="label sum__label">{{ text.panel.together }}</span>
          <strong class="sum__loop">{{ text.panel.loop }}</strong>
          <button type="button" class="sum__listen" data-audio-unlock (click)="listen(all)">
            {{ isPlaying(all) ? text.stop : text.listenAll }}
          </button>
        </div>
        <!-- Lo que suena, dicho (la región viva), dentro del panel: sin una fila más debajo. -->
        <p class="status" aria-live="polite">{{ status() }}</p>
        <p class="panel__foot label">{{ text.panel.foot }}</p>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .anatomy {
      --lane-name: 7rem;
      --lane-action: var(--target-min);
      --lane-gap: var(--space-3);
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
      gap: clamp(1.75rem, 5vw, 5rem);
      align-items: center;
    }

    .anatomy__text {
      display: grid;
      gap: var(--space-4);
    }

    .anatomy__text h2 {
      margin-block-end: var(--space-2);
    }

    .anatomy__text p {
      max-inline-size: 44ch;
      font-size: var(--text-m);
    }

    /* El panel oscuro: crema sobre casi negro, y el foco crema (3:1, contrast.mjs). */
    .panel {
      --color-focus: var(--color-focus-on-dark);
      padding: 1.375rem 1.5rem 1.125rem;
      background: var(--color-panel);
      color: var(--color-on-panel);
    }

    .panel__head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-1) var(--space-4);
      color: var(--color-on-panel-muted);
    }

    .panel__figure {
      margin: 0;
    }

    /* Los ocho pulsos, sobre la columna de las ondas. */
    .beats {
      display: grid;
      grid-template-columns: repeat(8, minmax(0, 1fr));
      margin-block: var(--space-4) var(--space-1);
      margin-inline: calc(var(--lane-name) + var(--lane-gap))
        calc(var(--lane-action) + var(--lane-gap));
      color: var(--color-on-panel-muted);
    }

    .lanes {
      position: relative;
    }

    .lanes__list {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .lane {
      display: grid;
      grid-template-columns: var(--lane-name) minmax(0, 1fr) var(--lane-action);
      gap: var(--lane-gap);
      align-items: center;
      min-block-size: 3.875rem;
      border-block-start: 1px solid var(--color-panel-line);
    }

    .lane__name {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      font-size: var(--text-s);
      line-height: 1.3;
    }

    .lane__number {
      color: var(--color-on-panel-muted);
      font-family: var(--font-mono);
      font-size: 0.625rem;
      font-weight: var(--weight-medium);
    }

    .lane__sound {
      display: block;
      color: var(--color-on-panel-muted);
      font-size: var(--text-label);
    }

    .lane__wave {
      inline-size: 100%;
      block-size: 2.5rem;
      overflow: visible;
    }

    .lane__beat {
      stroke: var(--color-panel-line);
      stroke-width: 1;
      vector-effect: non-scaling-stroke;
    }

    .lane__beat.is-bar {
      stroke: var(--color-panel-line-strong);
    }

    .lane__peaks {
      fill: none;
      stroke: var(--color-wave);
      stroke-width: 2;
      stroke-linecap: round;
      vector-effect: non-scaling-stroke;
      transition: opacity var(--duration) var(--ease-out);
    }

    /* Mientras suenan otras capas, esta se apaga (lo dice también la región viva). */
    .lane.is-quiet .lane__peaks {
      opacity: 0.35;
    }

    /* Los botones de escuchar: píldoras con filo crema sobre el panel. */
    .lane__listen,
    .sum__listen {
      min-block-size: var(--target-min);
      border: 1px solid var(--color-on-panel-muted);
      border-radius: var(--radius-pill);
      background: transparent;
      color: var(--color-on-panel);
      cursor: pointer;
      transition: background-color var(--duration) var(--ease-out);
    }

    .lane__listen:hover,
    .sum__listen:hover {
      background: var(--color-panel-line);
    }

    .lane__listen {
      display: grid;
      place-items: center;
      inline-size: var(--target-min);
      padding: 0;
    }

    .lane__listen svg {
      inline-size: 1.125rem;
      fill: currentColor;
    }

    /* El carril del cabezal: la columna de las ondas, a lo alto de las cuatro filas. */
    .track {
      position: absolute;
      inset-block: 0;
      inset-inline: calc(var(--lane-name) + var(--lane-gap))
        calc(var(--lane-action) + var(--lane-gap));
      container-type: inline-size;
      pointer-events: none;
    }

    .playhead {
      position: absolute;
      inset-block: calc(-1 * var(--space-2)) 0;
      inset-inline-start: 0;
      inline-size: 2px;
      background: var(--color-playhead);
    }

    /* Una vuelta del bucle: 2 compases a 90 BPM (8 pulsos, 5,33 s). */
    .playhead.is-turning {
      animation: sweep calc(8 * 60s / 90) linear backwards;
    }

    /* En el modo de alto contraste, el SVG se queda con sus colores y el cabezal, sin el suyo. */
    @media (forced-colors: active) {
      .lane__beat {
        stroke: GrayText;
      }

      .lane__peaks {
        stroke: CanvasText;
      }

      .playhead {
        background: Highlight;
      }
    }

    @keyframes sweep {
      to {
        translate: calc(100cqi - 2px) 0;
      }
    }

    .sum {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--lane-gap);
      margin-block-start: var(--space-1);
      padding-block-start: var(--space-3);
      border-block-start: 1px solid var(--color-panel-line-strong);
    }

    .sum__label {
      inline-size: var(--lane-name);
      color: var(--color-on-panel-muted);
    }

    .sum__loop {
      font-size: 1.375rem;
      font-weight: var(--weight-strong);
    }

    .sum__listen {
      margin-inline-start: auto;
      padding-inline: var(--space-4);
      font-size: var(--text-s);
      font-weight: var(--weight-strong);
    }

    .panel__foot {
      margin-block-start: var(--space-3);
      padding-block-start: var(--space-3);
      border-block-start: 1px solid var(--color-panel-line);
      color: var(--color-on-panel-muted);
    }

    .status {
      min-block-size: 1.5em;
      margin-block-start: var(--space-2);
      color: var(--color-on-panel-muted);
      font-size: var(--text-s);
    }

    @media (max-width: 53.74rem) {
      .anatomy {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    @media (max-width: 34.99rem) {
      .anatomy {
        --lane-name: 5.75rem;
        --lane-gap: var(--space-2);
      }

      .panel {
        padding: 1.125rem 0.875rem 0.875rem;
      }

      .lane__peaks {
        stroke-width: 1.25;
      }
    }
  `,
})
export class LoopAnatomy {
  protected readonly text = LOOP_ANATOMY_CONTENT;
  protected readonly all = LOOP_ANATOMY_CONTENT.layers.map((layer) => layer.id);
  protected readonly waveHeight = WAVE_HEIGHT;
  private readonly waveWidth =
    WAVE_STEP * Math.max(...Object.values(LOOP_ANATOMY_WAVES).map((wave) => wave.length));
  protected readonly viewBox = `0 0 ${this.waveWidth} ${WAVE_HEIGHT}`;
  protected readonly beatLines = beatLines(this.waveWidth);
  protected readonly lanes = LOOP_ANATOMY_CONTENT.layers.map((layer, i) => ({
    ...layer,
    number: String(i + 1).padStart(2, '0'),
    path: wavePath(LOOP_ANATOMY_WAVES[layer.id] ?? []),
  }));

  /** Lo que suena (o lo que se ha pedido y aún no suena), o `null`. */
  private readonly playing = signal<readonly string[] | null>(null);
  protected readonly turning = signal(false);
  protected readonly delay = signal(0);
  protected readonly status = signal('');
  private readonly names = computed(() => {
    const playing = this.playing() ?? [];
    return this.text.layers
      .filter((layer) => playing.includes(layer.id))
      .map((layer) => layer.name)
      .join(', ');
  });
  /** Cada escucha, con su número: al acabar una que ya no es la última, no se toca nada. */
  private token = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.playing()) void loadAudioEngine().then((engine) => engine.stopPreview());
    });
  }

  protected isPlaying(ids: readonly string[]): boolean {
    const playing = this.playing();
    return !!playing && playing.length === ids.length && ids.every((id) => playing.includes(id));
  }

  protected quiet(id: string): boolean {
    const playing = this.playing();
    return !!playing && !playing.includes(id);
  }

  /** Escucha esos sonidos; si ya suenan, los para. */
  protected async listen(ids: readonly string[]): Promise<void> {
    const token = ++this.token;
    const engine = await loadAudioEngine();
    // En reposo no suena nada (lo ha pedido quien toca): se dice cómo salir de él (revisión, #5).
    if (engine.state === 'standby') {
      this.finish(token, this.text.standby);
      return;
    }
    if (this.isPlaying(ids)) {
      engine.stopPreview();
      this.finish(token, this.text.stopped);
      return;
    }
    this.turning.set(false);
    this.playing.set(ids);
    let finished: boolean;
    try {
      finished = await engine.preview(ids, (delay) => {
        if (token !== this.token) return;
        this.delay.set(Math.round(delay));
        this.turning.set(true);
        this.status.set(this.text.playing(this.names()));
      });
    } catch {
      finished = false;
    }
    if (token !== this.token) return;
    this.finish(token, finished || this.turning() ? this.text.stopped : this.text.failed);
  }

  private finish(token: number, message: string): void {
    if (token !== this.token) return;
    this.playing.set(null);
    this.turning.set(false);
    this.status.set(message);
  }
}
