import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  isDevMode,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { isCaptureMode } from '../../core/capture-mode';
import { isDiagnosticsMode } from '../../core/diagnostics-mode';
import { MotionPreference } from '../../core/motion';
import { InstrumentMotion, instrumentPose, samePose, type ControlId } from '../../instrument';
import {
  createSceneEngine,
  ORBIT_LIMITS,
  QUALITY_LEVELS,
  SHOTS,
  VIEWS,
  type CameraGoal,
  type Orbit,
  type QualityLevel,
  type SceneEngine,
  type SceneEvent,
  type SceneMotion,
  type Shot,
  type View,
  type Waveform,
} from '../../scene';
import { SessionStore } from '../../state';
import { FirstLoopGuide } from '../instrument-common/first-loop';
import { FirstLoopProgress } from '../instrument-common/first-loop-progress';
import { InstrumentScreen } from '../instrument-common/instrument-screen';
import { InstrumentShell } from '../instrument-common/instrument-shell';
import { focusControl, InstrumentSpotlight } from '../instrument-common/spotlight';
import { INSTRUMENT_STAGE_CONTENT } from './instrument-stage.content';
import { StageControls } from './stage-controls';
import { StageDev } from './stage-dev';
import { StageToolbar } from './stage-toolbar';
import { STAGE_POSTER } from './stage-poster';

function pick<T extends string>(value: string | null, options: readonly T[]): T | undefined {
  return options.find((option) => option === value);
}

/** Grados de órbita por píxel de arrastre (acimut y elevación) y por pulsación de una flecha. */
const ORBIT_DEGREES_PER_PX = { azimuth: 0.4, elevation: 0.25 } as const;
const ORBIT_KEY_STEP = { azimuth: 10, elevation: 5 } as const;
/** «Inspeccionar» empieza de frente si no hay cámara de la que partir. */
const FRONT: Orbit = { azimuth: 0, elevation: 40 };
/** Con `?captura=1&encuadre=inspeccionar`: tres cuartos desde la derecha, algo bajo. */
const CAPTURE_ORBIT: Orbit = { azimuth: 35, elevation: 28 };
/**
 * Lo que tarda en darse la cámara por parada: entonces se sabe qué controles no se ven y, tras girar,
 * se mira otra vez cuáles tapa otra pieza (el motor lo hace 10 veces por segundo).
 */
const SETTLE_MS = 120;
/**
 * Lo que espera «Ver en el instrumento» a que su control asome mientras la cámara viaja (650 ms) o
 * el aparato se monta (900 ms): sale de otro encuadre, en el que la pieza puede quedar fuera.
 */
const SPOTLIGHT_FOCUS_MS = 1200;
/**
 * Lo que se espera a que vuelva un contexto perdido antes de pasar al plato HTML (PLAN fase 8,
 * tarea 2). Cuando la GPU se reinicia, el navegador lo devuelve en uno o dos segundos.
 */
const CONTEXT_WAIT_MS = 5000;

/** Por qué no puede seguir el 3D: no hay WebGL, o el contexto se perdió y no ha vuelto. */
export type StageFailure = 'webgl' | 'context';

const clamp = (value: number, { min, max }: { min: number; max: number }) =>
  Math.min(max, Math.max(min, value));

/**
 * El instrumento en 3D (PLAN §4.6, §4.7 y fase 6): el aparato pintado por `SceneEngine` y, encima
 * de cada pieza, su control (`StageControls`). Desde la fase 6 es el instrumento de la portada; el
 * plato HTML queda para `?sin3d=1` y para cuando no hay WebGL o se pierde el contexto y no vuelve en
 * unos segundos (lo dice `failed`, con el motivo).
 *
 * - La caja: 5:4 en el escritorio y 1:1, de borde a borde, en el móvil (su encuadre).
 * - Debajo, la lectura de su pantalla (`InstrumentScreen`), porque la del 3D no se lee a todos los
 *   tamaños: en su propia fila, sin tapar el aparato.
 * - En la primera visita, la guía «Tu primer bucle» (`FirstLoopGuide`), en otra fila.
 * - Y la barra: los encuadres de «Tocar», «Inspeccionar», la pantalla completa, «Pausar movimiento»
 *   y los atajos.
 *
 * Lo común con el plato HTML (atajos, avisos, archivos y autoguardado) está en `InstrumentShell`.
 * Mientras llega el primer fotograma se ve el póster, en la misma caja. `three` se carga aquí, con
 * `import()`.
 *
 * Sincronía con el audio (PLAN §4.6): mientras suena, el motor pide a `InstrumentMotion` en cada
 * fotograma el giro del disco (una vuelta por compás), el latido de los pilotos, los medidores y los
 * cabezales, leyendo el último estado del audio sin pasar por los signals. Quieto, 0 fps. Con
 * «Pausar movimiento», nada se mueve solo: el disco solo va con la mano.
 *
 * Con `?captura=1`, todo fijo y las cifras en `data-estadisticas`. `?vista=` elige un ángulo de las
 * capturas, `?encuadre=` un encuadre (o `inspeccionar`) y `?calidad=` el nivel. En desarrollo y con
 * `?diagnostico=1`, el panel de la escena.
 */
@Component({
  selector: 'trn-instrument-stage',
  imports: [
    FirstLoopGuide,
    InstrumentScreen,
    InstrumentShell,
    StageControls,
    StageDev,
    StageToolbar,
  ],
  // Ya tiene sus datos: `@defer` lo inserta un tic antes (la reserva de la portada, HomePage).
  host: { '[attr.data-llegado]': "''" },
  template: `
    <trn-instrument-shell [class.has-guide]="guide.open()" (focusLost)="onFocusLost($event)">
      <div class="frame" #frame>
        <div
          class="stage3d"
          #box
          [attr.data-listo]="shown() ? '' : null"
          [attr.data-contexto]="lost() ? 'perdido' : 'activo'"
          [attr.data-calidad]="quality()"
          [attr.data-camara]="cameraName()"
          [attr.data-estadisticas]="stats()"
        >
          <picture>
            <source
              [attr.media]="poster.mobileMedia"
              [attr.srcset]="poster.mobile.src"
              [attr.width]="poster.mobile.width"
              [attr.height]="poster.mobile.height"
            />
            <img
              class="stage3d__poster"
              [class.is-gone]="shown()"
              [src]="poster.src"
              [width]="poster.width"
              [height]="poster.height"
              alt=""
              decoding="async"
            />
          </picture>
          <canvas
            #canvas
            role="img"
            [attr.aria-label]="text.canvas"
            [class.is-shown]="shown()"
            (webglcontextrestored)="onContextBack()"
          ></canvas>
          @if (inspecting()) {
            <div
              #orbitSurface
              class="stage3d__orbit"
              tabindex="0"
              role="slider"
              [attr.aria-label]="text.orbit.name"
              [attr.aria-valuemin]="limits.azimuth.min"
              [attr.aria-valuemax]="limits.azimuth.max"
              [attr.aria-valuenow]="orbitView().azimuth"
              [attr.aria-valuetext]="orbitText()"
              aria-describedby="trn-orbita-pista"
              (pointerdown)="onOrbitDown($event)"
              (pointermove)="onOrbitMove($event)"
              (pointerup)="onOrbitUp()"
              (pointercancel)="onOrbitUp()"
              (keydown)="onOrbitKey($event)"
            ></div>
            <span id="trn-orbita-pista" hidden>{{ text.orbit.hint }}</span>
          }
          <trn-stage-controls
            [orbit]="inspecting()"
            [guided]="guide.control()"
            (highlight)="highlight.set($event)"
            (focusLost)="onFocusLost()"
          />
          @if (lost()) {
            <p class="stage3d__status" role="status">{{ text.contextLost }}</p>
          }
        </div>
        <trn-instrument-screen [display]="store.display()" />
        @if (guide.open()) {
          <trn-first-loop [away]="guidedAway()" />
        }
        <trn-stage-toolbar
          [camera]="camera()"
          [fullscreen]="fullscreen()"
          [fullscreenAvailable]="fullscreenAvailable"
          (shotChange)="setShot($event)"
          (inspect)="inspect()"
          (explode)="toggleExplode()"
          (fullscreenChange)="toggleFullscreen()"
        />
      </div>
    </trn-instrument-shell>
    <!--
      El panel de la escena, en su propio trozo: el build de producción solo lo pide con
      ?diagnostico=1 (para medir los FPS en el móvil, PRUEBAS-MOVIL.md).
    -->
    @if (panel) {
      @if (engine(); as engine) {
        @defer (on immediate) {
          <trn-stage-dev [engine]="engine" />
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .frame {
      display: grid;
      justify-items: center;
      gap: var(--space-2);
      inline-size: 100%;
    }

    /*
     * La caja del póster, del lienzo y de los controles: la misma que la del marcador de la
     * portada. En el escritorio, 5:4 y nunca más alta que la pantalla (con la lectura y la barra
     * debajo), pero no más pequeña que --stage-min-width; en el móvil, cuadrada, de borde a borde
     * (su encuadre, con las zonas de 44 px) y tampoco más alta que la pantalla. Las medidas van en el
     * bloque entero, y no en el marco: a pantalla completa, los avisos se colocan con ellas.
     */
    trn-instrument-shell {
      --stage-width: min(100%, max(var(--stage-min-width), (100svh - 16rem) * 1.25));
      /* Lo que la caja se puede salir por los lados, hasta el borde, y el alto que tiene. */
      --stage-edge: var(--page-margin);
      --stage-room: calc(100svh - 2 * var(--space-4));
    }

    .stage3d {
      position: relative;
      inline-size: var(--stage-width);
      aspect-ratio: 5 / 4;
    }

    @media (max-width: 47.99rem) {
      .stage3d {
        inline-size: min(
          100% + 2 * var(--stage-edge),
          max(var(--stage-min-width), var(--stage-room))
        );
        margin-inline: calc(-1 * var(--stage-edge));
        aspect-ratio: 1;
      }
    }

    /*
     * A pantalla completa va el bloque entero, con sus avisos (InstrumentNotices): con solo el marco,
     * como hasta la 1.3.0, se quedaban tapados en la página. Se ve todo a la vez, centrado: la caja
     * deja sitio a la lectura, a la guía si está abierta y a la barra (revisión de la fase 8, #5), y en
     * una pantalla de pie casi cuadrada (600 × 800) mide algo menos que en la página, donde la barra
     * queda más abajo. Nunca menos de --stage-min-width: si no cabe todo (una pantalla muy baja), se
     * desplaza.
     *
     * Los avisos van detrás, en lo que queda libre, y no mueven nada: el sitio de lo demás sale de
     * estas medidas (--stage-top), no de lo que ocupen ellos. Si no caben, suben y tapan la barra, pero
     * no la caja (--notices-room). Solo la pisan en una pantalla tan baja que ella sola ya no cabe: ahí
     * se quedan con 9 rem.
     */
    trn-instrument-shell:fullscreen {
      --stage-edge: var(--space-4);
      --stage-under: calc(
        2 * var(--space-2) + var(--stage-reading-height) + var(--stage-guide-room, 0px) +
          var(--stage-toolbar-height)
      );
      --stage-room: calc(100dvh - 2 * var(--space-4) - var(--stage-under));
      --stage-width: min(
        100vw - 2 * var(--stage-edge),
        max(var(--stage-min-width), var(--stage-room) * 1.25)
      );
      --stage-height: calc(var(--stage-width) * 0.8);
      --stage-top: max(var(--space-4), (100dvh - var(--stage-height) - var(--stage-under)) / 2);
      --notices-room: max(9rem, 100dvh - var(--stage-top) - var(--stage-height) - var(--space-2));
      display: flex;
      flex-direction: column;
      gap: 0;
      overflow: hidden auto;
      background: var(--color-bg);
    }

    /* Tan ancho como la pantalla: si sale una barra de desplazamiento, va encima y no mueve nada. */
    trn-instrument-shell:fullscreen .frame {
      inline-size: 100vw;
      padding: var(--stage-top) var(--space-4) var(--space-2);
    }

    @media (max-width: 47.99rem) {
      trn-instrument-shell:fullscreen {
        --stage-height: min(100vw, max(var(--stage-min-width), var(--stage-room)));
      }
    }

    .has-guide {
      --stage-guide-room: calc(var(--stage-guide-height) + var(--space-2));
    }

    .stage3d__poster,
    canvas,
    .stage3d__orbit {
      position: absolute;
      inset: 0;
      inline-size: 100%;
      block-size: 100%;
    }

    .stage3d__poster,
    canvas {
      transition: opacity var(--duration-slow) var(--ease-out);
    }

    .stage3d__poster {
      object-fit: contain;
    }

    .stage3d__poster.is-gone,
    canvas {
      opacity: 0;
    }

    canvas.is-shown {
      opacity: 1;
    }

    /* Fuera de los controles, la página se desplaza por encima del aparato. */
    canvas {
      touch-action: pan-y;
    }

    .stage3d__orbit {
      touch-action: pan-y;
      cursor: grab;
    }

    .stage3d__orbit:focus-visible {
      outline: var(--focus-ring);
      outline-offset: calc(-1 * var(--focus-offset));
    }

    .stage3d__status {
      position: absolute;
      inset-inline: var(--space-4);
      inset-block-end: var(--space-4);
      margin: 0;
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-s);
      background: var(--color-surface);
      color: var(--color-ink);
      font-size: var(--text-s);
    }

    /*
     * El móvil en horizontal (poco alto, fase 8): la caja a la izquierda, tan alta como la pantalla,
     * y a su derecha la lectura y la barra. Si no, la caja se quedaba en 228 × 182 px (844 × 390). El
     * marcador (StagePlaceholder) hace lo mismo. En uno pequeño, la caja llega al borde de la
     * izquierda; y con menos de 40 rem no caben las dos cosas: como el móvil de pie.
     */
    @media (orientation: landscape) and (max-height: 32rem) and (min-width: 40rem) {
      trn-instrument-shell,
      trn-instrument-shell:fullscreen {
        --stage-width: min(
          var(--stage-beside),
          max(var(--stage-min-width), var(--stage-room) * 1.25)
        );
      }

      .frame {
        grid-template-columns: auto minmax(0, 1fr);
        grid-template-rows: auto 1fr;
        justify-items: start;
        align-items: start;
        column-gap: var(--space-4);
      }

      .stage3d {
        grid-column: 1;
        grid-row: 1 / span 2;
        inline-size: var(--stage-width);
        margin-inline: min(0px, var(--stage-beside) - var(--stage-edge) - var(--stage-width)) 0;
        aspect-ratio: 5 / 4;
      }

      trn-instrument-screen,
      trn-first-loop,
      trn-stage-toolbar {
        grid-column: 2;
      }

      .has-guide .frame {
        grid-template-rows: auto auto 1fr;
      }

      .has-guide .stage3d {
        grid-row: 1 / span 3;
      }

      trn-stage-toolbar {
        justify-items: start;
      }

      /*
       * En pantalla completa, el mismo reparto, sin los márgenes de la página y centrado. Los avisos
       * van en la columna de la barra, debajo de ella y como mucho hasta la lectura.
       */
      trn-instrument-shell:fullscreen {
        --stage-beside: calc(100vw - var(--stage-edge) - var(--stage-side-width) - var(--space-4));
        --stage-room: calc(100dvh - 2 * var(--space-4));
        --stage-height: calc(var(--stage-width) * 0.8);
        --stage-top: max(var(--space-4), 50dvh - var(--stage-height) / 2);
        --notices-room: calc(
          100dvh - var(--stage-top) - var(--stage-reading-height) - var(--space-2)
        );
      }

      trn-instrument-shell:fullscreen .frame {
        margin-block-end: min(0px, var(--stage-under) - var(--stage-height) - var(--space-2));
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .stage3d__poster,
      canvas {
        transition: none;
      }
    }
  `,
})
export class InstrumentStage {
  /** El 3D no puede seguir (sin WebGL, o el contexto perdido sin volver): la portada pone el plato. */
  readonly failed = output<StageFailure>();

  protected readonly text = INSTRUMENT_STAGE_CONTENT;
  protected readonly poster = STAGE_POSTER;
  protected readonly limits = ORBIT_LIMITS;
  /** El panel de la escena: en desarrollo y con `?diagnostico=1`. */
  protected readonly panel = isDevMode() || isDiagnosticsMode(globalThis.location?.search ?? '');
  protected readonly fullscreenAvailable = globalThis.document?.fullscreenEnabled ?? false;

  protected readonly store = inject(SessionStore);
  /** «Tu primer bucle»: si está abierta y el control que señala. */
  protected readonly guide = inject(FirstLoopProgress);
  private readonly motion = inject(MotionPreference);
  private readonly spotlight = inject(InstrumentSpotlight);
  /** La última petición de la guía que se ha atendido. */
  private spotlightSerial = 0;
  private readonly box = viewChild<ElementRef<HTMLElement>>('box');
  private readonly frameRef = viewChild<ElementRef<HTMLElement>>('frame');
  /** Lo que va a pantalla completa: el instrumento con sus avisos. */
  private readonly shell = viewChild<InstrumentShell, ElementRef<HTMLElement>>(InstrumentShell, {
    read: ElementRef,
  });
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly controls = viewChild(StageControls);
  private readonly toolbar = viewChild(StageToolbar);
  private readonly orbitSurface = viewChild<ElementRef<HTMLElement>>('orbitSurface');

  protected readonly engine = signal<SceneEngine | null>(null);
  private readonly painted = signal(false);
  protected readonly lost = signal(false);
  protected readonly quality = signal<QualityLevel | null>(null);
  /** Con `?captura=1`, lo que cuesta pintar el aparato (lo leen las capturas para el informe). */
  protected readonly stats = signal<string | null>(null);
  /** El lienzo se ve (y el póster se va) en cuanto hay un fotograma y mientras hay contexto. */
  protected readonly shown = computed(() => this.painted() && !this.lost());
  protected readonly fullscreen = signal(false);
  /** El control del anillo de luz (lo dice `StageControls`). */
  protected readonly highlight = signal<ControlId | null>(null);
  /** Los controles que no se ven desde donde se ha parado la cámara: fuera del cuadro o tapados. */
  private readonly unseen = signal<readonly ControlId[]>([]);
  /** El que señala la guía es uno de ellos: lo dice ella. */
  protected readonly guidedAway = computed(() => {
    const id = this.guide.control();
    return id !== null && this.unseen().includes(id);
  });

  /** Lo que encuadra la cámara (la barra y el motor). */
  protected readonly camera = signal<CameraGoal>({ kind: 'shot', shot: 'completo' });
  protected readonly inspecting = computed(() => this.camera().kind === 'orbit');
  protected readonly cameraName = computed(() => {
    const camera = this.camera();
    switch (camera.kind) {
      case 'shot':
        return camera.shot;
      case 'orbit':
        return 'inspeccionar';
      case 'control':
        return `cerca-${camera.id}`;
      case 'exploded':
        return 'despiezado';
      default:
        return null;
    }
  });
  /**
   * La órbita, para la superficie de «Inspeccionar». Al arrastrar cambia a cada movimiento: va al
   * motor sin pasar por los signals, y este (para el lector de pantalla) se pone al soltar.
   */
  protected readonly orbitView = signal<Orbit>(FRONT);
  protected readonly orbitText = computed(() =>
    this.text.orbit.value(
      Math.round(this.orbitView().azimuth),
      Math.round(this.orbitView().elevation),
    ),
  );

  /** Lo que enseña el aparato: solo cambia si cambia algo que se ve (no repinta por repintar). */
  private readonly pose = computed(
    () => instrumentPose(this.store.state(), this.store.audio(), this.store.display()),
    { equal: samePose },
  );

  private readonly capture = isCaptureMode(globalThis.location?.search ?? '');
  /** Lo que se mueve con el audio, fotograma a fotograma (un solo reloj: el del worklet). */
  private readonly motionClock = new InstrumentMotion();
  /**
   * Se pinta seguido mientras suena, en la cuenta previa o con el disco agarrado; con la pausa de
   * movimiento, nunca.
   */
  private readonly moving = computed(() => {
    const audio = this.store.audio();
    const running = audio.transport === 'playing' || audio.recording === 'count-in';
    return !this.motion.still() && (running || this.store.state().discHeld);
  });
  /** Las formas de onda que se ven: las de las capas al revés, del revés (como suenan). */
  private readonly reversedLayers = computed(() =>
    this.store
      .state()
      .controls.layers.map((layer) => (layer.reversed ? '1' : '0'))
      .join(''),
  );
  private readonly shownWaveforms = computed((): readonly Waveform[] => {
    const reversed = this.reversedLayers();
    return this.store
      .waveforms()
      .map((wave, i) => (wave && reversed[i] === '1' ? wave.slice().reverse() : wave));
  });
  /** El movimiento de un fotograma (lo pide el motor, con la hora del fotograma). */
  private readonly motionSource = (time: number): SceneMotion => {
    this.readStatus();
    const state = this.store.state();
    return this.motionClock.frame(time, state.discHeld ? state.discTurns : null);
  };

  private orbit: Orbit = FRONT;
  private drag: { x: number; y: number; touch: boolean } | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | undefined;
  private contextTimer: ReturnType<typeof setTimeout> | undefined;
  /** El control que pidió «Ver en el instrumento», hasta que recibe el foco (o se deja de esperar). */
  private spotlightFocus: ControlId | null = null;
  private spotlightTimer: ReturnType<typeof setTimeout> | undefined;
  /** El navegador ya ha devuelto el contexto perdido (el motor aún rehace lo suyo). */
  private contextBack = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    let destroyed = false;
    let observer: ResizeObserver | undefined;
    afterNextRender(() => {
      const canvas = this.canvas()?.nativeElement;
      const box = this.box()?.nativeElement;
      const frame = this.frameRef()?.nativeElement;
      if (!canvas || !box || !frame) return;
      const params = new URLSearchParams(location.search);
      const capture = isCaptureMode(location.search);
      const view = capture ? pick<View>(params.get('vista'), VIEWS) : undefined;
      if (capture) this.captureCamera(params.get('encuadre'));
      let created: SceneEngine | null = null;
      const onEvent = (event: SceneEvent) => {
        switch (event.type) {
          case 'ready':
            this.painted.set(true);
            break;
          case 'context-lost':
            this.lost.set(true);
            this.contextBack = false;
            this.waitForContext();
            break;
          case 'context-restored':
            this.lost.set(false);
            clearTimeout(this.contextTimer);
            break;
          case 'quality':
            this.quality.set(event.level);
            break;
          case 'camera':
            if (created) this.placeControls(created);
            break;
        }
        if (capture && created && event.type === 'ready') {
          this.stats.set(JSON.stringify(created.stats()));
        }
      };
      createSceneEngine({
        canvas,
        pose: this.pose(),
        capture,
        camera: view ? { kind: 'view', view } : this.camera(),
        exploded: this.camera().kind === 'exploded',
        quality: capture
          ? (pick<QualityLevel>(params.get('calidad'), QUALITY_LEVELS) ?? 'high')
          : undefined,
        onEvent,
      }).then(
        (engine) => {
          if (destroyed) {
            engine.dispose();
            return;
          }
          created = engine;
          this.quality.set(engine.quality);
          // Con decimales, y siempre medido igual: si no, el primer aviso del `ResizeObserver`
          // traería otro tamaño y otro fotograma.
          const measure = () => {
            const { width, height } = box.getBoundingClientRect();
            engine.setSize(width, height, width > document.documentElement.clientWidth - 1);
          };
          // También el marco: la ventana puede ensancharse sin que la caja cambie, y entonces deja de
          // llegar de lado a lado.
          observer = new ResizeObserver(measure);
          observer.observe(box);
          observer.observe(frame);
          measure();
          this.placeControls(engine);
          this.engine.set(engine);
          // Las formas de onda solo se calculan si alguien las pinta: desde ahora, el 3D.
          this.store.showWaveforms(true);
          // Si el primer fotograma llegó antes que el motor (en la misma vuelta), las cifras ahora.
          if (capture && this.painted()) this.stats.set(JSON.stringify(engine.stats()));
        },
        () => {
          if (!destroyed) this.failed.emit('webgl');
        },
      );
      const onFullscreen = () =>
        this.fullscreen.set(document.fullscreenElement === this.shell()?.nativeElement);
      document.addEventListener('fullscreenchange', onFullscreen);
      destroyRef.onDestroy(() => document.removeEventListener('fullscreenchange', onFullscreen));
      // El plazo del contexto perdido solo corre con la página a la vista (revisión, #4).
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') clearTimeout(this.contextTimer);
        else if (this.lost() && !this.contextBack) this.waitForContext();
      };
      document.addEventListener('visibilitychange', onVisibility);
      destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVisibility));
    });
    // La pose pasa al motor (sistema externo) cada vez que cambia algo que se ve.
    effect(() => {
      const pose = this.pose();
      this.engine()?.setPose(pose);
    });
    // Lo que se mueve con el audio: el bucle del motor, solo mientras hay algo que mover.
    effect(() => {
      const engine = this.engine();
      if (!engine || this.capture) return;
      if (this.moving()) {
        engine.setMotionSource(this.motionSource);
      } else {
        engine.setMotionSource(null);
        untracked(() => this.rest(engine, null));
      }
    });
    // Con la pausa de movimiento, el disco agarrado sigue a la mano (no es movimiento automático).
    effect(() => {
      const engine = this.engine();
      const state = this.store.state();
      if (!engine || this.capture || !this.motion.still() || !state.discHeld) return;
      untracked(() => this.rest(engine, state.discTurns));
    });
    // «Ver en el instrumento» (la guía): la cámara viaja hasta el control y él recibe el foco. Si la
    // petición llegó antes que el motor, se atiende al tenerlo.
    effect(() => {
      const request = this.spotlight.request();
      const engine = this.engine();
      if (!request || !engine || request.serial === this.spotlightSerial) return;
      this.spotlightSerial = request.serial;
      this.spotlight.attend(request.serial);
      untracked(() => {
        this.setCamera(
          request.shot ? { kind: 'shot', shot: request.shot } : { kind: 'control', id: request.id },
          true,
        );
        // El foco, en cuanto el control asome: la cámara sale de otro encuadre, en el que puede
        // quedar fuera (de cerca del tempo a las capas), y cada fotograma del viaje lo recoloca.
        this.spotlightFocus = request.id;
        clearTimeout(this.spotlightTimer);
        this.spotlightTimer = setTimeout(() => (this.spotlightFocus = null), SPOTLIGHT_FOCUS_MS);
        this.placeControls(engine);
      });
    });
    // «Despiezar» desde la sección de los detalles: como el botón de la barra, pero solo despieza
    // (también si se pidió antes de tener el motor).
    let explodeRequests = 0;
    effect(() => {
      const requests = this.spotlight.explodeRequests();
      if (!this.engine() || requests === explodeRequests) return;
      explodeRequests = requests;
      untracked(() => {
        if (this.camera().kind !== 'exploded') this.toggleExplode();
        // El foco, al botón de la barra: quien usa el teclado sigue en el instrumento y lo monta
        // desde ahí (revisión de la fase 7, #9).
        this.toolbar()?.focusExplode();
      });
    });
    // El anillo de luz (también el que se pidió antes de tener el motor: el de la guía).
    effect(() => this.engine()?.setHighlight(this.highlight()));
    // Las formas de onda: solo cuando cambia el sonido de una capa (o su reverso).
    effect(() => {
      const waveforms = this.shownWaveforms();
      this.engine()?.setWaveforms(waveforms);
    });
    destroyRef.onDestroy(() => {
      destroyed = true;
      this.store.showWaveforms(false);
      clearTimeout(this.settleTimer);
      clearTimeout(this.contextTimer);
      clearTimeout(this.spotlightTimer);
      observer?.disconnect();
      this.engine()?.dispose();
    });
  }

  // --- Cámara ------------------------------------------------------------------------------------

  protected setShot(shot: Shot): void {
    this.setCamera({ kind: 'shot', shot }, true);
  }

  /**
   * «Inspeccionar»: la órbita empieza donde está la cámara. El foco se queda en el botón; la
   * superficie de girar va en el orden del tabulador justo antes de los controles.
   */
  protected inspect(): void {
    if (this.inspecting()) return;
    const start = this.engine()?.angles ?? FRONT;
    this.orbit = {
      azimuth: clamp(Math.round(start.azimuth), ORBIT_LIMITS.azimuth),
      elevation: clamp(Math.round(start.elevation), ORBIT_LIMITS.elevation),
    };
    this.orbitView.set(this.orbit);
    this.setCamera({ kind: 'orbit', orbit: this.orbit }, true);
  }

  /**
   * La vista despiezada (PLAN fase 7): las piezas suben y la cámara se aleja para verlas; otra vez,
   * se monta y vuelve al aparato entero. Mientras, no hay controles (el foco se queda en el botón).
   */
  protected toggleExplode(): void {
    if (this.camera().kind === 'exploded') {
      this.setShot('completo');
      return;
    }
    this.engine()?.setExploded(true, !this.motion.still());
    this.setCamera({ kind: 'exploded' }, true);
  }

  /** Con `?captura=1&encuadre=`: el encuadre de la captura, también en la barra. */
  private captureCamera(name: string | null): void {
    if (name === 'despiezado') {
      this.camera.set({ kind: 'exploded' });
      return;
    }
    const shot = pick<Shot>(name, SHOTS);
    if (shot) this.camera.set({ kind: 'shot', shot });
    if (name !== 'inspeccionar') return;
    this.orbit = CAPTURE_ORBIT;
    this.orbitView.set(CAPTURE_ORBIT);
    this.camera.set({ kind: 'orbit', orbit: CAPTURE_ORBIT });
  }

  /** Con la pausa de movimiento, la cámara corta; si no, viaja. Fuera del despiece, se monta. */
  private setCamera(goal: CameraGoal, travel: boolean): void {
    if (goal.kind !== 'exploded' && this.engine()?.exploded) {
      this.engine()?.setExploded(false, travel && !this.motion.still());
    }
    this.camera.set(goal);
    this.engine()?.setCamera(goal, travel && !this.motion.still());
  }

  private moveOrbit(azimuth: number, elevation: number, announce: boolean): void {
    this.orbit = {
      azimuth: clamp(azimuth, ORBIT_LIMITS.azimuth),
      elevation: clamp(elevation, ORBIT_LIMITS.elevation),
    };
    this.engine()?.setCamera({ kind: 'orbit', orbit: this.orbit });
    if (announce) {
      this.orbitView.set(this.orbit);
      this.camera.set({ kind: 'orbit', orbit: this.orbit });
    }
  }

  protected onOrbitDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.drag = { x: event.clientX, y: event.clientY, touch: event.pointerType === 'touch' };
  }

  protected onOrbitMove(event: PointerEvent): void {
    const drag = this.drag;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    this.drag = { ...drag, x: event.clientX, y: event.clientY };
    // Con el dedo, en vertical se desplaza la página (`pan-y`): solo se gira.
    const elevation = drag.touch ? 0 : dy * ORBIT_DEGREES_PER_PX.elevation;
    this.moveOrbit(
      this.orbit.azimuth - dx * ORBIT_DEGREES_PER_PX.azimuth,
      this.orbit.elevation + elevation,
      false,
    );
  }

  protected onOrbitUp(): void {
    if (!this.drag) return;
    this.drag = null;
    this.moveOrbit(Math.round(this.orbit.azimuth), Math.round(this.orbit.elevation), true);
  }

  protected onOrbitKey(event: KeyboardEvent): void {
    const big = event.shiftKey ? 3 : 1;
    let { azimuth, elevation } = this.orbit;
    switch (event.key) {
      case 'ArrowLeft':
        azimuth -= ORBIT_KEY_STEP.azimuth * big;
        break;
      case 'ArrowRight':
        azimuth += ORBIT_KEY_STEP.azimuth * big;
        break;
      case 'ArrowUp':
        elevation += ORBIT_KEY_STEP.elevation * big;
        break;
      case 'ArrowDown':
        elevation -= ORBIT_KEY_STEP.elevation * big;
        break;
      case 'Home':
        ({ azimuth, elevation } = FRONT);
        break;
      default:
        return;
    }
    event.preventDefault();
    this.moveOrbit(azimuth, elevation, true);
  }

  /**
   * El control enfocado ha dejado de verse (tapado al girar, o fuera del encuadre al cambiar de
   * tamaño), o un aviso se ha ido con el foco y «Reproducir» no se ve: el foco no se pierde en la
   * página. En la órbita, a la superficie de girar; si no, al botón del encuadre de la barra.
   */
  protected onFocusLost(options?: FocusOptions): void {
    const orbit = this.orbitSurface()?.nativeElement;
    if (orbit) orbit.focus(options);
    else this.toolbar()?.focusCurrent(options);
  }

  /**
   * Con el contexto perdido, el plato HTML si no vuelve en `CONTEXT_WAIT_MS` **a la vista**: el móvil
   * quita el contexto a una pestaña oculta (sobre todo Safari en iOS) y lo devuelve al volver, así que
   * con la pestaña oculta el plazo no corre, y al volver empieza de nuevo (revisión de la fase 8, #4).
   */
  private waitForContext(): void {
    clearTimeout(this.contextTimer);
    if (document.visibilityState === 'hidden') return;
    this.contextTimer = setTimeout(() => this.failed.emit('context'), CONTEXT_WAIT_MS);
  }

  /** El navegador devuelve el contexto: el plazo se para ya, aunque el motor tarde en rehacerse. */
  protected onContextBack(): void {
    this.contextBack = true;
    clearTimeout(this.contextTimer);
  }

  protected toggleFullscreen(): void {
    const shell = this.shell()?.nativeElement;
    if (!shell) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void shell.requestFullscreen().catch(() => undefined);
  }

  // --- Controles y anillo ----------------------------------------------------------------------

  /**
   * Los controles, encima de sus piezas (fuera de los signals). En «Inspeccionar», el motor mira
   * qué tapa qué 10 veces por segundo como mucho: un poco después del último cambio, otra vez.
   */
  private placeControls(engine: SceneEngine): void {
    this.controls()?.place(engine.project());
    this.focusSpotlight();
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      const boxes = engine.project();
      if (engine.camera.kind === 'orbit') this.controls()?.place(boxes);
      this.unseen.set(boxes.filter((box) => !box.visible).map((box) => box.id));
    }, SETTLE_MS);
  }

  /** El foco al control de «Ver en el instrumento», si lo espera y ya está a la vista. */
  private focusSpotlight(): void {
    const id = this.spotlightFocus;
    const box = this.box()?.nativeElement;
    if (!id || !box || !focusControl(box, id)) return;
    this.spotlightFocus = null;
    clearTimeout(this.spotlightTimer);
  }

  // --- Sincronía --------------------------------------------------------------------------------

  private readStatus(): void {
    const status = this.store.latestStatus;
    if (status) this.motionClock.update(status, this.store.latestStatusAt);
  }

  /** Quieto: un último fotograma con los medidores a cero (y el disco donde está o en la mano). */
  private rest(engine: SceneEngine, held: number | null): void {
    this.readStatus();
    engine.setMotion(this.motionClock.rest(performance.now(), held));
  }
}
