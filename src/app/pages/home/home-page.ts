import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  signal,
} from '@angular/core';
import { noteInstrumentTap, preloadAudioEngine } from '../../audio/engine';
import { isCaptureMode } from '../../core/capture-mode';
import { isDiagnosticsMode } from '../../core/diagnostics-mode';
import { isHtmlOnlyMode } from '../../core/html-only-mode';
import { isInstalled } from '../../core/installed';
import { MotionPreference } from '../../core/motion';
import { onPresenceOrQuiet } from '../../core/page-presence';
import type { ControlId } from '../../instrument';
import { DiagnosticsPanel } from '../../features/diagnostics/diagnostics-panel';
import { HtmlInstrument } from '../../features/html-instrument/html-instrument';
import {
  InstrumentStage,
  type StageFailure,
} from '../../features/instrument-stage/instrument-stage';
import { StagePlaceholder } from '../../features/instrument-stage/stage-placeholder';
import { InstrumentSpotlight } from '../../features/instrument-common/spotlight';
import { Closing } from '../../features/product/closing';
import { Details } from '../../features/product/details';
import { Faq } from '../../features/product/faq';
import { Guide } from '../../features/product/guide';
import {
  guideTargetFor,
  INSTRUMENT_ANCHOR,
  isExplodeRequest,
} from '../../features/product/guide-target';
import { LoopAnatomy } from '../../features/product/loop-anatomy';
import { LOOP_ANATOMY_INTRO } from '../../features/product/loop-anatomy-intro.content';
import { Night } from '../../features/product/night';
import { ProductIntro } from '../../features/product/intro';
import { Showcase } from '../../features/product/showcase';
import { SpecSheet } from '../../features/product/spec-sheet';
import { HOME_CONTENT } from './home.content';

/**
 * La portada (PLAN fase 7; «Marfil», fase 11): el titular junto al instrumento y, debajo, la web de
 * producto de la maqueta: la franja de rasgos, la idea, la banda azul, la guía de los controles,
 * los detalles con la vista despiezada, la noche, la anatomía de un bucle, la ficha técnica, las
 * preguntas y el cierre.
 *
 * El instrumento es el aparato en 3D (PLAN §4.6 y fase 6), en `@defer`: llega con el primer gesto en
 * la página (mover el ratón, tocar, desplazar o una tecla) o cuando la página lleva unos segundos
 * quieta, nunca en plena carga (PLAN fase 8: su llegada bloquea el hilo principal y la carga tiene
 * que responder). Instalado y abierto desde su icono, llega sin esperar. Mientras, su póster, un
 * render del propio aparato, con el sitio de la lectura de la pantalla y de la barra (sin mover nada
 * al llegar). Con `?sin3d=1`, el plato HTML en su lugar, en reposo; si el navegador no tiene WebGL o
 * el contexto se pierde y no vuelve, el plato también, cuando el 3D falla (con su aviso). Nunca
 * están los dos.
 *
 * El escenario que lo rodea lleva `data-audio-unlock` (el desbloqueo nativo actúa en el gesto real
 * aunque la página no esté hidratada), y también «Tocar», que lleva al instrumento y le pasa el foco
 * a la tecla de reproducir. La página escucha los `click` (Angular los repite tras la hidratación):
 * si un toque sobre el escenario llegó antes que el JS, el instrumento pide otro («Toca para activar
 * el sonido»). Es una escucha de la página, no un control: los controles están dentro.
 *
 * En el móvil, el titular va antes que el aparato (la maqueta los invierte): el aparato se toca, y
 * el orden de lectura y del tabulador tiene que ser el que se ve (WCAG 2.4.3).
 *
 * Con `?diagnostico=1`, debajo del instrumento va el panel de diagnóstico del audio (las pruebas en
 * los móviles, PLAN fase 4). Solo se sabe en el navegador; también va en `@defer`.
 */
@Component({
  selector: 'trn-home-page',
  imports: [
    Closing,
    Details,
    DiagnosticsPanel,
    Faq,
    Guide,
    HtmlInstrument,
    InstrumentStage,
    LoopAnatomy,
    Night,
    ProductIntro,
    Showcase,
    SpecSheet,
    StagePlaceholder,
  ],
  host: { '(click)': 'onClick($event)' },
  template: `
    <section class="hero wrap" aria-labelledby="titulo">
      <div class="hero__text">
        <p class="label">{{ text.eyebrow }}</p>
        <h1 id="titulo" class="hero__title">
          <!-- La marca, para los lectores de pantalla; no se traduce (sería «Lathe»). -->
          <span class="visually-hidden" translate="no">{{ text.brand }}: </span>
          @for (line of text.title; track $index; let last = $last) {
            @if (last) {
              <b class="line">{{ line }}</b>
            } @else {
              <span class="line">{{ line }} </span>
            }
          }
        </h1>
        <p class="hero__lead">{{ text.lead }}</p>
        <p class="hero__actions">
          <a class="button" [href]="anchor" data-audio-unlock (click)="play()">{{ text.play }}</a>
          <a class="button button--ghost" href="#guia">{{ text.guide }}</a>
        </p>
        <ul class="hero__notes label" role="list">
          @for (note of text.notes; track note) {
            <li>{{ note }}</li>
          }
        </ul>
        <p class="hero__note">
          {{ text.note.before }} <kbd>{{ text.note.play }}</kbd> {{ text.note.middle }}
          <kbd>{{ text.note.help }}</kbd> {{ text.note.after }}
        </p>
      </div>

      <div
        class="hero__instrument"
        [id]="anchorId"
        [attr.aria-label]="text.instrument.label"
        role="region"
      >
        <div class="stage" data-audio-unlock>
          @if (fallback(); as reason) {
            <p class="stage__notice" role="status">{{ text.instrument.fallback[reason] }}</p>
          }
          <!--
            Un @defer de fuera con los disparadores y el mismo marcador para los dos instrumentos: con
            ?sin3d=1, lo que hay dentro de .stage no cambia al hidratar, y un toque anterior (que
            Angular repite después) sigue encontrando su sitio en la página. Dentro, un @defer para
            cada uno: solo se descarga el trozo del que se usa.

            Al cumplirse el de fuera, su marcador se va y el de dentro llega un tic después: en ese
            fotograma no había nada y la página saltaba (CLS de 0,6 al llegar el 3D, fase 8). Y el
            instrumento entra sin sus datos, que le llegan otro tic después: sin la fila de la guía,
            la página encogía y volvía (CLS de 0,15, revisión de la fase 13, #1). La reserva, un
            marcador más, solo se ve en esos dos huecos (.stage__reserve, con :has()).
          -->
          <trn-stage-placeholder class="stage__reserve" aria-hidden="true" alt="" />
          @defer (on interaction; when stageWanted()) {
            @if (htmlOnly() || noWebgl()) {
              @defer (on immediate) {
                <trn-html-instrument />
              } @placeholder {
                <trn-stage-placeholder [alt]="text.instrument.poster" />
              }
            } @else {
              @defer (on immediate) {
                <trn-instrument-stage (failed)="fail($event)" />
              } @placeholder {
                <trn-stage-placeholder [alt]="text.instrument.poster" />
              }
            }
          } @placeholder {
            <trn-stage-placeholder [alt]="text.instrument.poster" />
          }
        </div>
        @if (diagnostics()) {
          @defer (on immediate) {
            <trn-diagnostics-panel />
          }
        }
      </div>
    </section>

    <div class="strip">
      <ul class="strip__list wrap label" role="list">
        @for (item of text.strip; track item) {
          <li>
            <svg class="strip__mark" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M8 1.5v13M1.5 8h13M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2" />
            </svg>
            {{ item }}
          </li>
        }
      </ul>
    </div>

    <!--
      Las secciones sin nada que hacer en el navegador (la idea y las preguntas) se quedan con el
      HTML del servidor: no se hidratan (ni descargan su JS). En las preguntas, además, hidratar
      volvía a abrir la primera y a cerrar las que se hubieran abierto antes. Si la portada se pinta
      en el navegador (al llegar desde otra página), llegan sin prisa (on idle).
    -->
    <section id="idea" class="band" aria-labelledby="idea-titulo">
      @defer (hydrate never) {
        <trn-product-intro />
      }
    </section>

    <section id="lados" class="band band--deep" aria-labelledby="lados-titulo">
      @defer (hydrate on viewport) {
        <trn-showcase />
      }
    </section>

    <section id="guia" class="guide-band" aria-labelledby="guia-titulo">
      @defer (hydrate on viewport) {
        <trn-guide />
      }
    </section>

    <section id="detalles" class="band band--tone" aria-labelledby="detalles-titulo">
      @defer (hydrate on viewport) {
        <trn-details [explodable]="!htmlOnly() && !noWebgl()" />
      }
    </section>

    <section class="night" aria-labelledby="noche-titulo">
      @defer (hydrate on viewport) {
        <trn-night />
      }
    </section>

    <!--
      La anatomía (su JS y las formas de onda), al acercarse: no entra en el peso de la primera
      visita. Mientras, su titular y su entradilla, ya en el HTML prerenderizado, y el sitio del
      panel.
    -->
    <section class="band" aria-labelledby="anatomia">
      @defer (on viewport) {
        <trn-loop-anatomy />
      } @placeholder {
        <div class="anatomy-placeholder wrap">
          <div>
            <h2 id="anatomia" class="display">
              <span class="kicker"
                ><span aria-hidden="true">04 / </span>{{ anatomy.kicker
                }}<span class="visually-hidden">: </span></span
              >
              <span class="line">{{ anatomy.title[0] }} </span
              ><b class="line">{{ anatomy.title[1] }}</b>
            </h2>
            <p>{{ anatomy.intro }}</p>
          </div>
          <div class="anatomy-placeholder__panel"></div>
        </div>
      }
    </section>

    <section id="ficha-tecnica" class="band band--surface" aria-labelledby="ficha">
      @defer (hydrate on viewport) {
        <trn-spec-sheet />
      }
    </section>

    <section id="preguntas" class="band" aria-labelledby="preguntas-titulo">
      @defer (hydrate never) {
        <trn-faq />
      }
    </section>

    <section class="band band--accent" aria-labelledby="cierre">
      @defer (hydrate on viewport) {
        <trn-closing (playRequest)="play()" />
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    /* Las bandas a todo el ancho, con su tono (la maqueta); el contenido, en su .wrap. */
    .band {
      padding-block: var(--section-pad);
    }

    .band--tone {
      background: var(--color-surface-2);
    }

    .band--surface {
      background: var(--color-surface);
    }

    /* La banda azul: todo crema sobre el azul hondo, y el foco también (3:1, contrast.mjs). */
    .band--deep {
      --color-focus: var(--color-focus-on-dark);
      overflow: hidden;
      background: var(--color-deep);
      color: var(--color-on-deep);
    }

    .band--accent {
      --color-focus: var(--color-focus-on-dark);
      background: var(--color-accent);
      color: var(--color-on-accent);
    }

    .guide-band {
      border-block: 1px solid var(--color-line);
      background: var(--color-surface-soft);
    }

    .night {
      --color-focus: var(--color-focus-on-dark);
      background: var(--color-night);
      color: var(--color-on-night);
    }

    /* --- La portada: el titular a la izquierda y el aparato a la derecha (5/7, la maqueta) --- */
    .hero {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      gap: var(--space-6);
      align-items: center;
      padding-block: var(--space-7) var(--space-6);
    }

    .hero__text {
      display: grid;
      justify-items: start;
    }

    .hero__title {
      margin-block: var(--space-5) var(--space-6);
      font-size: var(--text-hero);
    }

    /*
     * Las medidas de la portada, en em y no en ch: el ch es el ancho del «0» de la fuente que se
     * esté usando, y el de la reserva (Arial) es un 16 % más estrecho que el de DM Sans (0,684 em).
     * Con ch, el texto cambiaba de líneas al llegar DM Sans y movía la portada (CLS 0,07 en el
     * móvil con la CPU ×4). 17,8 em y 27,4 em son los 26 ch y 40 ch de DM Sans.
     */
    .hero__lead {
      max-inline-size: 17.8em;
      font-size: var(--text-lead);
      line-height: var(--leading-lead);
    }

    .hero__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin-block: var(--space-6);
    }

    .hero__notes {
      display: flex;
      flex-wrap: wrap;
      gap: 0 var(--space-3);
      padding: 0;
      color: var(--color-ink-muted);
      list-style: none;
    }

    /*
     * Un punto entre rótulos, mudo para los lectores de pantalla (el texto alternativo vacío).
     * Detrás de cada uno y no delante del siguiente: si la línea se parte, no empieza por «·».
     */
    .hero__notes li:not(:last-child)::after {
      content: '·';
      content: '·' / '';
      margin-inline-start: var(--space-3);
    }

    .hero__note {
      max-inline-size: 27.4em;
      margin-block-start: var(--space-3);
      color: var(--color-ink-muted);
      font-size: var(--text-s);
    }

    .hero__instrument {
      display: grid;
      gap: var(--space-5);
      scroll-margin-block-start: var(--space-4);
    }

    /*
     * La caja del instrumento es un contenedor: si su columna no da para la lectura en una línea
     * (entre 860 y unos 1150 px de ancho, o con zum) o para las cinco vistas de la barra en una fila
     * (por debajo de unos 920), van en dos líneas y en tres filas, como en el móvil, y el marcador
     * reserva lo mismo (revisión de la fase 8, #1). Los umbrales son anchos medidos (InstrumentScreen
     * y StageToolbar).
     */
    .stage {
      container: instrumento / inline-size;
    }

    @container instrumento (max-width: 37.49rem) {
      trn-stage-placeholder,
      trn-instrument-stage,
      trn-html-instrument {
        --stage-reading-height: calc(3 * var(--stage-reading-line) + 2 * var(--space-1));
        --stage-guide-height: calc(var(--target-min) + 3 * 1.5 * var(--text-body) + var(--space-1));
      }
    }

    @container instrumento (max-width: 29.99rem) {
      trn-stage-placeholder,
      trn-instrument-stage,
      trn-html-instrument {
        --stage-toolbar-height: calc(3 * var(--target-min) + 2 * var(--space-1));
      }
    }

    /*
     * La reserva del sitio del instrumento: solo cuando en .stage no hay ni marcador ni instrumento
     * con sus datos (data-llegado). Son dos tics: el que va del marcador del @defer de fuera al de
     * dentro y el que va de insertar el instrumento a su primera pasada de datos.
     */
    .stage__reserve,
    trn-instrument-stage:not([data-llegado]),
    trn-html-instrument:not([data-llegado]) {
      display: none;
    }

    .stage:not(:has([data-llegado], trn-stage-placeholder:not(.stage__reserve))) > .stage__reserve {
      display: grid;
    }

    .stage__notice {
      max-inline-size: var(--measure);
      margin-block-end: var(--space-4);
    }

    /* --- La franja: cuatro rótulos entre dos líneas --- */
    .strip {
      border-block: 1px solid var(--color-line);
    }

    .strip__list {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: var(--space-4) var(--space-6);
      padding-block: var(--space-5);
      list-style: none;
    }

    .strip__list li {
      display: flex;
      align-items: center;
      gap: var(--space-3);
    }

    .strip__mark {
      flex: none;
      inline-size: 1rem;
      block-size: 1rem;
      fill: none;
      stroke: var(--color-accent-text);
      stroke-width: 1.75;
      stroke-linecap: round;
    }

    /* --- El marcador de la anatomía: su titular, su texto y el sitio del panel, sin saltos --- */
    .anatomy-placeholder {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
      gap: var(--space-8);
      align-items: center;
    }

    .anatomy-placeholder p {
      max-inline-size: 44ch;
      margin-block-start: var(--space-6);
      font-size: var(--text-m);
    }

    .anatomy-placeholder__panel {
      min-block-size: 28rem;
      background: var(--color-panel);
    }

    @media (max-width: 53.74rem) {
      .anatomy-placeholder {
        grid-template-columns: minmax(0, 1fr);
      }
    }

    /*
     * Con las columnas justas, el navegador puede pintar antes de leer entera la del aparato y, al
     * llegar lo que falta, volvía a centrar las dos: la portada saltaba (CLS de 0,09 entre 900 y
     * 1023 px en un equipo lento). Arriba, lo que ya se ve no se mueve.
     */
    @media (max-width: 63.99rem) {
      .hero {
        align-items: start;
      }
    }

    /*
     * La portada, en una columna. También en una ventana baja y apaisada, como un móvil grande
     * tumbado: ahí el escenario lleva la lectura y la barra a su lado (InstrumentStage) y necesita
     * todo el ancho. En dos columnas, a 932 × 430 la página se salía 249 px.
     */
    @media (max-width: 53.74rem), (orientation: landscape) and (max-height: 32rem) {
      .hero {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-7);
      }
    }
  `,
})
export class HomePage {
  protected readonly text = HOME_CONTENT;
  protected readonly anatomy = LOOP_ANATOMY_INTRO;
  protected readonly anchorId = INSTRUMENT_ANCHOR;
  protected readonly anchor = `#${INSTRUMENT_ANCHOR}`;
  private readonly spotlight = inject(InstrumentSpotlight);
  private readonly motion = inject(MotionPreference);
  private readonly document = inject(DOCUMENT);
  protected readonly diagnostics = signal(false);
  /** `?sin3d=1`: sin el escenario 3D (ni su póster). Solo se sabe en el navegador. */
  protected readonly htmlOnly = signal(false);
  /** El 3D no puede seguir (sin WebGL o con el contexto perdido): el plato HTML en su lugar. */
  protected readonly noWebgl = computed(() => this.fallback() !== null);
  /** Por qué no está el 3D (sin WebGL, o el contexto perdido sin volver), o `null`. */
  protected readonly fallback = signal<StageFailure | null>(null);
  /** Ya se puede pedir el instrumento: alguien se ha acercado o la página está quieta. */
  protected readonly stageWanted = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      this.diagnostics.set(isDiagnosticsMode(location.search));
      this.htmlOnly.set(isHtmlOnlyMode(location.search));
      // Las capturas no esperan a nadie; quien abre Torno desde su icono, tampoco: viene a tocar.
      if (isCaptureMode(location.search) || isInstalled(window)) {
        this.stageWanted.set(true);
        return;
      }
      // El plato HTML es ligero: en reposo, como antes de la fase 8. No antes: un toque anterior al
      // JS, que Angular repite tras la hidratación, tiene que llegar antes que el instrumento (este
      // mira al nacer si hubo uno que no pudo activar el sonido).
      if (this.htmlOnly()) {
        const wanted = () => this.stageWanted.set(true);
        if (typeof requestIdleCallback === 'function') requestIdleCallback(wanted);
        else setTimeout(wanted);
        return;
      }
      destroyRef.onDestroy(onPresenceOrQuiet(window, () => this.stageWanted.set(true)));
    });
  }

  /** «Tocar»: lleva al instrumento (el enlace) y deja el foco en la tecla de reproducir. */
  protected play(): void {
    preloadAudioEngine();
    this.spotlight.show('play', 'completo');
  }

  /**
   * Lo que piden las secciones de debajo, que se hidratan al verse (un clic en plena hidratación se
   * perdía): «Ver en el instrumento» (la guía) y «Despiezar el instrumento» (los detalles). Llevan
   * la página al instrumento; nunca suenan ni cambian nada.
   */
  private fromSections(event: Event): void {
    if (isExplodeRequest(event.target)) {
      this.spotlight.explode();
      this.scrollToInstrument();
      return;
    }
    const target = guideTargetFor(event.target);
    if (!target) return;
    this.spotlight.show(target.control, target.shot);
    this.scrollToInstrument();
  }

  private scrollToInstrument(): void {
    this.document.getElementById(INSTRUMENT_ANCHOR)?.scrollIntoView({
      behavior: this.motion.still() ? 'auto' : 'smooth',
      block: 'center',
    });
  }

  /**
   * El 3D no puede seguir: el plato HTML en su lugar, con el aviso. Si el foco estaba en un control
   * del 3D, pasa al mismo control del plato (cuando llegue), para no perderse en la página.
   */
  protected fail(reason: StageFailure): void {
    const focused = this.document.activeElement;
    const inStage = focused?.closest?.('.stage');
    // El mismo control y, si el foco estaba en otra cosa del 3D (su barra), el principal.
    const control = inStage
      ? ((focused?.closest?.('[data-control]')?.getAttribute('data-control') as ControlId | null) ??
        'main')
      : null;
    this.fallback.set(reason);
    if (control) this.spotlight.show(control, null);
    else this.spotlight.clearAttended();
  }

  /**
   * Los clics de la página: un toque en el escenario (por si llegó antes que el JS) y «Ver en el
   * instrumento» y «Despiezar el instrumento» (`fromSections`: los atiende la portada, ya hidratada).
   */
  protected onClick(event: Event): void {
    if ((event.target as Element | null)?.closest?.('.stage')) noteInstrumentTap();
    this.fromSections(event);
  }
}
