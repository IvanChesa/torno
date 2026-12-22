# Torno: plan de la versión 1

> Documento maestro. Lo ejecuta Claude Code (Opus 5.5) en el PC de Iván, por fases y en bloques autónomos. Otra sesión de Claude planifica y revisa cada bloque (`docs/revisiones/`).
> Si este plan y el código no coinciden, manda el plan. Los cambios se proponen en el informe de fase y los aprueba Iván.
> Revisión 1 del plan: 24-10-2026.

---

## 0. Qué es y para qué

**Torno** es un **instrumento de bucles de cuatro capas, en 3D, que se toca en el navegador**. Cada capa repite un sonido: un ritmo, una línea de bajo, unos acordes, una textura o algo grabado con el micrófono. El instrumento es un objeto 3D realista que se puede girar e inspeccionar. Todos sus controles funcionan: diales, teclas, un disco que se agarra para arrastrar el tiempo y un brazo que filtra el sonido. Alrededor hay una web de producto en español que lo presenta, enseña a tocarlo y cuenta cómo está hecho. El nombre viene del **torno de alfarero**: un disco que gira y barro que se moldea a mano, como las capas de sonido (dirección visual «Barro», §10).

Se inspira en **TAPE** (`ethanplusai/tape`, tape.ethanplus.ai) y tiene **todas sus funcionalidades** y **mejoras propias**. No se copia nada de él (ni código, ni textos, ni diseño, ni nombres de sonidos): se escribe desde cero.

**Objetivo:** pieza de portfolio de Iván Chesa Lapena (desarrollador full stack, ivanchesa.com). Tiene que demostrar Angular moderno, **audio en tiempo real de calidad profesional** (AudioWorklet, DSP propio), 3D web, interacción accesible y rendimiento. Complementa a tierra-luna-sol: allí manda el rigor científico; aquí, el audio, la interacción y el diseño de producto. **El SEO es secundario.**

**Dónde vive:** **Cloudflare Pages** (plan gratuito, proyecto `torno`, la misma cuenta que tierra-luna-sol; decisión de Iván del 27-10, D19). En producción, **`torno.ivanchesa.com`** (decisión de Iván del 31-10: su web pasa a ivanchesa.com y el .es se deja caducar), conectado al lanzar como dominio personalizado de Pages; el staging es la vista previa `staging.torno.pages.dev`. Proyecto y repositorio independientes.

### 0.1 Paridad con el original (todo esto entra en la v1)

| Funcionalidad del original | Fase |
|---|---|
| **4 capas en bucle**, cada una con su dial: girar = nivel, pulsar = seleccionar, mantener = silenciar | 1, 2, 6 |
| Teclas de transporte: **reproducir/pausa** (mantener = parar y volver al inicio), **grabar** (pulsar de nuevo = terminar o cancelar) y **deshacer** (mantener = rehacer) | 1, 2, 6 |
| Al darle a reproducir por primera vez, la capa 1 arranca con una batería y la capa 2 queda seleccionada | 3 |
| **Grabación con el micrófono**: toma libre (hasta 60 s, se cierra al pulsar), tomas de 1, 2 o 4 compases, cuenta previa, metrónomo, **sobregrabación** y relleno con silencio si se cierra antes | 1, 2 |
| **Deshacer y rehacer** hasta 3 estados por capa | 1 |
| **Tempo de 40 a 240 BPM** con el dial principal (*varispeed*: velocidad y tono cambian juntos) | 1, 6 |
| **Disco**: mantener para congelar la capa seleccionada y arrastrar adelante o atrás; al soltar, vuelve a la línea de tiempo común | 1, 6 |
| **Brazo de expresión**: filtro paso bajo de la capa seleccionada; en el extremo, sin filtro | 1, 6 |
| **Reverso** por capa | 1, 3 |
| **Dial principal con menú en la pantalla del aparato**: sonido, bucle, entrada (ganancia 0–200 %), sesión (guardar, cargar, exportar, borrar capa, sesión nueva, con confirmación) y ayuda | 2, 3 |
| **12 bucles originales sintetizados** (batería, bajo, acordes y textura; 3 de cada), en el mismo tono y tempo nativo | 3 |
| Cambios de sonido **en cola hasta el siguiente compás**, con fundido; deshacer cancela la cola; confirmar antes de sustituir una grabación | 1, 3 |
| Volumen general (rueda) y **reposo** (para el audio y libera el micrófono) | 2, 6 |
| **Bloqueos durante una toma** (tempo, selección, reverso, disco, archivos y deshacer); niveles, silencio, filtro y volumen siguen libres | 1, 2 |
| **Guardar y cargar un proyecto** editable (versionado y validado) y **exportar la mezcla en WAV** | 2 |
| Micrófono privado: nunca se sube; pestaña oculta = toma cancelada y pausa | 2 |
| **Arranque de audio robusto** (contexto reanudado en el gesto, reintento, errores visibles, `navigator.audioSession`) | 2 |
| **Teclado completo** (flechas, Mayús ×10, Inicio/Fin, Intro, Mayús+Intro = mantener, Esc, Espacio en el disco) | 2, 6 |
| **Guía de 9 controles** con «Ver en el instrumento», que nunca inicia el audio ni cambia nada | 7 |
| Vistas del aparato: completo, capas y controles | 6 |
| «Pausar movimiento» y `prefers-reduced-motion` | 6 |
| Web de producto: portada con el instrumento, secciones, ficha técnica, preguntas frecuentes y cierre | 7 |
| Tests del DSP a nivel de muestras, del formato de archivo y del navegador con micrófono sintético y AudioWorklet real | 1–8 |

### 0.2 Mejoras sobre el original

| Mejora | Fase |
|---|---|
| **Instrumento 3D de verdad**: se gira y se inspecciona desde cualquier lado (el original es una foto fija con controles encima) | 5, 6 |
| **«Ver en el instrumento» con viaje de cámara** hasta cada control, y **vista despiezada** de los materiales | 6, 7 |
| **Autoguardado local** (IndexedDB) y recuperación tras recargar; el original pierde la sesión | 2 |
| **Compensación de latencia** de la grabación: automática y con calibración por clic | 1, 2 |
| **Mezcla estéreo con panorama por capa** y **WAV estéreo de 24 bits**, con N repeticiones y fundido final (el original: mono, 16 bits) | 1, 2 |
| **Exportar pistas por separado** (un WAV por capa) | 2 |
| **Tempo por pulsaciones** (*tap tempo*) y **tempo a partir de la primera toma libre** si no hay otras capas | 1, 3 |
| **Interpolación cúbica** al cambiar de tempo y **filtro de variables de estado** (más limpio que un paso bajo de un polo) | 1 |
| **Formas de onda y medidores de nivel** de cada capa en la pantalla y los LED del aparato | 6 |
| **Atajos de teclado** dentro del instrumento, con chuleta accesible (`?`) | 6 |
| **Funciona sin WebGL**: instrumento HTML completo y accesible, también para lectores de pantalla | 2, 8 |
| **Privacidad total y comprobada**: sin cookies, sin analítica (el original usa Vercel Analytics) y sin peticiones a terceros | 7 |
| **Ficha técnica con cifras medidas** (latencia, CPU del audio, FPS), no objetivos de un hardware imaginario | 7 |
| **`/sobre-el-proyecto` como caso de estudio** (arquitectura del audio, decisiones y mediciones) | 7 |

### 0.3 Fuera del alcance de la v1
- El estudio de hardware del original (costes, precio, unidades, proveedores) y su boletín. Torno se presenta como **concepto de diseño + instrumento web que funciona**, sin precio ni promesas de fabricación.
- Backend, cuentas o compartir sesiones por URL.
- Muestras de audio de terceros y audio generado por IA. Importar archivos de audio quedó fuera de la v1 y entra en la fase 12, por decisión de Iván (22-12).
- Monitorización del micrófono en directo (riesgo de acoples) y estiramiento de tiempo sin cambio de tono.

---

## 1. Decisiones tomadas

| # | Decisión | Motivo |
|---|---|---|
| D1 | **Angular 22 + TypeScript estricto** | Elección de Iván (valor en el portfolio). |
| D2 | **Standalone + zoneless + signals.** `OnPush` es el valor por defecto: **no se declara** | Guía oficial (`docs/angular-buenas-practicas.md`). |
| D3 | **Three.js 0.186 directo**, sin `angular-three` | Igual que tierra-luna-sol; control total del bucle de render. |
| D4 | **Audio propio: Web Audio API + AudioWorklet, sin librerías de audio.** El núcleo DSP (`LoopCore`) es TS puro y se ejecuta **igual** en el worklet, en la exportación y en los tests de Node | Es lo que más luce del proyecto; se prueba a nivel de muestras. |
| D5 | **El worklet se compila aparte con esbuild** (`scripts/build-worklet.mjs`), con hash en el nombre, antes de `ng serve` y `ng build`. Se valida en la fase 0 | El builder de Angular empaqueta los workers de `new Worker(new URL(...))`, pero no los módulos de `audioWorklet.addModule()`. |
| D6 | **Un solo reloj: el de muestras del worklet.** El transporte cuenta muestras (entero) y calcula los pulsos por tramos de tempo; cada capa convierte pulso → muestra | Sincronía exacta y sin deriva; la animación nunca manda sobre el audio. |
| D7 | **Mensajes tipados por `MessagePort`**, sin `SharedArrayBuffer` | No exige aislamiento de origen cruzado (COOP/COEP); compatible con el hosting. |
| D8 | **Biblioteca sintetizada y determinista**, renderizada en un **Web Worker** a la frecuencia del contexto. Colección propia: **Re menor, 90 BPM, 2 compases de 4/4** | Sin descargas de audio ni licencias; distinta del original. |
| D9 | **Instrumento 3D procedural**: geometría y texturas generadas por código (sin GLB ni texturas descargadas, salvo que una prueba demuestre que hace falta). Luz de entorno con `RoomEnvironment` + PMREM y sombra de contacto horneada | Todo es propio, pesa poco y se puede testar. |
| D10 | **Capa de controles HTML proyectada**: cada control del aparato es un elemento HTML enfocable (`button` nativo o `role="slider"`), colocado sobre la proyección en pantalla de su pieza 3D. Puntero, táctil, teclado y lector de pantalla usan **el mismo elemento**. El 3D solo pinta el estado | Un solo camino de código, accesible por diseño; permite `touch-action: none` en los controles sin bloquear el desplazamiento de la página. |
| D11 | **Un único modelo del instrumento** (`instrument/`: controles, gestos, menú y pantalla) alimenta el 3D, el instrumento HTML y la guía | Coherencia y tests sin navegador. |
| D12 | **Dos modos de cámara:** «Tocar» (encuadres fijos: completo, capas, controles) e «Inspeccionar» (órbita libre limitada) | En móvil, arrastrar un dial y girar la cámara no pueden competir. |
| D13 | **Render bajo demanda**: continuo solo mientras algo se mueve | Batería, calor y 0 fps en reposo. |
| D14 | **Prerenderizado estático** (`outputMode: "static"`). El 3D y el audio, siempre diferidos | Hosting sin Node y primera carga inmediata. |
| D15 | **Formato de proyecto propio `.torno`** (cabecera JSON versionada + PCM float32 por capa), validado entero antes de tocar nada | Guardar y cargar sin perder calidad y sin riesgos. |
| D16 | **Autoguardado local en IndexedDB**, visible y borrable desde la web y desde el menú | Mejora clara sobre el original sin salir del dispositivo. |
| D17 | **Privacidad:** 0 cookies, 0 analítica, 0 peticiones a terceros; el audio nunca sale del navegador | Cumplimiento sin banner y garantía visible de calidad. |
| D18 | **SEO secundario:** title y description simples, una imagen Open Graph global y `robots.txt` básico | Es una pieza de portfolio dentro de ivanchesa.com. |
| D19 | **Hosting en Cloudflare Pages** (decisión de Iván, 27-10; sustituye a Banahosting por FTPS). GitHub Actions sube **el build que ya ha probado el CI** con `cloudflare/wrangler-action` fijado por SHA. Un push a `main` con el CI en verde va a la vista previa `staging.torno.pages.dev` (`--branch=staging`) y una etiqueta `v*`, a producción (`--branch=main`). `_headers` y `_redirects` en lugar de `.htaccess`. Secrets: `CLOUDFLARE_API_TOKEN` (solo «Cloudflare Pages: Edit») y `CLOUDFLARE_ACCOUNT_ID`. Sin Cloudflare Web Analytics | Sin cPanel, sin FTP ni Imunify360; la misma cuenta que tierra-luna-sol. |
| D20 | **Tests:** Vitest (núcleo, síntesis, archivos y modelo) + Playwright (Chromium con micrófono sintético y AudioWorklet real; WebKit de escritorio) + axe + regresión visual | — |
| D21 | **Solo español en la v1** | — |
| D22 | **Frecuencia de muestreo: la del dispositivo** (`latencyHint: "interactive"`), sin forzar 48 kHz | Si no coincide con la del hardware, el navegador remuestrea: más CPU y más latencia. |
| D23 | **Diseño propio: dirección «Marfil»** desde la fase 11 (maqueta `docs/maqueta/marfil/`, aprobada por Iván el 08-12 y el 17-12): marfil y azul cobalto, Barlow Condensed, DM Sans e IBM Plex Mono autoalojadas y un aparato rectangular (disco a la izquierda, brazo arriba a la derecha, dial del tempo, teclas cobalto y cuatro diales delante), procedural. Hasta la v1.1, la dirección B «Barro» (§10, elegida el 24-10), en tono claro «Yeso» desde la fase 10 | La paleta, las fuentes y el tipo de aparato, de la misma familia que el original (excepción del `CLAUDE.md`); su web, sus textos, sus imágenes y su código, no: la referencia es nuestra maqueta. |

### Dependencias permitidas (lista cerrada)
Cualquier otro paquete → **preguntar a Iván antes de instalarlo**.

- **Producción:** `@angular/*` 22.x · `three` `^0.186.0` · las familias tipográficas de `DISENO.md` (`@fontsource/*` o `@fontsource-variable/*`, todas OFL 1.1: Fraunces y Geist Mono hasta la v1.1; desde la fase 11, Barlow Condensed, DM Sans e IBM Plex Mono, aprobadas por Iván el 17-12, y fuera las que dejen de usarse)
- **Desarrollo:** lo que genera `ng new` (incluidos Vitest y jsdom) · `@types/three` · `esbuild` (fijado a la versión que usa `@angular/build`) · `wrangler` (fijado a la misma versión que el despliegue, para `wrangler pages dev` en los e2e de las cabeceras) · `angular-eslint`, `eslint`, `@eslint/js` y `typescript-eslint` · `prettier` · `@playwright/test` · `@axe-core/playwright` · `sharp` (póster e imagen Open Graph) · `@vitest/coverage-v8`
- **Aprobada por Iván (01-11):** `@lhci/cli` (Lighthouse en el CI, fase 8), como dependencia de desarrollo.
- **Recursos de three que no son dependencias nuevas:** `three/addons/*` (`RoomEnvironment`, `RoundedBoxGeometry`, `OrbitControls`).

---

## 2. Rutas

| Ruta | Contenido |
|---|---|
| `/` | Web de producto con el instrumento en la portada |
| `/sobre-el-proyecto` | Caso de estudio de portfolio |
| `/404` | Página de error (`noindex`) |

Parámetros de `/`: `?sin3d=1` (instrumento HTML, para pruebas y sin WebGL) y `?captura=1` (estado, cámara y animación deterministas; sin interfaz animada).

---

## 3. Requisitos previos

| Requisito | Estado | Acción |
|---|---|---|
| Node ≥ 22.22.3 o ≥ 24.15 | ✅ v24.22.1 | — |
| Nombre y carpeta del proyecto | ✅ `torno` | — |
| **Dirección visual** (§10) | ✅ B «Barro» (24-10) | — |
| **Repo en GitHub** | ✅ `IvanChesa/torno`, público (24-10) | Se conecta al empezar el bloque A; push de `main` tras cada fusión |
| **GitHub CLI** (`gh auth login`) | ✅ (26-10) | — |
| **Secrets de Cloudflare** en `IvanChesa/torno` (D19) | ✅ (27-10) | — |
| Móvil Android real | Iván | Desde la fase 4, por la vista previa `staging.torno.pages.dev` |
| **Un iPhone para probar** (aunque sea prestado) | Iván | **Fase 4**: el audio en iOS es el mayor riesgo del proyecto |
| Auriculares, mejor con cable (los Bluetooth añaden mucha latencia) | Iván | Fase 4, para probar la sobregrabación |

Si los requisitos de la fase 4 no están cuando llegue el bloque B, **la fase 4 se aplaza** (no bloquea): se sigue y se retoma en cuanto Iván los tenga.

---

## 4. Arquitectura

### 4.1 Estructura de carpetas

```
src/app/
├─ core/              site.config.ts (fuente única), seo.service.ts
├─ audio/
│  ├─ core/           TS PURO: LoopCore (transporte, capas, grabación, deshacer, cola, disco, filtro, limitador), protocol.ts
│  ├─ synth/          TS PURO: osciladores, envolventes, batería sintética, efectos y los 12 bucles (presets)
│  ├─ files/          TS PURO: formato .torno, WAV, validación
│  ├─ worklet/        processor.ts (adaptador del núcleo; lo compila esbuild)
│  ├─ workers/        synth.worker.ts, export.worker.ts
│  └─ engine/         AudioEngine (hilo principal): contexto, worklet, micrófono, latencia, sesión de audio, autoguardado. API en index.ts
├─ instrument/        TS PURO: catálogo de controles, gestos (pulsar/mantener/girar), menú, pantalla, atajos
├─ scene/             THREE.JS SIN ANGULAR
│  ├─ engine.ts       SceneEngine (API pública en index.ts)
│  ├─ model/          piezas procedurales (cuerpo, disco, brazo, diales, teclas, pantalla, rueda, LED, tornillos)
│  ├─ materials/      materiales y texturas procedurales
│  ├─ camera/         encuadres, modos, viajes, vista despiezada
│  ├─ projection.ts   proyección de cada control a pantalla (para la capa HTML)
│  └─ quality.ts      niveles y calidad adaptativa
├─ state/             session.store.ts (signals, puente con el motor de audio)
├─ features/          instrument-stage, control-layer, html-instrument, display-mirror, guide, exploded-view, loop-anatomy, faq
└─ pages/             home, about, not-found
scripts/              build-worklet, make-fake-mic, render-poster, demo-sounds, check-bundles
```

### 4.2 Capas (ESLint `no-restricted-imports`)
- `audio/core/`, `audio/synth/`, `audio/files/` e `instrument/`: ni Angular, ni `three`, ni RxJS, ni DOM, ni tipos de Web Audio. Se testan en Node.
- `audio/worklet/`: solo `audio/core/`.
- `audio/workers/`: solo `audio/synth/`, `audio/core/` y `audio/files/`.
- `audio/engine/`: sin Angular ni `three`; puede usar `audio/core/` (protocolo) y `audio/files/`.
- `scene/`: sin Angular, sin RxJS y sin `audio/`; puede usar `instrument/` (modelo de controles y de pantalla). **Único sitio donde se importa `three`.**
- `state/`, `features/` y `pages/`: llegan al audio y al 3D **solo** por `audio/engine/index.ts` y `scene/index.ts`; pueden usar `instrument/`, `core/` y `state/`.
- **Patrón de las API** (`audio/engine/index.ts` y `scene/index.ts`): exportan tipos y funciones diminutas que cargan la implementación con `import()`. Del motor, solo el desbloqueo de audio (§4.9) va de verdad en el bundle inicial.

### 4.3 Audio: hilos, reloj y mensajes
- **Hilo de audio (worklet):** `LoopCore` es la **fuente de verdad** del audio (PCM de las capas, transporte, cola). `process()` no reserva memoria.
- **Hilo principal:** `AudioEngine` envía comandos tipados y recibe eventos agrupados (≤ 30/s): posición del transporte, estado de grabación, niveles RMS por capa y avisos discretos (toma cerrada, sonido aplicado, error).
- **PCM hacia el hilo principal:** solo copias al guardar, exportar o autoguardar (con antirrebote y fuera de una toma), como `Transferable`.
- **Workers:** `synth.worker` renderiza los bucles de la biblioteca a la frecuencia del contexto; `export.worker` instancia **el mismo `LoopCore`** sin conexión para exportar (lo que suena es lo que se exporta).
- **Micrófono:** `getUserMedia` (mono, sin cancelación de eco, supresión de ruido ni control de ganancia automáticos, con respaldo si el navegador no lo permite) → `MediaStreamAudioSourceNode` → entrada del worklet.
- **Sesión de audio:** `navigator.audioSession.type` = `playback` al escuchar y `play-and-record` al grabar, si existe.

### 4.4 Núcleo DSP (`LoopCore`): especificación
**Transporte**
- Contador entero de muestras; la posición en pulsos (float64) se calcula por tramos de tempo constante (`beatAtSegmentStart + (frame − segmentStartFrame) × bpm / 60 / sampleRate`), sin acumular errores. Compás = 4 pulsos. Tempo 40–240 BPM (inicial: 90).
- Mantener reproducir = parar y volver al pulso 0. Pausa = congelar el contador.

**Capas (4)**
- Cada capa guarda: PCM mono float32, su tempo nativo (el de su grabación o el de la biblioteca), su duración en pulsos, nivel, silencio, panorama, reverso, filtro, origen (biblioteca + id o grabación) y su pila de deshacer.
- Posición de lectura = `(beat mod lengthInBeats) × nativeFramesPerBeat`, o su espejo en reverso. Las capas de distinta duración se repiten sobre la misma línea de tiempo.
- ***Varispeed*:** cambiar el tempo cambia la velocidad de lectura de todas las capas (velocidad y tono a la vez). Lectura con **interpolación cúbica de Hermite**.
- **Juntas del bucle:** fundido cruzado de 10 ms en la junta de cada toma, hecho al grabar con lo que se grabó justo después (con 5 ms, una junta de polaridad opuesta a fondo de escala superaba el criterio de clics). Los bucles de la biblioteca se sintetizan sin junta.

**Suavizado y mezcla**
- Nivel, silencio, panorama, filtro y volumen general con suavizado de un polo (~10 ms).
- **Filtro:** variables de estado (TPT/SVF), paso bajo, corte exponencial ~18 kHz → ~150 Hz según la posición del brazo; en el extremo exterior, *bypass* sin coste.
- Salida estéreo (panorama de igual potencia) y **limitador** con techo de −0,3 dBFS (pico rápido + saturación suave de seguridad).
- **Metrónomo** y cuenta previa: clics sintetizados que **nunca** se graban ni se exportan.

**Grabación**
- Estados: `idle` → `countIn` → `recording` → `idle`. La toma se alinea con lo que el usuario oyó restando la **latencia** de ida y vuelta (ver «Latencia», más abajo).
- Grabar con el transporte parado lo pone en marcha (tras la cuenta previa, si está activa).
- **Toma libre:** la primera se cierra exactamente al pulsar (o sola a los 60 s) y fija la duración del bucle; si no hay otras capas y la opción está activa, el tempo se ajusta para que la toma dure un número entero de compases (dentro de 40–240). Las siguientes tomas libres siguen la duración existente. Regla exacta: la duración del bucle es la de la capa más larga; la «primera» toma libre es la de una sesión vacía; con otras capas, la toma sigue esa duración y se cierra sola.
- **Toma fija:** 1, 2 o 4 compases; empieza en el siguiente compás (o tras la cuenta previa de al menos 4 pulsos) y se cierra sola. Si se cierra antes, el resto se rellena con silencio.
- **Sobregrabación:** grabar en una capa ocupada suma la toma a lo que había; si era de la biblioteca, pasa a «grabación propia» (el sonido de la biblioteca sigue disponible con deshacer).
- **Bloqueos durante una toma:** tempo, selección, reverso, disco, archivos y deshacer. Siguen libres niveles, silencio, filtro y volumen.

**Deshacer**
- Hasta 3 estados por capa, con copia en escritura. Una edición nueva invalida el rehacer.
- **Contabilidad de memoria:** el núcleo informa de los bytes en uso; peor caso documentado (4 capas de 60 s con 3 estados cada una).

**Cola de sonidos**
- Con el transporte en marcha, un cambio de sonido espera al siguiente límite de compás (**exacto a la muestra**), conserva la fase común y entra con un fundido corto. En pausa, se aplica al momento; pausar aplica lo que estuviera en cola. Deshacer cancela la cola o restaura el sonido anterior.

**Disco**
- Mantener = la capa seleccionada se separa de la línea de tiempo y su cabeza sigue al ángulo del disco (1 vuelta = 1 compás), adelante o atrás, con la misma interpolación. Al soltar, vuelve a su posición en la línea de tiempo común con un fundido de ~15 ms. Las demás capas siguen sonando.

**Latencia**
- Automática: `baseLatency + outputLatency` del contexto + la latencia de entrada que informe la pista del micrófono.
- **Calibración** (menú ENTRADA): suenan clics por los altavoces, se graban por el micrófono y se mide el desfase (detección de ataques). Ajuste manual en ms. El valor se guarda en `localStorage`.

**Reposo:** para el audio y libera el micrófono; conserva las capas.

### 4.5 Modelo del instrumento (`instrument/`)
- **Catálogo de controles:** id, nombre accesible, tipo (tecla, dial con pulsación, disco, brazo, rueda, botón), rango, paso, paso grande (×10), valor por defecto, gestos y `aria-valuetext` en español.
- **Gestos:** máquina de estados pura, igual para puntero, táctil y teclado: pulsar = soltar antes de 500 ms sin mover; mantener = 500 ms sin mover; girar/arrastrar = moverse más allá de un umbral (que cancela la pulsación).
- **Menú del dial principal** (máquina de estados con tests): girar = recorrer o ajustar, pulsar = entrar o confirmar, mantener o Esc = atrás. Confirmaciones en la pantalla con «Cancelar» seleccionado primero.
  - **SONIDO** → BATERÍA / BAJO / ACORDES / TEXTURA → 3 sonidos + APAGADO. Recorrer nunca cambia el audio.
  - **BUCLE** → duración de la toma (LIBRE / 1 / 2 / 4 compases), cuenta previa, metrónomo, reverso de la capa, panorama de la capa, tempo por pulsaciones, ajustar el tempo a la toma libre.
  - **ENTRADA** → ganancia 0–200 %, latencia (automática / calibrar / manual).
  - **SESIÓN** → guardar, cargar, exportar mezcla (repeticiones), exportar pistas, borrar capa, sesión nueva, borrar autoguardado.
  - **AYUDA** → los gestos de pulsar, girar y mantener.
- **Pantalla:** modelo de texto (líneas, iconos, capa destino, EN COLA, GRABANDO) que pintan el 3D (textura de canvas) y el instrumento HTML, y que resume una región `aria-live` sin ruido (con antirrebote).
- **Atajos** (solo con el foco dentro del instrumento, como pide la WCAG 2.1.4): Espacio = reproducir/pausa, R = grabar, Z = deshacer, 1–4 = seleccionar capa, `?` = chuleta. Si el control enfocado usa esa tecla, manda el control (Espacio en el disco lo mantiene; Intro o Espacio en una tecla la pulsan).

### 4.6 Escena 3D
- **Modelo procedural** por piezas (`scene/model/`): cuerpo con bisel, disco, brazo, 4 diales de capa, dial principal, 3 teclas de transporte, pantalla, rueda de volumen, botón de reposo, LED, tornillos y patas. Medidas reales en mm, documentadas.
- **Materiales físicos** (`MeshPhysicalMaterial`): metal anodizado o cepillado (anisotropía), plástico de teclas con *clearcoat*, cerámica o pintura mate según la dirección visual. **Texturas procedurales** (ruido, cepillado, moleteado, rótulos de las teclas) generadas en el arranque.
- **Luz:** `RoomEnvironment` + PMREM, una luz principal para los brillos y una **sombra de contacto horneada** una vez (sin mapas de sombras en tiempo real).
- **Color:** salida sRGB y *tone mapping* neutro (Khronos PBR Neutral) o AgX, decidido con capturas en la fase 5.
- **Animación ligada al audio:** el disco da **1 vuelta por compás** según el transporte; diales, teclas, brazo, LED y pantalla reflejan el estado real.
- **Niveles de calidad** (`low` / `medium` / `high`): DPR, segmentos, tamaño del entorno y antialiasing; bajada automática si los FPS no llegan.
- **Recuperación** de la pérdida de contexto WebGL y `dispose()` completo.

### 4.7 Interacción y accesibilidad (D10)
- `control-layer`: un elemento enfocable por control (`button` nativo para teclas; `role="slider"` con `tabindex="0"`, `aria-valuenow` y `aria-valuetext` para diales, rueda, brazo y disco), colocado sobre la caja proyectada de su pieza. La posición se recalcula **solo** cuando cambian la cámara o el tamaño.
- Los controles llevan `touch-action: none`; el resto del lienzo, `touch-action: pan-y` (la página se puede desplazar por encima del instrumento).
- Zonas táctiles **≥ 44 × 44 px** en el encuadre de móvil (con test). **Única excepción, las tres teclas de transporte** (decisión de Iván del 22-12, «Juntas»): van en un bloque también en el móvil, y cada zona mide 44 px de alto y, de ancho, lo que hay de una tecla a la siguiente, nunca menos de 24 px (WCAG 2.2, 2.5.8) ni pisando otra; 44 × 44 en cuanto caben.
- En «Inspeccionar», los controles que dan la espalda a la cámara se ocultan y se desactivan.
- El foco y el *hover* del elemento HTML se reflejan en 3D (anillo de foco visible y con contraste).
- **Instrumento HTML** (`html-instrument`): los mismos controles en una maqueta 2D en CSS. Es la alternativa sin WebGL (`?sin3d=1` o fallo de WebGL) y la base de los e2e del audio.

### 4.8 Archivos y persistencia
- **`.torno`:** firma, versión, cabecera JSON (tempo, frecuencia de muestreo, ajustes, por capa: duración, tempo nativo, origen, nivel, silencio, panorama, reverso, filtro) y PCM float32 LE por capa. **Validación completa antes de cambiar nada** (tamaños, límites, `NaN`/`Infinity`, versión). Si la frecuencia difiere, `audio/engine/` remuestrea con `OfflineAudioContext`. No se guarda el historial de deshacer.
- **WAV:** mezcla estéreo de 24 bits con N repeticiones (1–8) y fundido final opcional, renderizada por `export.worker` con el mismo núcleo; **pistas por separado**: un WAV mono de 24 bits por capa. Sin metrónomo.
- **Autoguardado:** IndexedDB, tras cada edición confirmada (no durante una toma), con antirrebote. Al volver: «Recuperar la sesión anterior» o «Empezar de cero». Errores de cuota controlados. **Dos huecos** (decisión de Iván, 26-10): mientras el panel de recuperar sigue sin contestar, lo nuevo se autoguarda en un segundo hueco y la sesión anterior se conserva intacta. «Recuperar» pide confirmación si ya se ha tocado algo, y «Empezar de cero» borra la anterior. Al contestar, queda un solo hueco. Con los dos huecos ya ofrecidos (tras otra recarga), lo que se toca espera a que se conteste el panel; si se cierra la pestaña sin contestar, eso se pierde, así que el panel tiene que verse siempre (revisión del bloque C).

### 4.9 Prerenderizado y carga
- `/` se prerenderiza con el texto y un **póster** del instrumento (render del propio motor, fase 7). El LCP es el H1 o el póster, **nunca el canvas**.
- El 3D se carga con `@defer` (al entrar en pantalla o en reposo) y sustituye al póster con un fundido cuando su primer frame está listo, en la misma caja (CLS 0).
- **Desbloqueo de audio** en el bundle inicial (< 2 kB): una escucha **nativa** en fase de captura (`addEventListener`, no un enlace de plantilla de Angular), registrada al arrancar, que reacciona al primer gesto que activa el audio (`click`, `pointerup`, `touchend` o `keydown`) sobre un elemento marcado (`[data-audio-unlock]`: el instrumento y los botones «Tocar»). En ese gesto y **antes de cualquier `await`**: pone `navigator.audioSession.type = 'playback'` si existe (en iOS, así suena aunque el interruptor de silencio esté activado), crea y reanuda el `AudioContext` y reproduce un búfer silencioso de una muestra. El `AudioEngine` diferido adopta ese contexto. Si el módulo del worklet tarda, el contexto ya está en marcha y el sonido empieza al cargar.
- **Hidratación y repetición de eventos** (`withEventReplay`): un toque anterior a la hidratación se repite después, ya fuera del gesto. Como la escucha nativa actúa en el gesto real, el contexto ya está desbloqueado cuando llega la repetición. Si el toque fue anterior a la carga del propio JS, no se puede desbloquear: la interfaz pide otro toque («Toca para activar el sonido»), sin error.
- El motor de audio se precarga cuando el puntero o el foco se acercan al instrumento.

---

## 5. Presupuestos de calidad

| Área | Objetivo |
|---|---|
| JS de la primera visita a cada ruta | `main` + chunks iniciales + `modulepreload` de la ruta (lo que mide `check-bundles`): aviso > 330 kB · error > 400 kB, en bruto. Angular solo ya ocupa ~280 kB, y usar `@defer` añade ~10 kB fijos al `main`: lo que no se ve en la primera pantalla va en `@defer` y el motor y el 3D, con `import()` |
| Chunk 3D (three + escena) | Aviso > 800 kB en bruto; tamaño en cada informe |
| Motor de audio · worklet · workers | ≤ 60 kB cada uno, en bruto (el worklet y el worker de exportación llevan el núcleo entero) |
| Fuentes | ≤ 150 kB en total, con subconjunto latino |
| Peso de la primera visita | **En bruto** (como el JS): ≤ 650 kB sin el 3D (decisión de Iván del 01-11; antes, 600) · ≤ 1,5 MB con el 3D. Sin contar la precarga del audio, que se anota aparte. Por la red, con brotli, es más o menos la mitad |
| Arranque del 3D | Generación del modelo y texturas ≤ 150 ms en escritorio; sin tareas largas > 200 ms |
| VRAM estimada | ≤ 96 MB (alto) · ≤ 48 MB (bajo) |
| FPS | ≥ 55 en escritorio (alto) · ≥ 30 en móvil de gama media (bajo), tocando |
| Reposo | 0 fps en pausa y sin interacción (y con movimiento reducido) |
| **CPU del audio** | `LoopCore` con 4 capas, filtros y limitador ≥ 100× tiempo real en Node, en un PC sin otra carga (`npm run test:bench`, **fuera de `check`**; en el CI, suelo de regresión ≥ 50×). Con el filtro antialias a 240 BPM, ≥ 30× (medido: 65×, y 36× en el peor caso, con grabaciones de 40 BPM). 0 cortes (*underruns*) en 5 min tocando en el móvil de gama media |
| **Síntesis** | Cada bucle ≤ 50 ms en caliente a 48 kHz (en frío y a 96 kHz, cifras documentadas). **Primera reproducción en frío en el móvil** (worker + ALFAR) medida en la fase 4: si el toque tarda más de 150 ms en sonar, se precarga ALFAR al acercarse al instrumento (renderizar sin sonar no es «sonar antes de una acción», §4.9) |
| **Exactitud** | Cola y tomas fijas exactas a la muestra en el límite de compás · *varispeed* ±1 muestra por bucle · deriva 0 en 10 min |
| **Sin clics** | Salto máximo entre muestras consecutivas en juntas, cambios, fundidos y al soltar el disco ≤ el mayor salto de la propia señal + 0,01 (escala ±1) |
| **Arranque del audio** | Primer sonido ≤ 100 ms tras pulsar (motor ya cargado); con el worklet retrasado 1,5 s, el contexto está en `running` dentro del gesto |
| **Respuesta** | De un gesto al cambio de parámetro en el audio ≤ 20 ms (medido) |
| **Latencia de grabación** | Tras calibrar, toma alineada ±5 ms (prueba de Iván en el móvil) |
| Memoria de audio | ≤ 64 MB en una sesión típica (4 capas de 2 compases) · peor caso documentado y ≤ 220 MB en régimen permanente; pico transitorio ≤ 250 MB durante < 1 s (una copia de la sesión que coincide con el inicio de una toma), documentado |
| Memoria 3D | 10 cambios de vista y de nivel de calidad sin crecimiento de `renderer.info.memory` |
| Lighthouse móvil `/` | Rendimiento ≥ 90 · accesibilidad y buenas prácticas ≥ 95 (el SEO no es criterio) |
| Lighthouse móvil `/sobre-el-proyecto` | ≥ 95 en rendimiento, accesibilidad y buenas prácticas |
| LCP / CLS | ≤ 2,5 s · ≤ 0,05 |
| Accesibilidad | axe: 0 violaciones graves o críticas · todo usable con teclado y sin WebGL |
| Privacidad | 0 cookies · 0 peticiones a terceros · **0 peticiones de red al grabar, guardar o exportar** (e2e) |

---

## 6. Fases y bloques

Todo se trabaja en **modo autónomo por bloques**, con el ciclo de `CLAUDE.md`: dentro de un bloque, cada fase va en su rama `fase-N-nombre` y termina con `npm run check`, un informe, una revisión por subagente, correcciones y fusión, sin esperar el OK de Iván. **Al final de cada bloque, la ejecución para** y la sesión de revisión hace una revisión completa antes de seguir. Prompts en `docs/prompts/PROMPTS.md`.

| Bloque | Fases | Esfuerzo | Por qué se para ahí |
|---|---|---|---|
| 0 | 0 | `max` | Cimientos y pruebas técnicas: la base de todo lo demás |
| A | 1–2 | `max` | El núcleo de audio y el motor en el navegador |
| B | 3–4 | `max` | Sonidos (Iván los escucha) y la vista previa de Cloudflare Pages, con pruebas en móviles reales e iPhone |
| C | 5–6 | `max` | El instrumento 3D y su interacción. **Parada prevista tras 5.a** para que Iván apruebe el diseño |
| D | 7 | `high` | Web de producto, guía y contenido (Iván revisa los textos) |
| E | 8 | `max` | Pulido y calidad final |
| F | 9 | `high` | Lanzamiento, con Iván |
| G | 11 | `max` | Rediseño «Marfil» (después de la v1.1). Para antes de fusionar: Iván lo ve en local y decide la versión |
| H | 12 | `max` | Canciones (después de la v1.2). **Parada prevista tras la 12.a** para que Iván escuche las canciones, y otra antes de fusionar |
| I | 13 | `max` | Mejoras tras probar la 1.2.0: la guía «Tu primer bucle», el aparato más nítido, instalable y sin conexión, y accesibilidad. En paralelo con el bloque H; para antes de fusionar |

**Capturas:** toda fase con cambios visuales aporta capturas deterministas (`?captura=1`) en escritorio y móvil en `docs/informes/img/fase-N/`.

### Fase 0: Cimientos y pruebas técnicas

**Requisito:** dirección visual elegida ✅ (B «Barro», §10).

Tareas:
1. **Repo:** `git init -b main`; primer commit `docs: plan inicial` solo con `CLAUDE.md` y `docs/`. El resto, en `fase-0-cimientos`.
2. **Angular 22:** `ng new` en una carpeta temporal **ejecutado desde la carpeta padre** (`--directory=torno-scaffold`; la CLI no admite rutas `../`), con `NG_CLI_ANALYTICS=false`, y mover el resultado aquí **sin sobrescribir `CLAUDE.md` ni `docs/`**. Si `ng new` genera reglas para IA (un `CLAUDE.md` o similar), su contenido pasa a `docs/angular-buenas-practicas.md` solo si difiere del que ya hay. `.mcp.json` con el servidor MCP de Angular CLI (como en tierra-luna-sol); `README.md` breve en español.
3. **Configuración:**
   - `outputMode: "static"` y prerenderizado de las 3 rutas; sin `server.ts`.
   - `strict`, `noUncheckedIndexedAccess` y `strictTemplates`.
   - Presupuestos de §5 en `angular.json` y `scripts/check-bundles.mjs` (inicial, worklet y workers).
   - ESLint con las capas de §4.2 (con un test que demuestre que un import prohibido falla), Prettier y Vitest con entorno `node` para las carpetas de TS puro.
   - Se puede usar como **referencia** la configuración de `../tierra-luna-sol` (lint por capas, presupuestos, CI), que es del mismo autor. **Solo lectura.**
4. **Estructura** de §4.1 con archivos índice mínimos y `site.config.ts` (nombre, subdominio provisional, idioma, autor y enlaces legales de ivanchesa.es).
5. **Prueba técnica del worklet (D5):**
   - `audio/worklet/processor.ts` mínimo que importa una función de `audio/core/` (por ejemplo, un oscilador seno).
   - `scripts/build-worklet.mjs` con esbuild → `public/audio/processor.<hash>.js` + `audio/engine/worklet-url.generated.ts` (los dos, ignorados por git); se genera antes de `start` (en modo vigilancia), `build`, `test` y `lint`, también en el CI.
   - Botón de prueba temporal: crea el contexto **en el gesto**, carga el módulo y suena un pitido de 0,5 s.
   - La misma función, testada en Vitest (Node).
   - Playwright (Chromium): el worklet carga, procesa y la salida no es silencio (`AnalyserNode`).
6. **Prueba técnica de los workers:** `new Worker(new URL(...))` desde Angular, con import de `audio/synth/`; funciona en `ng serve` y en el build prerenderizado.
7. **`docs/DISENO.md`** con la dirección B «Barro» (§10) desarrollada: paleta (tokens), tipografías, escala tipográfica, espaciado, componentes base y **materiales y colores del instrumento**. Tipografías candidatas: Fraunces + Geist Mono; se confirman o se cambian por otras OFL, con subconjunto latino, ≤ 150 kB en total y el contraste AA de cada combinación de color comprobado. Estilos base y fuentes instalados. Capturas de la página base.
8. **CI** (`.github/workflows/ci.yml`): lint, test, build y e2e de la prueba del worklet. Correrá cuando haya remoto.
9. **Skills:** copiar `../tierra-luna-sol/.claude/skills/` a `.claude/skills/` y excluirlas de git y de Prettier.
10. `docs/informes/DIARIO.md` creado (vacío, con su formato).

Criterios de aceptación:
- [ ] `npm run check` sin errores; el bundle inicial cumple §5.
- [ ] El pitido suena en Chromium y el e2e lo demuestra; el núcleo se testa en Node.
- [ ] El worklet y el worker funcionan en `ng serve` y en el build estático servido en local.
- [ ] El lint rechaza un import prohibido (demostrado).
- [ ] `DISENO.md` completo y capturas de la página base en escritorio y móvil.

### Fase 1: Núcleo de audio (TS puro)

**Objetivo:** el instrumento entero funcionando **a nivel de muestras**, sin navegador, demostrado con tests.

Tareas:
1. **`LoopCore`** según §4.4: transporte, 4 capas, lectura con Hermite, reverso, *varispeed*, juntas, suavizado, panorama, SVF, limitador, metrónomo, cuenta previa, tomas libres y fijas, ajuste de tempo a la toma libre, relleno, sobregrabación, deshacer/rehacer con copia en escritura, cola exacta al compás con fundido, disco (mantener, arrastrar y volver), bloqueos, reposo y desplazamiento por latencia.
2. **`protocol.ts`:** comandos y eventos tipados, versionados, sin `any`.
3. **Render sin conexión** (`renderOffline(state, frames)`) para exportar con el mismo código.
4. **Contabilidad de memoria** y documento corto del peor caso.
5. **Tests a nivel de PCM** (con señales sintéticas):
   - límites de compás y cola exactos a la muestra;
   - *varispeed* (a doble tempo, el bucle dura la mitad ±1 muestra) y reverso (espejo exacto, salvo el fundido de la junta);
   - sin clics en juntas, cambios, fundidos y al soltar el disco (criterio de §5);
   - filtro: −3 dB en la frecuencia de corte ±10 % y *bypass* transparente;
   - limitador: nunca supera −0,3 dBFS con 4 capas a tope;
   - tomas libres, fijas, relleno, cuenta previa y desplazamiento por latencia de N muestras;
   - sobregrabación (suma), deshacer/rehacer y su invalidación;
   - bloqueos durante una toma;
   - deriva 0 en 10 minutos simulados;
   - determinismo (misma entrada → mismos bytes).
6. **Banco de pruebas** de rendimiento y comprobación de que `process()` no reserva memoria (revisión del código + test de *heap* estable durante 60 s simulados).

Criterios de aceptación:
- [ ] Todos los tests anteriores en verde, con las cifras en el informe.
- [ ] Rendimiento ≥ 100× tiempo real (§5).
- [ ] Peor caso de memoria documentado y dentro de §5.
- [ ] `audio/core/` sin dependencias de navegador (lo demuestra el lint).

### Fase 2: Motor en el navegador, archivos e instrumento HTML

**Objetivo:** tocar el instrumento completo en el navegador con controles HTML accesibles, antes de que exista el 3D.

Tareas:
1. **Desbloqueo de audio** en el bundle inicial, con escucha nativa (§4.9), y **`AudioEngine`** (§4.3): worklet, adopción del contexto, tiempo de espera de 5 s con «Reintentar», errores visibles, `navigator.audioSession`, interrupciones, `visibilitychange` (pestaña oculta = toma cancelada, pausa y micrófono liberado) y reposo. El motor devuelve **códigos de error**; los textos los pone la interfaz desde archivos de contenido con `reviewed: false`. La sonda temporal de la fase 0 desaparece.
2. **Micrófono:** permiso tras la acción, cancelación de la petición pendiente, ganancia de entrada, liberación garantizada de la pista.
3. **Latencia:** cálculo automático + **calibración por clic** + ajuste manual.
4. **Archivos** (§4.8): `.torno` (guardar y cargar, con validación y remuestreo), WAV estéreo de 24 bits con repeticiones y fundido, y pistas por separado, con `export.worker`.
5. **Autoguardado** en IndexedDB con recuperación y borrado.
6. **`instrument/`** (§4.5): catálogo de controles, gestos, menú completo (SONIDO con un sonido de prueba hasta la fase 3), pantalla y atajos, con tests.
7. **`SessionStore`** (signals ≤ 10/s) como puente con el motor.
8. **Instrumento HTML** (`?sin3d=1`): todos los controles, la pantalla y el menú, accesibles y con teclado (§4.7).
9. **`scripts/make-fake-mic.mjs`:** genera un WAV propio (clics y tonos con ataques conocidos) para el micrófono sintético de Chromium.
10. **Playwright:** Chromium con micrófono sintético y WebKit de escritorio (reproducir, pausar y menú).

Criterios de aceptación:
- [ ] e2e: reproducir → salida no silenciosa; grabar con el micrófono sintético → la capa contiene la toma **alineada** (ataques ±2 ms tras compensar); la pista del micrófono queda `ended` tras terminar, cancelar, reposo y pestaña oculta.
- [ ] e2e: con la carga del worklet retrasada 1,5 s (instrumentando `addModule`, porque Playwright no puede retrasar esa descarga), el contexto se crea y se reanuda dentro del gesto (`window.event` anotado, con control negativo) y suena al cargar.
- [ ] e2e: un toque sobre el instrumento antes de la hidratación termina con el audio desbloqueado o con el aviso «Toca para activar el sonido», nunca con un error ni en silencio sin explicación.
- [ ] `.torno`: ida y vuelta idéntica byte a byte (misma frecuencia) y correcta con remuestreo; **1000 archivos malformados** rechazados sin cambiar el estado.
- [ ] WAV válidos (los lee el test y `decodeAudioData`); la mezcla exportada coincide con el render del núcleo.
- [ ] Autoguardado: recargar y recuperar devuelve la misma sesión.
- [ ] Instrumento HTML: todo con teclado, axe sin violaciones graves y capturas.
- [ ] e2e de privacidad: 0 peticiones de red al grabar, guardar y exportar.

### Fase 3: Biblioteca de sonidos y menú completo

**Objetivo:** 12 bucles propios que suenen bien juntos y el menú SONIDO completo.

Tareas:
1. **`audio/synth/`:** osciladores sin *aliasing* (PolyBLEP), ruido con semilla, envolventes ADSR, filtros, FM sencilla (campanas y teclas), batería sintética (bombo con barrido, caja, charles, percusión), eco y saturación suave.
2. **Colección propia** (D8: Re menor, 90 BPM, 2 compases de 4/4, progresión propia): BATERÍA ×3, BAJO ×3, ACORDES ×3 y TEXTURA ×3, con **nombres propios en español**. Patrones y voces originales; nada del original.
3. **Equilibrio por papel:** picos ≤ −1 dBFS y niveles RMS objetivo por tipo, documentados.
4. **Renderizado en `synth.worker`** a la frecuencia del contexto, con caché en memoria.
5. **Menú SONIDO** completo: recorrer sin cambiar el audio, confirmar, EN COLA con la capa destino, APAGADO, confirmación al sustituir una grabación («Cancelar» primero), deshacer que cancela la cola. Primera reproducción: batería en la capa 1 y capa 2 seleccionada.
6. **Tempo por pulsaciones** (menú BUCLE).
7. **Sin *aliasing* al acelerar:** a tempos por encima del nativo, el *varispeed* lee más rápido y puede plegar frecuencias (revisión de la fase 1, #14). Filtrar antes de leer (o equivalente) y test a 240 BPM con un tono alto: sin imágenes por encima de −60 dB. Los 12 bucles, sin junta, con un test. (El −60 dB se refiere a las imágenes del plegado, no a las de la interpolación de Hermite.)
8. **`npm run demo:sounds`:** exporta cada bucle y 3 combinaciones a WAV en una carpeta ignorada, para que Iván los escuche.

Criterios de aceptación:
- [ ] Tests: determinismo (hash del PCM), duración exacta (2 compases a 90 BPM), picos y RMS en rango, sin continua (DC), notas fundamentales de los bajos en la tonalidad (FFT) y render ≤ 50 ms por bucle en escritorio.
- [ ] e2e: la cola entra exactamente en el siguiente compás y deshacer la cancela.
- [ ] **Iván ha escuchado los sonidos** al final del bloque (se apunta en `PENDIENTES.md`; no bloquea las demás fases del bloque).

### Fase 4: Staging (vista previa de Cloudflare Pages), entrega continua y móviles reales

**Dos entregas:**
- **4.a, sin credenciales:** hecha (rama `fase-4-staging`), pensada aún para Banahosting: `public/.htaccess` generado con la CSP (`scripts/htaccess.mjs`) y `deploy-staging.yml` por FTPS.
- **4.b, con los secrets de Cloudflare** (§3): pasa lo de la 4.a a Cloudflare Pages (D19, tareas 2 y 3), lo despliega (tarea 4) y recoge las pruebas de Iván (tarea 6). Después, criterios, revisión y fusión. Ya no hace falta cPanel.

Tareas:
1. **CI verde en GitHub** (lint, test, build y e2e con Chromium y WebKit). El remoto está conectado desde el bloque A. Caché de los navegadores de Playwright y tiempo límite en su instalación (revisión del bloque B, #4).
2. **Cabeceras y rutas para Cloudflare Pages:**
   - **`_headers`**, generado tras el build con la CSP de la 4.a: el generador de `.htaccess` pasa a escribir `_headers`, y `public/.htaccess` y sus reglas de Apache se borran. Lleva:
     - las cabeceras de seguridad, `Permissions-Policy: microphone=(self)` y la CSP (`script-src 'self'` con los hashes, `worker-src 'self'`, las descargas por `blob:` y el CSS crítico de Angular);
     - caché larga e `immutable` para los archivos con hash (JS, worklet y fuentes) y corta para el HTML;
     - `X-Robots-Tag: noindex` para `torno.pages.dev` hasta el lanzamiento. Las vistas previas ya llevan `noindex` de Pages: comprobarlo.
   - **Sin COOP/COEP:** no hacen falta, porque el proyecto no usa `SharedArrayBuffer` (D7) y el AudioWorklet no necesita aislamiento entre orígenes. Si algún día hicieran falta, irían en `_headers`.
   - **Barra final:** Pages sirve `ruta/index.html` en `/ruta/` y redirige `/ruta` a `/ruta/`, al revés de la regla de `CLAUDE.md` («URLs en español y sin barra final»). Por eso el build se reorganiza tras el prerenderizado:
     - `sobre-el-proyecto/index.html` → `sobre-el-proyecto.html`, que Pages sirve en `/sobre-el-proyecto` y a la que redirige `/sobre-el-proyecto/`;
     - **`404/index.html` → `404.html` en la raíz**: sin él, Pages trata la web como una SPA y devuelve la portada con 200 en cualquier URL desconocida.

     Se comprueba con `curl` en la vista previa (códigos y destino de cada redirección) y, si Pages se comporta de otra forma, se anota y se ajusta.
   - **`_redirects`**, solo si algo no se resuelve con la reorganización anterior.
   - **Límites de Pages:** 25 MiB por archivo y 20 000 archivos. `check-bundles` falla si un archivo pasa de 25 MiB.
   - **e2e de cabeceras y rutas** contra `wrangler pages dev`, que aplica `_headers` y las reglas de Pages, en lugar del servidor que imitaba a Apache.
3. **Despliegue:**
   - **`deploy.yml`** sustituye a `deploy-staging.yml`. Cuando el CI de un push a `main` termina en verde, descarga su artefacto `torno-browser` (el build ya probado) y lo sube con `cloudflare/wrangler-action` (fijado por SHA, con `wranglerVersion` fija): `pages deploy <carpeta> --project-name=torno --branch=staging`. Sin secrets, termina con un aviso y no despliega.
   - El proyecto `torno` (de tipo *Direct Upload*, rama de producción `main`) lo crea el propio flujo si no existe (`wrangler pages project create torno --production-branch=main`): Iván solo pone los secrets.
   - `permissions: contents: read, actions: read`. La URL de la vista previa, en el resumen del job.
   - Sin Cloudflare Web Analytics. Las vistas previas son públicas, con `noindex`: el repo ya es público y no hay nada que esconder. Proteger la vista previa con Cloudflare Access es opcional (decisión de Iván).
   - **Vistas previas de las ramas de fase** (aprobado en la revisión del bloque B, fase 4): un push a `fase-*` con el CI en verde se publica en `<rama>.torno.pages.dev`. `staging` sigue siendo solo `main`. Así Iván prueba en el móvil antes de fusionar, empezando por la maqueta 3D de la 5.a. Va al empezar el bloque C.
4. **Verificación con `curl`** en `staging.torno.pages.dev`: los códigos de las 3 rutas, la barra final, el 404 de una URL desconocida, las cabeceras (CSP, `Permissions-Policy`, caché y `noindex`), el tipo MIME de los módulos y que no haya cookies.
5. **Dependabot.**
6. **Prueba de Iván en Android e iPhone** con el instrumento HTML, siguiendo una lista en el informe: reproducir, grabar con auriculares, sobregrabar, cambiar de app y volver, calibrar la latencia, guardar y exportar. También:
   - varias tomas seguidas tras calibrar, para ver si quedan alineadas entre sí;
   - 5 min con 4 capas largas y el autoguardado activo, girando diales: sin cortes;
   - el tempo a 240 BPM con las 4 capas sonando (el peor caso del filtro antialias);
   - **la primera reproducción en frío** (crear el worker y renderizar ALFAR): el tiempo del toque al primer sonido.
7. **Página de pruebas para Iván** (`docs/PRUEBAS-MOVIL.md`): la lista de la tarea 6, con casillas y huecos para las cifras, y cómo leer la latencia y el tiempo del primer sonido en la propia web (un panel de diagnóstico con `?diagnostico=1`, sin datos personales ni red).

Criterios de aceptación:
- [ ] CI verde y la vista previa `staging.torno.pages.dev` actualizada solo al hacer push a `main`, con el mismo build que probó el CI.
- [ ] Comprobaciones con `curl` en el informe: `/sobre-el-proyecto` sin barra final da 200, la URL con barra redirige a la que no la lleva, y una URL desconocida da 404 con la página 404.
- [ ] Lista de prueba en el informe y resultados de Iván en Android e iPhone (versión, navegador, auriculares, latencia medida y problemas). Los resultados no bloquean la fusión de la fase 4, pero **sí la entrega 5.b** (decisión de Iván del 30-10: el bloque C empieza antes y la 5.a se hace mientras tanto). Si el audio falla en iOS, se arregla en el motor antes de seguir con el 3D.

### Fase 5: Diseño del instrumento y modelo 3D

**Al empezar el bloque C** (revisión del bloque B, fase 4):
- **precarga de ALFAR** al acercarse al instrumento (PLAN §5, «Síntesis»), porque la primera reproducción en frío ya pasa de 150 ms en el escritorio;
- **vistas previas de las ramas `fase-*`** (fase 4, tarea 3).

**5.a: Maqueta (termina con PARADA para Iván).** La maqueta se publica en la vista previa de su rama para que Iván la vea también en el móvil.
1. Medidas y distribución propias del aparato (en mm), coherentes con `DISENO.md` y **distintas del original** (que es un cuerpo casi cuadrado marfil, disco grande a la izquierda, brazo plateado arriba a la derecha, columna de teclas azules y dial a la derecha y 4 diales delante).
2. Modelo de bloques con materiales provisionales y **3 variantes de color** dentro de la dirección elegida; capturas de 4 ángulos en escritorio y móvil.
3. Prueba de *tone mapping* (Neutral frente a AgX) con capturas.
4. Propuesta de cómo queda el **instrumento HTML** (la alternativa sin WebGL) con la distribución nueva: hoy pone el dial principal y el brazo arriba a la derecha, como el original (revisión de la fase 2, #20).
5. **PARA** y espera la aprobación de Iván (parada prevista).

**5.b: Modelo definitivo.**
1. Todas las piezas de §4.6 con detalle (biseles, moleteado, rótulos, tornillos, LED).
2. Materiales y texturas procedurales; entorno y sombra de contacto.
3. Pantalla como textura de canvas, alimentada por el modelo de pantalla (§4.5), actualizada solo cuando cambia.
4. **`SceneEngine`** con API estrecha: estado del instrumento (entrada), cámara, calidad, tamaño, captura, `dispose()` y eventos.
5. Niveles de calidad y bajada automática; recuperación de la pérdida de contexto.
6. `instrument-stage` con `@defer`, póster provisional y fundido; bucle bajo demanda; modo `?captura=1`; indicador de FPS y `renderer.info` solo en desarrollo.

Criterios de aceptación:
- [ ] Diseño aprobado por Iván (5.a) y capturas finales coherentes con él.
- [ ] Peso, VRAM, FPS, tiempo de generación y tamaño del chunk según §5 (cifras).
- [ ] 0 fps en reposo; pérdida y recuperación del contexto probadas; sin fugas en 10 cambios de calidad.

### Fase 6: Interacción y sincronía

**Objetivo:** tocar el instrumento 3D como un objeto real, con teclado y en móvil.

Tareas:
1. **`control-layer`** (D10, §4.7): elementos nativos proyectados, `touch-action`, zonas ≥ 44 px y ocultación en «Inspeccionar».
2. **Gestos** de cada control: diales (arrastre vertical o circular con aceleración, pulsar, mantener), teclas (recorrido y pulsación), disco (mantener, arrastrar por ángulo), brazo (barrido en arco), rueda, reposo.
3. **Cámara:** modos «Tocar» (completo, capas, controles) e «Inspeccionar» (órbita limitada); transiciones suaves; encuadre de móvil; pantalla completa.
4. **Sincronía con el audio:** disco a 1 vuelta por compás, diales, brazo, teclas, LED, **formas de onda y medidores** en la pantalla, siempre leyendo el transporte.
5. Foco y *hover* en 3D; **«Pausar movimiento»** y movimiento reducido (el disco no gira solo; las cámaras cortan).
6. **Atajos** y chuleta accesible.
7. e2e: cada control con ratón (sobre los elementos proyectados), táctil emulado y teclado; la página se desplaza con normalidad fuera de los controles.

Criterios de aceptación:
- [ ] Todas las funciones de §0.1 se pueden hacer en 3D, con teclado y en móvil (e2e).
- [ ] Zonas táctiles ≥ 44 px en el encuadre de móvil (test).
- [ ] Velocidad del disco = transporte ±1 %; respuesta ≤ 20 ms (§5).
- [ ] Con movimiento reducido o «Pausar movimiento», 0 animaciones automáticas.
- [ ] Capturas de cada encuadre y de «Inspeccionar» en escritorio y móvil.

### Fase 7: Web de producto, guía y contenido

Tareas:
1. **`docs/ESTILO.md`:** tuteo, frases cortas, vocabulario en español (bucle y no *loop*, toma y no *take*, sobregrabación y no *overdub*…), cifras con `Intl` `es-ES` y cómo presentar mediciones.
2. **Maqueta de alta fidelidad** de la página (escritorio y móvil) con `taste-skill` e `impeccable`, coherente con `DISENO.md`. Después, la implementación.
3. **Secciones** (textos propios, con `reviewed: false`):
   - portada: titular, entrada, «Tocar» y «Cómo se toca» junto al instrumento;
   - qué es y para qué;
   - **conoce tu instrumento**: guía de 9 controles (reproducir y pausar, grabar, mezclar capas, tempo, disco, brazo, ajustes del bucle, sonidos y sesión) con **«Ver en el instrumento»** (viaje de cámara + resaltado; nunca inicia el audio ni cambia nada);
   - **los detalles**: materiales y **vista despiezada**;
   - **anatomía de un bucle**: diagrama interactivo de las 4 capas (escuchar solo tras pulsar);
   - **ficha técnica con valores medidos** (frecuencia de muestreo, capas, latencia, CPU del audio, FPS, peso) y cómo se midió cada uno;
   - preguntas frecuentes (acordeón accesible);
   - cierre: tocar, caso de estudio, contacto en ivanchesa.com y el código en GitHub (cuando sea público).
4. **`/sobre-el-proyecto`:** caso de estudio (arquitectura y diagrama de hilos, decisiones, mediciones, accesibilidad y autor), con un apartado de **créditos**:
   - **sonidos:** síntesis propia en código, sin muestras ni audio de terceros ni generado por IA (no hay nada que atribuir; se explica cómo se hacen);
   - **tipografías:** Fraunces y Geist Mono, con enlace a sus licencias OFL (`licencias/`);
   - **librerías:** Angular, RxJS, tslib y three.js, con enlace a `licencias/terceros.txt`;
   - **inspiración:** «Inspirado en TAPE, de Ethan», con enlace. Es cortesía, no obligación: no se ha copiado nada.
5. **Póster e imagen Open Graph** renderizados con el propio motor (`scripts/render-poster.mjs`: Playwright + `?captura=1` + sharp).
6. **Compartir (D18)**, pie con los enlaces legales de ivanchesa.com y la nota «Sin cookies, sin analítica y sin peticiones a terceros. Tu audio no sale de tu navegador.»
7. Lista de textos para la revisión de Iván.
8. **El dominio, a ivanchesa.com** (decisión de Iván del 31-10), en `site.config.ts`:
   - `baseUrl: 'https://torno.ivanchesa.com'`;
   - el autor, «desarrollador de software», con la web en `https://ivanchesa.com` y el contacto en `https://ivanchesa.com/contacto/`;
   - los enlaces legales en `https://ivanchesa.com/aviso-legal/`, `/privacidad/` y `/cookies/`.

   Busca cualquier `ivanchesa.es` que quede en `src/`, `public/`, `scripts/` y los tests. Los enlaces se comprueban con `curl` cuando ivanchesa.com responda.

Criterios de aceptación:
- [ ] Capturas de la maqueta y de la implementación coherentes.
- [ ] Lighthouse móvil según §5 en `/` y `/sobre-el-proyecto`.
- [ ] e2e de privacidad en todas las rutas.
- [ ] La guía nunca inicia el audio ni pide el micrófono (e2e).
- [ ] Ficha técnica: cada cifra tiene su medición documentada en un informe, y `/sobre-el-proyecto` explica cómo se midió.

### Fase 8: Pulido y calidad

Tareas:
1. **Móvil:** encuadres, tamaños, gestos y orientación vertical y horizontal.
2. **Sin WebGL o con el contexto perdido:** instrumento HTML automático con aviso.
3. **Accesibilidad:** axe en todas las rutas, contraste, foco (también al navegar dentro de la SPA: a `main` o al `h1`, salvo en la primera carga), zoom al 200 % y prueba manual con NVDA o Narrador (notas en el informe).
4. **Rendimiento:** tabla de todos los presupuestos de §5 medidos por nivel de calidad.
5. **iOS Safari en un iPhone real** (Iván): audio, micrófono, segundo plano, memoria y gestos.
6. **Regresión visual** con `toHaveScreenshot` y `?captura=1`, con referencias generadas en el CI (Linux).
7. **Lighthouse en el CI** con `@lhci/cli` (aprobado por Iván el 01-11): móvil, `/` y `/sobre-el-proyecto`, con los umbrales de §5 y el informe como artefacto. Si el CI lo hace inestable (WebGL por software), se mide contra la vista previa tras desplegar y se anota.
8. **Revisión final de diseño** con `impeccable` y `web-design-guidelines`, con capturas antes/después.

Criterios de aceptación:
- [ ] Tabla con **todos** los presupuestos de §5 medidos y cumplidos.
- [ ] axe sin violaciones graves; e2e y regresión visual en verde en el CI.
- [ ] Iván da el visto bueno en su móvil y en un iPhone.

### Fase 9: Lanzamiento

**Iván (manual):**
- **`torno.ivanchesa.com`**: en Pages → `torno` → *Custom domains*, añadir `torno.ivanchesa.com`. La zona de ivanchesa.com está en la misma cuenta de Cloudflare, así que el CNAME y el certificado salen solos.
- ~~La licencia del código~~: **MIT**, decidida por Iván el 04-11.

**Claude Code:**
1. **Producción:** una etiqueta `v*` (o el lanzamiento manual del flujo) despliega el build verificado con `--branch=main`, la rama de producción de `torno`. Va a `torno.pages.dev` y a `torno.ivanchesa.com`; el `noindex` de `torno.pages.dev` se mantiene (la canónica es `torno.ivanchesa.com`).
2. Verificación en producción con `curl` y Lighthouse.
3. **README de portfolio** (capturas, vídeo o GIF corto, stack, arquitectura, mediciones), **LICENSE** (MIT, a nombre de Iván Chesa Lapena; la marca «Torno», los textos y las imágenes quedan fuera, y el README lo explica), **CHANGELOG** y etiqueta **`v1.0.0`**. El repo ya es público.
4. **Indexación:** `indexable: true` en `site.config.ts` (hasta aquí todo lleva `noindex`) y comprobar que solo la 404 lo conserva. Comprobar también que los enlaces legales de ivanchesa.com responden.
5. Lista para Iván: la ficha del proyecto en ivanchesa.com, que enlaza a `torno.ivanchesa.com` en cuanto responde (en su propio repo), y la difusión.

Criterios de aceptación:
- [ ] `v1.0.0` en producción con HTTPS, desplegada por etiqueta.
- [ ] Comprobaciones en producción según §5.

### Fase 11: Rediseño «Marfil» (bloque G, después de la v1.1)

**Encargo** (Iván, 17-12: «empieza a programarlo», sobre el rediseño que aprobó el 08-12): llevar a la web real la maqueta `docs/maqueta/marfil/` (léela entera, con su `LEEME.md`) y cambiar el aparato 3D por el de sus imágenes. Nada funcional cambia: ni el audio, ni los controles, ni los atajos, ni las URL, ni la privacidad. La regla de TAPE del `CLAUDE.md` ya recoge la excepción: paleta, tipografías y tipo de aparato, sí; su web, sus textos, sus imágenes y su código, no (no se abre).

Tareas:
1. **11.a · El antes.** `scripts/capture-tone.mjs` (o una copia para esta fase): las mismas capturas que en la fase 10, en `docs/informes/img/fase-11/antes/`, en WebP o JPEG (backlog #12).
2. **11.b · Tokens y fuentes.** La paleta de la maqueta en `src/styles/tokens.css` (marfil `#eee9dc`, tinta `#20201e`, cobalto `#2544db`, azul hondo `#083775`, noche, secciones y crema), con el AA medido en `scripts/contrast.mjs`. Barlow Condensed (titulares en mayúsculas), DM Sans (texto) e IBM Plex Mono (rótulos), autoalojadas con `@fontsource*` (aprobadas, §1), subconjunto latino, solo los pesos que se usen y ≤ 150 kB en total; fuera Fraunces y Geist Mono si ya no se usan. `docs/FUENTES.md`, `public/licencias/` y los créditos de `/sobre-el-proyecto` al día. `theme-color`, favicon y `color-scheme`.
3. **11.c · El aparato nuevo, procedural** (`scene/model/`, medidas en `instrument/layout.ts`). Referencia principal: `portada.webp`; también `cenital`, `detalle` y `despiece`.
   - Deck rectangular de aluminio marfil con las esquinas redondeadas y un panel derecho separado por juntas finas, sobre un zócalo grafito con patas de goma.
   - Disco de vinilo negro mate con surcos (normal o *roughness* procedural, sin texturas descargadas), etiqueta marfil y eje de acero.
   - Brazo de aluminio con base y contrapeso arriba a la derecha, que acaba en un fieltro gris (no una aguja). Sigue siendo el filtro: girar hacia el disco oscurece.
   - Dial grande de tempo moleteado (`main`), pantalla de matriz de puntos ámbar (la pantalla de ahora, con su contenido) y las tres teclas cobalto en fila: grabar, reproducir y deshacer, con sus iconos.
   - Cuatro diales plateados moleteados delante con los números 1–4, y «TORNO» grabado delante a la izquierda.
   - Lo que el aparato de ahora tiene y las imágenes no enseñan (la rueda de volumen, el botón de reposo y los pilotos de las capas y de grabar) se queda, en un sitio discreto y coherente (un canto, la trasera, un punto de luz junto a cada dial), justificado en el informe.
   - Cada control sigue siendo un elemento HTML enfocable sobre su pieza; picking, arrastre del disco, atajos, «Ver en el instrumento», la vista despiezada y los e2e siguen funcionando. Luz y materiales para el fondo marfil (el aluminio con reflejos de `RoomEnvironment`, el vinilo casi negro sin lavarse).
   - Capturas del modelo junto a `portada.webp` en el mismo ángulo, en `docs/informes/img/fase-11/modelo/`.
4. **11.d · El instrumento HTML** (sin WebGL) con la misma forma rectangular y los mismos colores, con sus estados de foco, error y aviso (AA y 3:1 en los focos sobre el marfil, el cobalto y el negro del disco).
5. **11.e · La web de producto según la maqueta**, en los componentes de `features/product` y `pages/`: portada con el aparato 3D real (los chips «Despiezar» e «Inspeccionar controles» usan la vista despiezada y los viajes de cámara que ya existen), franja de rasgos, intro, banda azul con el sello que gira, guía de 9 controles con pestañas, tres columnas, sección nocturna, anatomía de un bucle, ficha técnica, preguntas, cierre cobalto y pie con «TORNO» gigante, y el botón «Pausar movimiento». También `/sobre-el-proyecto` y la 404 con el sistema nuevo.
   - **Imágenes:** donde la maqueta enseña el aparato (vista cenital, detalle, despiece), mejor un render del propio motor (`scripts/render-poster.mjs`, `?captura=1`) que una imagen de IA, para que el aparato sea el mismo en toda la página. `noche.webp` (el aparato en un escritorio) puede ir tal cual. Toda imagen de Gemini que se use: en `public/img/`, en WebP con `width`/`height`, en `docs/FUENTES.md` («generada con Gemini por Iván a partir de una descripción propia, 08-12-2026») y fuera de la MIT (`NOTICE` ya cubre `public/img/`).
   - Los textos de la maqueta son propios: se adaptan a `docs/ESTILO.md` y van con `reviewed: false`. Las cifras de la ficha técnica se vuelven a medir con el modelo nuevo.
   - Movimiento como en la maqueta (aparición escalonada, flotación, sello), en pausa con el botón y apagado con `prefers-reduced-motion`; 0 fps en reposo en el 3D.
6. **11.f · Pósteres, Open Graph y README:** los pósteres del escenario, la imagen para redes (con su texto alternativo), las capturas y el GIF del README, regenerados con el aparato y el tono nuevos. Las referencias visuales de Linux de `e2e/visual.spec.ts` se borran y las regenera el CI.
7. **11.g · El después y la documentación:** las capturas de 11.a otra vez (`despues/`), `docs/DISENO.md` reescrito para «Marfil» (con por qué se deja «Yeso» y la tabla de contraste), D23 en §1 con la decisión nueva y las cifras del modelo frente a `main` (triángulos, llamadas de dibujo, texturas, VRAM, generación, peso y FPS).
8. **11.h · Cierre:** `npm run check`, `npm run e2e`, Lighthouse frente a `main`, revisión independiente (`docs/revisiones/fase-11.md`) y sus correcciones, la línea del `DIARIO.md` y la propuesta de versión (**1.2.0**) y de CHANGELOG. **Sin fusionar, sin push y sin etiqueta**: Iván lo ve antes.

Riesgos:
- **El modelo no se parece a la imagen:** la referencia es una imagen de IA, idealizada. Lo que importa es la familia (proporciones, materiales, colores y distribución); se itera con capturas lado a lado antes de tocar la web.
- **Presupuestos:** el moleteado y los surcos, con normales o *roughness* procedurales y no con geometría; el nivel bajo, con menos tramos (backlog #11).
- **Fuentes:** tres familias pesan más que dos; solo los pesos usados y, si hace falta, Barlow Condensed en un único peso.
- **La ficha de Torno en ivanchesa.com** (`../ivan-chesa.es`) sigue con la paleta vieja: no se toca, queda como pendiente para la sesión de estrategia.

Skills (en «Skills usadas» del informe, con lo que cambió gracias a cada una): `taste-skill`, `frontend-design`, `impeccable`, `web-design-guidelines`, `modern-web-guidance`, `threejs-geometry`, `threejs-materials`, `threejs-lighting`, `threejs-performance`, `60fps-animation`, `micro-interaction`, `accessible-animation`, `design:ux-copy`, `dataviz` (anatomía de un bucle), `design:design-critique`, `design:accessibility-review`, `cloudflare:web-perf` y `webapp-testing`.

Criterios de aceptación:
- [ ] Capturas antes/después y del modelo junto a la referencia, coherentes con la maqueta.
- [ ] §5 medido y cumplido (fuentes ≤ 150 kB, primera visita, chunk 3D, generación, VRAM, FPS, reposo, Lighthouse, LCP/CLS).
- [ ] AA medido en todos los textos y controles; axe sin violaciones; todo usable con teclado y sin WebGL.
- [ ] 0 cookies y 0 peticiones a terceros (e2e), también con las fuentes nuevas.
- [ ] e2e en verde; las referencias visuales, borradas para el CI.

### Fase 12: Canciones (bloque H, después de la v1.2)

**Encargo** (Iván, 22-12): «me gustaría tener la opción de poner alguna canción»; entera, no un trozo en bucle, «y pon unas cuantas para que jueguen». Empieza el 22-12, con la fase 11 ya publicada («empieza con las canciones»), en paralelo con la fase 13: ver «En paralelo» en esa fase.

**Qué es:** una **pista de canción**, aparte de las cuatro capas. Se pone un disco (una canción incluida o un archivo propio), suena entera, se arrastra con el disco, se filtra con el brazo y encima se tocan los bucles.

**Decisiones de la sesión de estrategia** (Iván puede cambiarlas; las que afectan a lo que se oye se confirman en la parada de la 12.a):
- **Canciones incluidas: seis, de entre 1 y 2 minutos.** Tres originales y tres clásicos de dominio público que se reconozcan enseguida (**confirmado por Iván el 22-12**: «tres y tres»; el Preludio en do mayor de Bach, «Para Elisa» de Beethoven y la «Gymnopédie n.º 1» de Satie), con arreglo propio. Nada de canciones comerciales ni de melodías que las imiten.
- **Hechas con la síntesis de Torno**, en el navegador: la regla de «Sonidos» del `CLAUDE.md` no cambia (ni muestras de terceros, ni grabaciones, ni audio generado por IA). No se descarga audio.
- **Archivo propio:** MP3, WAV, M4A u OGG, lo que decodifique cada navegador. Se lee en el equipo y no se sube nunca. Ni Spotify, ni YouTube, ni URL externas.
- **Sin detección automática del tempo** (al backlog): el tempo de un archivo propio se marca con pulsaciones.

Tareas:
1. **12.a · Las canciones.** Partituras como datos en `audio/synth/songs/`, deterministas, con BPM, tono, duración y estructura (inicio, desarrollo y final, no un bucle largo). Se renderizan en `synth.worker` al elegirlas, en un chunk aparte y con aviso de carga. En los clásicos, la obra y la edición consultada (de dominio público), en `docs/FUENTES.md`, junto con la fecha de muerte del autor. Un script las exporta a WAV en una carpeta fuera de git. **PARADA: Iván las escucha y dice cuáles se quedan.**
2. **12.b · El núcleo** (`audio/core/`). Una pista estéreo con cabezal propio, sin asignaciones en `process()`: volumen, filtro, *varispeed* con el tempo, congelar y arrastrar con el disco, parar al final (o repetir) y volver al inicio al mantener reproducir. Se guarda en Int16 y va delante del limitador. Poner, cambiar y quitar la canción, con fundido y sin clics. Mensajes nuevos en `protocol.ts` y `PROTOCOL_VERSION` + 1.
3. **12.c · Tempo.** Las canciones incluidas traen su BPM: al ponerlas con las capas vacías, el transporte lo toma; con capas llenas, la canción se adapta al tempo que hay. Un archivo propio entra a velocidad normal; «Tempo por pulsaciones» le asigna su BPM sin cambiar cómo suena, y «Marcar el 1» lo alinea con el compás. A partir de ahí, el dial de tempo mueve la canción y los bucles a la vez.
4. **12.d · El archivo propio** (`audio/engine/`). La duración se comprueba **antes** de decodificar, para no agotar la memoria; límite de 6 minutos, con un mensaje claro si se pasa. `decodeAudioData` a la frecuencia del contexto. Errores visibles: formato no compatible, archivo dañado, demasiado largo o sin memoria. Si hace falta `blob:` en la CSP, solo en `media-src` y con su e2e.
5. **12.e · El instrumento.** Sin controles físicos nuevos:
   - menú **CANCIÓN**, el primero: las seis, TU ARCHIVO, volumen, repetir, marcar el 1 y quitar;
   - al poner una canción, pasa a ser el destino del disco y del brazo; las teclas 1–4 y los diales vuelven a su capa, y la tecla `0` y el menú, a la canción;
   - la pantalla enseña el título, el tiempo y el destino; la etiqueta del disco cambia de color con la canción puesta;
   - bloqueada durante una toma, como el tempo; durante una toma con micrófono, el aviso de usar auriculares;
   - lo mismo en el plato HTML, con teclado y con lector de pantalla;
   - una entrada visible junto a la barra de vistas, **«Poner una canción»**, para que se encuentre sin saber usar el menú.
6. **12.f · Sesiones.** El `.torno` guarda la canción incluida por su id; de un archivo propio, solo el nombre, la duración y los ajustes, y al abrirlo lo vuelve a pedir (el audio de otros no se copia en un archivo que se comparte). El autoguardado sí conserva el archivo original en IndexedDB, en este equipo, con la cuota controlada y borrado con «Borrar autoguardado». Los `.torno` de versiones anteriores se abren igual. Exportar: solo los bucles por defecto, con la opción de incluir la canción.
7. **12.g · Textos:** guía de controles, preguntas («¿Puedo poner mi música?», «¿Se sube a algún sitio?»), «¿De dónde salen los sonidos?», créditos y README, con `reviewed: false`.
8. **12.h · Cierre:** el ciclo de siempre, con revisión independiente. **Sin fusionar, sin push y sin etiqueta** hasta el OK de Iván. Versión propuesta: la siguiente menor libre (**1.3.0**, o **1.4.0** si la fase 13 se publica antes).

Riesgos:
- **La memoria en el móvil.** Seis minutos en estéreo e Int16 a 48 kHz son 69 MB, y decodificados en float, otros 138 MB durante un momento. Se mide en la 12.b antes de seguir; si no cabe, mono o un límite menor en el nivel bajo. No se sube el presupuesto sin decirlo en el informe.
- **Que las canciones suenen a demo.** Es la parte que más se nota y la que no se arregla con código: por eso la parada va lo primero.
- **La canción y el micrófono:** sin auriculares, la toma graba también la canción.

Criterios de aceptación:
- [ ] Iván ha elegido las canciones tras escucharlas.
- [ ] Poner una canción incluida cuesta como mucho dos pulsaciones desde la portada, y nada suena antes de una acción.
- [ ] Disco, brazo y tempo actúan sobre la canción sin clics (criterio de §5) y sin deriva frente a los bucles en 10 min.
- [ ] 0 peticiones de red al poner un archivo propio (e2e).
- [ ] CPU ≥ 100× con 4 capas y canción; memoria medida en régimen y en el pico, en escritorio y en el móvil.
- [ ] Los `.torno` antiguos se abren igual (test con archivos de la v1.1 y la v1.2).
- [ ] Presupuesto de JS de la primera visita sin cambios: las canciones, fuera del bundle inicial.
- [ ] axe sin violaciones; todo con teclado y sin WebGL.

### Fase 13: Mejoras (bloque I, después de la v1.2, en paralelo con la fase 12)

**Encargo** (Iván, 22-12): «empieza con las canciones y haz mejoras en la aplicación». Las mejoras las elige la sesión de estrategia, tras probar la 1.2.0 publicada y con lo que dejaron apuntado la fase 11 y §9. Nada del audio cambia: esta fase no toca `audio/` ni el menú del dial, que son de la fase 12.

**Lo que se vio al probar la 1.2.0:** quien llega pulsa reproducir, suena la batería, la lectura dice «CAPA 2 · VACÍA» y nada le dice qué hacer después; en pantallas a 1,5× o más (Windows al 150 %), los cantos del aparato se ven dentados; no se puede instalar ni usar sin conexión.

Tareas:
1. **13.a · «Tu primer bucle».** Una guía corta dentro del instrumento, para la primera visita: cuatro o cinco pasos (reproducir; elegir la capa 2 y ponerle un sonido; subir y bajar su dial; mover el brazo o el disco; grabar, opcional), uno cada vez, en la franja de lectura o junto a ella, con el control del paso resaltado (el resalte de «Ver en el instrumento»). Avanza sola cuando el visitante hace el gesto; se puede saltar y cerrar, y no vuelve a salir (preferencia en `localStorage`, con `try/catch`); se relanza desde la chuleta de atajos. No inicia el audio ni pide el micrófono por su cuenta, no tapa ningún control, se anuncia sin ruido al lector de pantalla y funciona igual en el plato HTML y con teclado. Textos con `reviewed: false`.
2. **13.b · El aparato, más nítido.**
   - Suavizado también entre 1,5× y 2× de densidad (`antialiasFor`), midiendo antes la memoria de vídeo y los FPS por nivel de calidad: si no cabe en §5, un suavizado más barato o el límite más alto que quepa, con las cifras en el informe.
   - El vinilo, igual de negro en el encuadre del móvil que en el del escritorio, y sin el reflejo blanquecino sobre la pantalla en «Controles».
   - El estado, legible en la pantalla del aparato en la vista «Controles» (hoy, letra de 5 px a 1440).
   - Las imágenes de detalle, renderizadas con un encuadre de cerca del propio motor, sin recortes.
3. **13.c · Instalable y sin conexión** (§9, n.º 5). Manifiesto, iconos y un *service worker* (`@angular/service-worker`, dentro de la lista cerrada: es `@angular/*`), para instalar Torno y tocarlo sin red: la portada, el 3D, el motor, el worklet, los workers y las fuentes. Con aviso de versión nueva («Hay una versión nueva: recargar»), sin contenido rancio tras publicar (se prueba con dos builds seguidos) y sin romper `_headers`, la CSP, `verify-pages` ni el e2e de privacidad. El `noindex` y las cabeceras, como están. **Si no se puede garantizar que una publicación llega a quien ya lo tenía instalado, es condición de parada:** se deja documentado y fuera.
4. **13.d · Accesibilidad pendiente.** Las etiquetas de los botones de icono se cierran con Escape y aguantan el puntero encima (WCAG 1.4.13); `forced-colors` (§9, n.º 7); el diagrama de las capas sin depender del color (§9, n.º 8, si sigue valiendo con «Marfil»); y la franja de lectura, que en ventanas de poca altura pisa las teclas en «Controles» (lo que dejó «Queda» la revisión de la fase 11).
5. **13.e · Cabos sueltos.** Los nombres de `/img/*` con hash, o revalidados siempre, para no depender de `?v=` (D-11.29), y `verify-pages` comparándolos con el build. §9 al día: fuera lo ya hecho (9, 10 y 12) y dentro las ideas de la fase 11 que no entren aquí. Los puertos del e2e, configurables por variable de entorno (ver «En paralelo»).
6. **13.f · Cierre:** el ciclo de siempre, con capturas antes y después, revisión independiente, `npm run check`, el e2e entero y Lighthouse frente a `main`. **Sin fusionar, sin push y sin etiqueta** hasta el OK de Iván.

**En paralelo con la fase 12** (y con cualquier otra sesión que esté en el repo):
- Cada sesión trabaja en **su propio `git worktree`** y en su rama, desde `main`. La carpeta `torno/` es de la fase 12; la fase 13 crea su worktree fuera de ella.
- La fase 13 no toca `src/app/audio/`, `src/app/instrument/menu.ts` ni el formato `.torno`. Si necesita algo de ahí, lo apunta en el informe y lo pide.
- El e2e usa los puertos 4317 y 4318: antes de lanzarlo, se comprueba que están libres; la fase 13 los hace configurables y usa otros.
- La que se fusione segunda trae antes `main` a su rama y resuelve los conflictos (lo previsible: `DIARIO.md`, `PLAN.md`, `PENDIENTES.md`, la barra del escenario y los textos).
- **Versión:** la siguiente menor libre al fusionar. Si esta fase sale antes, es la **1.3.0**, y la fase 12, la 1.4.0.

Riesgos:
- **El *service worker* es lo único de esta fase que puede dejar a alguien con una versión vieja:** por eso va con su prueba de dos builds y su condición de parada.
- **El suavizado a 2×** puede no caber en la memoria de vídeo de §5 en el nivel bajo.
- **La guía, pesada:** si molesta más que ayuda, sobra. Pasos cortos, que se salten con una pulsación.

Skills: `taste-skill`, `frontend-design`, `design:ux-copy`, `micro-interaction`, `accessible-animation`, `web-design-guidelines`, `design:accessibility-review`, `threejs-performance`, `threejs-materials`, `threejs-lighting`, `modern-web-guidance`, `cloudflare:web-perf` y `webapp-testing`.

Criterios de aceptación:
- [ ] La guía: se completa con ratón, con dedo y con teclado; se salta y no vuelve; nunca suena nada sin un gesto (e2e); axe sin violaciones.
- [ ] El aparato a 1,5× y a 2×, antes y después, con capturas; memoria de vídeo y FPS medidos por nivel, dentro de §5.
- [ ] Instalado y sin red: la portada carga, el 3D sale y se puede tocar y grabar (e2e sin conexión). Tras un build nuevo, la versión instalada se actualiza.
- [ ] 0 cookies y 0 peticiones a terceros; los presupuestos de §5, sin cambios.
- [ ] `npm run check` y el e2e entero, en verde.

---

## 7. Flujo de trabajo entre las dos IAs

| Quién | Hace |
|---|---|
| **Claude Code (Opus 5.5)** | Ejecuta los bloques en modo autónomo: por fase, plan en el informe → trabajo → `npm run check` → revisión por subagente → correcciones → fusión → `DIARIO.md`. Para al final del bloque, en la parada prevista o ante una condición de parada. |
| **Claude (sesión de plan y revisión)** | Prepara el plan y los prompts, revisa cada bloque completo (diff, checks propios, criterios, capturas, audio y estrategia), escribe `docs/revisiones/bloque-X.md` y ajusta el plan si hace falta. |
| **Iván** | Decide, hace los pasos manuales (GitHub, los secrets de Cloudflare y el CNAME del lanzamiento), escucha los sonidos, revisa los textos, prueba en sus móviles y da el OK a cada bloque. |

Reglas:
- Una sesión de Claude Code por bloque (o por fase, si se alarga). Al empezar, lee `CLAUDE.md`, §0–§5 y §7 del plan, la sección de su fase y el informe y la revisión anteriores.
- Si el contexto se llena: informe «en curso», commit y sesión nueva con el prompt «Retomar».
- Nada fuera del alcance; las ideas van al backlog. Si falta un dato: `TODO(ivan):` + `docs/PENDIENTES.md`.

---

## 8. Riesgos y cómo se cubren

| Riesgo | Mitigación |
|---|---|
| **El audio no arranca o se corta en iOS** | Contexto creado y reanudado en el gesto, búfer silencioso, `audioSession`, reintento visible; **staging y iPhone en la fase 4**, antes del 3D |
| El builder de Angular no empaqueta el worklet | Prueba técnica en la fase 0 con esbuild (D5) |
| Clics, deriva o desajustes del bucle | Reloj único (D6) y tests a nivel de muestras con criterios numéricos (§5) |
| Tomas desplazadas por la latencia | Compensación automática + calibración; prueba de Iván con auriculares |
| Acople de los altavoces al grabar | Aviso de usar auriculares; sin monitorización en directo |
| Memoria con tomas largas y deshacer | Copia en escritura, contabilidad y peor caso con presupuesto (§5) |
| El 3D procedural parece barato | Maqueta con 3 variantes y **aprobación de Iván en 5.a**; materiales físicos, entorno y sombra de contacto |
| Arrastrar un dial frente a desplazar la página en móvil | Capa HTML proyectada con `touch-action` por control (D10) y modos de cámara (D12) |
| La GPU del móvil compite con el audio | Render bajo demanda, calidad adaptativa y prueba de 5 min sin cortes |
| Parecerse demasiado al original | Regla de `CLAUDE.md` (no abrir su código ni sus textos), diseño propio aprobado por Iván y revisión de bloque |
| Sonidos que no gustan | Escucha de Iván al final del bloque B; los presets son datos fáciles de ajustar |
| Archivos `.torno` maliciosos o rotos | Validación completa antes de cambiar nada + 1000 casos malformados |
| Contexto de sesión lleno | Entregas, informe vivo y prompt «Retomar» |
| Pages trata mal la barra final o el 404 (la web como SPA) | Reorganización del build tras el prerenderizado, `404.html` en la raíz y comprobación con `curl` en la vista previa (fase 4) |

---

## 9. Backlog (después de la v1; no se toca sin el OK de Iván)
1. Versión en inglés.
2. **Web MIDI**: controlar el instrumento con un controlador físico.
3. Estiramiento de tiempo sin cambio de tono.
4. Más colecciones de sonidos y edición de patrones.
5. PWA / funcionamiento sin conexión.
6. Ficha del proyecto en ivanchesa.com (en su propio repo).
7. Alto contraste de Windows (`forced-colors`): un borde transparente en los botones sin borde, que el modo pinta y devuelve su contorno (fase 10).
8. El diagrama de las capas sin depender del color: un número en cada anillo (el barro y el esmalte se confunden con protanopía; fase 10).
9. El espejo de la pantalla en el móvil: la masa más oscura del primer pantallazo, compite con el aparato (fase 10).
10. En el plato HTML, un foco distinto del anillo de la capa elegida (hoy, los dos crema; fase 10).
11. Los tramos de los perfiles y de los biseles del modelo, escalados con la calidad, como ya se hace con los radiales, si la prueba 15 en móviles sale justa: el nivel bajo pasó de 25 454 a 54 564 triángulos (revisión de la fase 10, #9).
12. Las capturas de página entera y las de las opciones descartadas, en JPEG o WebP: las de la fase 10 pesan 43 MB (revisión de la fase 10, #8).

---

## 10. Direcciones visuales

**Elegida: B «Barro»** (Iván, 24-10). La fase 0 la desarrolla en `docs/DISENO.md`; las tipografías son candidatas que se confirman allí. Las otras dos quedan como referencia.

Las tres se apartan del original (marfil y azul cobalto, tocadiscos casi cuadrado).

| | A «Taller» | B «Barro» | C «Estudio» |
|---|---|---|---|
| **Idea** | Herramienta de taller: precisa, técnica, nocturna | Objeto cálido hecho a mano, con la tierra del Bajo Cinca | Equipo de estudio de radio: sobrio, claro y funcional |
| **Instrumento** | Aluminio anodizado grafito, diales de aluminio natural moleteado, teclas **naranja señal**, pantalla blanca | Cuerpo **terracota mate** con textura de cerámica, metal **latón envejecido**, teclas crema, pantalla verde fósforo | Cuerpo **gris niebla** mate, metal cromado satinado, teclas grises y **grabar en rojo**, pantalla de cristal líquido reflectante |
| **Web** | Fondo casi negro cálido, texto hueso, acento naranja | Fondo **verde oliva oscuro** (los olivares del Bajo Cinca), texto crema, acento terracota | Fondo gris muy claro, texto grafito, acento rojo |
| **Tipografías candidatas** | Grotesca de ancho variable (Archivo) + mono (Geist Mono) | Serif expresiva (Fraunces) + mono (Geist Mono) | Grotesca neutra (Hanken Grotesk) + mono (Geist Mono) |
| **Disco** | Aluminio con anillo de luz | Cerámica esmaltada con anillo de latón | Goma negra con marcas blancas |
| **Riesgo** | Puede quedar frío | Hay que lograr que la cerámica parezca real en 3D | Puede quedar demasiado neutro |
