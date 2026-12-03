# Informe: Fase 10 (tono claro y modelo nuevo)

- **Rama:** `fase-10-tono-claro`
- **Fecha:** 2026-12-03
- **Estado:** revisada y corregida; lista para fusionar cuando Iván dé el OK (sin push, sin fusión y sin etiqueta)

## 0. Plan de la fase

**Encargo** (sesión de estrategia, de parte de Iván, 03-12): «cambia todo el tono visual a uno más claro, ahora parece caca». Sin nadie al otro lado: se decide con criterio y se deja escrito por qué. Nada funcional cambia (ni el audio, ni los controles, ni los atajos, ni las URL). **Sin fusionar en `main`, sin push y sin etiqueta:** la rama queda lista y aquí se propone la versión y su entrada del CHANGELOG.

**Límites:** ni la paleta de TAPE (un fondo que se lea como marfil con acentos cobalto) ni sus tipografías; las reglas permanentes del `CLAUDE.md` (AA medido, `prefers-reduced-motion`, presupuestos, español de España); sin dependencias nuevas ni fuentes descargadas (nada de `impeccable font-fetch`).

**Entregas en la rama:**
1. **10.a · El antes.** `scripts/capture-tone.mjs`: capturas con el foco puesto con el tabulador, a 1440, 375 y 320, de la portada, el instrumento 3D, el plato HTML, «Sobre el proyecto», los créditos y la 404, más las dos páginas enteras. Salen del build estático servido como en Cloudflare Pages (`scripts/serve-pages.mjs`) y en `?captura=1`. En `docs/informes/img/fase-10/antes/`.
2. **10.b · Lo que no depende de la dirección.** El tono de la web y el del aparato dejan de compartir tokens: las agujas, los iconos de las teclas y los rótulos del plato tienen hoy el color del fondo de la página (`--color-bg`), y con un fondo claro se volverían claros sobre el latón. Tokens nuevos del instrumento (`--instrument-ink`, `--instrument-led-pending`, `--instrument-focus`) y un foco propio sobre el barro del plato. `palette.ts` y su test, los pares de `scripts/contrast.mjs` y `color-scheme: light`.
3. **10.c · Tres direcciones claras**, como prototipo en tokens y escena, con capturas a 1440 y 375 de la portada con el instrumento y de «Sobre el proyecto» (`docs/informes/img/fase-10/direcciones/`):
   - **A «Hoja de olivo»:** el olivar de día. Fondo verde gris muy claro, tinta oliva casi negra y la acción en barro. Es la que más se parece a la «Barro» de ahora.
   - **B «Yeso»:** la placa de escayola del alfarero, donde se deja el barro. Fondo de piedra clara casi neutro, tinta de barro casi negra y la acción en el oliva del esmalte del disco. El aparato es lo único cálido de la página.
   - **C «Cierzo»:** el cielo limpio después del cierzo. Fondo gris frío y claro, tinta casi negra y la acción en barro. Es la que más separa la figura del fondo.

   Se elige una y se justifica con cuatro criterios: el contraste (AA medido en todos los textos y controles), que el aparato 3D se lea bien sobre el fondo nuevo, la identidad «barro y latón» (el aparato de terracota y latón, con más luz) y que no sea genérica (con `taste-skill`).
4. **10.d · La dirección elegida, en todas partes:**
   - los tokens de `src/styles/tokens.css` y todas las páginas y componentes;
   - la escena 3D: luces, sombra de contacto, exposición y, si hace falta, materiales, para que el barro y el latón luzcan sobre el fondo claro;
   - el instrumento HTML (fases 2 y 5.b) y los estados de foco, error y aviso;
   - los pósteres del escenario, la imagen para redes (y su texto alternativo), `theme-color` y el favicon (no hay manifiesto);
   - la hoja de contactos de `scripts/capture.mjs` y el contexto de `scripts/render-poster.mjs`, que hoy fijan el oscuro;
   - las capturas y el GIF del README;
   - las referencias visuales de Linux de `e2e/visual.spec.ts`, que cambian todas: se borran y las regenera el CI, como dice su procedimiento.
5. **10.e · El después:** las mismas capturas que en 10.a (`docs/informes/img/fase-10/despues/`), la tabla de contraste medida y `docs/DISENO.md` con la dirección nueva, su tabla y por qué se deja la «Barro» oscura.
6. **10.f · Cierre:** `npm run check`, `npm run e2e` y Lighthouse contra `main`, revisión independiente (`docs/revisiones/fase-10.md`), sus correcciones, la línea del `DIARIO.md` y la propuesta de versión y de CHANGELOG. Sin fusión, sin push y sin etiqueta.

**Riesgos:**
- **Los pósteres y la imagen para redes llevan el fondo dentro:** el lienzo 3D es transparente y los pósteres son capturas suyas, con el fondo de la página detrás. Hay que volver a generarlos, o el escenario parpadearía del póster viejo al 3D.
- **El foco sobre el barro:** un anillo oscuro, bueno sobre el fondo claro, no se ve sobre el plato de terracota del instrumento HTML. Hace falta un foco propio del plato que pase 3:1 sobre los dos.
- **La regresión visual cambia entera:** las 14 referencias de Linux solo las regenera el CI, y la rama no se sube. Quedan borradas, con la instrucción para el primer CI.
- **La ficha de Torno en ivanchesa.com** (`../ivan-chesa.es`, `tokens-torno.css`) usa la paleta oscura. No se toca (regla permanente): queda como pendiente para la sesión de estrategia.

**Skills:** se apuntan en «Skills usadas» con su versión y con lo que cambió gracias a cada una: `taste-skill`, `impeccable`, `web-design-guidelines`, `threejs-lighting`, `threejs-materials`, `threejs-performance`, `60fps-animation`, `accessible-animation`, `webapp-testing`, `frontend-design`, `modern-web-guidance`, `design:design-critique`, `design:accessibility-review`, `dataviz` (el diagrama de las capas codifica las cuatro capas con color) y `ui-ux-pro-max`, que pedía el encargo: «Léela y usa sus scripts desde esa ruta, sin copiarla al repo» (`../ivan-chesa.es/.claude/skills/`; se ejecutó con `python -B -I`, sin escribir nada allí).

### Ampliación del encargo (03-12): un modelo 3D nuevo

**Encargo** (la sesión de estrategia, de parte de Iván: «dile que haga un nuevo modelo»): tono claro **y** un modelo 3D nuevo del instrumento, «más acabado y menos juguete». Proporciones, chaflanes y biseles, materiales PBR creíbles (barro con textura y algo de rugosidad, latón con su metal y su desgaste), detalle donde mira la cámara y una luz pensada para el fondo claro. Diseño original: la regla del `CLAUDE.md` vale también para la forma (nada de la distribución del aparato de TAPE). Las mismas funciones y controles: cada control sigue siendo un elemento HTML enfocable sobre su pieza, y el picking, el arrastre del disco, los atajos y los e2e siguen funcionando. Procedural en Three.js o de Blender a GLB, sin Draco ni meshopt. Los presupuestos, medidos frente a `main`. Sin push, sin fusionar y sin etiquetar.

**Entregas añadidas:**
7. **10.g · Dos conceptos de modelo**, con las mismas piezas y el mismo coste, y capturas a 1440 y 375 sobre el tono claro (`docs/informes/img/fase-10/modelos/`). Se elige uno y se justifica (DISENO §7.2).
8. **10.h · El modelo elegido**, procedural (`scene/model/instrument.ts`, medidas en `instrument/layout.ts`), con sus materiales y su luz. Los tests de geometría y de zonas, al día.
9. **10.i · Las cifras frente a `main`**: triángulos, llamadas de dibujo, texturas, VRAM, generación, peso y FPS, con los mismos scripts en la misma máquina.

## 1. Resumen

La web deja el oscuro «Barro» por un tono claro, **«Yeso»**, elegido entre tres prototipos (A «Hoja de olivo», B «Yeso» y C «Cierzo») por el contraste, por cómo se lee el aparato, por la identidad y por no ser genérica:
- un fondo de piedra clara casi neutro (`#ecebe8`);
- tinta de barro casi negra (`#241e1a`);
- la acción en el oliva del esmalte del disco (`#4d5a20`);
- el aparato de barro y latón, lo único cálido de la página.

El aparato estrena modelo, **«Torno»** (elegido frente al concepto B «Losa»), con una luz de foco suave para el fondo claro:
- más bajo y recogido sobre un zócalo;
- chaflán, filete y biseles de latón;
- diales torneados y moleteados;
- teclas de gres, cada una en su cama;
- materiales con grano.

Nada funcional cambia: los mismos controles en las mismas posiciones, los mismos atajos y las mismas URL. Están en verde el contraste AA (medido en 39 combinaciones), `npm run check` y los e2e (con axe). Lighthouse sale igual que en `main`, pero en local el LCP de `/` pasa de 2,5 s en las dos ramas, por un retraso que no es de esta (§6). Lo que cuesta el modelo (§6):
- el doble de triángulos, con las mismas texturas y programas, y 10 llamadas de dibujo más;
- hasta 3,3 MB más de VRAM;
- 15–20 ms más de generación en frío, dentro de los 150 ms;
- 12 kB más en la primera visita;
- los FPS, iguales.

## 2. Criterios de aceptación

`docs/PLAN.md` no tiene sección de la fase 10: los criterios son los del encargo (la sesión de estrategia, 03-12), más los permanentes del `CLAUDE.md`.

| Criterio | ✅/❌ | Evidencia (comando + salida, cifra, captura) |
|---|---|---|
| Dos o tres direcciones claras, prototipadas, y una elegida con su porqué | ✅ | Tres (A, B y C) en tokens y escena, con capturas a 1440 y 375 en `img/fase-10/direcciones/`. La tabla medida y los cuatro criterios, en DISENO §2.3 |
| Ni la paleta de TAPE (marfil con cobalto) ni sus tipografías | ✅ | Fondo de piedra casi neutra y acento oliva. Las tipografías son las de siempre (Fraunces y Geist Mono, DISENO §3): ni una nueva ni descargada |
| El tono, en todas partes: tokens, páginas y componentes, escena 3D, instrumento HTML, foco, error y aviso, imagen para compartir y su texto, `theme-color`, favicon y capturas del README | ✅ | Tokens: `9dcfb1e`. Escena: `9776f1f` y `c869034`. Favicon: `d7c3ab5`. Pósteres, `og.jpg` y su texto: `e0e045e` y `046c033`. README y GIF: `e03a33a`. Barra de desplazamiento: `cc7d240`. Las capturas de todos los estados, en `img/fase-10/` |
| Nada funcional cambia (audio, controles, atajos, URL) | ✅ | Ni una línea de `audio/`. En `instrument/`, solo las medidas de `layout.ts`: el cuerpo, el zócalo, el disco, el filete y el alto de las teclas. Los controles siguen en las mismas posiciones en planta (`projection.spec.ts`). Cambian las alturas: la cubierta baja 6 mm (`DECK_HEIGHT`, de 46 a 40), las teclas pierden 2 mm (`KEY.height`, de 8 a 6) y el disco pasa de 12 a 5 mm. Con eso, a 320 px se apartan cuatro zonas de 44 px en lugar de dos, menos de 3 px. `npm run e2e`: 194 en verde y 5 saltados a propósito (cada uno va solo en uno de los dos proyectos del escenario). Después de la revisión, los 194 otra vez en verde, por partes por la carga de la máquina, §6 |
| Contraste AA medido | ✅ | 39 combinaciones en DISENO §2.1, todas AA (`node scripts/contrast.mjs`; `scripts/contrast.spec.ts`, 41 tests). La 39.ª, de la revisión (#2): la banda de tinta del foco del brazo sobre el panel |
| Capturas del antes y del después, a 1440, 375 y 320, con el foco puesto | ✅ | `img/fase-10/antes/` y `img/fase-10/despues/`, 24 cada una: portada, instrumento 3D, plato HTML, «Sobre el proyecto», créditos y 404, y las dos páginas enteras |
| DISENO.md al día: la dirección, su tabla y por qué se deja la «Barro» | ✅ | DISENO §1, §2, §2.1–§2.3, §6, §7, §7.1 y §7.2 |
| Dos conceptos de modelo, con capturas a 1440 y 375; uno elegido y justificado, y los dos guardados | ✅ | `img/fase-10/modelos/` (A «Torno» y B «Losa», con un detalle de cada uno); el porqué, en DISENO §7.2 |
| Diseño original, sin la distribución del aparato de TAPE | ✅ | La distribución es la de Torno desde la fase 5 (redonda, el disco en el centro y las capas en arco), y lo nuevo es la forma de cada pieza. No se abrió nada de TAPE |
| Las mismas funciones y controles: elementos HTML enfocables sobre cada pieza, picking, arrastre del disco y atajos | ✅ | `projection.spec.ts`: zonas de 44 px sin pisarse a 320 px y en el escritorio. Los e2e del escenario (proyectos `escena-dev` y `escena-estatico`): 51 en verde (26 en `escena-dev` y 25 en `escena-estatico`) y 5 saltados a propósito, también después de la revisión, con el encuadre nuevo del móvil, §6 |
| Procedural (o GLB sin Draco ni meshopt) y los recursos nuevos en FUENTES | ✅ | Procedural, sin recursos de terceros; lo dice `docs/FUENTES.md` |
| Los presupuestos, medidos frente a `main` (triángulos, texturas, peso inicial y FPS en el móvil) | ✅ · ⏳ | §6. Los FPS en teléfonos de verdad quedan para las pruebas de Iván (`docs/PRUEBAS-MOVIL.md`, prueba 15) |
| `npm run check` | ✅ | §6 |
| e2e | ✅ | §6 |
| Lighthouse en verde y no peor que `main` | ⚠️ | No es peor que `main` (0,02 s de diferencia como mucho). En local, el LCP de `/` pasa de 2,5 s en los dos (2,62 frente a 2,61 s), por un retraso hasta pintar de 2,07 s que también tiene `main`: §6 y PENDIENTES |
| La versión y su entrada del CHANGELOG, propuestas, sin etiqueta | ✅ | §10 |
| Sin fusionar, sin push y sin etiqueta | ✅ | La rama queda en local |

## 3. Tareas del plan

| Tarea | Estado | Notas |
|---|---|---|
| 10.a El antes | hecha | `scripts/capture-tone.mjs` (`fc24fb1`) |
| 10.b Lo que no depende de la dirección | hecha | Tokens propios del aparato (`--instrument-ink`, `--instrument-focus`, `--instrument-focus-ring`, `--instrument-led-pending` y `--instrument-plate`), `palette.ts`, los pares de contraste y `color-scheme: light` (`9dcfb1e`) |
| 10.c Tres direcciones claras | hecha | `e87b9e8`; se elige B |
| 10.d La dirección, en todas partes | hecha | Los commits, en §2 |
| 10.e El después | hecha | `8df194e`, `fb5df42` y `55b041d` |
| 10.f Cierre | hecha | check, e2e, Lighthouse, la revisión y su respuesta (abajo), la línea del DIARIO y la versión propuesta |
| 10.g Dos conceptos de modelo | hecha | `dee00b2` |
| 10.h El modelo elegido | hecha | `de071c3`, `c869034` y `920bd46` (el hueco de dentro, que se ve al despiezar) |
| 10.i Las cifras frente a `main` | hecha | §6; al medir salió `64b2a5d` (la silueta del encuadre) |

## 4. Desviaciones del plan y motivo

- **El encargo creció a mitad de fase**, con el modelo nuevo: se añadieron 10.g–10.i, en la misma rama.
- **Los pósteres, primero con transparencia** (`11a037f`), para valer sobre cualquier fondo. Al medir, la primera visita a `/` subía de 567,6 a 600,7 kB: el alfa pesa. Desde `046c033` llevan pintado el fondo sobre el que se ven, y la primera visita queda en 579,2 kB (11,6 kB más que en `main`).
- **La ficha técnica cambia una cifra.** El peso de la primera visita era de la fase 8 (565 kB · 1,37 MB) y esta fase lo cambia: se midió otra vez (579 kB · 1,39 MB) y la fila enlaza ahora a este informe. El resto no cambia: el audio es el mismo y el escritorio sigue a 144 fps en los tres niveles.
- **Tres arreglos que salieron de comprobar**, fuera del plan:
  - la barra de desplazamiento (`cc7d240`): con el tono claro, el pulgar quedaba a 1,3:1 del carril, y ahora va a 3,17:1 (`modern-web-guidance`);
  - la silueta del encuadre (`64b2a5d`), que salió de medir (§6);
  - los rótulos del plato HTML (`64c8cb3`): axe suspendía «Capa 1» por contraste (2,22:1, la tinta sobre el barro) en cuatro e2e, aunque el rótulo queda fuera del plato. axe toma el fondo de la caja cuadrada del plato, no de su círculo. Los rótulos llevan ahora el fondo del panel, que es el mismo de detrás y no se ve (D-10.9).
- **Las 14 referencias visuales de Linux se borran** (`994f3e6`): solo las escribe el CI y la rama no se sube. La instrucción para el primer CI está en PENDIENTES.
- **Las capturas y los pósteres, rehechos con la revisión** (#1 y #3), con la sombra nueva del móvil, el encuadre de `64b2a5d` y la ficha nueva: el escenario 3D, el plato HTML, las páginas enteras y el después. El GIF del README no se rehízo: es del escritorio, y `64b2a5d` movió el encuadre un 0,07 % como mucho (medio píxel en el lienzo de 778 px).
- **`threejs-assets` no existe en este proyecto** (`.claude/skills/`): no se usó, y tampoco hacía falta, porque no hay GLB.
- **Las medidas de tiempo, con la máquina compartida:** otras sesiones, Docker y un juego abierto. Por eso la generación se compara alternando `main` y la rama en las mismas condiciones, y no con la tabla de la fase 8. Una tanda medida mientras corrían los tests dio 200–440 ms en frío y se descartó.

## 5. Decisiones técnicas nuevas

- **D-10.1 · El aparato tiene sus propios tokens** (`--instrument-ink`, `--instrument-focus`, `--instrument-focus-ring`, `--instrument-led-pending` y `--instrument-plate`), que no dependen del fondo de la página. Antes, las agujas, los iconos de las teclas y lo impreso tenían el color del fondo (`--color-bg`): con el claro, se habrían vuelto claros sobre el latón. *Alternativa:* seguir compartiéndolos e invertirlos a mano en cada pieza.
- **D-10.2 · La pantalla es oscura en cualquier tono** (`--color-screen`, con `--color-on-screen` y `--color-on-screen-muted`). Es parte del aparato, y el diagrama de las capas va sobre ella: así sus cuatro anillos pasan 3:1. *Alternativa:* una pantalla clara, de cristal líquido, que rompía la idea del fósforo y dejaba el latón y la crema por debajo de 3:1.
- **D-10.3 · Un solo tono, claro** (`color-scheme: light`, sin `prefers-color-scheme`): una sola identidad y un solo juego de pósteres, capturas y referencias. *Alternativa:* claro y oscuro según el sistema, que lo duplicaba todo y conservaba la «Barro» que Iván quería quitar.
- **D-10.4 · La luz principal es un foco ancho y suave** (`SpotLight` cálido de 34°, con penumbra 0,9) en lugar de una luz direccional, con el entorno a 0,5 y una sombra de contacto más ligera (0,36 y 0,1). Sobre el fondo claro, la direccional aplanaba el barro y lavaba el esmalte. *Alternativa:* subir la exposición, que quemaba el latón.
- **D-10.5 · Los pósteres llevan pintado su fondo**, el color de `tokens.css` sobre el que se ven: un 30 % menos que con alfa. *Alternativa:* WebP con alfa (73 kB el del escritorio, frente a 51).
- **D-10.6 · El concepto A «Torno»** (redondo y torneado) frente al B «Losa»: es la idea de la dirección y del nombre, la forma que más se aleja de una caja de bucles y la misma que el plato HTML, el favicon y los diagramas (DISENO §7.2).
- **D-10.7 · El hueco del cuerpo va en la malla del zócalo**, con el mismo material oscuro: se ve al despiezar sin una llamada de dibujo más.
- **D-10.8 · La silueta del encuadre se queda en unos 8000 puntos**, elegidos con una secuencia de Weyl (§6). *Alternativa:* la envolvente convexa, exacta, pero de 10 a 30 ms más en la generación.
- **D-10.11 · En el móvil, el completo encuadra también la sombra de delante** (revisión, #1). Sobre el fondo claro, el borde del lienzo cuadrado la cortaba en recto. Con ella, el aparato queda un 2,5 % más pequeño, y las zonas de 44 px siguen sin pisarse. *Alternativas:* una sombra más corta en el móvil, que cambiaría según el ancho, o una máscara en el borde del lienzo, que también borraría el canto del aparato.
- **D-10.9 · La tinta oscura no va sobre el plato HTML.** Con el tono claro no daría 4,5:1, y los rótulos van fuera, sobre el panel. Medido entre 768 y 1920 px de ancho, el rótulo más cercano queda a 4,3 px del plato. axe mide el fondo con la caja cuadrada del plato y no con su círculo, así que los rótulos llevan el fondo del panel: no se ve, porque es el mismo de detrás, y axe lee el fondo real.
- **D-10.10 · El favicon, sin fondo:** el aparato visto desde arriba (el barro, el filete y el disco de esmalte con su bisel y su eje). Se lee en pestañas claras y oscuras.

## 6. Salida de los checks

```
npm run check   (tras la respuesta a la revisión)
lint: typecheck (4 tsconfig) · ng lint «All files pass linting.» · prettier «All matched files use Prettier code style!»
test: Vitest en Node, 45 archivos y 596 tests en verde · ng test, 13 archivos y 91 tests en verde
build: 3 rutas prerenderizadas
check-bundles (todo ✔, sin avisos):
  JS inicial de /                 320,2 kB  (aviso > 330 kB)
  Desbloqueo de audio en el inicial 1,9 kB  (error > 2 kB)
  Chunk 3D (three + escena)       663,3 kB  (aviso > 800 kB)
  Fuentes                         144,1 kB  (error > 150 kB)
  Primera visita a /              579,2 kB  (error > 650 kB)
  Primera visita a /sobre-el-proyecto 499,1 kB · a /404 469,8 kB
  Bundle inicial sin motor de audio, síntesis, worklet ni 3D.
```

`npm run e2e` (Windows; la regresión visual solo va en el CI, con las referencias de Linux):
```
Running 199 tests using 8 workers
  dev 52 ✔ · estatico 90 ✔ · webkit 1 ✔ · escena-dev 26 ✔ y 2 saltados · escena-estatico 25 ✔ y 3 saltados
  5 skipped
  194 passed (13.6m)

Los 5 saltados lo están a propósito (`test.skip` por proyecto: el panel de la escena solo está en
desarrollo, y el marcador solo se mide en el build). `e2e/` no cambia frente a `main`, salvo las 14
referencias visuales de Linux borradas.

Antes de esta pasada, otras dos:
  1.ª: 4 fallos de axe, el mismo: color-contrast en «Capa 1» del plato HTML (2,22:1). Arreglado en
       64c8cb3 (§4). Los 56 del escenario no corrieron (dependen de dev y estatico).
  2.ª: 1 fallo, [dev] anatomy.spec.ts:44 «Escuchar las cuatro»: pico de salida 0 en 16,3 s, con el
       servidor de desarrollo cargado. Pasó en estatico en la misma tanda y en la 1.ª y la 3.ª;
       la fase no toca el audio. Intermitente, por la carga de la máquina.
```

**Después de la respuesta a la revisión**, con el código del último commit. La máquina, compartida con otras sesiones (Docker, una máquina virtual y varias sesiones de Claude), iba del 87 al 100 % de CPU sin nada de esta rama en marcha. Ninguna tanda entera salió limpia: fallaban por tiempo las pruebas que miden el audio o recorren la página. Así que se repitió por partes, y los 194 están en verde con el código final:

```
4.ª (8 workers): 129 ✔ y 14 ✘ (8,8 min), todos por tiempo: el audio (la anatomía, el diagnóstico,
     el .torno, el micrófono denegado y la pista `ended`), la guía en plena hidratación y el panel
     de diagnóstico. Los 56 del escenario no corrieron (dependen de dev y estatico).
5.ª (3 workers): 140 ✔ y 3 ✘ (10,1 min); 12 de los 14 de la 4.ª, ya en verde. Fallan:
     [dev] anatomy.spec.ts:15 y :44: «pico de salida > 0,05», recibido 0 (nada en la salida durante
     los 600 ms de la medida);
     [estatico] a11y.spec.ts:47, /?sin3d=1 en el móvil: agota los 30 s del test mientras recorre la
     página (page.waitForTimeout), sin ninguna violación de axe.
6.ª (--last-failed, 2 workers; cortada a los 580 s, porque rehace dev y estatico enteros): el axe de
     /?sin3d=1 en el móvil, ✔ (8,7 s). En dev, la anatomía otra vez ✘, y dos que en la 5.ª habían
     pasado: diagnostics.spec.ts:26 e instrument.spec.ts:134 (el primer sonido antes de 100 ms).
7.ª (esas cuatro de dev, 1 worker): 4 ✔ (1,7 min; de 2,2 a 7,2 s cada una).
8.ª (escena-dev y escena-estatico con --no-deps, 2 workers): 51 ✔ y 5 saltados (11,0 min):
     26 en escena-dev y 25 en escena-estatico, como antes de la revisión.
```

Lo que falló, falla por la carga: las mismas pruebas pasan solas, y la revisión no toca el audio, los archivos, la guía ni el micrófono. Lo que sí toca está cubierto:
- **el encuadre del móvil**, por la 8.ª: las zonas de 44 px a 320 y 360 px, la pantalla completa y el arrastre con el dedo;
- **el foco del brazo**, que es solo CSS, por la comprobación con el tabulador (respuesta, #2) y por el axe del plato HTML, en verde en la 5.ª y en la 6.ª.

### El modelo frente a `main`

Medido el 03-12 en el PC de desarrollo (RTX 3060, D3D11) con los mismos scripts. `main` es `9c2de4b`, servido desde su propio build en un *worktree*.

| Medida | `main` | Rama | Cómo |
|---|---|---|---|
| Triángulos (alta · media · baja) | 49 158 · 36 498 · 25 454 | 111 132 · 81 304 · 54 564 | `data-estadisticas` (`renderer.info`) en `?captura=1` |
| Llamadas de dibujo · geometrías | 51 · 51 | 61 · 61 | ídem |
| Texturas · programas | 13 · 10 | 13 · 10 | ídem |
| VRAM estimada (alta · media · baja) | 56,2 · 35,4 · 31,2 MB | 59,5 · 37,8 · 32,8 MB | ídem; presupuesto ≤ 96 MB (alto) y ≤ 48 MB (bajo) |
| Generación en frío (alta · media · baja), mediana de 5 | 103,7 · 104,4 · 74,6 ms | 118,2 · 121,8 · 94,7 ms | alternando `main` y la rama, cada carga en un navegador nuevo; presupuesto ≤ 150 ms. La peor de la rama, 145 ms (alta) |
| Tarea más larga (alta · media · baja), mediana de 5 | 78 · 69 · 75 ms | 75 · 88 ms · ninguna ≥ 50 ms | ídem; la peor de la rama, 133 ms; presupuesto < 200 ms. En baja, la mayoría de las cargas no tuvo ninguna tarea larga (≥ 50 ms): la mediana sale 0 y la peor, 93 ms |
| FPS en el escritorio (alta · media · baja) | 144 · 143,4 · 143,8 | 144 · 143,4 · 143,6 | `?diagnostico=1`, «Medir 5 s», lienzo de 778 × 622: la frecuencia de la pantalla |
| FPS en el móvil emulado (390 × 844, DPR 3, CPU ×4) | 141,1 | 140,7–141,6 | Con la GPU del escritorio: no mide una GPU de móvil (⏳ prueba 15) |
| Chunk 3D (three y la escena) | 659,3 kB | 663,3 kB | `check-bundles`; aviso > 800 kB |
| JS inicial de `/` | 320,2 kB | 320,2 kB | ídem; aviso > 330 kB |
| Primera visita a `/`, sin el 3D | 567,6 kB | 579,2 kB | ídem; error > 650 kB |
| Con el 3D | 1378,6 kB | 1393,7 kB | `npm run capturas -- --medir`; ≤ 1,5 MB. Medido antes de rehacer los pósteres en la revisión, que suma 0,2 kB al del escritorio |
| Pósteres (escritorio · móvil · capas · despiezado) y `og.jpg` | 40,7 · 29,2 · 32,7 · 38,7 · 61,5 kB | 51,6 · 35,4 · 38,3 · 49,0 · 68,7 kB | `public/img/` |
| Letra de la pantalla en el lienzo (a 1440 · 1024 · 390 px) | 9 · 7,1 · 4,6 px | 9,1 · 7,2 · 4,5 px | `screenFontPx` |

**Lo que se arregló al medir (`64b2a5d`).** El modelo nuevo tiene tres veces más vértices: el latón de la cubierta (filete, bisel del disco y biseles de los pilotos) suma 47 904 por sí solo. La silueta con la que se encuadra tomaba uno de cada cinco: 23 420 puntos en alta, frente a 7787 en `main`. Encuadrar los proyecta todos ocho veces, así que cada cambio de encuadre costaba el triple, y el último tramo de la generación también subía. Medido en Node, en frío y en alta:

| Qué | `main` | Antes del arreglo | Con el arreglo |
|---|---|---|---|
| Último tramo de la generación (zonas, siluetas, esfera y encuadres) | 28 ms | 43 ms | 11 ms |
| Los tres encuadres de «Tocar» | 1,4–15,6 ms | 8,1–42,4 ms | 3,1–10,9 ms |

Ahora se toman unos 8000 puntos, con una secuencia de Weyl que no se alinea con el orden en que el torno genera los vértices. Frente a la silueta densa, el encuadre cambia un 0,07 % en alta y un 0,12 % en baja, y lo denso no se sale del margen más que un 0,2 % del medio lienzo (medio píxel). Lo comprueba un test nuevo en `projection.spec.ts`. En el navegador, la generación en alta pasó de +28 ms frente a `main` (149 frente a 121) a +14,5 ms (118 frente a 104).

**De dónde sale el resto** (Node, alta): la geometría tarda 60–84 ms en frío y 27–28 ms en caliente, frente a 40–43 y 11–17 ms en `main`. Es el precio del acabado: perfiles con chaflanes redondeados y biseles en cada pieza. Las texturas cuestan lo mismo que en `main`.

### Lighthouse (móvil: Moto G Power, 4G lento y CPU ×4; mediana de 3 pasadas)

| Ruta | Medida | `main` | Rama |
|---|---|---|---|
| `/` | Rendimiento · accesibilidad · buenas prácticas | 93 · 100 · 100 | 93 · 100 · 100 |
| `/` | FCP · LCP | 2,46 · 2,61 s | 2,47 · 2,62 s |
| `/` | TBT · CLS | 0 ms · 0,001 | 0 ms · 0,001 |
| `/` | Peso total | 295,4 KiB | 302,4 KiB |
| `/sobre-el-proyecto` | Rendimiento · accesibilidad · buenas prácticas | 96 · 100 · 100 | 95 · 100 · 100 |
| `/sobre-el-proyecto` | FCP · LCP | 2,30 · 2,30 s | 2,32 · 2,32 s |
| `/sobre-el-proyecto` | TBT · CLS | 0 ms · 0 | 0 ms · 0 |
| `/sobre-el-proyecto` | Peso total | 237,1 KiB | 237,3 KiB |

`npm run lighthouse` en los dos, uno detrás de otro y en el mismo PC (Lighthouse 12.6.1 de `@lhci/cli`, Chrome 159). `main`, desde su *worktree* y con su build.

**La rama no es peor que `main`.** Las dos rutas salen iguales, con diferencias de 0,02 s como mucho, y la accesibilidad y las buenas prácticas siguen en 100.

**El LCP de `/` pasa del umbral de 2,5 s en los dos.** `lhci assert` falla igual en `main` (2,61 s) que en la rama (2,62 s).
- El LCP es el póster: llega en 66–71 ms.
- Lo que pesa es el retraso hasta pintarlo: 2,07 s en `main` y 2,08 s en la rama, el 79 % del LCP. Es el mismo retraso que el del FCP en las dos rutas.
- En la fase 8, con Chrome 156, el LCP local de `/` era de 2,0 s.

No es de esta rama. Queda en PENDIENTES: mirar el job de Lighthouse en el primer CI y, si allí también falla, abrir una tarea aparte. El póster del móvil (800 × 800, visto a 412 px) podría ahorrarse 26 KiB con un `srcset` (21 en `main`), pero el tiempo no está en la descarga.

## 7. Capturas

Todas del build estático servido como en Cloudflare Pages, en `?captura=1`:
- **El antes y el después**, con el foco puesto con el tabulador, a 1440, 375 y 320. Portada, instrumento 3D, plato HTML, «Sobre el proyecto», créditos y 404, y las dos páginas enteras: `docs/informes/img/fase-10/antes/` y `docs/informes/img/fase-10/despues/`.
- **Las tres direcciones** (A, B y C) a 1440 y 375: `docs/informes/img/fase-10/direcciones/`.
- **Los dos conceptos de modelo** (A «Torno» y B «Losa») a 1440 y 375, con un detalle de cada uno: `docs/informes/img/fase-10/modelos/`.
- **La fase, escritorio y móvil:** las páginas, el plato HTML en todos sus estados (reposo, menú, atajos, diagnóstico, sonido, marcar tempo, cargando, error, recuperar y en cola) y el escenario 3D en `docs/informes/img/fase-10/`:
  - encuadres «Completo», «Capas» y «Controles»;
  - «Inspeccionar»;
  - las vistas de frente, de tres cuartos, cenital y de perfil;
  - sonando, con el foco.

## 8. Dependencias añadidas

Ninguna. Tampoco fuentes ni herramientas externas: `impeccable` y `modern-web-guidance` se usaron desde copias que ya estaban en la máquina, sin descargar nada.

## 9. Pendientes y `TODO(ivan)`

También en `docs/PENDIENTES.md` («Fase 10»):
- [ ] TODO(ivan): aprobar el tono «Yeso», el modelo «Torno» y la versión 1.1.0. Fusionar, push y etiqueta, solo con su OK.
- [ ] TODO(ivan): revisar el texto alternativo nuevo de la imagen para compartir (`site.content.ts`, `reviewed: false`).
- [ ] TODO(ivan): ver la cifra nueva de la ficha técnica (579 kB · 1,39 MB).
- [ ] TODO(ivan): los FPS del modelo nuevo en los móviles de `PRUEBAS-MOVIL.md` (la prueba 15 otra vez).
- [ ] El primer CI escribe las 14 referencias visuales de Linux y falla hasta que se suben.
- [ ] Tras fusionar, volver a subir `og.jpg` como imagen social del repo.
- [ ] La ficha de Torno en ivanchesa.com sigue con la paleta oscura (para su sesión de estrategia).
- [ ] Lighthouse en local: el LCP de `/` pasa de 2,5 s también en `main` (2,61 s con Chrome 159; 2,0 s en la fase 8). Mirar el job del primer CI; si falla, una tarea aparte.

## 10. Propuestas de cambio al plan

### La versión: 1.1.0

Una versión menor (SemVer): cambia cómo se ve, no cómo se usa. Nada se rompe: los proyectos `.torno`, el autoguardado, las URL y los atajos siguen igual, y no hay funciones nuevas. Entrada propuesta para el `CHANGELOG.md` (no está aplicada: ni el `CHANGELOG.md` ni `package.json` cambian hasta que Iván lo apruebe):

```markdown
## [1.1.0] - AAAA-MM-DD

Un tono claro y un modelo 3D nuevo, sin cambios en cómo se toca.

### Cambiado
- Tono claro «Yeso» en toda la web: fondo de piedra clara, tinta de barro y la acción en el oliva del esmalte del disco. El aparato es lo único cálido de la página. Contraste AA medido en 39 combinaciones (docs/DISENO.md §2.1).
- Modelo 3D nuevo, «Torno»: más bajo y recogido sobre un zócalo, con el canto en chaflán, un filete de latón, el disco fino en su bisel, diales de latón torneado y moleteado, teclas de gres en su cama y un hueco oscuro por dentro que se ve al despiezar. Los controles, sus zonas y sus atajos no cambian.
- Luz de día en la escena: un foco ancho y suave, el esmalte y las teclas con el grano de la cerámica y una sombra de contacto más ligera.
- La pantalla del aparato, el espejo y el diagrama de las capas siguen oscuros, con sus propios colores.
- Pósteres, imagen para compartir (y su texto alternativo) y favicon, nuevos; los pósteres, con su fondo pintado (más ligeros que con transparencia).
- La ficha técnica: el peso de la primera visita, medido otra vez (579 kB · 1,39 MB).

### Arreglado
- La barra de desplazamiento: el pulgar, con 3:1 frente al carril.
- Encuadrar cuesta lo mismo que antes con el modelo nuevo (la silueta se queda en unos 8000 puntos).
```

### Ideas para el backlog (§9 del plan)

Apuntadas en el §9 del plan (7–10). No se aplican aquí: o son de antes de esta fase o cambian más que el tono.
- **Alto contraste de Windows** (`forced-colors`): los botones sin borde pierden su contorno. Un `border: 1px solid transparent` lo devolvería; el foco, que es `outline`, ya se ve (`modern-web-guidance`, «color»).
- **El diagrama de las capas:** el barro y el esmalte se confunden con protanopía (ΔE 1,3 con el validador de `dataviz`). El orden de los anillos (el de la leyenda), la forma de onda y el «Escuchar», que apaga los demás, ya los distinguen; un número en cada anillo lo haría también sin color. Sus colores son los del aparato, los mismos que en `main`.
- **El espejo de la pantalla en el móvil** es la masa más oscura del primer pantallazo y compite con el aparato (`design:design-critique`).
- **En el plato HTML, el foco y la capa elegida** son el mismo anillo crema (ya en `main`).

## 11. Cómo probarlo

```powershell
git switch fase-10-tono-claro
npm ci
npm run build
node scripts/serve-pages.mjs --port 4300
```

En http://127.0.0.1:4300:
- recorrer la portada con el tabulador: el foco oscuro sobre la web y el de dos bandas sobre el aparato;
- «Despiezar» (el hueco de dentro), «Inspeccionar» y los encuadres;
- `?sin3d=1`: el plato HTML;
- `?diagnostico=1`: los FPS.

Para comparar con `main`, otro *worktree* con su build. Las cifras:
- `node scripts/contrast.mjs`: la tabla de contraste;
- `npm run capturas -- --medir`: el escenario;
- `npm run lighthouse`.

## Skills usadas

| Skill | Versión | Para qué y qué cambió gracias a ella |
|---|---|---|
| `taste-skill` (tasteskill v2, `design-taste-frontend`) | sin número; copia local del 24-10 | El inspector a 1440 y 390 px sobre las tres direcciones: marcó en A y en C el texto corrido como «gris suave sobre su fondo», y en B no. Fue uno de los cuatro criterios para elegir B (DISENO §2.3) |
| `impeccable` | 4.12.1 (motor 0.1.33, ya en la máquina; sin descargas, sin `font-fetch`) | El análisis estático del diff (0 hallazgos) y la pasada por URL del build, a 1280 × 800 y 390 × 844, en la portada y «Sobre el proyecto». Salen 7 avisos y 4 consejos, **los mismos 11 que en `main`**, ninguno nuevo:<br>· `side-tab`: los segmentos unidos de la barra del escenario;<br>· `line-length`: tres párrafos de «Sobre el proyecto» a 1280;<br>· `straggler`: viudas.<br>No cambió nada: no son del tono y la fase no toca la maquetación |
| `web-design-guidelines` | 1.1.0 | Repaso del diff contra las *Web Interface Guidelines*: sin hallazgos nuevos |
| `frontend-design` | 1.1.1 (plugin) | Su lista de lo que hace un generador por defecto: el fondo crema con display de serifa y acento terracota es el primero. B lo evita (el acento sale del esmalte y la terracota se queda en el aparato); A y C, con el acento en barro, se le acercaban |
| `modern-web-guidance` | 1.0.3 (guías del 26-11, copia en la caché de npm, sin red) | Guías «color», «component-specific-light-dark-theme» y «browser-ui-theming». Cambió: el pulgar de la barra de desplazamiento (`cc7d240`, de 1,3:1 a 3,17:1). No hace falta `color-scheme: dark` en la pantalla: no tiene controles nativos ni barras. El alto contraste (`forced-colors`) va al backlog |
| `design:accessibility-review` | 1.2.0 (plugin `design`) | Auditoría WCAG 2.1 AA de lo que cambia: contraste (los 38 pares de entonces; el 39.º salió de la revisión), foco visible en la web, en el 3D y en el plato, textos alternativos (los del despiece y de las capas siguen valiendo con el modelo nuevo) y no ocultar el foco. Sin hallazgos nuevos; los de antes, en el backlog |
| `design:design-critique` | 1.2.0 (plugin `design`) | Crítica del después: el aparato es lo primero que se ve y se recorta solo sobre el fondo, y la acción, oliva, lleva el color del disco. Lo que más compite en el móvil es el espejo oscuro de la pantalla (de antes, al backlog) |
| `dataviz` | la de Claude Code 2.1.334 | `validate_palette.js` con los cuatro anillos sobre la pantalla: 3:1 frente al fondo en los cuatro. El barro y el esmalte se confunden con protanopía (ΔE 1,3), pero el color no es la única pista (orden, forma de onda y «Escuchar»). Sus colores no cambian en esta fase: al backlog |
| `ui-ux-pro-max` | sin número (catálogo `schemaVersion` 1); la copia de `../ivan-chesa.es`, ejecutada con `python -B -I` sin escribir allí | Búsquedas «color» (paletas genéricas de producto que no encajan, descartadas como pide la propia skill) y «ux» (foco visible de 2 px y 3:1, contraste del texto): la rama las cumple. No cambió nada |
| `threejs-lighting` | sin número; copia local del 24-10 | El foco ancho y suave en lugar de la direccional, el entorno a 0,5 y la sombra de contacto más ligera para el fondo claro (D-10.4) |
| `threejs-materials` | ídem | El grano de la cerámica en el esmalte y en las teclas, el brillo del vidriado (`specularIntensity` 0,03 y `clearcoat` 0,12) para que se lea oliva y no gris desde arriba, el moleteado más oscuro (la pátina) y los colores en sRGB |
| `threejs-geometry` | ídem | Perfiles torneados con chaflanes y redondeos (`profilePoints`), una malla por material (61 llamadas), el hueco dentro de la malla del zócalo (D-10.7) y, por las uniones sin índice, el arreglo de la silueta |
| `threejs-performance` | ídem | `renderer.info` y VRAM por nivel, la generación en tramos con pausas, la medida alternando `main` y la rama, y lo que se arregló al medir (`64b2a5d`) |
| `threejs-interaction` | ídem | Que nada de la interacción cambie: los controles HTML sobre cada pieza, las zonas de 44 px y el arrastre (`projection.spec.ts` y los e2e del escenario) |
| `threejs-testing` | ídem | Capturas deterministas (`?captura=1`), tests de geometría en Node, y la advertencia de que el móvil emulado no mide una GPU de móvil (por eso la prueba 15 sigue pendiente) |
| `threejs-assets` | — | No existe en este proyecto. Tampoco hacía falta: no hay GLB |
| `60fps-animation` | 0.1.0 | Sin animaciones nuevas: las de antes ya animan `opacity` y `transform`, y el 3D va bajo demanda (0 fps en reposo, `e2e/stage.spec.ts`) |
| `accessible-animation` | 0.1.0 | Sin animaciones nuevas: `prefers-reduced-motion` y «Pausar movimiento» siguen cubriendo todas |
| `webapp-testing` | sin número; copia local del 24-10 | Los scripts de Playwright de la fase: `capture-tone.mjs`, las capturas del escenario y de los modelos, y las medidas alternadas con `main` |

---

## Respuesta a la revisión

`docs/revisiones/fase-10.md`: CAMBIOS NECESARIOS, sin Bloqueantes (1 Importante, 6 Menores y 4 Sugerencias). Corregidos el Importante y los 6 Menores, y aplicadas 2 Sugerencias; las otras 2, al backlog con su motivo.

| # | Severidad | Respuesta |
|---|---|---|
| 1 | Importante | **Corregido** (`32334e6`, D-10.11). El completo del lienzo cuadrado encuadra también la sombra de delante (`shots.ts`); la de detrás la tapa el aparato. El aparato queda un 2,5 % más pequeño y las zonas de 44 px siguen sin pisarse a 320, 360 y 390 px: a 320 se apartan las mismas cuatro, menos de 3 px. Test nuevo en `projection.spec.ts`: la sombra entera, dentro del lienzo a 320, 360 y 390 px (sin el arreglo, falla). En el póster del móvil, las últimas filas dan ahora 235 (el fondo); antes, 211. Rehechos los pósteres, las capturas del escenario y las del después, y los comentarios de `views.ts` |
| 2 | Menor | **Corregido** (`598f764`). El foco de las ranuras del plato HTML (el brazo y la rueda) va entre dos bandas de la tinta del aparato, como en el 3D (técnica C40). El par nuevo de la tabla, tinta sobre el panel: 11,32:1. Comprobado con el tabulador a 320, 375 y 1440 px: el anillo se ve sobre el barro y sobre el panel |
| 3 | Menor | **Corregido.** El README, con las cifras de la fase 10 y su enlace: primera visita, JS inicial y chunk 3D, y generación. Las capturas de página entera, rehechas con la ficha nueva (579 kB · 1,39 MB) |
| 4 | Menor | **Corregido.** 10.f se da por hecha con esta respuesta y la línea del DIARIO |
| 5 | Menor | **Corregido:** la fila de `impeccable`, sin la repetición |
| 6 | Menor | **Corregido** en §2 y en DISENO §7.2: «las mismas posiciones en planta», con lo que sí cambia (la cubierta, las teclas y el disco, más bajos) y las cuatro zonas que se apartan a 320 px |
| 7 | Menor | **No es una desviación:** el encargo la pedía («Léela y usa sus scripts desde esa ruta, sin copiarla al repo»). Ahora se cita en el §0. No se escribió nada en `../ivan-chesa.es` |
| 8 | Sugerencia | **Al backlog** (§9 del plan, 12). Las PNG ya están en la historia de la rama, que se fusiona con `--no-ff`: pasarlas ahora a JPEG sumaría peso en lugar de quitarlo. Las próximas, en JPEG o WebP |
| 9 | Sugerencia | **Al backlog** (§9 del plan, 11), a la espera de la prueba 15 en móviles: si sale justa, los tramos de los perfiles y de los biseles se escalan con la calidad |
| 10 | Sugerencia | **Aplicada** (`2200bb0`): la hoja de contactos lee el fondo y la tinta de `tokens.css` |
| 11 | Sugerencia | **Aplicada:** «ninguna ≥ 50 ms», con la nota de por qué la mediana sale 0 |

Después de los cambios, en §6: `npm run check` en verde (596 tests en Node y 91 en Angular) y los 194 e2e en verde, por partes, porque con la máquina cargada ninguna tanda entera salió limpia.
