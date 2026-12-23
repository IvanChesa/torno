# Informe: Fase 13 (mejoras)

- **Rama:** `fase-13-mejoras` (desde el `main` local, `de6804e`), en su propio worktree (`../torno-fase-13`)
- **Fecha:** 2026-12-22 (empezada)
- **Estado:** en curso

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

  Todas, a 144 fps (el tope del monitor). El nivel bajo ya se suaviza a cualquier densidad, porque su densidad tiene el techo en 1,25; los dentados son de los niveles alto y medio.
- **La franja de lectura en ventanas bajas ya no pisa ninguna tecla:** 0 px a 1024 × 515, 1280 × 515 y 1280 × 540 en los tres encuadres. Lo arregló D-11.23 al darle su propia fila; la nota de la revisión de la fase 11 es de antes. Falta la prueba que lo vigile.
- **Lighthouse** en el móvil (tres pasadas, la mediana, en este equipo): `/` 95 · 100 · 100, con LCP 2,51 s y CLS 0,001; `/sobre-el-proyecto` 96 · 100 · 100, con LCP 2,22 s y CLS 0,0003. El LCP de `/` está en el límite de §5 (2,5 s) antes de tocar nada: las tres pasadas dan 2,40, 2,51 y 2,53 s (en el CI, 2,03).
- El «antes» en capturas: `img/fase-13/antes/`.

**Riesgos** (los del plan, y cómo se cubren):
- **El *service worker*** puede dejar a alguien con una versión vieja: la prueba de los dos builds va antes que nada de su interfaz.
- **El suavizado a 2×** puede no caber en §5: el presupuesto depende del tamaño del lienzo y no solo de la densidad, así que se mide también a pantalla completa.
- **La guía, pesada:** cinco pasos de una o dos líneas, que se saltan con una pulsación. Y no puede mover nada al llegar: su sitio se reserva desde el primer pintado, y solo en la primera visita.
- **Conflictos con la fase 12:** los textos nuevos, en archivos nuevos; `session.store.ts`, `DIARIO`, `PLAN` y `PENDIENTES`, tocados lo mínimo.

**Skills consultadas:** se listan en §5, con para qué ha servido cada una. `micro-interaction` no está instalada (ni en `.claude/skills` ni en `~/.claude`).

## 1. Resumen

Cinco mejoras, sin tocar el audio:

- **Quien llega por primera vez tiene una guía de cinco pasos,** «Tu primer bucle». Señala el control de cada paso, avanza sola con el gesto, se salta y se cierra, y no vuelve a salir.
- **El aparato se ve más nítido.** Los cantos, lisos también en pantallas a 1,5× y 2×; el vinilo, igual de negro en el móvil que en el escritorio; y en «Controles», el estado se lee en la propia pantalla del aparato.
- **Torno se instala y se toca sin conexión,** y avisa cuando hay una versión nueva. La condición de parada del plan **no se ha dado**: una publicación llega siempre a quien ya lo tenía, comprobado con cuatro publicaciones seguidas de builds de verdad (§6).
- **Se puede usar con los temas de contraste de Windows,** donde antes desaparecían los botones, el disco y las teclas del plato, y las etiquetas de los iconos se cierran con Escape.
- **Las imágenes de la web llevan el hash en el nombre:** al volver a renderizarlas ya no hay que acordarse de cambiar nada.

De paso ha salido y se ha arreglado un fallo que ya estaba en la versión publicada: en el plato HTML, con el dedo, los diales de las capas se soltaban solos a los 22 px (D-13.6).

La rama lleva dentro la 1.2.1 (`b8f7c91` y `3ec3252`), que se publicó con la fase empezada.

## 3. Tareas del plan

| Tarea | Estado | Notas |
|---|---|---|
| 13.a · «Tu primer bucle» | hecha | los pasos, `90aa7e6`; el 3D y el plato, `707807b`; las pruebas, `9ec023e` |
| 13.b · El aparato, más nítido | hecha | el suavizado, `7c192d5`; el vinilo, la pantalla y «Controles», `b9845fa` y `24c0ea4`; las imágenes, `338b89d` |
| 13.c · Instalable y sin conexión | hecha | el build, `123f3af`; la aplicación, `d804fcd`; las pruebas, `43607f9` y `9996ef0` |
| 13.d · Accesibilidad pendiente | hecha | las etiquetas, `c3705ab`; los colores forzados, `785cbe9`; las pruebas, `d17e61d`. El diagrama de las capas no necesita cambios (§4) y la franja de lectura ya no pisaba nada: ahora lo vigila un e2e |
| 13.e · Cabos sueltos | hecha | los puertos, `9cdbfb3`; las imágenes con hash y `verify-pages`, `82bf3ce`; §9, `70b88b1` |
| 13.f · Cierre | en curso | |

## 4. Desviaciones del plan y motivo

- **«Controles» ya no enseña el aparato entero en el móvil.** Para que el estado se lea en su pantalla, la cámara se acerca: fuera quedan los diales de las capas 1 y 2 y el botón de reposo, que siguen en «Completo» (y los diales, en «Capas»). En el escritorio se ven los doce controles, como antes.
- **A pantalla completa, en una pantalla densa, la densidad baja para que quepa el suavizado:** a 1440 × 900 y 2×, de 2 a 1,5×; a 1920 × 1080 y 2×, de 2 a 1,2×. Es el «límite más alto que quepa» del plan, y ahí se ven los cantos lisos con algo menos de detalle. Un suavizado que ocupe menos queda en el backlog (§9, 7).
- **El diagrama de las capas (§9, n.º 8) no se toca.** Era de «Barro», con anillos de colores. En «Marfil» cada fila lleva su número y su nombre, y las cuatro ondas son del mismo tono: ya no depende del color.
- **La guía la verá una vez quien ya usaba la 1.2.** No hay forma de saber que no es su primera visita sin mirar el autoguardado, y se cierra con una pulsación.
- **El *service worker* hace dos cosas por su cuenta que no se pueden configurar,** y conviene saberlas porque §5 pide «0 peticiones de red al grabar»: el navegador y él miran de vez en cuando si hay versión nueva, con peticiones sin ningún dato al propio sitio, y eso puede coincidir con una toma. En la primera visita, además, la descarga de los archivos empieza al tocar. Grabar, guardar y exportar siguen sin pedir nada (el e2e de siempre, con el *service worker* apagado, y uno nuevo con él: «con la web ya guardada, grabar no pide nada»). Medido en §6.
- **Las etiquetas de la barra del instrumento salen por debajo cuando la barra va en tres filas.** Al aguantar el puntero, por encima habrían tapado las fichas de los encuadres.
- **`session.store.ts` tiene un método más** (`saveNow`: autoguardar ya y decir si se ha podido). Lo usa «Recargar». Es el único archivo del estado que se toca, y la fase 12 también lo tocará.
- **Los e2e de siempre van como una visita repetida** (`torno.guia` ya puesta). La primera visita tiene los suyos (`e2e/first-loop.spec.ts`).

## 5. Decisiones técnicas nuevas

**Los puertos y la guía**

- **D-13.1 · Los puertos del e2e y de Lighthouse, por variable de entorno:** `E2E_DEV_PORT`, `E2E_STATIC_PORT` y `LIGHTHOUSE_PORT`. Sin ellas, los de siempre (4317, 4318 y 4319). Esta fase ha usado 4417, 4418 y 4419.
- **D-13.2 · La guía, en su propia fila y en el flujo de la página,** entre la lectura y la barra (en el plato, debajo de la lectura). No tapa nada y el aparato mide lo mismo con ella y sin ella. Su sitio está guardado desde el primer pintado: un *script* en línea de `index.html` mira la preferencia antes de pintar, y el marcador del aparato reserva la altura. *Alternativas:* un globo junto a cada control, que tapa los de al lado y se mueve con la cámara; o dentro de la franja de lectura, que ya dice el estado.
- **D-13.3 · Los pasos, en `instrument/first-loop.ts`** (TS puro). Solo leen el estado del instrumento y del audio: no saben si el gesto se ha hecho con el ratón, el dedo o el teclado, y vale cualquier capa. Lo que ya estaba así al empezar el paso no cuenta. Dentro del paso del sonido, la frase cambia según dónde esté el menú: SONIDO, la familia y el sonido.
- **D-13.4 · El control del paso, con un anillo fijo:** en el 3D, la luz de «Ver en el instrumento»; en el plato, cobalto a trazos, para que no se confunda con el del foco. No parpadea ni late, así que no hay nada que pausar.
- **D-13.5 · En voz, lo justo.** El paso y la frase van aparte en una región `polite`: si solo cambia la frase, solo se lee ella. La guía es también la descripción del instrumento, que se oye al entrar en él. Al cerrarla, el foco pasa al control que señalaba.
- **D-13.6 · Con el dedo, los diales de las capas del plato se soltaban.** Lo sacó la prueba de la guía con el dedo. La regla que impide que el navegador convierta el arrastre en desplazamiento (`touch-action`) apuntaba a un atributo que Angular no escribe cuando el control va enlazado, así que a los 22 px el gesto se cancelaba. Pasaba en la versión publicada. Ahora la regla apunta a `data-control`, y lo vigila `e2e/instrument.spec.ts`.

**El aparato**

- **D-13.7 · Suavizado siempre, y la densidad la limita la memoria.** Desaparece `antialiasFor`: el lienzo lleva MSAA en todos los niveles, y cada nivel tiene un tope de memoria para el lienzo (62, 48 y 36 MB). La densidad es la mayor que cabe, entre 1× y la del nivel (`pixelRatioFor`). En la página cabe entera en todos los tamaños medidos; solo baja a pantalla completa. *Alternativas, con sus cifras:* dejarlo sin suavizar por encima de 1,5×, como estaba; un destino propio con dos muestras (28 B por píxel) o un filtro en la salida (16 B), que piden otra pasada y se quedan en el backlog.
- **D-13.8 · El vinilo, en el material y no por pantalla.** Desde arriba, el encuadre del móvil recogía el techo del estudio en el barniz y el disco se veía gris. Ahora refleja poco (`specularIntensity` 0,15 y `clearcoat` 0,1) y la luz que da la pone su color. La pantalla, igual: casi sin reflejos. Las luces no cambian.
- **D-13.9 · De cerca, la pantalla enseña otra cosa.** En «Controles» el pintor escribe dos filas cortas a todo el alto, sin los carriles: la capa con el tempo, y el estado con la toma. La cámara se acerca (de 14° y 46° a 12° y 50°).
- **D-13.10 · Las imágenes de detalle, con su propia vista** (`?captura=1&vista=detalle`), que solo existe para los guiones de imágenes. `noche.webp` no la pinta el motor y no cambia.
- **D-13.11 · Las imágenes de la web se importan desde el código** (`src/images/`, con `with { loader: 'file' }`): el build les pone el hash y las deja en `/media/`, que ya era inmutable. *Alternativas:* la opción `loader` de `angular.json`, que también cambia las importaciones de las dependencias; o revalidarlas siempre, que añade una petición por imagen en cada visita. Las direcciones viejas `/img/…` dejan de existir: solo las usaba la propia web.

**Instalable y sin conexión**

- **D-13.12 · El HTML sale siempre de la red.** Es lo que garantiza que una publicación llega: el *service worker* no guarda páginas, y solo si la red falla sirve una de reserva (`/sin-conexion`), que pinta el navegador. Todo lo demás lleva el hash en el nombre, así que un archivo guardado nunca es de otra versión sin que se note. El coste: unos milisegundos más en cada navegación (§6). *Alternativa:* el modo normal de Angular, que abre la versión guardada y cambia a la nueva en la visita siguiente. Más rápido, pero quien vuelve ve una versión vieja una vez.
- **D-13.13 · Se activa al tocar, no al entrar.** Quien solo mira la web no se descarga nada de más: el *service worker* se registra cuando el audio se pone en marcha. Si Torno está instalado o el navegador ya lo tenía, al cargar.
- **D-13.14 · Los archivos los lista un guion propio** (`scripts/service-worker.mjs`), después de `scripts/pages.mjs`, que cambia el HTML. El generador de Angular corre antes y habría apuntado unas huellas que ya no valen. El formato es el suyo, y su código (`ngsw-worker.js`), también.
- **D-13.15 · El aviso, solo cuando hace falta:** con la página abierta mientras se publica otra versión, o abierta sin red. No sale mientras se graba o se guarda, ni antes de contestar a «Recuperar la sesión». «Recargar» autoguarda antes, y si no puede, no recarga. «Ahora no» vale para esa versión.
- **D-13.16 · Se puede retirar.** Si algún día se publica sin `ngsw.json`, o se vuelve a la 1.2, el que haya instalado borra lo suyo y se da de baja solo en la siguiente visita. Está probado con e2e y con builds de verdad.
- **D-13.17 · Instalado, se abre en el aparato** (`start_url: "/#instrumento"`) y el 3D llega sin esperar a un gesto. Los iconos los renderiza `scripts/render-icons.mjs` a partir del favicon. No hay botón de «Instalar» en la web: lo ofrece el navegador, y la pregunta frecuente dice dónde.

**Accesibilidad**

- **D-13.18 · Las etiquetas de los iconos, con CSS y una tecla.** La etiqueta ya era parte del botón: basta con que mantenga el puntero y con un puente invisible en el hueco que los separa. Escape la calla en ese botón hasta que el puntero o el foco vuelvan a entrar (`core/icon-tips.ts`, 27 líneas). Ninguna tapa otro botón ni enlace. *Alternativa:* `popover="hint"`, que aún no está en todos los navegadores de §5.
- **D-13.19 · Con los colores forzados, contornos y colores del sistema,** sin una hoja aparte: lo que no tenía filo lleva uno, lo pulsado va en `SelectedItem` y el plato se dibuja a línea. axe no entiende este modo (mezcla los colores del sistema con los fondos de la hoja de estilos, y da contrastes que no son), así que lo comprueban un e2e propio, con tema oscuro y claro, y las capturas.
- **D-13.20 · Los textos de la «Anatomía» viajan con ella.** La portada solo necesita el titular para reservar el sitio. Son 1,5 kB menos en el JS inicial, que compensan lo que ha entrado.

**Skills consultadas:** `design:ux-copy`, `frontend-design` y `taste-skill` para la guía y sus textos; `threejs-performance`, `threejs-materials` y `threejs-lighting` para el aparato; `design:accessibility-review`, `web-design-guidelines` y `accessible-animation` para la accesibilidad; `modern-web-guidance` para las etiquetas, los colores forzados y la instalación; `webapp-testing` para los e2e. `micro-interaction` no está instalada (ni en `.claude/skills` ni en `~/.claude`).
