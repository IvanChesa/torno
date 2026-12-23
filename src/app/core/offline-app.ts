import {
  APP_INITIALIZER,
  computed,
  createEnvironmentInjector,
  DOCUMENT,
  EnvironmentInjector,
  inject,
  isDevMode,
  runInInjectionContext,
  Service,
  signal,
} from '@angular/core';
import { provideServiceWorker, SwUpdate } from '@angular/service-worker';
import { isInstalled } from './installed';

/** Al volver a la pestaña, cada cuánto como mucho se mira si hay una versión nueva. */
const CHECK_EVERY_MS = 60 * 60 * 1000;

/** Lo que el build dice de una versión (`appData`, scripts/service-worker.mjs). */
interface VersionData {
  /** Los archivos principales de su portada: el JS y el CSS. */
  readonly files?: readonly string[];
}

/**
 * Torno instalado y sin conexión (PLAN fase 13.c): el service worker de Angular, que guarda en este
 * navegador los archivos de la web para poder tocar sin red.
 *
 * - No se registra al cargar la página, sino cuando se le pide (`enable`): quien solo mira la web no
 *   se descarga nada de más. Por eso no va en `app.config.ts`, y su código llega con el instrumento.
 * - La primera descarga la decide el service worker: cuando lleva 5 s sin peticiones, o a los 30 como
 *   mucho (en `localhost`, al momento). Puede coincidir con una toma, que no lo nota: son archivos de
 *   la propia web, sin ningún dato. Quien cierra antes la completa en la visita siguiente.
 * - El HTML sale siempre de la red, así que quien vuelve ya tiene la última versión
 *   (scripts/service-worker.mjs). El aviso (`updateReady`) es para una página que se quedó abierta
 *   mientras se publicaba otra, o que se abrió sin conexión.
 */
@Service()
export class OfflineApp {
  readonly #document = inject(DOCUMENT);
  readonly #injector = inject(EnvironmentInjector);
  /** La versión publicada (su hash), si no es la de esta página, y la que se ha dejado para luego. */
  readonly #newer = signal<string | null>(null);
  readonly #postponed = signal<string | null>(null);
  #updates: SwUpdate | null = null;
  #resumed = false;
  /** Cuándo contestó la red por última vez (sin red, no cuenta). */
  #answeredAt = 0;

  /** Hay una versión nueva y esta página es de una anterior: hace falta recargarla. */
  readonly updateReady = computed(
    () => this.#newer() !== null && this.#newer() !== this.#postponed(),
  );

  /**
   * Lo activa ya si Torno está instalado o si este navegador ya guardaba sus archivos, y cuando se
   * instale. A los demás les espera a `enable()`.
   */
  async resume(): Promise<void> {
    const window = this.#document.defaultView;
    if (this.#resumed || !window?.navigator.serviceWorker) return;
    this.#resumed = true;
    window.addEventListener('appinstalled', () => this.enable());
    // Sin permiso para guardar datos, el navegador rechaza la pregunta.
    const saved = await window.navigator.serviceWorker.getRegistration().catch(() => undefined);
    if (saved || isInstalled(window)) this.enable();
  }

  /** Registra el service worker (una sola vez) y mira si esta página es de la última versión. */
  enable(): void {
    // `ng serve` no lo tiene: solo está en el build.
    if (this.#updates || isDevMode() || !this.#document.defaultView?.navigator.serviceWorker)
      return;
    // Lo que haría `app.config.ts` al arrancar, pero ahora: sus proveedores y su inicializador.
    const injector = createEnvironmentInjector(
      [provideServiceWorker('ngsw-worker.js', { registrationStrategy: 'registerImmediately' })],
      this.#injector,
    );
    for (const register of injector.get(APP_INITIALIZER)) runInInjectionContext(injector, register);
    this.#updates = injector.get(SwUpdate);
    this.#updates.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') this.#compare(event.latestVersion);
      else if (event.type === 'NO_NEW_VERSION_DETECTED') this.#compare(event.version);
    });
    // Falta un archivo de su versión y en la red ya no está: hay otra publicada, y toca recargar.
    this.#updates.unrecoverable.subscribe((event) => this.#newer.set(event.reason));
    this.#document.addEventListener('visibilitychange', () => {
      if (this.#document.hidden || Date.now() - this.#answeredAt < CHECK_EVERY_MS) return;
      this.#check();
    });
    this.#check();
  }

  /** «Ahora no»: de esta versión no se vuelve a avisar; de la siguiente, sí. */
  postpone(): void {
    this.#postponed.set(this.#newer());
  }

  reload(): void {
    this.#document.location.reload();
  }

  /** Pregunta por la última versión. La respuesta llega en `versionUpdates`; sin red, ninguna. */
  #check(): void {
    this.#updates?.checkForUpdate().catch(() => undefined);
  }

  /**
   * La última versión que guarda el service worker, contra la de esta página. Si es la misma (lo
   * normal: el HTML vino de la red), le pide que desde ahora le dé los archivos de esa; si no, avisa.
   */
  #compare(latest: { readonly hash: string; readonly appData?: VersionData }): void {
    this.#answeredAt = Date.now();
    const current = (latest.appData?.files ?? []).every((file) =>
      this.#document.querySelector(`script[src$="${file}"], link[href$="${file}"]`),
    );
    this.#newer.set(current ? null : latest.hash);
    if (current) this.#updates?.activateUpdate().catch(() => undefined);
  }
}
