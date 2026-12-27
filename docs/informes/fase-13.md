# Informe: Fase 13 (mejoras)

- **Rama:** `fase-13-mejoras` (desde el `main` local, `de6804e`), en su propio worktree (`../torno-fase-13`)
- **Fecha:** del 2026-12-22 al 2026-12-24; publicada el 2026-12-26
- **Estado:** revisada y corregida, y junta con la fase 12 en esta misma rama desde el 24-12 (§6, «Las dos fases juntas»). **Publicadas las dos el 26-12 como 1.3.0,** con el OK de Iván: fusión y etiqueta `v1.3.0` en `36f43ed` (§6, «La publicación»). Después, un arreglo aparte, publicado el 27-12 como 1.3.1: «Arreglo tras publicar», al final

## 0. Plan de la fase

**Encargo** (bloque I, la sesión de estrategia, de parte de Iván: «haz mejoras en la aplicación»): seis entregas, de la 13.a a la 13.f, en paralelo con la fase 12. **Sin fusionar, sin push y sin etiqueta.** No se toca `src/app/audio/`, `src/app/instrument/menu.ts` ni el formato `.torno`. TAPE no se abre y `../ivan-chesa.es` no se toca. Iván ha pedido esfuerzo máximo.

**Orden de trabajo.** Primero los puertos (parte de 13.e), para que las tres sesiones puedan lanzar el e2e a la vez. Después, la guía, el aparato, la instalación, la accesibilidad, los cabos sueltos y el cierre. Cada entrega, con sus pruebas y sus commits.

| Entrega | Cómo |
|---|---|
| **13.a · «Tu primer bucle»** | La máquina de pasos, en `instrument/` (TS puro, probada en Node): mira el estado del instrumento y el del audio y dice en qué paso está, qué control toca y si ya se ha hecho. El componente, en el trozo diferido del instrumento, común al 3D y al plato, en su propia fila debajo de la lectura. El control del paso, con el anillo de luz de «Ver en el instrumento». La preferencia, en `localStorage` (`torno.guia`). |
| **13.b · El aparato, más nítido** | Se mide antes con la GPU de verdad (VRAM, FPS y coste por fotograma, por nivel y densidad) y se elige con las cifras. El vinilo y la pantalla: qué refleja cada uno en cada encuadre y corregirlo en el material o en la luz, sin retoques por pantalla. El estado, con una letra que se lea en «Controles». Un encuadre de cerca del motor para las imágenes de detalle. |
| **13.c · Instalable y sin conexión** | `@angular/service-worker`, con su manifiesto y sus iconos. El `ngsw.json` se calcula **después** de `scripts/pages.mjs`, que cambia el HTML. La prueba que decide: dos builds seguidos y una versión instalada que pasa de uno a otro. Si no se puede garantizar, queda documentado y fuera (condición de parada del plan). |
| **13.d · Accesibilidad** | Las etiquetas de los iconos (WCAG 1.4.13), `forced-colors`, el diagrama de las capas y la franja de lectura en ventanas bajas: primero comprobar qué sigue pasando con «Marfil». |
| **13.e · Cabos sueltos** | `/img/*` con hash o revalidadas, `verify-pages` comparándolas con el build, y §9 al día. |
| **13.f · Cierre** | Capturas antes y después, revisión independiente, `npm run check`, e2e entero, Lighthouse frente a `main`, DIARIO y la propuesta de versión. |

**Medidas de partida** (build de `de6804e`, el de `main`):

- `npm run check` en verde. JS inicial 328,6 kB en `/` (**1,4 kB hasta el aviso de 330**: la guía y el registro del *service worker* van en trozos diferidos), 308,1 en `/404` y 325,6 en `/sobre-el-proyecto`; chunk 3D 669,1 kB; primera visita 536,4 kB sin el 3D.
- El aparato, con Chromium y la GPU de verdad (RTX 3060, 144 Hz), a 1440 × 900 (caja de 637 × 510 px):

| Densidad | Nivel | Lienzo | Suavizado | VRAM |
|---|---|---|---|---|
| 1 | alta · media · baja | 637 × 509 | sí | 44,5 · 26,8 · 23,3 MB |
| 1,5 | alta | 956 × 764 | **no** | 40,5 MB |
| 1,5 | media | 956 × 764 | **no** | 22,7 MB |
| 1,5 | baja | 796 × 637 | sí | 30,3 MB |
| 2 | alta | 1274 × 1019 | **no** | 47,0 MB |
| 2 | media | 956 × 764 | **no** | 22,7 MB |
| 2 | baja | 796 × 637 | sí | 30,3 MB |

  Todas, a 144 fps (el tope del monitor). La VRAM, como la daba el panel, sin la profundidad del entorno: en §6 va sumada. El nivel bajo ya se suaviza a cualquier densidad, porque su densidad tiene el techo en 1,25; los dentados son de los niveles alto y medio.
- **La franja de lectura en ventanas bajas ya no pisa ninguna tecla:** 0 px a 1024 × 515, 1280 × 515 y 1280 × 540 en los tres encuadres. Lo arregló D-11.23 al darle su propia fila; la nota de la revisión de la fase 11 es de antes. Falta la prueba que lo vigile.
- **Lighthouse** en el móvil (tres pasadas, la mediana, en este equipo): `/` 95 · 100 · 100, con LCP 2,51 s y CLS 0,001; `/sobre-el-proyecto` 96 · 100 · 100, con LCP 2,22 s y CLS 0,0003. El LCP de `/` está en el límite de §5 (2,5 s) antes de tocar nada: las tres pasadas dan 2,40, 2,51 y 2,53 s (en el CI, 2,03).
- El «antes» en capturas: `img/fase-13/antes/`.

**Riesgos** (los del plan, y cómo se cubren):
- **El *service worker*** puede dejar a alguien con una versión vieja: la prueba de los dos builds va antes que nada de su interfaz.
- **El suavizado a 2×** puede no caber en §5: el presupuesto depende del tamaño del lienzo y no solo de la densidad, así que se mide también a pantalla completa.
- **La guía, pesada:** cinco pasos de una o dos líneas, que se saltan con una pulsación. Y no puede mover nada al llegar: su sitio se reserva desde el primer pintado, y solo en la primera visita. (La reserva se quitaba un tic antes de tiempo y la página saltaba: lo encontró la revisión, #1.)
- **Conflictos con la fase 12:** los textos nuevos, en archivos nuevos; `session.store.ts`, `DIARIO`, `PLAN` y `PENDIENTES`, tocados lo mínimo.

**Skills consultadas:** se listan en §5, con para qué ha servido cada una. `micro-interaction` no está instalada (ni en `.claude/skills` ni en `~/.claude`).

## 1. Resumen

Cinco mejoras, sin tocar el audio:

- **Quien llega por primera vez tiene una guía de cinco pasos,** «Tu primer bucle». Señala el control de cada paso, avanza sola con el gesto, se salta y se cierra, y no vuelve a salir.
- **El aparato se ve más nítido.** Los cantos, lisos a cualquier densidad y también a pantalla completa; el vinilo, igual de negro en el móvil que en el escritorio; y en «Controles», el estado se lee en la propia pantalla del aparato, que en el escritorio se ve entero.
- **Torno se instala y se toca sin conexión,** y avisa cuando hay una versión nueva. La condición de parada del plan **no se ha dado**: una publicación llega siempre a quien ya lo tenía, comprobado con cuatro publicaciones seguidas de builds de verdad (§6).
- **Se puede usar con los temas de contraste de Windows,** donde antes desaparecían los botones, el disco y las teclas del plato, y las etiquetas de los iconos se cierran con Escape.
- **Las imágenes de la web llevan el hash en el nombre:** al volver a renderizarlas ya no hay que acordarse de cambiar nada.

De paso ha salido y se ha arreglado un fallo que ya estaba en la versión publicada: en el plato HTML, con el dedo, los diales de las capas se soltaban solos a los 22 px (D-13.6).

La rama lleva dentro la 1.2.1 (`b8f7c91` y `3ec3252`), que se publicó con la fase empezada.

## 2. Criterios de aceptación

| Criterio | ✅/❌ | Evidencia |
|---|---|---|
| La guía: se completa con ratón, con dedo y con teclado; se salta y no vuelve; nunca suena nada sin un gesto (e2e); axe sin violaciones | ✅ | `e2e/first-loop.spec.ts`, en `ng serve` y en el build: «con el ratón, los cinco pasos; al final se cierra y no vuelve», «con el dedo, los cinco pasos», «con el teclado, los cinco pasos», «se salta con una pulsación por paso, sin que suene nada, y no vuelve» y axe con la guía a la vista. En el 3D, «la primera visita, en 3D» (`e2e/stage.spec.ts`). Los pasos, en `guia-pasos-1440.jpg`, `guia-pasos-375.jpg` y `guia-pasos-plato.jpg` |
| El aparato a 1,5× y a 2×, antes y después, con capturas; memoria de vídeo y FPS medidos por nivel, dentro de §5 | ✅ | `antes/` y `despues/`, `aparato-*-1,5x.jpg` y `aparato-*-2x.jpg`, y los cantos ampliados en `cantos-1,5x.png` y, a pantalla completa, en `cantos-completa.png`. A 1,5× y 2×, 68,5 y 94,5 MB en el nivel alto (≤ 96) y 34,5 MB en el bajo (≤ 48), a la frecuencia de la pantalla (144 Hz) en los tres niveles. A pantalla completa, 95,9 MB como mucho en el nivel alto, también en un 4K y en un 5K; en el bajo solo se pasa un 4K al 100 % (50,6, para 48): §6. Lo vigilan «el aparato se pinta a esa densidad, suavizado y sin pasarse de la memoria de vídeo» y «a pantalla completa, a 2×» |
| Instalado y sin red: la portada carga, el 3D sale y se puede tocar y grabar (e2e sin conexión). Tras un build nuevo, la versión instalada se actualiza | ✅ | `e2e/offline.spec.ts`: «sin red: la portada, el 3D, tocar, grabar y la otra página» y «una versión nueva llega a la primera a quien ya lo tenía, y también sin red». Además, cuatro publicaciones seguidas con builds de verdad, incluida la vuelta atrás a la 1.2: §6 |
| 0 cookies y 0 peticiones a terceros; los presupuestos de §5, sin cambios | ✅ | «0 cookies y 0 peticiones a terceros, recorrida entera» en las tres rutas (`e2e/static.spec.ts`). Los límites de §5 y de `check-bundles` son los mismos, y se cumplen. Con un matiz: en este equipo, el LCP de `/` en Lighthouse está justo en el límite, igual con `main` que con la rama (2,50 s, para 2,5): §6 |
| `npm run check` y el e2e entero, en verde | ✅ | 732 pruebas en Node, 118 en Angular y 276 e2e: §6 |

## 3. Tareas del plan

| Tarea | Estado | Notas |
|---|---|---|
| 13.a · «Tu primer bucle» | hecha | los pasos, `90aa7e6`; el 3D y el plato, `707807b`; las pruebas, `9ec023e` |
| 13.b · El aparato, más nítido | hecha | el suavizado, `7c192d5` y, a pantalla completa, `06b82cf` y `9793e84`; el vinilo, la pantalla y «Controles», `b9845fa`, `24c0ea4`, `2126c12` y `d5971f8`; las imágenes, `338b89d` |
| 13.c · Instalable y sin conexión | hecha | el build, `123f3af`; la aplicación, `d804fcd`; las pruebas, `43607f9` y `9996ef0` |
| 13.d · Accesibilidad pendiente | hecha | las etiquetas, `c3705ab`; los colores forzados, `785cbe9`; las pruebas, `d17e61d`. El diagrama de las capas no necesita cambios (§4) y la franja de lectura ya no pisaba nada: ahora lo vigila un e2e |
| 13.e · Cabos sueltos | hecha | los puertos, `9cdbfb3`; las imágenes con hash y `verify-pages`, `82bf3ce`; §9, `70b88b1` |
| 13.f · Cierre | hecha | las comprobaciones y las capturas (§6 y §7); las revisiones independientes y sus respuestas, al final de este informe |

## 4. Desviaciones del plan y motivo

- **«Controles» ya no enseña el aparato entero en el móvil.** Para que el estado se lea en su pantalla, la cámara se acerca: fuera quedan los diales de las capas 1 y 2 y el botón de reposo, que siguen en «Completo» (y los diales, en «Capas»). Ahí lo que lo corta es el borde de la pantalla. En el escritorio, y en cualquier ventana donde el lienzo no llegue de lado a lado, el aparato sale entero, con los doce controles (D-13.9).
- **A pantalla completa, en una pantalla grande, el aparato se pinta por franjas** (D-13.7). El MSAA de la página no cabe de una vez en §5; por franjas sí, con todos los píxeles y la misma imagen. Frente a la 1.2.1 (§6):
  - a 1,5× y a 2×, donde no se suavizaba nada, los cantos salen lisos, hasta en un 5K;
  - en un monitor de 1440p o 4K al 100 o al 125 %, se ve igual y gasta menos: de 81,5 a 94,3 MB, y antes de 101,5 a 207,1.

  Quedan dos excepciones. En el nivel bajo, un 4K al 100 % gasta 50,6 MB, para 48 (en la 1.2.1, unos 183). Y en un 6K se pinta el 83 % de los píxeles de ancho.
- **El diagrama de las capas (§9, n.º 8) no se toca.** Era de «Barro», con anillos de colores. En «Marfil» cada fila lleva su número y su nombre, y las cuatro ondas son del mismo tono: ya no depende del color.
- **La guía la verá una vez quien ya usaba la 1.2.** No hay forma de saber que no es su primera visita sin mirar el autoguardado, y se cierra con una pulsación.
- **El *service worker* hace dos cosas por su cuenta que no se pueden configurar,** y conviene saberlas porque §5 pide «0 peticiones de red al grabar»: el navegador y él miran de vez en cuando si hay versión nueva, con peticiones sin ningún dato al propio sitio, y eso puede coincidir con una toma. En la primera visita, además, baja la copia para tocar sin red cuando lleva 5 s sin peticiones, o a los 30 como mucho: quien graba enseguida la tiene dentro de la toma (revisión, #2). La toma sale bien y son archivos de la propia web, sin ningún dato. Grabar, guardar y exportar siguen sin pedir nada por su cuenta (el e2e de siempre, con el *service worker* apagado, y uno nuevo con él: «con la web ya guardada, grabar no pide nada»). Medido en §6.
- **Sin red quedan dos casos raros** (revisión, #5), escritos en la cabecera de `scripts/service-worker.mjs`. Con red, en los dos, siempre la versión publicada.
  - Si la descarga de una versión nueva se corta porque se va la red, la web no abre hasta que el navegador para el *service worker* (Chrome, a los 30 s sin usarlo). Después abre la anterior, entera.
  - Si se vuelve a una versión que el navegador aún guarda, sin red se sigue abriendo la retirada durante un par de visitas.
- **Las etiquetas de la barra del instrumento salen siempre por encima.** En esta fase salían por debajo con la barra en tres filas, para no tapar los encuadres. Con la barra de la fase 12 las opciones van en la primera fila y es al revés (§6).
- **`session.store.ts` tiene un método más** (`saveNow`: autoguardar ya y decir si se ha podido). Lo usa «Recargar». Es el único archivo del estado que se toca, y la fase 12 también lo tocará.
- **Los e2e de siempre van como una visita repetida** (`torno.guia` ya puesta). La primera visita tiene los suyos (`e2e/first-loop.spec.ts`).

## 5. Decisiones técnicas nuevas

**Los puertos y la guía**

- **D-13.1 · Los puertos del e2e y de Lighthouse, por variable de entorno:** `E2E_DEV_PORT`, `E2E_STATIC_PORT` y `LIGHTHOUSE_PORT`. Sin ellas, los de siempre (4317, 4318 y 4319). Esta fase ha usado 4417, 4418 y 4419.
- **D-13.2 · La guía, en su propia fila y en el flujo de la página,** entre la lectura y la barra (en el plato, debajo de la lectura). No tapa nada y el aparato mide lo mismo con ella y sin ella. Su sitio está guardado desde el primer pintado: un *script* en línea de `index.html` mira la preferencia antes de pintar, y el marcador del aparato reserva la altura. La reserva sigue hasta que el instrumento tiene sus datos (`data-llegado`): `@defer` lo inserta un tic antes, y en ese hueco la página encogía y volvía (revisión, #1). *Alternativas:* un globo junto a cada control, que tapa los de al lado y se mueve con la cámara; o dentro de la franja de lectura, que ya dice el estado.
- **D-13.3 · Los pasos, en `instrument/first-loop.ts`** (TS puro). Solo leen el estado del instrumento y del audio: no saben si el gesto se ha hecho con el ratón, el dedo o el teclado, y vale cualquier capa. Lo que ya estaba así al empezar el paso no cuenta. Dentro del paso del sonido, la frase cambia según dónde esté el menú: SONIDO, la familia y el sonido.
- **D-13.4 · El control del paso, con un anillo fijo:** en el 3D, la luz de «Ver en el instrumento»; en el plato, cobalto a trazos, para que no se confunda con el del foco. No parpadea ni late, así que no hay nada que pausar. Si no se ve desde donde está la cámara («Controles» en el móvil, girado o despiezado), la guía lo dice y manda pulsar «Completo» (revisión, #6).
- **D-13.5 · En voz, lo justo.** El paso y la frase van aparte en una región `polite`: si solo cambia la frase, solo se lee ella. La guía es también la descripción del instrumento, que se oye al entrar en él. Al cerrarla, el foco pasa al control que señalaba.
- **D-13.6 · Con el dedo, los diales de las capas del plato se soltaban.** Lo sacó la prueba de la guía con el dedo. La regla que impide que el navegador convierta el arrastre en desplazamiento (`touch-action`) apuntaba a un atributo que Angular no escribe cuando el control va enlazado, así que a los 22 px el gesto se cancelaba. Pasaba en la versión publicada. Ahora la regla apunta a `data-control`, y lo vigila `e2e/instrument.spec.ts`.

**El aparato**

- **D-13.7 · Suavizado siempre, y por franjas si no cabe de una vez.** El MSAA del lienzo se elige al crear el contexto y ya no se puede quitar, y a pantalla completa en una pantalla grande no cabe en §5. Por eso el 3D se pinta en un destino propio, con MSAA de 4 muestras (`scene/output.ts`), y de ahí se copia al lienzo. `canvasPlan` decide cómo con la memoria de lienzo que tiene cada nivel (60,8 MB en alto y en medio, y 36 en bajo):
  - si cabe, de una vez. En la página cabe siempre, y sale igual que con el MSAA del lienzo: 0 píxeles distintos en los tres niveles, a 1× y a 2×;
  - si no, por franjas: se pinta una, se copia, y la siguiente va al mismo sitio. Las justas para que quepa: 2 en un monitor de 1440p, 7 en un 4K al 100 % y 35 en un 5K;
  - si ni con 36 cabe (un 6K), con algo menos de densidad. En una pantalla a 1×, nunca: se vería borroso.

  Cuando los FPS no llegan, el motor baja solo a un nivel que alivie (`lighterQuality`). El bajo, con menos memoria, pintaría en un 4K al 100 % los mismos píxeles en 36 franjas, y ahí se queda en medio (tercera revisión, #11).

  `three` trata ese destino como la pantalla gracias a una marca que usa con WebXR, así que los materiales no cambian. Si una versión futura la quitara, el aparato saldría de otros colores: lo vigila un e2e que los compara con los del póster, celda a celda. También caza una franja fuera de su sitio y una junta mal cosida. *Alternativas,* las dos hechas y medidas en esta fase: bajar la densidad hasta que quepa el MSAA (`7c192d5`), que se veía más borroso que sin suavizar; o un filtro que suaviza los cantos de la imagen ya pintada (FXAA, `30bc923`), que ocupa la tercera parte y emborrona los detalles finos.
- **D-13.8 · El vinilo, en el material y no por pantalla.** Desde arriba, el encuadre del móvil recogía el techo del estudio en el barniz y el disco se veía gris. Ahora refleja poco (`specularIntensity` 0,15 y `clearcoat` 0,1) y la luz que da la pone su color. La pantalla, igual: casi sin reflejos. Las luces no cambian.
- **D-13.9 · De cerca, la pantalla enseña otra cosa.** En «Controles» el pintor escribe dos filas cortas a todo el alto, sin los carriles: la capa con el tempo, y el estado con la toma. Una fila que no cabe se estrecha antes de encogerse (hasta 0,8): la cámara mira la pantalla inclinada y la letra salía más ancha que alta. La cámara, según el sitio:
  - **donde el lienzo no llega a los lados de la pantalla** (el escritorio, también a pantalla completa y en una ventana estrecha; una tableta de 768 px, y el móvil tumbado), el aparato entero con su sombra, de frente y desde arriba (0° y 60°; en la 1.2.1, 14° y 46°). El texto queda horizontal y todo lo alto que cabe;
  - **en el móvil de pie,** de cerca: el panel, el brazo y medio disco. La excepción, un móvil bajo (360 × 740 o 375 × 667, por ejemplo) a pantalla completa y con «Tu primer bucle» abierta: la guía quita alto, el lienzo ya no llega a los lados y sale el aparato entero, con la letra a unos 6,3 px. Al cerrar la guía, vuelve el primer plano.

  Hasta el 24-12, el escritorio también iba de cerca (12° y 50°), y el lienzo cortaba la carcasa en una línea vertical, al lado del titular. Lo vio la sesión de estrategia. *Alternativa:* fundir ese borde con el fondo. No ha hecho falta: con el aparato entero, la letra es más alta que con el corte (a 1440, 11,7 px y 9,6).
- **D-13.10 · Las imágenes de detalle, con su propia vista** (`?captura=1&vista=detalle`), que solo existe para los guiones de imágenes. `noche.webp` no la pinta el motor y no cambia.
- **D-13.11 · Las imágenes de la web se importan desde el código** (`src/images/`, con `with { loader: 'file' }`): el build les pone el hash y las deja en `/media/`, que ya era inmutable. *Alternativas:* la opción `loader` de `angular.json`, que vale para toda una extensión y no se ve en el código; o revalidarlas siempre, que añade una petición por imagen en cada visita. Las direcciones viejas `/img/…` dejan de existir, menos `/img/og.jpg`: la piden las vistas previas ya compartidas, y `_redirects` la lleva a la imagen de ahora (revisión, #7).

**Instalable y sin conexión**

- **D-13.12 · El HTML sale siempre de la red.** Es lo que garantiza que una publicación llega: el *service worker* no guarda páginas, y solo si la red falla sirve una de reserva (`/sin-conexion`), que pinta el navegador. Todo lo demás lleva el hash en el nombre, así que un archivo guardado nunca es de otra versión sin que se note. El coste: unos milisegundos más en cada navegación (§6). *Alternativa:* el modo normal de Angular, que abre la versión guardada y cambia a la nueva en la visita siguiente. Más rápido, pero quien vuelve ve una versión vieja una vez.
- **D-13.13 · Se activa al tocar, no al entrar.** Quien solo mira la web no se descarga nada de más: el *service worker* se registra cuando el audio se pone en marcha, y la copia llega unos segundos después (§4). Si Torno está instalado o el navegador ya lo tenía, al cargar.
- **D-13.14 · Los archivos los lista un guion propio** (`scripts/service-worker.mjs`), después de `scripts/pages.mjs`, que cambia el HTML. El generador de Angular corre antes y habría apuntado unas huellas que ya no valen. El formato es el suyo, y su código (`ngsw-worker.js`), también.
- **D-13.15 · El aviso, solo cuando hace falta:** con la página abierta mientras se publica otra versión, o abierta sin red. No sale mientras se graba o se guarda, ni antes de contestar a «Recuperar la sesión». «Recargar» autoguarda antes, y si no puede, no recarga. «Ahora no» vale para esa versión.
- **D-13.16 · Se puede retirar.** Si algún día se publica sin `ngsw.json`, o se vuelve a la 1.2, el que haya instalado borra lo suyo y se da de baja solo en la siguiente visita. Está probado con e2e y con builds de verdad.
- **D-13.17 · Instalado, se abre en el aparato** (`start_url: "/#instrumento"`) y el 3D llega sin esperar a un gesto. Los iconos los renderiza `scripts/render-icons.mjs` a partir del favicon. El manifiesto va declarado en el HTML, aunque a Lighthouse le cueste una décima (§6). No hay botón de «Instalar» en la web: lo ofrece el navegador, y la pregunta frecuente dice dónde.

**Accesibilidad**

- **D-13.18 · Las etiquetas de los iconos, con CSS y una tecla.** La etiqueta ya era parte del botón: basta con que mantenga el puntero y con un puente invisible en el hueco que los separa. Escape la calla en ese botón hasta que el puntero o el foco vuelvan a entrar (`core/icon-tips.ts`, 27 líneas). Ninguna tapa otro botón ni enlace. *Alternativa:* `popover="hint"`, que aún no está en todos los navegadores de §5.
- **D-13.19 · Con los colores forzados, contornos y colores del sistema,** sin una hoja aparte: lo que no tenía filo lleva uno, lo pulsado va en `SelectedItem` y el plato se dibuja a línea. axe no entiende este modo (mezcla los colores del sistema con los fondos de la hoja de estilos, y da contrastes que no son), así que lo comprueban un e2e propio, con tema oscuro y claro, y las capturas.
- **D-13.20 · Los textos de la «Anatomía» viajan con ella.** La portada solo necesita el titular para reservar el sitio. Son 1,5 kB menos en el JS inicial, que compensan lo que ha entrado.

**Skills consultadas:** `design:ux-copy`, `frontend-design` y `taste-skill` para la guía y sus textos; `threejs-performance`, `threejs-materials` y `threejs-lighting` para el aparato; `design:accessibility-review`, `web-design-guidelines` y `accessible-animation` para la accesibilidad; `modern-web-guidance` para las etiquetas, los colores forzados y la instalación; `cloudflare:web-perf` para comparar la carga con la de `main`; `webapp-testing` para los e2e. `micro-interaction` no está instalada (ni en `.claude/skills` ni en `~/.claude`).

## 6. Salida de los checks

**`npm run check`**, con el código final (sus cuatro partes por separado, para no cargar más el equipo):

```
✔ lint         ng lint y Prettier, sin avisos
✔ test         Node: 50 archivos, 732 pruebas · Angular: 17 archivos, 118 pruebas
✔ build        4 páginas (CSP con 4 hashes) · 8 @font-face · caché comprobada en 53 archivos
               39 archivos en ngsw.json (1,63 MB)
✔ presupuestos JS inicial 328,7 (/) · 326,3 (/sobre-el-proyecto) · 308,7 kB (/404)
               primera visita 541,6 · 460,8 · 425,7 kB · chunk 3D 674 kB · fuentes 74,3 kB
```

**El e2e entero**, por proyectos y con los puertos de esta fase. El 3D, por software, como en el CI:

| Proyecto | Pasan | Se saltan a propósito | Fallan |
|---|---|---|---|
| `estatico` y `webkit` | 118 | 0 | 0 |
| `dev` | 69 | 0 | 0 |
| `escena-estatico` (con `offline.spec.ts`) | 55 | 4 | 0 |
| `escena-dev` | 34 | 14 | 0 |
| **Total** | **276** | **18** | **0** |

Las 18 que se saltan en un servidor corren en el otro. Una de `estatico` falló a la primera, y era la prueba, de la fase 11: cambiaba el ancho de la ventana con la página abierta y contaba con que el tabulador siguiera las filas de la cabecera. Chrome 156 a veces deja de hacerlo ahí y va por el orden del HTML, que ya se aceptaba; al cargar la página las sigue siempre (576 recorridos de 576). Ahora carga en cada ancho: 90 de 90 (`a06014e`). La regresión visual se ha pasado aparte, comparando los builds de antes y de ahora: §9.

### Los presupuestos de §5

| Presupuesto | Límite | Antes (`de6804e`) | Ahora |
|---|---|---|---|
| JS inicial de `/` · `/sobre-el-proyecto` · `/404` | aviso > 330 kB | 328,6 · 325,6 · 308,1 kB | 328,7 · 326,3 · 308,7 kB |
| Desbloqueo de audio en el inicial | < 2 kB | 1,9 kB | 1,9 kB |
| Chunk 3D | aviso > 800 kB | 669,1 kB | 674 kB |
| Motor de audio | ≤ 60 kB | 25,4 kB | 25,6 kB |
| Worklet · exportación · síntesis | ≤ 60 kB cada uno | 41,0 · 41,9 · 17,4 kB | 41,0 · 41,9 · 17,4 kB |
| Fuentes | ≤ 150 kB | 74,3 kB | 74,3 kB |
| Primera visita a `/`, sin el 3D | ≤ 650 kB | 536,4 kB | 541,6 kB |
| Primera visita a `/`, con el 3D | ≤ 1,5 MB | 1359,4 kB (en la fase 11) | 1390,7 kB |
| VRAM a 1× (alta · media · baja) | ≤ 96 MB alta · ≤ 48 baja | 47,5 · 27,5 · 23,6 MB | 49,9 · 30 · 26,1 MB |
| FPS a 1× (alta · media · baja) | ≥ 55 en el escritorio | 142 · 143,7 · 144,2 | 144 · 143,9 · 144,1 |
| Generación del modelo (con el equipo cargado) | ≤ 150 ms | 150 ms (105–370) | 149 ms (105–218) |
| Tarea más larga al llegar el 3D (con el equipo cargado) | < 200 ms | 110 ms (0–290) | 85 ms (50–257) |
| Reposo | 0 fps | 0 | 0 (`e2e/stage.spec.ts`: «el 3D sigue lo que se toca (pose) sin pintar en reposo») |

**La generación y la tarea más larga** son la mediana, y entre paréntesis de la mejor a la peor, de 20 cargas en frío de cada build, alternadas, con otras sesiones trabajando en el mismo equipo (la CPU, del 34 al 91 % durante las cargas en que se apuntó). Con esa carga las dos versiones rondan el límite y son iguales; la mejor de cada una, también (105 ms). En la fase 11, con el equipo libre, eran 91–109 ms, y esta fase no cambia nada de lo que se genera.

El motor de audio crece 0,2 kB sin que se haya tocado `src/app/audio/`: es la 1.2.1, que llegó con `main`.

### El aparato, por densidad y nivel

Chromium con la GPU de verdad (RTX 3060, pantalla de 144 Hz), a 1440 × 900, con la caja de 637 × 510 px. FPS, durante 5 s pintando seguido.

| Densidad | Nivel | Antes: lienzo · suavizado · VRAM · FPS | Ahora: lienzo · suavizado · VRAM · FPS |
|---|---|---|---|
| 1× | alta | 637 × 509 · sí · 47,5 MB · 142 | igual · sí · 49,9 MB · 144 |
| 1× | media | 637 × 509 · sí · 27,5 MB · 143,7 | igual · sí · 30 MB · 143,9 |
| 1× | baja | 637 × 509 · sí · 23,6 MB · 144,2 | igual · sí · 26,1 MB · 144,1 |
| 1,5× | alta | 956 × 764 · **no** · 43,5 MB · 144 | igual · **sí** · 68,5 MB · 143,9 |
| 1,5× | media | 956 × 764 · **no** · 23,5 MB · 144 | igual · **sí** · 48,6 MB · 144,1 |
| 1,5× | baja | 796 × 637 · sí · 30,6 MB · 144 | igual · sí · 34,5 MB · 144,1 |
| 2× | alta | 1274 × 1019 · **no** · 50 MB · 144 | igual · **sí** · 94,5 MB · 143,9 |
| 2× | media | 956 × 764 · **no** · 23,5 MB · 144 | igual · **sí** · 48,6 MB · 144 |
| 2× | baja | 796 × 637 · sí · 30,6 MB · 144 | igual · sí · 34,5 MB · 143,9 |

El percentil 95 del fotograma, de 7,0 a 7,1 ms en los nueve casos. La memoria cuenta el destino propio: 8 bytes por píxel del lienzo y 40 por píxel de la franja, que en la página es el lienzo entero; el lienzo de antes, 40 con MSAA y 12 sin él. Y en las dos columnas va sumada la profundidad del entorno, que el panel no contaba hasta la tercera revisión (#12): 3 MB en alto, 0,75 en medio y 0,3 en bajo.

**Lo que cuesta.** Sin el tope de la pantalla, un fotograma entero de la página tarda de 0,8 a 1,5 ms con el motor de antes y de 0,9 a 1,4 con el de ahora; por software, como en un equipo sin tarjeta gráfica, entre un 1 y un 2 % más. A pantalla completa, de 1,8 a unos 4 ms, y en la 1.2.1 de 1,2 a 2,3: las piezas que caen en varias franjas se pintan varias veces. Un fotograma a 144 Hz dura 7. Por software en 1440p, lo mismo que antes: 578 ms, y 572 en la 1.2.1.

**A pantalla completa** (nivel alto). «Parecido», de 0 a 1: cuánto se parecen los detalles finos a los de la imagen ideal, pintada con 16 veces más muestras (la correlación de lo que queda al quitar un desenfoque).

| Pantalla | Aparato, en px CSS | La 1.2.1: suavizado · VRAM · parecido | Ahora, siempre con MSAA: franjas · VRAM · FPS · parecido |
|---|---|---|---|
| 1080p al 100 % | 1171 × 937 | MSAA · 77 MB · 0,93 | 1 · 85,3 MB · 144 · 0,93 |
| 1440p al 100 % | 1474 × 1180 | MSAA · **101,5 MB** · 0,93 | 2 · 81,5 MB · 144 · 0,93 |
| 1440p al 125 % | 1261 × 1009 | MSAA · **110,9 MB** · 0,93 | 2 · 88,3 MB · 144 · 0,93 |
| 4K al 100 % | 2374 × 1900 | MSAA · **207,1 MB** · 0,94 | 7 · 94,3 MB · 144 · 0,94 |
| 4K al 125 % | 1834 × 1468 | MSAA · **195,5 MB** · 0,93 | 6 · 93,9 MB · 144 · 0,93 |
| 4K al 150 % | 1474 × 1180 | sin suavizar · 79,9 MB · 0,83 | 5 · 94,8 MB · 144 · 0,93 |
| 4K al 200 % | 1171 × 937 | sin suavizar · 85,3 MB · 0,80 | 7 · 92,5 MB · 144 · 0,93 |
| Portátil de 1440 × 900 a 2× | 946 × 757 | sin suavizar · 67,9 MB · 0,83 | 3 · 93,5 MB · 143,8 · 0,94 |
| MacBook Pro de 16″ (1728 × 1117 a 2×) | 1218 × 974 | sin suavizar · 89,4 MB · 0,82 | 8 · 94 MB · 143,4 · 0,93 |
| iMac de 24″ (2240 × 1260 a 2×) | 1396 × 1117 | sin suavizar · **106,5 MB** · 0,83 | 19 · 95,3 MB · 142,8 · 0,93 |
| 5K (2560 × 1440 a 2×) | 1474 × 1180 | sin suavizar · **114,7 MB** · 0,82 | 35 · 95,8 MB · 139,4 · 0,94 |

- **Con todos los píxeles de la pantalla en las once,** hasta 2 por píxel CSS. Donde antes no se suavizaba, el error cuadrático medio baja a la mitad o menos: en el portátil a 2×, de 3,4 a 1,7 (sobre 255); en el iMac, de 2,9 a 1,3.
- **Las franjas no se notan.** La misma escena, pintada de una vez y en 2, 3, 5, 7, 8, 10, 16 y 30 franjas: como mucho, 3 píxeles de 1,86 millones cambian más de 8 niveles, y en total cambia un 0,21 %. La tercera revisión lo repitió en 436 comparaciones, con otros encuadres, otras densidades y alturas impares: lo peor, 85 píxeles de 3,9 millones, lejos de las juntas.
- **En el nivel bajo,** un iPad a pantalla completa gasta de 35,2 a 46,7 MB, según el modelo y cómo se sujete, para 48. Un 4K al 100 % se queda en 50,6 con las 36 franjas: casi todo es ya el propio lienzo, y pintar menos píxeles a 1× se vería borroso.
- **Los FPS, en este equipo** (RTX 3060, 144 Hz). No hay un Mac ni un iPad para medirlo: en sus tarjetas, cada franja es una pasada más. Si no llegara a 50 fps, el motor baja solo al nivel medio, que en un iMac son 4 franjas en vez de 19 y poco más de la mitad de los píxeles.
- **Bajar de nivel alivia,** y donde no, no se baja (tercera revisión, #11). En un 4K al 100 %, con la CPU seis veces más lenta y el equipo ocupado por otras sesiones: antes acababa en el nivel bajo, con 32 franjas y de 4 a 9 fps; ahora se queda en el medio, con 7 y de 11 a 20. Lo que tarda un fotograma sin tarjeta gráfica, en alto, medio y bajo:
  - 4K al 100 %: 1,48 · 1,22 · 1,28 s. Se queda en medio;
  - 4K al 150 %: 1,54 · 1,24 · 0,75 s. Baja hasta el bajo;
  - 1080p: 0,51 · 0,42 · 0,39 s, y 1440p: 0,67 · 0,59 · 0,54 s. Se quedan en medio: el bajo ahorraría un 7 u 8 % y se vería peor.
- Los recortes, en `cantos-completa.png` (§7).

**El vinilo**, luminancia mediana del disco en la captura (0 es negro y 255, blanco), medida otra vez el 24-12 con el mismo guion en las dos versiones:

| Encuadre | Antes | Ahora |
|---|---|---|
| «Completo», 1440 px | 22 | 19 |
| «Completo», 375 px | **85** | 31 |
| «Controles», 1440 px | 36 | 28 |
| «Controles», 375 px | **84** | 34 |

**La pantalla en «Controles»,** sonando. El alto de la letra del estado, en px CSS (`screenFontPx`, del panel del motor):

| Ventana | Lienzo | La 1.2.1 | Ahora |
|---|---|---|---|
| 1024 × 768 | 531 × 425 | 3,7 | 9,8 |
| 1440 × 900 | 637 × 509 | 4,5 | 11,7 |
| 1920 × 1080 | 615 × 492 | 4,3 | 11,3 |
| Pantalla completa, 1440 × 900 | 946 × 757 | 6,6 | 17,4 |
| Pantalla completa, 1920 × 1080 | 1171 × 937 | 8,2 | 21,5 |
| Móvil tumbado, 844 × 390 | 448 × 358 | 3,2 | 8,2 |
| Móvil, 360 · 375 · 390 | cuadrado | 3,1 · 3,2 · 3,4 | 9,5 · 9,9 · 10,3 |

- Hasta el 24-12, este informe decía 11,5 px a 1440 y de 8,4 a 8,8 a 375: era el ancho de la letra. De alto eran 9,6 y 7,9.
- La tabla es con «90 BPM» y «TOMA LIBRE». Una fila más larga se encoge, pero no se corta: con «TOMA DE 2 COMPASES», 8,8 px a 1440 y 7,4 a 375 (10,3 y 8,7 en pausa). Con la capa en silencio, la fila de la capa baja a 7,7 y 6,5, y con un nombre largo, a 6,9 y 5,8; la del estado no cambia. Todo está también en la lectura de debajo.
- `screenFontPx` mide desde ahora la fila más pequeña; antes, solo la primera.
- **Las teclas,** a 1440, algo más bajas que en la 1.2.1 (52 × 39 px, y antes 54 × 44), porque desde arriba no se les ve el frente. El dial, algo mayor (73 × 63, y antes 73 × 53). A 375, las teclas crecen: de 32 × 29 a 44 × 40. Las zonas de toque siguen siendo de 44 px como poco.
- **La carcasa cabe en el lienzo** en las 25 ventanas y pantallas completas probadas donde no llega de lado a lado, de 568 × 320 a 2560 × 1440, y en las 464 de la cuarta revisión. Lo vigilan una prueba de geometría (`projection.spec.ts`: todos los vértices del aparato y su sombra, en 13 lienzos) y otra en el navegador, que mira los bordes de la captura (`stage.spec.ts`: 700 × 600, 1024, 1440, 1920 y pantalla completa). La del navegador falla con el build de antes.

**La lectura, en ventanas bajas,** no pisa ninguna pieza: a 1280 × 515, 1024 × 515 y 1366 × 600 quedan 107 px libres en «Completo», 95 en «Capas» y 65 en «Controles».

### Cuatro publicaciones seguidas

Builds de verdad, servidos en el mismo sitio, con un navegador que ya había entrado (el plato HTML, en `localhost`):

| Publicación | Qué versión ve quien vuelve | *Service worker* · archivos guardados | Lo que baja la visita |
|---|---|---|---|
| 1. La 1.2 | 1.2 | 0 · 0 | 708 kB |
| 2. Sale esta rama y vuelve | la nueva | 0 · 0 | 599 kB |
| … y toca | la nueva | 1 · 39 | 1029 kB más (413 con gzip) |
| 3. Sale otra versión y vuelve | **la siguiente, a la primera y sin aviso** | 1 · 39 | 1125 kB |
| … y vuelve otra vez | la siguiente | 1 · 39 | 94 kB |
| 4. Se deshace todo: se publica la 1.2 | **la 1.2, a la primera** | 0 · 0: se retira solo | 87 kB |

**Por qué se puede garantizar que una publicación llega:** el HTML sale siempre de la red; todo lo demás lleva el hash en el nombre; `ngsw.json` y `ngsw-worker.js` se piden sin caché, y si `ngsw.json` desaparece, el que haya instalado se borra y se da de baja solo.

**Lo que cuesta:**
- Quien solo mira la web no se descarga nada de más. Al tocar, con el 3D, 24 peticiones y 420 kB (253 con gzip).
- La navegación, en local (primer byte, mediana de 12 cargas): 3,7 ms sin *service worker*, 10,8 con él en marcha y 29,2 si estaba parado.
- Un cambio de texto cambia 19 de los 39 archivos.

**Lo que hay que saber** (§4): el *service worker* mira si hay versión nueva por su cuenta. En la primera visita, a los 0,5 y a los 1,7 s de reproducir. Al recargar, a los 0,5 y a los 2,5 s, y otra vez unos 5 s después de la última petición. La copia para tocar sin red son 39 archivos y 1,63 MB sin comprimir. Está medido en `localhost`, donde se baja al momento; en producción espera 5 s sin peticiones. En `torno.localhost`, que sigue el camino de producción, al tocar y grabar enseguida en la primera visita caen 17 peticiones dentro de la toma, de 5,6 a 5,9 s (revisión, #2). Al retirarse, si la página se cierra antes de unos 5 s, quedan 1,6 MB que ya nadie lee.

### Lighthouse frente a `main`

En el móvil, alternando los dos builds en el mismo rato, con el equipo cargado por otras sesiones (CPU del 13 al 87 %). Rendimiento, el de la mediana; LCP, la mediana y, entre paréntesis, de la mejor a la peor.

| | `main` (`de6804e`) | Esta rama (`30bc923`) |
|---|---|---|
| **Como en el CI** (HTTP/1.1, 4 pasadas): `/` | 95 · 100 · 100 · LCP 2,50 s (2,48–2,98) | 95 · 100 · 100 · LCP 2,50 s (2,46–2,53) |
| `/sobre-el-proyecto` | 96,5 · 100 · 100 · LCP 2,20 s (2,17–2,60) | 96 · 100 · 100 · LCP 2,32 s (2,24–2,33) |
| **Como en producción** (HTTP/2 y brotli, 3 pasadas): `/` | 98 · LCP 1,98 s (1,98–2,14) | 98 · LCP 1,95 s (las tres) |
| `/sobre-el-proyecto` | 98 · LCP 1,83 s (las tres) | 98 · LCP 1,80 s (1,80–1,83) |

CLS: 0,001 en `/` y 0,0003 en `/sobre-el-proyecto`, en los dos builds. Lighthouse no hace gestos, y el 3D llega con el primero: **en la primera visita, al llegar, la página saltaba** (revisión, #1). El CLS de antes y después de corregirlo, bajando con la rueda, con el ratón o con «Tocar el torno»:

| Ventana | Antes | Ahora |
|---|---|---|
| 1280 × 720 | 0,090–0,148 | 0 (12 de 12 cargas) |
| 1024 × 768 · 1440 × 900 | 0,069 · 0,083 | 0 · 0 |
| 375 × 812 · 320 × 568 · 844 × 390 | — | 0,001 · 0 · 0 |
| 667 × 375 | — | 0,011 (una frase con una línea más) |

**En `/`, lo mismo que `main`; en `/sobre-el-proyecto`, una décima más por HTTP/1.1 y nada por HTTP/2.** Lo que se nota es el manifiesto: el navegador lo pide solo (1,4 kB) antes de acabar de pintar, y Lighthouse lo cuenta en la cadena. En otras seis pasadas, con el build de antes de la revisión, `/` daba 2,52 s con él, 2,41 sin esa línea y 2,48 con `main`. No retrasa lo que se ve, porque no hace falta para pintar nada.

- **En este equipo `/` ya estaba en el límite antes de empezar** (2,51 s de mediana en la medida de partida), así que `npm run lighthouse` puede fallar aquí por unas centésimas, con la rama y con `main`. En el CI, donde se decide, `main` da 2,03 s: hay margen, y habrá que mirarlo en la primera pasada.
- **Se podría ahorrar añadiendo el manifiesto con JavaScript al acabar de cargar, y no se ha hecho.** Firefox en Android lo busca una sola vez, al terminar de leer la página (`ContentDelegateChild`, en su código), y puede no verlo: se perdería la instalación por una cifra de laboratorio.

### Las dos fases juntas

La fase 12 terminó el 24-12 (`fase-12-canciones`, `9d7b019`, y dos commits más solo de documentos). Está traída a esta rama: `cc6c2ea` y `bc5095e`. Con `main` no hay ningún conflicto. **Las cifras de arriba son de la fase 13 sola; las de aquí son las que valen para publicar.**

**Los conflictos,** nueve archivos. En todos se queda lo de las dos fases: `README.md`, `spec-sheet.content.ts`, `faq.content.ts`, `PENDIENTES.md`, `DIARIO.md`, `instrument-notices.ts`, `instrument-stage.ts`, `home-page.ts` (la reserva de la guía va en el bloque de 37,49 rem y la de la barra en el de 29,99) y `tokens.css`. Siete pruebas necesitaban contar con la otra fase; la última, la de los auriculares en `songs.spec.ts`, porque el aviso de versión nueva tiene su propia región de estado.

**Lo que no salía en los conflictos** y se ha corregido:
- **La guía con una canción puesta** (`cfe62b2`). El primer paso prometía una batería que no suena, y en el del brazo mover el filtro de la canción no contaba. Ahora cuenta, y lo dice con un texto nuevo, por revisar (`shape-song` en `first-loop.content.ts`).
- **La etiqueta de «Pantalla completa»** (`17c0640`) tapaba «Capas» y «Controles» en ventanas estrechas: §4.

**Las canciones son las aprobadas.** Exportadas con el código de la unión, los seis WAV son idénticos byte a byte a los que aprobó Iván. Después no se ha tocado `src/app/audio/`.

**Los checks:**

```
✔ lint         ng lint y Prettier, sin avisos
✔ test         Node: 1234 pruebas · canciones enteras: 6 · Angular: 186
✔ build        41 archivos en la copia sin conexión (1,81 MB)
✔ presupuestos JS inicial 329,1 (/) · 327,0 (/sobre-el-proyecto) · 308,9 kB (/404)
               primera visita sin el 3D 545,6 · 462,5 · 426,3 kB · chunk 3D 674,7 kB
               motor 55,8 · síntesis 19,0 · canciones 89,1 (límite 100)
               worklet 59,4 · exportación 59,9 (límite 60)
```

**El e2e entero,** de una vez y sobre el código definitivo (`b297716`), con el 3D por software, como en el CI: **342 pasan, 19 se saltan a propósito y ninguna falla.**

| Proyecto | Pasan | Se saltan a propósito |
|---|---|---|
| `dev` | 100 | 0 |
| `estatico` y `webkit` | 149 | 0 |
| `escena-estatico` (con `offline.spec.ts`) | 58 | 4 |
| `escena-dev` | 35 | 15 |

| | Las dos juntas | Límite |
|---|---|---|
| Primera visita con el 3D | **1,47 MB** | 1,5 |
| VRAM, alta · media · baja (1440×900, densidad 1) | 49,9 · 30,0 · 26,1 MB | 96 en alta, 48 en baja |
| FPS, en los tres niveles | 143–144 (el tope del monitor) | 60 |
| CLS al llegar el 3D, con la rueda (cinco ventanas, seis cargas en cada una) | 0 en 24 cargas y 0,001 en las seis de 375×812 | 0,05 |

**La generación del aparato** ronda su límite (150 ms) en este equipo, igual que antes de las dos fases. Alternando el build de partida y este, en dos tandas de 14 y 24 cargas en frío: 134 y 156 ms de mediana el de partida, 148 y 148 este. Cada carga va de unos 100 a más de 200, con el equipo ocupado por otras tareas, así que la diferencia no dice nada.

**Tres cifras van justas:** el JS inicial de `/` (avisa en 330 kB), la primera visita con el 3D y el *worker* de exportación (0,1 kB). Lo próximo que se añada ahí tendrá que quitar algo antes.

El salto de la portada a unos 950 px que la revisión encontró en la 12 (0,09–0,13 en once de doce cargas) no sale con las dos juntas: 0 en las doce de 940×900 y 960×900. Con la CPU frenada ×4 hay otro, que ya estaba en la 1.2.1, entre 900 y 1023 px. Lo ha medido la sesión de estrategia, en frío y alternando los dos builds: pasan de 0,05 siete de 72 cargas en la 1.2.1 y cinco de 72 aquí. No empeora; va al backlog (PLAN §9).

**La revisión de las dos juntas** (sesión de estrategia, sobre `35e8049`): sin hallazgos que corregir. Lint, las 1234 + 6 + 186 pruebas y los presupuestos, en verde. Del e2e pasan las 342; en su primera tanda fallaron nueve por tiempo, con el equipo ocupado por otra sesión, y pasaron al repetirlas. En el navegador: una canción, la guía hasta el quinto paso, «Controles», el móvil y recuperar la sesión con su canción.

**El CI de la rama** (runs 51986499650 y 51989164483, 26-12). Lighthouse móvil en el CI (mediana de tres): `/` 99 · 100 · 100 con LCP de 1,86 s y `/sobre-el-proyecto` 99 · 100 · 100 con LCP de 1,83 s. En el primero fallaron tres cosas, y ninguna era de la web:
- **Las referencias visuales.** Faltaban las ocho borradas a propósito, y cambia una más, «Detalles» en el móvil: es la misma sección, corrida una fracción de píxel, porque la guía de encima tiene ahora diez entradas. Las nueve las ha escrito el CI y están miradas.
- **La prueba sin conexión** pasaba de su tope de tres minutos con el 3D por software. Ahora son dos: en una llega el 3D, se recupera la sesión y suena; en la otra se graba, en el plato.
- **«Controles» a pantalla completa:** una sola captura pasaba de los 5 s de espera. La espera es ahora de 30, con la misma comprobación.

Con la guía, la lista de canciones y una canción puesta, nada se pisa ni se sale en siete ventanas, de 320×568 a 1440×900.

### La publicación de la 1.3.0 (26-12)

Dos OK de Iván, los dos del 26-12: «Sí, súbela a pruebas», para `main` y la vista previa; y «Bien, publícala», a la pregunta «¿Cómo ha ido la prueba en el iPhone?», para la etiqueta.

- **`main`:** la fusión de `fase-13-mejoras`, con `--no-ff`, en `36f43ed`. La etiqueta `v1.3.0` está en ese mismo commit, el que Iván tenía en la vista previa.
- **En verde:** el CI de `main` ([run 51990929477](https://github.com/IvanChesa/torno/actions/runs/51990929477)), staging ([run 51992821448](https://github.com/IvanChesa/torno/actions/runs/51992821448)) y producción ([run 51998918451](https://github.com/IvanChesa/torno/actions/runs/51998918451)).
- **Lo que se sirve es lo que probó el CI:** con `verify-pages` y el build del CI de `main`, 85 comprobaciones de 85 en la vista previa y 84 de 84 en torno.ivanchesa.com.
- **En Chrome:** en la vista previa, en escritorio y con un móvil simulado, llega el 3D, sale la guía, Candil suena y no hay errores. En producción lo ha mirado la sesión de estrategia: llega el 3D, sale la guía, está «Poner una canción» y no hay errores.
- **En el iPhone,** la respuesta de Iván es la de arriba, sin más datos: ni fps, ni modelo, ni versión de iOS. De las pruebas 27 a 29 y de Android no ha dicho nada (§9).

## 7. Capturas

En `docs/informes/img/fase-13/`:

- **Antes y después** (`antes/` y `despues/`, las mismas 14 con el mismo guion; `antes/` es el build de `de6804e`):
  - el aparato en «Completo» y en «Controles», a 1440 px con densidad 1, 1,5 y 2, y a 375 px;
  - la portada y el plato HTML, a 1440 y a 375 px;
  - la portada y el plato, con los colores forzados de Windows (tema oscuro).
- **«Controles» en la página,** sonando: `pagina-controles-1440.jpg`, `pagina-controles-1024.jpg`, `pagina-controles-1920.jpg` y, a pantalla completa, `pagina-controles-completa-1920.jpg`.
- `cantos-1,5x.png`: los cantos a 1,5×, ampliados cuatro veces. Y `cantos-completa.png`: a pantalla completa, la 1.2.1 y ahora, en un portátil a 2× y en un monitor de 1440p.
- `guia-pasos-1440.jpg`, `guia-pasos-375.jpg` y `guia-pasos-plato.jpg`: la guía, paso a paso.
- `aviso-version-1440.jpg` y `aviso-version-375.jpg`: «Hay una versión nueva».
- `instalada-1280.jpg`: Torno en su propia ventana.
- Las vistas y los encuadres del 3D (`npm run capturas -- --fase=13 --solo=escenario`), en escritorio y en móvil: `escenario-*.jpg` e `instrumento3d-*.jpg`, con sus hojas.
- El GIF del README, grabado otra vez.
- **Las dos fases juntas:** `canciones-*.jpg`, las cinco vistas de las canciones con la barra y los textos definitivos, en escritorio y en móvil.

## 8. Dependencias añadidas

| Paquete | Versión | Motivo | ¿Está en la lista permitida? |
|---|---|---|---|
| `@angular/service-worker` | 22.2.4 | Instalable y sin conexión (13.c) | Sí: es `@angular/*`, y lo pide el plan |

## 9. Pendientes y `TODO(ivan)`

También en `docs/PENDIENTES.md`.
- **Decidido por Iván (23-12): sale junto con la fase 12, en una sola versión.** A «¿Publicamos ya la fase 13 como 1.3.0?» respondió «Con la 12». El orden:
  1. ~~Juntar las dos ramas y probarlas enteras.~~ Hecho el 24-12 (§6).
  2. ~~El OK para fusionar y subirlas a la vista previa.~~ «Sí, súbela a pruebas» (Iván, 26-12).
  3. ~~En la vista previa, la prueba 30 en un iPhone.~~ «Bien, publícala» (Iván, 26-12). Los fps, sin dato, y de las canciones no ha dicho nada aparte.
  4. ~~El OK para publicar.~~ La misma respuesta. Etiqueta `v1.3.0` en `36f43ed`, el commit de la vista previa.
- **TODO(ivan): los textos nuevos**, con `reviewed: false`: la guía (`first-loop.content.ts`, también la frase del brazo con una canción puesta), el aviso de versión nueva (`update.content.ts`) y dos preguntas de la portada (`faq.content.ts`).
- **TODO(ivan): en tus móviles**, las pruebas 27 a 29 de `docs/PRUEBAS-MOVIL.md` (la guía con el dedo, instalar Torno y abrirlo en modo avión), la 30 en un Android, y otra vez la 20 (el vinilo, negro). Los FPS (la 15), sin dato en ningún móvil. Ya valen en la web publicada.
- ~~El primer CI.~~ Hecho el 26-12 (§6): nueve referencias visuales, no ocho, y el LCP de `/`, 1,86 s (2,03 en la 1.2.1).
- **Safari de verdad:** Iván lo ha probado en su iPhone el 26-12 y ha dicho «Bien», sin cifras. Aquí no se puede comprobar. El 3D se pinta ahora en un lienzo sin `antialias` en todos los dispositivos. **En el iPhone es nuevo:** va en el nivel bajo, a 1,25×, y ahí la 1.2.1 usaba el `antialias` del lienzo, así que las pruebas de noviembre no valen para esto (revisión, #8).
  - El WebKit de Playwright para Windows enseña esos lienzos con un fotograma de retraso: el aparato sale en blanco hasta que algo se mueve. Le pasa a una página mínima sin `three`, y a la 1.2.1 a 2×. Lo que se pinta en el lienzo es lo mismo que en Chrome (error medio de 0,5 sobre 255).
  - Según el código de WebKit, el fallo es de la parte que usan Windows y Linux, y se corrigió el 1 de octubre. Safari usa otra que no lo tiene. Pero eso es leerlo, no verlo: por eso la prueba 30.
  - Si en algún iPhone saliera en blanco, hay un arreglo de una línea: `preserveDrawingBuffer: true` al crear el contexto (`scene/engine.ts`). En ese WebKit lo arregla, y en este equipo no cuesta FPS.
- ~~A pantalla completa no se ven la chuleta de «Atajos» ni los avisos.~~ Arreglado el 27-12, después de publicar: «Arreglo tras publicar», al final.
- **«Capas», en el escritorio, sigue siendo un primer plano que el lienzo corta** por la izquierda, por la derecha y por abajo. El encuadre es el de la 1.2.1, sin ningún cambio. Se vio al arreglar «Controles» y no se ha tocado: si también ahí parece un fallo, es otra decisión.

## 10. Propuestas de cambio al plan

- **La versión: 1.3.0, una sola para las dos fases** (Iván, 23-12). El plan guardaba la 1.4.0 para la segunda (§6, «En paralelo»). El `CHANGELOG` tiene una sola entrada para las dos.
- ~~La chuleta y los avisos a pantalla completa: una tarea corta, aparte.~~ Hecha el 27-12 («Arreglo tras publicar»).
- **Un matiz en §5:** donde dice «0 peticiones de red al grabar, guardar o exportar (e2e)», añadir «con la web ya guardada». En la primera visita, la copia para tocar sin red puede bajarse durante una toma (§4).

## 11. Cómo probarlo

```
cd "../torno-fase-13"
npm run build
node scripts/serve-pages.mjs --port 4418
```

Abre `http://localhost:4418` en una ventana de incógnito:
1. **La guía:** sale debajo de la lectura. Sigue los cinco pasos, o ciérrala y recarga: no vuelve. Se relanza en «Atajos» (la tecla `?`).
2. **El aparato:** pon Windows al 150 % y mira los cantos, en la página y a pantalla completa. Pulsa «Controles» y reproduce: el aparato sale entero y el estado se lee en la pantalla ámbar.
3. **Instalarlo** (en una ventana normal, no de incógnito): el icono de instalar está en la barra de direcciones de Chrome. Ábrelo desde su icono, pulsa reproducir, espera medio minuto, para el servidor y vuelve a abrirlo: sigue funcionando.
4. **El contraste forzado:** Windows, Configuración → Accesibilidad → Temas de contraste.
5. **Las etiquetas:** pasa el ratón por el icono de pantalla completa y pulsa Escape.

---

## Respuesta a la revisión

`docs/revisiones/fase-13.md`: CAMBIOS NECESARIOS, sin Bloqueantes (1 Importante, 3 Menores y 3 Sugerencias). Los siete, corregidos.

| # | Severidad | Respuesta |
|---|---|---|
| 1 | Importante | **Corregido** (`16c3731`), con otra regla que cubre más. La reserva de la portada sigue puesta hasta que el instrumento tiene sus datos (`data-llegado`), así que no falta ni la fila de la guía, ni la línea del autoguardado, ni el póster. El e2e llega con la rueda y mira cada fotograma: pasa 24 de 24 y falla con el build de antes. El CLS, en §6 |
| 2 | Menor | **Corregido** (`29d27b8`). El código, la pregunta frecuente, el README y este informe dicen cuándo se baja la copia y que puede coincidir con una toma. `offline.spec.ts` va por `torno.localhost`, como en producción. El matiz de §5, propuesto en §10 |
| 3 | Menor | **Corregido** (`0fe7f23`): «Para volver atrás en el menú, mantén pulsado el dial principal». Vale en cualquier nivel |
| 4 | Menor | **Corregido** (`aee1ca9`): en una pantalla densa, la densidad puede bajar de 1. Después cambió la forma de pintar (`06b82cf`), y ese 4K al 150 % usa todos sus píxeles con 91,8 MB |
| 5 | Sugerencia | **Aplicada** (`29d27b8`): los dos casos, en la cabecera de `scripts/service-worker.mjs` y en §4, y la vuelta atrás entre dos versiones con *service worker*, con su e2e |
| 6 | Sugerencia | **Aplicada** (`0fe7f23`): si el control del paso no se ve, la guía lo dice y manda pulsar «Completo». Vale también girado y despiezado |
| 7 | Sugerencia | **Aplicada** (`a84ac10`): `/img/og.jpg` lleva a la imagen de ahora. Lo comprueban un e2e y `verify-pages` |

**Lo que salió al corregirlos.** Al comprobar el #4 se midió la nitidez a pantalla completa, y no solo la memoria. Con la primera solución de esta fase (bajar la densidad hasta que cupiera el MSAA), en un portátil a 2× el aparato se veía más borroso que en la 1.2.1 sin suavizar: 0,68 de parecido con la imagen ideal, frente a 0,83. Con un destino propio y un filtro (`30bc923`), 0,92. Y por franjas, tras la segunda revisión (`06b82cf`, D-13.7), 0,94.

## Respuesta a la segunda revisión

`docs/revisiones/fase-13.md`, «Segunda revisión»: APROBADA CON CAMBIOS MENORES (3 Menores). Los tres, corregidos.

| # | Severidad | Respuesta |
|---|---|---|
| 8 | Menor | **Corregido:** §9 dice que en el iPhone el lienzo sin `antialias` es nuevo, por qué se espera que vaya bien y qué hacer si no. La prueba 30, con los FPS, es condición antes de la etiqueta aquí, en `PRUEBAS-MOVIL.md` y en `PENDIENTES.md` |
| 9 | Menor | **Corregido** (`06b82cf`), y de raíz: el aparato se pinta por franjas con el MSAA de la página, así que ya no hay filtro ni nada que estirar. Del iMac de 24″ y el MacBook Pro de 16″ salen todos los píxeles, con 93,8 y 91 MB, y el parecido pasa de 0,83 y 0,82 en la 1.2.1 a 0,93. Los 4K al 125 y al 200 %, también a 0,93, sin pasar de 94 MB. No hay que decidir nada |
| 10 | Menor | **Corregido** (`06b82cf`): ese caso baja de 78,6 a 50,8 MB. Lo que aún pasa de 48 está dicho en §2, en §4, en §6 y en el código |

## Respuesta a la tercera revisión

`docs/revisiones/fase-13.md`, «Tercera revisión»: APROBADA CON CAMBIOS MENORES (3 Menores y 1 Sugerencia). Los cuatro, corregidos en `9793e84`.

| # | Severidad | Respuesta |
|---|---|---|
| 11 | Menor | **Corregido**, con algo más de lo pedido. El motor se salta los niveles que no alivian (`lighterQuality`), y el medio tiene ahora la misma memoria para el lienzo que el alto. Así, bajar de alto a medio alivia siempre: nunca son más píxeles ni más franjas. Un 4K al 100 % se queda en medio, con 7 franjas y 74,3 MB. Medido en §6 |
| 12 | Menor | **Corregido.** El panel cuenta la profundidad del entorno, y con el tope que propone la revisión (60,8 MB y hasta 36 franjas) caben las once pantallas con todos sus píxeles: 95,8 MB como mucho. En las tablas de §6 va sumada también en la 1.2.1 |
| 13 | Menor | **Corregido.** El e2e cuenta los píxeles sueltos de la junta, y falla con los dos builds rotos de la revisión (667 y 671, para 20). La prueba de Node comprueba que la copia al lienzo se libera |
| 14 | Sugerencia | **Aplicada:** las cajas de verdad, con 1, 8 y 19 franjas |

Las cifras de memoria de las dos respuestas anteriores son de antes de contar esos 3 MB.

## Respuesta a la cuarta revisión

`docs/revisiones/fase-13.md`, «Cuarta revisión», solo de «Controles»: APROBADA CON CAMBIOS MENORES (2 Menores y 1 Sugerencia). Los tres, corregidos (`d5971f8` y este informe).

| # | Severidad | Respuesta |
|---|---|---|
| 15 | Menor | **Corregido.** Las cifras de «TOMA DE 2 COMPASES» son 8,8 y 7,4 px (§6), y `screenFontPx` mide la fila más pequeña |
| 16 | Menor | **Corregido.** Una prueba pinta dos filas largas en un lienzo de mentira y mira que acaben en el borde sin pisarse. Falla sin el `scale`, con `width` en vez de `width / stretch` y si se mide solo la primera fila |
| 17 | Sugerencia | **Aplicada:** está dicho en D-13.9 |

Después de estos arreglos se han repetido `npm run check` y las pruebas del escenario contra el build (`stage.spec.ts`: 44 pasan y 4 se saltan a propósito). El e2e entero de §6 es de `2126c12`.

## Arreglo tras publicar: los avisos a pantalla completa (26 y 27-12)

Iván pidió arreglarlo («Sí, arréglalo»). Se hizo en la rama `fix/avisos-pantalla-completa` y se **publicó el 27-12 como 1.3.1,** con su OK («Si pasan las pruebas, publica la 1.3.1»): fusión y etiqueta `v1.3.1` en `da84a92`.

**Qué pasaba.** El botón ponía a pantalla completa solo el marco del aparato. Los avisos y la chuleta van detrás de él, así que se quedaban en la página: tapados, sin poder recibir el foco y fuera del árbol de accesibilidad. Reproducido en la 1.3.0, en un escritorio de 1280×800 y en un móvil tumbado de 844×390:

| A pantalla completa | 1.3.0 | Ahora |
|---|---|---|
| La lectura, la guía, la barra y la lista de «Poner una canción» | Se ven | Igual |
| La chuleta, con «Atajos» y con «?» | No se ve | Se ve |
| «Preparando el audio…» | No se ve | Se ve |
| El error del micrófono | Solo «SIN PERMISO DEL MICRÓFONO», en la lectura | Se ve entero |
| El audio no carga, con «Reintentar» | No se ve | Se ve |
| Usar auriculares al grabar con una canción | No se ve | Se ve |
| El panel que pide el archivo de tu canción | No se ve | Se ve |
| Recuperar la sesión anterior | No se ve | Se ve |
| «Hay una versión nueva» | No se ve | Se ve |

### La solución

Va a pantalla completa el bloque entero del instrumento (`trn-instrument-shell`), que ya llevaba dentro el marco y los avisos (`1f0b0ab`). Ningún nodo se mueve, se copia ni se vuelve a crear, así que las regiones vivas son las mismas al entrar y al salir. Los dos caminos del encargo, descartados:

- **`popover="manual"`.** Lo que queda fuera de lo que está a pantalla completa no responde: el popover se abre encima, pero no se puede pulsar ni enfocar, ni está en el árbol de accesibilidad. Da igual abrirlo antes o después de entrar. Medido en Chromium 156 y en WebKit 27.2.
- **Meter los avisos en el marco.** Cambiaría la página, donde van debajo de la barra y fuera de la rejilla del marco, y el instrumento sin WebGL usa los mismos avisos.

**Dónde salen.** En una hoja crema con sombra, como la lista de canciones. No pisa el aparato ni lo mueve: el sitio de la caja, de la lectura y de la barra sale del tamaño de la pantalla, no de lo que ocupen los avisos.

| Pantalla | Dónde | Qué tapa, con los textos más largos |
|---|---|---|
| Portátil o monitor, desde 1280×540 | A la derecha del aparato | Nada |
| Tableta tumbada, 1180×820 | Lo corto y los errores, en la esquina; los paneles, abajo | Lo corto y los errores, nada. Pedir la canción y la versión nueva, la fila de las vistas. Recuperar la sesión, la barra; la chuleta, la barra y la lectura |
| Tableta de pie, 820×1180 | Abajo, a lo ancho | Nada; la chuleta, la barra |
| Móvil tumbado, 844×390 | En la columna de la barra | Lo corto y los errores, nada. Pedir la canción y la versión nueva, dos botones. Recuperar la sesión y la chuleta, la barra |
| Móvil de pie, 360×740 | Abajo, a lo ancho | Lo corto, nada. Un error y la versión nueva, dos botones; pedir la canción, cinco. Recuperar la sesión y la chuleta, la barra y la lectura |

Lo que tapa se destapa al desplazarse y al llegar con el foco. Los errores se van solos en unos segundos, según lo largos que sean; el del motor se queda hasta que se reintenta.

**Tres decisiones más:**
- Al contestar un aviso, su botón se va y el foco se perdía. A pantalla completa pasa a «Reproducir»; si esa tecla no se ve (en «Despiezar», por ejemplo), al botón de la vista elegida, y tras «Cancelar», otra vez a la pregunta. En la página sigue como estaba.
- Si la chuleta no cabe entera, sus dos botones van delante de la lista: «Cerrar» está siempre a la vista. Escape no la cierra, porque el navegador lo usa para salir de la pantalla completa.
- El aviso de que la sesión se autoguarda, que está siempre, no sale a pantalla completa. Tampoco se veía antes.

### Lo comprobado

- **Siete e2e nuevos** en `stage.spec.ts` (`3d5e89f` y `7fe40ef`), que fallan con el build de la 1.3.0, cada uno por lo suyo: la chuleta con su botón y con «?», un error del micrófono, axe con un error y con la chuleta, las regiones vivas al entrar y al salir, lo que ya esperaba respuesta al entrar, y un móvil de pie y tumbado. Miran lo que se ve de verdad, porque para Playwright algo tapado también es visible (`support/seen.ts`). Axe va con el error del motor, que se queda: el del micrófono dura seis segundos, y en un equipo lento se iría antes de que acabara. Corren solo en `escena-estatico`: aquí suman 43 s, y en el CI de la 1.3.0 ese grupo tardó 14,3 minutos de los 25 que tiene.
- **Siete pruebas unitarias:** adónde va el foco cuando se va un aviso, a pantalla completa y en la página, y cuándo sube la hoja hasta un aviso nuevo.
- **`npm run check` en verde,** por partes y a la vez: tipos, ESLint y Prettier, sin avisos; 1236 pruebas de Node, 6 de canciones y 193 de Angular; y el build y los presupuestos, también sin avisos.
- **El e2e entero en verde,** sobre el código final: 350 pasan (249 del audio, los archivos, la página y WebKit, y 101 del 3D y de la copia sin conexión) y 26 se saltan a propósito. Ninguna ha hecho falta repetirla.
- **Las medidas,** en 22 tamaños, de 320 a 1920 px de ancho, con siete combinaciones de avisos: el aparato, la lectura y la barra no se mueven nunca, y las teclas del aparato, la barra y los botones de la hoja se ven al llegar con el teclado. La excepción es el disco en las dos ventanas mínimas (427×267 y 320×256, un escritorio al 400 %): con un aviso a la vista no cabe entero. También, en cinco tamaños, con barras de desplazamiento clásicas, con los colores forzados, con la guía abierta y con la letra al doble; y en tres, con WebKit.
- **Fuera de la pantalla completa no cambia nada.** Comparado píxel a píxel con la 1.3.0: la página, con todos los avisos, con la chuleta y con la guía, en ocho tamaños; y el instrumento sin WebGL, en cuatro. Idénticos. A pantalla completa sin avisos, también, salvo una decena de píxeles sueltos en 600×800 y en 360×740, con una diferencia de 6 sobre 255 como mucho: son del navegador, porque la 1.3.0 comparada consigo misma da los mismos. Las referencias visuales del CI no tendrían que cambiar: ninguna es a pantalla completa.

**Los presupuestos de §5.** El JS inicial no crece. Suben unos 6 kB los trozos diferidos del instrumento, casi todo por los estilos de la hoja, y 0,4 kB la hoja de estilos común.

| Presupuesto | Límite | 1.3.0 | Ahora |
|---|---|---|---|
| JS inicial de `/` · `/sobre-el-proyecto` · `/404` | aviso > 330 kB | 329,1 · 327,0 · 308,9 kB | Igual |
| Motor · síntesis · canciones | ≤ 60 · 60 · 100 kB | 55,8 · 19,0 · 89,1 kB | Igual |
| Worklet · exportación | ≤ 60 kB cada uno | 59,4 · 59,9 kB | Igual |
| Primera visita a `/`, sin el 3D | ≤ 650 kB | 545,6 kB | 546,0 kB |
| Chunk 3D | aviso > 800 kB | 674,7 kB | 675,9 kB |
| Primera visita a `/`, con el 3D | ≤ 1,5 MB | 1,47 MB | 1,47 MB (1.474,7 kB, 7 más) |
| VRAM a 1× (alta · media · baja) | ≤ 96 MB alta · ≤ 48 baja | 49,9 · 30,0 · 26,1 MB | Igual |
| FPS a 1× (alta · media · baja) | ≥ 55 en el escritorio | 143–144 | 144 · 143 · 143 |

La generación del aparato y la tarea más larga, con el equipo ocupado por otras sesiones, dan lo mismo que antes. Seis cargas en frío de cada build, alternadas: 216 ms de mediana la 1.3.0 y 207 este, y 115 y 87 ms.

**Capturas,** en `img/fase-13/avisos-completa/`: `todos-escritorio.jpg` y `todos-movil-tumbado.jpg`, los ocho casos antes y después; y, sueltas, la chuleta y el error del micrófono.

### La revisión independiente

Un subagente sin mi contexto leyó el encargo y el diff, y encontró seis cosas. Las seis eran ciertas y están corregidas en `a661e80`, con sus pruebas en `7fe40ef`:

| Hallazgo | Respuesta |
|---|---|
| **Importante.** En «Despiezar», o en «Inspeccionar» con la tecla tapada por el giro, el foco se perdía al contestar un aviso | Si «Reproducir» no se ve, pasa a la barra o a la superficie de girar: lo que ya hacía el 3D cuando un control deja de verse |
| **Importante.** Un error nuevo no subía la hoja hasta él si ya había otro aviso, y a los tres segundos la subía otra vez, porque el mismo mensaje se vuelve a poner sin su rótulo de la pantalla | Cada aviso la sube una sola vez |
| **Menor.** Al pulsar «Recuperar», el foco dejaba un botón que seguía ahí: recuperar tarda, y puede no salir | Se mira al acabar de pintar, y el foco solo se mueve si el botón se ha ido con él |
| **Menor.** En una ventana muy baja la hoja sí pisa el aparato, y una tecla con el foco podía quedar debajo | Lo dicen el comentario y `DISENO.md`, y al llegar el foco se desplaza hasta verla |
| **Menor.** Ese desplazamiento no contaba con la guía, que recibe el foco al abrirla, y sí con la lista de canciones, que va por encima de la hoja | Corregido: con la guía sí, y con la lista no |
| **Menor.** Las pruebas miraban con calma avisos que se van solos, y alguna habría pasado con la hoja vacía | El error del micrófono se mira en cuanto sale; lo demás, con el del motor, que se queda, y la hoja tiene que tener algo dentro |

Al medir otra vez salieron dos fallos de esos arreglos, corregidos antes del commit: el foco volvía a «Reproducir» aunque ya se hubiera ido del aviso, y el desplazamiento contaba también sin avisos a la vista (en un móvil tumbado, abrir la guía desde la chuleta movía el aparato 31 px). Y uno que se veía en las capturas: en la chuleta, si «Espacio en el disco» llenaba su línea, la explicación empezaba 8 px más adentro.

### Lo que queda

- **Sin probar:** un Android y un iPad de verdad, Firefox y un lector de pantalla de verdad (se ha mirado el árbol de accesibilidad de Chromium). Para el Android, la prueba 31 de `PRUEBAS-MOVIL.md`. En el iPhone no cambia nada: Safari no deja poner un elemento a pantalla completa, y ahí el botón no sale.
- **Al elegir un archivo,** un navegador normal puede salir de la pantalla completa para enseñar su ventana. No se ha podido mirar aquí, porque el de las pruebas no la abre (está en la prueba 31). Si pasa, los avisos siguen en la página, como siempre.
- **En una ventana muy baja** (568×320, un escritorio con la página al 400 % o una tableta con la letra al doble) la hoja sí pisa el aparato. Ahí ya no cabía entero él solo.
- **No es de este arreglo y no se ha tocado:** en la página, al contestar un aviso («Recuperar», «Empezar de cero», «Reintentar», «Cerrar» la chuleta), el foco se pierde y el tabulador vuelve a empezar por arriba. Arreglado en la 1.3.2 (27-12).

### Skills

| Skill | Versión | Para qué y qué cambió gracias a ella |
|---|---|---|
| `modern-web-guidance` | 1.0.3 | Pantalla completa, capa superior y popovers: de ahí salió probar si el popover respondía, antes de elegirlo |
| `design:accessibility-review` | 1.2.0 | El repaso de WCAG 2.1 AA: el foco al contestar (2.4.3), que se vea el botón que lo tiene (2.4.7), los 44 px y el contraste de los pares nuevos |
| `frontend-design` | 1.1.1 | Una sola pieza con el lenguaje que ya había (la hoja crema de la lista de canciones), sin adornos nuevos |
| `taste-skill`, `web-design-guidelines` | copias locales | Los márgenes de la hoja y el desplazamiento al llegar el foco |

### Cómo probarlo

```
cd "../torno-avisos"
npm run build
node scripts/serve-pages.mjs --port 4518
```

Abre `http://localhost:4518`, baja al aparato y pulsa «Pantalla completa»:
1. **«Atajos»,** con el ratón y con la tecla `?`: la chuleta sale a la derecha. Ciérrala con su botón y pulsa Espacio: el foco está en «Reproducir». Si la cierras en «Despiezar», donde no hay teclas a la vista, está en ese botón.
2. **El micrófono:** bloquéalo en el candado de la barra de direcciones y pulsa «Grabar». El error sale en la esquina y se va solo.
3. **La sesión anterior:** toca algo, recarga y entra a pantalla completa. Sale «Recuperar la sesión anterior».
4. **El móvil tumbado,** con las herramientas de desarrollo del navegador (844×390): los avisos salen en la columna de la barra.
