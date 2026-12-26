# Torno

**Un instrumento de bucles de cuatro capas, en 3D, que se toca en el navegador.** Cuatro capas que se repiten sobre el mismo compás: una batería, un bajo, unos acordes, una textura o lo que grabes con el micrófono. Se toca girando diales, pulsando teclas, agarrando un disco para arrastrar el tiempo y bajando un brazo que filtra el sonido. Debajo de las capas puede sonar una canción: una de las seis incluidas o un archivo tuyo. Todo el audio es propio (Web Audio API y AudioWorklet, sin librerías) y nunca sale del dispositivo.

Pieza de portfolio de [Iván Chesa Lapena](https://ivanchesa.com), desarrollador full stack.

- **En producción:** [torno.ivanchesa.com](https://torno.ivanchesa.com). La vista previa de `main`, sin indexar, sigue en [staging.torno.pages.dev](https://staging.torno.pages.dev).
- **Caso de estudio:** la página [`/sobre-el-proyecto`](https://torno.ivanchesa.com/sobre-el-proyecto) cuenta la arquitectura del audio, las decisiones y las mediciones.

<p align="center">
  <img src="docs/img/torno.gif" width="560" alt="El instrumento 3D sonando sobre un fondo claro: el disco negro gira al compás en el cuerpo marfil, con la capa 2 elegida en la pantalla ámbar, mientras la cámara pasa por los encuadres de las capas, los controles y el aparato completo.">
</p>

## Qué hace

- **Cuatro capas en bucle**, cada una con su dial: girar = nivel, pulsar = seleccionar, mantener = silenciar. Reverso, panorama y filtro por capa.
- **Doce bucles propios**, sintetizados en el navegador con código determinista (Re menor, 90 BPM): ni muestras ni audio generado por IA.
- **Seis canciones incluidas**, sintetizadas igual que los bucles: tres de Torno (Candil, Ronda y Ribera) y tres arreglos propios de obras de dominio público (Bach, Beethoven y Satie). **O un archivo tuyo**: MP3, WAV, M4A u OGG de hasta 6 minutos, que se abre en el navegador y no se sube a ningún sitio.
- **Grabación con el micrófono**: toma libre o de 1, 2 o 4 compases, cuenta previa, metrónomo y sobregrabación, con **compensación de latencia** automática y calibración por clics.
- **Tempo de 40 a 240 BPM** (*varispeed*, con interpolación cúbica), tempo por pulsaciones y tempo a partir de la primera toma.
- **Disco** que congela la capa o la canción y la arrastra adelante o atrás; **brazo** que la filtra con un filtro de variables de estado.
- **Deshacer y rehacer** (3 estados por capa), **cambios de sonido en cola** hasta el siguiente compás y exactos a la muestra.
- **Proyecto `.torno`** para guardar y cargar, **WAV estéreo de 24 bits** de la mezcla (con la canción entera, si se quiere) y de cada pista, y **autoguardado** local con recuperación. De un archivo propio, el proyecto guarda el nombre y los ajustes, nunca el audio.
- **Un aparato 3D de verdad**: se gira, se inspecciona, se despieza y la cámara viaja hasta cada control desde la guía.
- **Instalable y sin conexión**: la primera vez que se toca, a los pocos segundos, el navegador guarda la web (`@angular/service-worker`), y desde entonces se abre, suena y graba sin red. El HTML sale siempre de la red cuando la hay: quien lo tiene instalado recibe cada versión nueva al abrirlo.
- **Accesible**: cada pieza del 3D es un elemento HTML enfocable con su etiqueta en español; todo se toca con teclado, con lector de pantalla y **sin WebGL** (el plato HTML).
- **Privado**: 0 cookies, 0 analítica y 0 peticiones a terceros. Grabar, poner tu canción, guardar o exportar no pide nada a la red; lo único que puede coincidir es la copia de la propia web para tocar sin conexión.

## Capturas

| El aparato en 3D (escritorio) | En el móvil | Sin WebGL: el plato HTML |
|---|---|---|
| <img src="docs/informes/img/fase-13/canciones-puesta-escritorio.jpg" width="300" alt="El aparato rectangular marfil visto desde delante y algo desde arriba, sobre un fondo claro, con una canción puesta: el disco negro a la izquierda, con la etiqueta en azul cobalto, el brazo de aluminio arriba a la derecha, el dial grande del tempo, la pantalla ámbar con el título de la canción y las tres teclas cobalto a la derecha y los cuatro diales de las capas delante a la izquierda. Debajo, el botón «Poner una canción» y la barra de encuadres."> | <img src="docs/informes/img/fase-13/canciones-puesta-movil.jpg" width="160" alt="El mismo aparato en un móvil en vertical, visto más desde arriba, con el tiempo de la canción, el botón «Poner una canción» y la barra de encuadres debajo."> | <img src="docs/informes/img/fase-13/canciones-plato-escritorio.jpg" width="300" alt="La versión HTML del instrumento, con una canción puesta: un plato marfil rectangular con los mismos controles en 2D en su sitio, la etiqueta del disco en azul cobalto y, debajo, la lectura de la pantalla y el botón «Poner una canción»."> |

Más capturas, deterministas (`?captura=1`) y por fase, en [`docs/informes/img/`](docs/informes/img/): las canciones ([fase 13](docs/informes/img/fase-13/canciones-escritorio.jpg)), las vistas del aparato ([fase 13](docs/informes/img/fase-13/escenario-vistas-escritorio.jpg)), los encuadres ([fase 13](docs/informes/img/fase-13/instrumento3d-encuadres-escritorio.jpg)), la guía de la primera visita ([fase 13](docs/informes/img/fase-13/guia-pasos-1440.jpg)), la web entera ([portada](docs/informes/img/fase-11/despues/inicio-pagina-1440.jpg), [caso de estudio](docs/informes/img/fase-11/despues/sobre-el-proyecto-pagina-1440.jpg)) y el antes y el después del rediseño «Marfil» ([fase 11](docs/informes/img/fase-11/)) y del tono claro ([fase 10](docs/informes/img/fase-10/)).

## Stack

- **Angular 22**: componentes *standalone*, *zoneless* y *signals*, prerenderizado estático (`outputMode: "static"`) y `@defer` para todo lo que no se ve en la primera pantalla.
- **TypeScript estricto**, sin `any`.
- **Audio propio**: Web Audio API, un **AudioWorklet** con un núcleo DSP escrito desde cero (`LoopCore`) y *workers* para sintetizar y exportar. Sin Tone.js ni librerías de audio.
- **Three.js 0.186**, directo y sin envoltorios: el aparato es **procedural** (geometría y texturas generadas por código, sin modelos ni texturas que descargar), con materiales físicos, `RoomEnvironment` y render bajo demanda (0 fps en reposo).
- **CSS propio** con *custom properties* (dirección visual «Marfil», desde la fase 11), sin librerías de UI.
- **Pruebas**: Vitest en Node (el núcleo de audio a nivel de muestras, la síntesis, las notas de las canciones, los formatos de archivo y el modelo del instrumento), Vitest con jsdom (Angular), Playwright en Chromium y WebKit con micrófono sintético y AudioWorklet real, axe, regresión visual y Lighthouse en el CI.
- **Cloudflare Pages** con GitHub Actions: se publica el build que ya ha probado el CI, con las acciones fijadas por SHA.

## Arquitectura

```
        hilo principal                                    hilo de audio
 ┌───────────────────────────────┐   mensajes tipados   ┌────────────────────────────┐
 │ Angular (features, pages)     │ ───── comandos ────▶ │ AudioWorklet               │
 │   │                           │                      │   LoopCore (TS puro):      │
 │   ├─ instrument/  (TS puro)   │ ◀── eventos ≤ 30/s ─ │   transporte, 4 capas, la  │
 │   │   controles, gestos, menú │   (posición, niveles)│   canción, grabación, cola,│
 │   ├─ scene/  (Three.js)       │                      │   disco, SVF, limitador    │
 │   └─ audio/engine/            │                      └────────────────────────────┘
 │       AudioContext, micro,    │   workers: síntesis de bucles y canciones · exportación WAV
 │       archivos, autoguardado  │   (el mismo LoopCore: lo que suena es lo que se exporta)
 └───────────────────────────────┘
```

- **Un solo reloj**: el contador de muestras del worklet. La animación del 3D lee la posición del transporte; nunca al revés. El disco da una vuelta por compás.
- **Capas vigiladas por el lint** (`no-restricted-imports`): `audio/core`, `audio/synth`, `audio/files` e `instrument` son TS puro (sin DOM, sin Web Audio y sin Angular) y se prueban en Node; `three` solo se importa en `scene/`; los componentes llegan al audio y al 3D por una API diminuta que carga la implementación con `import()`.
- **Una canción empieza a sonar antes de estar entera**: el worker la sintetiza por páginas y se las manda al hilo de audio, el principio primero. Un MP3, un WAV, un AAC o un OGG propios se decodifican a trozos de unos 15 s, unidos sin costura, para no tener nunca el archivo entero en coma flotante.
- **Un único modelo del instrumento** (`instrument/`) alimenta el 3D, el plato HTML y la guía.
- **Controles HTML proyectados**: cada pieza del 3D lleva encima un `button` o un `role="slider"` en su posición de pantalla. Puntero, dedo, teclado y lector de pantalla usan el mismo elemento.
- **Hilo de audio sin asignaciones**: `process()` no reserva memoria, no usa `async` ni crea cierres; todo parámetro que cambia en directo se suaviza (ni clics ni chasquidos).
- **Carga**: el texto y un póster del aparato se prerenderizan; el motor de audio, la síntesis y el 3D nunca van en el bundle inicial. El 3D llega con el primer gesto o con la página quieta.

Más detalle: el plan ([`docs/PLAN.md`](docs/PLAN.md) §4), el audio ([`docs/AUDIO.md`](docs/AUDIO.md)) y el diseño ([`docs/DISENO.md`](docs/DISENO.md)).

## Cifras medidas

Solo cifras medidas, cada una con su informe (donde está cómo se midió).

| Qué | Medido | Dónde |
|---|---|---|
| CPU del núcleo de audio (4 capas, filtros y limitador) | **204–233×** el tiempo real en Node (60 s de audio a 48 kHz) y **168–182×** con una canción encima; 31–33× en el peor caso, a 240 BPM y con la canción a ocho veces su velocidad | [fase 12](docs/informes/fase-12.md) §6 |
| Del gesto al cambio en el audio | mediana de **0,4 ms** (tecla) y **3,9 ms** (dial), con el 3D pintando | [fase 6](docs/informes/fase-6.md) |
| Primer sonido con el motor cargado | **10–15 ms** hasta la primera muestra en la salida (20 medidas, sin la latencia del dispositivo) | [fase 2](docs/informes/fase-2.md) |
| Primer toque de una visita nueva, por red | **205–225 ms** hasta los altavoces (escritorio, con la latencia de salida) | [fase 8](docs/informes/fase-8.md) §6 |
| Una canción incluida, del toque a oírla | **0,3 s** (se sintetiza en el navegador, el principio primero; entera, en 3–9 s según la canción) | [fase 12](docs/informes/fase-12.md) §6 |
| Toma alineada tras calibrar | a **2 muestras** (0,04 ms) de su sitio, con el micrófono sintético | [fase 2](docs/informes/fase-2.md) |
| Exactitud | cola y tomas exactas a la muestra, deriva 0 en 10 min (tests del núcleo) | [fase 1](docs/informes/fase-1.md) · [fase 8](docs/informes/fase-8.md) §6 |
| Lighthouse móvil (`/`, mediana de tres en el CI) | **99** rendimiento · **100** accesibilidad · **100** buenas prácticas; LCP 1,8 s, CLS 0,001 | [fase 8](docs/informes/fase-8.md) |
| Primera visita a la portada, en bruto | **546 kB** sin el 3D · **1,47 MB** con él | [fase 13](docs/informes/fase-13.md) §6 |
| JS inicial de `/` · chunk 3D | 329,1 kB · 675 kB | [fase 13](docs/informes/fase-13.md) §6 |
| 3D en el escritorio (RTX 3060) | 144 fps en los tres niveles, en una pantalla de 144 Hz; generación del aparato en 91–109 ms de mediana según el nivel (la peor de 39 cargas, 119 ms); 0 fps en reposo | [fase 11](docs/informes/fase-11.md) §6 |
| Accesibilidad | axe: **0 violaciones** en las tres rutas, el móvil, a 320 px y con el zum al 200 % | [fase 8](docs/informes/fase-8.md) |
| Privacidad | 0 cookies · 0 peticiones a terceros · 0 peticiones al grabar, poner un archivo propio, guardar o exportar, con la web ya guardada (e2e) | [fase 8](docs/informes/fase-8.md) §6 · [fase 12](docs/informes/fase-12.md) §6 · [fase 13](docs/informes/fase-13.md) §6 |

## Cómo se ha hecho

Por fases, con un plan escrito antes de programar y una revisión independiente al final de cada una:

- [`docs/PLAN.md`](docs/PLAN.md): el plan maestro (alcance, decisiones, arquitectura, presupuestos de calidad y fases).
- [`docs/informes/`](docs/informes/): el informe de cada fase, con sus criterios de aceptación demostrados, cifras y capturas; y el [diario](docs/informes/DIARIO.md).
- [`docs/revisiones/`](docs/revisiones/): las revisiones de cada fase y de cada bloque.
- [`CHANGELOG.md`](CHANGELOG.md): lo que trae cada versión.

## Comandos

- `npm start`: servidor de desarrollo (compila el worklet en modo vigilancia). Con `-- --host 0.0.0.0`, accesible desde el móvil en la red local.
- `npm test`: tests unitarios (Vitest en Node para el núcleo de audio y Vitest con jsdom para Angular).
- `npm run lint`: tipos de cada capa, ESLint (con las capas de la arquitectura) y Prettier.
- `npm run build`: build estático con prerenderizado en `dist/torno/browser`, preparado para Cloudflare Pages (rutas como `ruta.html`, `404.html` y `_headers` con la CSP) y con la lista de lo que guarda el *service worker* (`scripts/service-worker.mjs`).
- `node scripts/serve-pages.mjs`: el build en `http://localhost:4300`, servido por `wrangler pages dev` como en Cloudflare Pages (`npm run build` antes).
- `npm run e2e`: Playwright (Chromium y WebKit) contra `ng serve` y contra el build servido como en Pages (`npm run build` antes). Usa los puertos 4317 y 4318; con dos copias del repositorio a la vez, cada una los suyos: `E2E_DEV_PORT` y `E2E_STATIC_PORT` (y `LIGHTHOUSE_PORT`, el de `npm run lighthouse`).
- `npm run check`: lint, tests, build, presupuestos de tamaño y límites de Pages. Obligatorio antes de cerrar una fase.
- `npm run capturas -- --fase=N`: capturas deterministas (`?captura=1`) en `docs/informes/img/fase-N/` (`npm run build` antes).
- `npm run export:songs -- --out carpeta`: las seis canciones en WAV de 24 bits, con el código del navegador y lo que mide cada una (sonoridad, pico real y duración).
- `node scripts/readme-gif.mjs`: el GIF de este README, grabado del build con la GPU (`npm run build` antes).
- `node scripts/render-poster.mjs`: las imágenes de la web renderizadas con el propio motor (los pósteres del 3D, los renders de las secciones y la imagen Open Graph) en `src/images/` (`npm run build` antes y después).
- `node scripts/render-icons.mjs`: los iconos de la aplicación instalada, a partir de `public/favicon.svg` y de los colores de la web, en `public/iconos/`.
- `node scripts/loop-anatomy.mjs`: las formas de onda de «Anatomía de un bucle», con la misma síntesis (si cambia un sonido).
- `node scripts/capture-maqueta.mjs`: las capturas de la maqueta de la portada (`docs/maqueta/`).
- `node scripts/verify-pages.mjs <URL> [--build dist/torno/browser]`: comprueba un despliegue como con `curl` (rutas, redirecciones, 404, cabeceras, caché y que sirve ese build).

Requisitos: Node 22.22.3 o superior (o 24.15+). Para el e2e, `npx playwright install chromium webkit` la primera vez.

## Despliegue

Cloudflare Pages, proyecto `torno`. Siempre se publica **el build que ya ha probado el CI**:

- Cada *push* a `main` con el CI en verde va a la vista previa [`staging.torno.pages.dev`](https://staging.torno.pages.dev) (`.github/workflows/deploy.yml`), que después se comprueba.
- Un *push* a una rama de fase (`fase-*`) va a su propia vista previa, `https://<rama>.torno.pages.dev`, para probarla en el móvil antes de fusionar.
- **Producción** (`.github/workflows/production.yml`): una etiqueta `vX.Y.Z` en un commit de `main` (con la misma versión en `package.json`) publica el build del CI de ese commit en la rama de producción, `torno.pages.dev` y `torno.ivanchesa.com`. Se puede probar en seco, sin publicar nada: `gh workflow run production.yml -f etiqueta=main`.

## Licencia

El **código** está bajo la [licencia MIT](LICENSE), © 2026 Iván Chesa Lapena.

Quedan **fuera** de la licencia MIT, con todos los derechos reservados (lo resume [`NOTICE`](NOTICE)):
- la **marca** «Torno» (el nombre y su icono);
- los **textos de la web**: el contenido de las páginas (portada, guía, detalles, anatomía de un bucle, ficha técnica, preguntas frecuentes, cierre, caso de estudio y 404), en `src/app/core/site.content.ts`, `src/app/app.content.ts`, `src/app/app.routes.content.ts`, `src/app/features/product/*.content.ts` y `src/app/pages/**/*.content.ts`;
- las **imágenes**: las de `src/images/`, `docs/img/` y `docs/informes/img/`, y la imagen Open Graph.

Los textos de la interfaz del instrumento (las etiquetas de los controles, la pantalla, los avisos y el diagnóstico, en el resto de los `*.content.ts`) son parte del código y van con la MIT: sin ellos, el instrumento no funciona.

Las fuentes (Barlow Condensed, DM Sans e IBM Plex Mono) son de sus autores, con la licencia SIL Open Font License 1.1 ([`docs/FUENTES.md`](docs/FUENTES.md)). **La música va con la licencia MIT, como el código que la genera:** las tres canciones originales (Candil, Ronda y Ribera) y los doce bucles de la biblioteca. Las obras de los tres clásicos son de dominio público (también en `docs/FUENTES.md`).

## Inspiración

Inspirado en [TAPE, de Ethan](https://tape.ethanplus.ai). De él vienen la idea de un instrumento de bucles que se toca en la web, la familia de colores y letras y el tipo de aparato. El código, los sonidos, los textos y el modelo 3D de Torno son propios.
