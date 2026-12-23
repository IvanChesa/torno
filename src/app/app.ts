import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  DOCUMENT,
  inject,
  Injector,
} from '@angular/core';
import { ViewportScroller } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { APP_CONTENT } from './app.content';
import { applyCaptureMode, isCaptureMode } from './core/capture-mode';
import { closeTipsOnEscape } from './core/icon-tips';
import { MotionPreference } from './core/motion';
import { startReveal } from './core/reveal';
import { SITE_CONFIG } from './core/site.config';

const MAIN_ID = 'contenido';

/**
 * Destino de «Saltar al contenido» en la página actual. Con `<base href="/">`, un `#contenido`
 * suelto se resuelve contra la base y llevaría a la portada desde cualquier otra página.
 */
export function skipLinkHref(routerUrl: string): string {
  return `${routerUrl.split('#')[0]}#${MAIN_ID}`;
}

/** La ruta de una URL del router, sin la consulta ni el fragmento. */
export function routePath(routerUrl: string): string {
  return routerUrl.split('#')[0]!.split('?')[0]!;
}

/** El fragmento de una URL del router (sin `#`), o `null`. */
export function routeFragment(routerUrl: string): string | null {
  const fragment = routerUrl.split('#')[1];
  return fragment ? decodeURIComponent(fragment) : null;
}

/**
 * Lo que el router deja por encima de un ancla al llevar la página a ella: el `scroll-padding` de
 * arriba de la página (base.css y shell.css: la cabecera fija y un respiro). El router se desplaza
 * con `scrollTo`, que no lo mira, y el título de la sección quedaba debajo de la cabecera.
 */
export function anchorOffset(document: Document): [number, number] {
  const view = document.defaultView;
  if (!view) return [0, 0];
  const top = Number.parseFloat(view.getComputedStyle(document.documentElement).scrollPaddingTop);
  return [0, Number.isFinite(top) ? top : 0];
}

/** Lo que dice que alguien ya se mueve por la página por su cuenta (y deja de sujetarse el ancla). */
const USER_MOVES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
/**
 * El ancla de otra página se sujeta hasta que lo de encima lleva `ANCHOR_SETTLE_MS` sin crecer,
 * y como mucho `ANCHOR_HOLD_MS` (en un móvil lento, las secciones se pintan más tarde).
 */
const ANCHOR_SETTLE_MS = 1000;
const ANCHOR_HOLD_MS = 6000;

/**
 * Llegar a un ancla de otra página (`/#ficha-tecnica` desde `/sobre-el-proyecto`; revisión de la
 * fase 8, #3): el foco va al destino (no al `h1`) y la página se queda en él mientras crece lo de
 * encima. En la navegación de dentro de la web, las secciones de la portada se pintan después de que
 * el router desplace la página, y el destino acababa 3000 px más abajo, fuera de la pantalla. Se
 * sujeta hasta que el contenido lleva `settleMs` sin crecer (como mucho, `ms`) o hasta que la
 * persona se mueve sola. Devuelve cómo soltarlo.
 */
export function holdAnchor(
  document: Document,
  id: string,
  ms = ANCHOR_HOLD_MS,
  settleMs = ANCHOR_SETTLE_MS,
): () => void {
  const win = document.defaultView;
  const target = document.getElementById(id);
  if (!target || !win) return () => undefined;
  const place = () => target.scrollIntoView?.({ block: 'start' });
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  place();
  let settle: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    observer?.disconnect();
    clearTimeout(timer);
    clearTimeout(settle);
    for (const type of USER_MOVES) win.removeEventListener(type, release, true);
  };
  const wait = () => {
    clearTimeout(settle);
    settle = setTimeout(release, settleMs);
  };
  const main = document.getElementById(MAIN_ID);
  const observer =
    main && typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
          place();
          wait();
        })
      : null;
  if (main) observer?.observe(main);
  wait();
  const timer = setTimeout(release, ms);
  for (const type of USER_MOVES) {
    win.addEventListener(type, release, { capture: true, passive: true });
  }
  return release;
}

/**
 * Tras cambiar de página dentro de la web, el foco va al `h1` de la nueva (o, si no lo tiene, al
 * contenido): como en una carga completa, el lector de pantalla dice dónde se está y el tabulador
 * sigue desde ahí, no desde el enlace de la página anterior. Sin desplazar: eso lo hace el router.
 */
export function focusPageHeading(document: Document): void {
  const main = document.getElementById(MAIN_ID);
  const target = main?.querySelector<HTMLElement>('h1') ?? main;
  if (!target) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}

/**
 * El marco de la web «Marfil» (fase 11, la maqueta): la cabecera fija con la marca, la navegación,
 * el autor, «Pausar movimiento» y la llamada a los controles; el contenido, y el pie en tinta con el
 * «TORNO» gigante.
 *
 * «Pausar movimiento» para el sello que gira, la flotación, la aparición escalonada y, en el
 * instrumento, el disco y los medidores. Va en la cabecera de todas las páginas y no fijo en una
 * esquina, como en la maqueta: ahí tapaba texto al desplazarse (segunda revisión de estrategia,
 * punto 5). En el móvil, donde la cabecera no es fija, también está junto al instrumento.
 */
@Component({
  selector: 'trn-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <a class="skip-link" [href]="skipHref()" (click)="skipToContent($event)">{{ text.skipLink }}</a>

    <header class="site-header">
      <div class="site-header__bar">
        <a
          class="wordmark"
          routerLink="/"
          translate="no"
          [attr.aria-label]="text.homeLabel"
          (click)="toTop()"
          >{{ site.name }}</a
        >
        <nav class="site-nav" [attr.aria-label]="text.navLabel">
          <ul>
            <li>
              <a
                routerLink="/"
                routerLinkActive="is-active"
                [routerLinkActiveOptions]="{ exact: true }"
                ariaCurrentWhenActive="page"
                (click)="toTop()"
                >{{ text.nav.instrument }}</a
              >
            </li>
            <li>
              <a routerLink="/" fragment="idea">{{ text.nav.idea }}</a>
            </li>
            <li>
              <a
                routerLink="/sobre-el-proyecto"
                routerLinkActive="is-active"
                ariaCurrentWhenActive="page"
                >{{ text.nav.about }}</a
              >
            </li>
          </ul>
        </nav>
        <p class="site-header__by">
          {{ text.by }} <a [href]="site.author.url">{{ text.byName }}</a>
        </p>
        <button
          type="button"
          class="toggle toggle--icon site-header__pause"
          [attr.aria-pressed]="motion.paused()"
          [attr.aria-describedby]="motion.reduced() ? 'trn-movimiento-web' : null"
          (click)="motion.toggle()"
        >
          <!-- El mismo icono que en la barra del 3D (InstrumentTools). -->
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4.2 13.2A6.5 6.5 0 0 1 13.2 4.2M15.8 6.8a6.5 6.5 0 0 1-9 9" />
            <path d="M13 2.4l.4 2.2-2.2.4M7 17.6l-.4-2.2 2.2-.4" />
            <path d="M8.5 8v4M11.5 8v4" />
          </svg>
          <span class="visually-hidden">{{ text.pauseMotion }}</span>
          <span class="toggle__tip" aria-hidden="true">{{ pauseTip() }}</span>
        </button>
        <a class="button site-header__cta" routerLink="/" fragment="guia">{{ text.cta }}</a>
      </div>
    </header>
    @if (motion.reduced()) {
      <span id="trn-movimiento-web" hidden>{{ text.reducedBySystem }}</span>
    }

    <main [id]="mainId" tabindex="-1">
      <router-outlet />
    </main>

    <footer class="site-footer">
      <div class="site-footer__inner">
        <div class="site-footer__grid">
          <div class="site-footer__intro">
            <p class="site-footer__tagline">
              @for (line of text.tagline; track line) {
                <span>{{ line }}</span>
              }
            </p>
            <p class="site-footer__privacy">{{ text.privacy }}</p>
          </div>
          <nav [attr.aria-labelledby]="'pie-aparato'">
            <h2 id="pie-aparato" class="label">{{ text.columns.instrument }}</h2>
            <ul>
              <li>
                <a routerLink="/" fragment="instrumento">{{ text.links.play }}</a>
              </li>
              <li>
                <a routerLink="/" fragment="guia">{{ text.links.controls }}</a>
              </li>
              <li>
                <a routerLink="/" fragment="detalles">{{ text.links.details }}</a>
              </li>
            </ul>
          </nav>
          <nav [attr.aria-labelledby]="'pie-hecho'">
            <h2 id="pie-hecho" class="label">{{ text.columns.making }}</h2>
            <ul>
              <li>
                <a routerLink="/" fragment="ficha-tecnica">{{ text.links.spec }}</a>
              </li>
              <li>
                <a routerLink="/sobre-el-proyecto">{{ text.links.about }}</a>
              </li>
              <li>
                <a routerLink="/" fragment="preguntas">{{ text.links.faq }}</a>
              </li>
            </ul>
          </nav>
          <nav [attr.aria-labelledby]="'pie-autor'">
            <h2 id="pie-autor" class="label">{{ text.columns.author }}</h2>
            <ul>
              <li>
                <a [href]="site.author.url">{{ authorHost }}</a>
              </li>
              <li>
                <a [href]="site.repoUrl">{{ text.links.code }}</a>
              </li>
              <li>
                <a [href]="licenseUrl">{{ text.links.license }}</a>
              </li>
            </ul>
          </nav>
        </div>
        <p class="site-footer__name" aria-hidden="true" translate="no">{{ site.name }}</p>
        <div class="site-footer__legal label">
          <p>
            {{ text.authorPrefix }} <a [href]="site.author.url">{{ site.author.name }}</a
            >, {{ site.author.role }}.
          </p>
          <nav [attr.aria-label]="text.legalLabel">
            <ul>
              @for (link of site.legal; track link.url) {
                <li>
                  <a [href]="link.url">{{ link.label }}</a>
                </li>
              }
            </ul>
          </nav>
          <p>{{ text.series }}. {{ text.credit }}</p>
        </div>
      </div>
    </footer>
  `,
})
export class App {
  protected readonly site = SITE_CONFIG;
  protected readonly text = APP_CONTENT;
  protected readonly mainId = MAIN_ID;
  protected readonly motion = inject(MotionPreference);
  /** La etiqueta de «Pausar movimiento»: su nombre y, si el sistema ya lo pide, el aviso. */
  protected readonly pauseTip = computed(() =>
    this.motion.reduced()
      ? `${this.text.pauseMotion}. ${this.text.reducedBySystem}`
      : this.text.pauseMotion,
  );
  /** El enlace a la web del autor, con su dominio por texto (como en la maqueta). */
  protected readonly authorHost = new URL(SITE_CONFIG.author.url).host;
  protected readonly licenseUrl = `${SITE_CONFIG.repoUrl}/blob/main/LICENSE`;
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  /** Ruta de la última navegación (también al prerenderizar: el enlace sirve antes de hidratar). */
  protected readonly skipHref = computed(() => {
    const finalUrl = this.router.lastSuccessfulNavigation()?.finalUrl;
    return skipLinkHref(finalUrl ? this.router.serializeUrl(finalUrl) : this.router.url);
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    inject(ViewportScroller).setOffset(() => anchorOffset(this.document));
    afterNextRender(() => {
      applyCaptureMode(this.document);
      destroyRef.onDestroy(closeTipsOnEscape(this.document));
      // La aparición escalonada, solo con movimiento y fuera de las capturas (core/reveal.ts).
      const main = this.document.getElementById(MAIN_ID);
      if (main && !this.motion.still() && !isCaptureMode(location.search)) {
        destroyRef.onDestroy(startReveal(main));
      }
    });
    // El foco al cambiar de página (PLAN fase 8, tarea 3), nunca en la primera carga (el navegador
    // ya empieza por arriba) ni en un enlace a un ancla de la misma página. A un ancla de otra
    // página, al destino, que se sujeta mientras crece lo de encima (`holdAnchor`).
    let previous: string | null = null;
    let release: () => void = () => undefined;
    destroyRef.onDestroy(() => release());
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((event) => {
        const path = routePath(event.urlAfterRedirects);
        const fragment = routeFragment(event.urlAfterRedirects);
        const changed = previous !== null && path !== previous;
        previous = path;
        if (!changed) return;
        release();
        afterNextRender(
          () => {
            if (fragment) release = holdAnchor(this.document, fragment);
            else focusPageHeading(this.document);
          },
          { injector: this.injector },
        );
      });
  }

  /**
   * La marca y «El aparato» en la propia portada: el router no navega a la misma URL, así que la
   * página vuelve arriba aquí (sin animar si nada se mueve).
   */
  protected toTop(): void {
    if (routePath(this.router.url) !== '/') return;
    this.document.defaultView?.scrollTo({
      top: 0,
      behavior: this.motion.still() ? 'auto' : 'smooth',
    });
  }

  /** Con JS, el enlace lleva el foco al contenido sin cambiar la URL ni el historial. */
  protected skipToContent(event: MouseEvent): void {
    const main = this.document.getElementById(MAIN_ID);
    if (!main) return;
    event.preventDefault();
    main.focus();
  }
}
