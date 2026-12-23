# Informe: Fase 11 (rediseño «Marfil»)

- **Rama:** `fase-11-marfil` (desde `main`, `e49f73b`)
- **Fecha:** del 2026-12-17 al 2026-12-22
- **Estado:** publicada como v1.2.0 el 2026-12-22, con el OK de Iván («Publícalo»): fusión `44081ae`. Al publicar, dos retoques para la letra de Linux (`d71e18d`, D-11.28). Con las dos revisiones de estrategia (17-12 y 22-12), su decisión sobre las teclas y las dos revisiones independientes aplicadas, y todo medido y probado sobre el código con el que se cerró la fase (`84b71d1`); con los retoques se han repetido el check y los e2e («Publicación»)

## 0. Plan de la fase

**Encargo** (bloque G, la sesión de estrategia, de parte de Iván: «Haz el BLOQUE G (fase 11, rediseño «Marfil») en modo autónomo»): llevar a la web real la maqueta aprobada `docs/maqueta/marfil/` y cambiar el aparato 3D por el de sus imágenes. Nada funcional cambia: ni el audio, ni los controles, ni los atajos, ni las URL, ni la privacidad. **Sin fusionar en `main`, sin push y sin etiqueta:** la rama queda lista, con la propuesta de versión (1.2.0) y de CHANGELOG. Ni la web ni el repo de TAPE se abren; la referencia es nuestra maqueta (la excepción del `CLAUDE.md`). `../ivan-chesa.es` no se toca.

**Entregas en la rama** (PLAN §6, fase 11):
1. **11.a · El antes.** `scripts/capture-tone.mjs` en JPEG (backlog #12): las capturas de la fase 10 otra vez, en `docs/informes/img/fase-11/antes/`.
2. **11.b · Tokens y fuentes.** La paleta de la maqueta en `tokens.css`, con el AA medido en `scripts/contrast.mjs`; Barlow Condensed, DM Sans e IBM Plex Mono con `@fontsource*`, solo los pesos usados y ≤ 150 kB; fuera Fraunces y Geist Mono; `FUENTES.md`, licencias, créditos, `theme-color`, favicon y `color-scheme`.
3. **11.c · El aparato nuevo, procedural**, con las medidas en `instrument/layout.ts` y capturas junto a `portada.webp`.
4. **11.d · El instrumento HTML** rectangular, con los colores del aparato y sus estados de foco, error y aviso.
5. **11.e · La web de producto según la maqueta** (portada, rasgos, intro, banda azul con el sello, guía de 9 controles, tres columnas, noche, anatomía, ficha, preguntas, cierre, pie), `/sobre-el-proyecto` y la 404.
6. **11.f · Pósteres, Open Graph y README**, regenerados; fuera las referencias visuales de Linux.
7. **11.g · El después y la documentación:** capturas `despues/`, `DISENO.md` reescrito, D23 en PLAN §1 y las cifras del modelo frente a `main`.
8. **11.h · Cierre:** `npm run check`, `npm run e2e`, Lighthouse frente a `main`, revisión independiente y sus correcciones, DIARIO y la propuesta de 1.2.0.

**Cómo se reparte:** el aparato (11.c) y el plato HTML (11.d) en esta sesión; los tokens, las fuentes y la web (11.b y 11.e), en paralelo, en un subagente con su propia copia (rama `fase-11-web`), que se fusiona aquí antes de 11.f. Los dos tocan `tokens.css`: el aparato solo su bloque `--instrument-*` y la pantalla.

**Riesgos** (los del plan, y cómo se cubren):
- **El modelo no se parece a la imagen:** se itera con capturas lado a lado (`docs/informes/img/fase-11/modelo/`) antes de cerrar.
- **Las zonas de 44 px en un deck rectangular:** el aparato es más ancho que alto y, a 320 px, siete piezas en la fila de delante no caben con su zona. Se prueba con la proyección de verdad (`projection.spec.ts`) y con el plato HTML a 288 px (`plate.spec.ts`) y en el navegador (e2e nuevo).
- **Presupuestos:** surcos, grano y moleteado con texturas procedurales (normal y *roughness*), no con geometría.
- **Fuentes:** tres familias; solo los pesos usados.
- **La ficha de Torno en ivanchesa.com** sigue con la paleta vieja: pendiente para la sesión de estrategia.

## 1. Resumen

La web y el aparato pasan a «Marfil», la maqueta que aprobó Iván. El aparato 3D es nuevo y sigue siendo procedural: tiene la mitad de triángulos que el de la fase 10 y se genera en un tiempo parecido. El plato HTML (sin WebGL) tiene su misma forma y sus colores. La web sigue la maqueta sección a sección. Usa tres tipografías autoalojadas que suman 74,3 kB, y su contraste es AA en 72 pares medidos. Las tres vistas del aparato que enseña la web son renders del propio motor; solo la de la noche es de Gemini. Nada de lo que hace el instrumento cambia, con una excepción que salió en la revisión: en reposo, «Reproducir» lo despierta (D-11.22). `npm run check` está en verde, el e2e completo pasa y los presupuestos de §5 se cumplen (§6).

**El aparato «Marfil» (11.c, con la revisión de estrategia del 17-12).** Un deck rectangular de 420 × 330 mm, lacado en un marfil casi neutro (`#e9e4d6`) con grano fino, con las esquinas redondeadas (20 mm) y un panel derecho separado por dos juntas finas, sobre un zócalo grafito de 9 mm con su línea de separación y cuatro patas de goma:
- a la izquierda, el disco: plato grafito, vinilo con surcos finos y apretados y cuatro pausas entre pistas (textura procedural de 1 × 2048, sin geometría) que dan un brillo suave en anillos, etiqueta marfil con su marca casi invisible y eje de acero;
- arriba a la derecha, el brazo de aluminio: poste con su arandela, cubo, contrapeso, barra y una cabeza que acaba en fieltro gris. En reposo, el fieltro descansa sobre el vinilo, abajo a la derecha, como en la maqueta; girado del todo, más dentro. Sigue siendo el filtro;
- el dial del tempo, grande y moleteado, con su escala de 11 marcas impresa; debajo, la pantalla de puntos ámbar, que en reposo dice «torno» en letras grandes;
- delante a la derecha, las tres teclas cobalto con perfil de tecla y su icono crema, juntas en un bloque bajo la pantalla y tan ancho como ella, en todos los tamaños (D-11.19): grabar (con su piloto dentro del círculo del icono), reproducir y deshacer;
- delante a la izquierda, «TORNO» impreso, bien separado del primer dial, y los cuatro diales moleteados, con su número y su piloto en el punto de la raya;
- la rueda del volumen asoma por el canto derecho y el reposo por la trasera: desde delante casi no se ven. El reposo se pulsa con el teclado o, con el ratón y el dedo, desde detrás («Inspeccionar»); para salir de él basta «Reproducir».

**El plato HTML (11.d).** La cubierta vista desde arriba, rectangular. Arriba, las piezas en su sitio (`instrument/plate.ts`, sacado de `layout.ts`): el disco, el dial del tempo, el reposo, la rueda y el brazo. Delante, la fila de los diales y las teclas, que en el móvil se parte en dos filas de canto a canto. Ninguna zona de 44 px pisa otra ni el disco, ni se sale del plato, a 320, 375 y 1440 px (e2e nuevo).

**La lectura del estado,** debajo del aparato y encima de la barra: una franja fina entre dos líneas, sobre el fondo de la página, la misma en el 3D y en el plato (D-11.23). No tapa nada.

**La web (11.b y 11.e, el subagente).** Paleta y tipografías de la maqueta, el armazón (la cabecera, con «Pausar movimiento», y el pie con «TORNO» gigante), la portada entera, «Sobre el proyecto» y la 404 con el sistema nuevo. Las pestañas de la guía son radios nativos y funcionan antes de hidratar. El movimiento de la maqueta se para con la pausa y con `prefers-reduced-motion`.

**Las imágenes (11.f).** `render-poster.mjs` renderiza con el motor los dos pósteres del escenario y tres imágenes de la portada, cada una sobre el fondo de su sección: el aparato desde arriba (la banda azul), de cerca (la guía) y despiezado (la ficha). Renderiza también la imagen para compartir, con las tipografías nuevas. El GIF del README está grabado otra vez.

**El 22-12, la segunda revisión de estrategia y las teclas.** Iván decidió que las tres teclas van juntas también en el móvil. La lectura del estado, que era un recuadro negro encima del aparato, pasa a su franja. «TORNO» se separa del primer dial, el texto de la noche ya no pisa el aparato y «Pausar movimiento» deja de tapar texto. Al medir las teclas en todos los tamaños salió otro fallo: con un móvil pequeño tumbado y en pantalla completa, el aparato se quedaba pequeño y la tecla de en medio bajaba de 24 px. Corregido (D-11.27). Con todo eso hecho, las imágenes de la web, las capturas y el GIF se renderizaron otra vez, una sola vez. Punto por punto, en «Respuesta a la segunda revisión de estrategia».

## 2. Criterios de aceptación

| Criterio | ✅/❌ | Evidencia |
|---|---|---|
| Capturas antes/después y del modelo junto a la referencia, coherentes con la maqueta | ✅ | Antes y después, las mismas 24 capturas cada una (1440, 375 y 320 px, con el foco del teclado y las páginas enteras): `img/fase-11/antes/` y `despues/`. El modelo junto a la maqueta: `img/fase-11/modelo/` (5 parejas). Vistas y encuadres del 3D, en escritorio y móvil: `img/fase-11/`. La lectura del estado, en reposo, con el menú abierto y en pantalla completa, en nueve tamaños de ventana: `lectura-escritorio.jpg`, `lectura-movil.jpg` y `lectura-tumbado.jpg`. Lista en §7 |
| §5 medido y cumplido | ✅ | §6: fuentes 74,3 kB; primera visita a `/` 536,4 kB sin el 3D y 1,36 MB con él; chunk 3D 669,1 kB; JS inicial 328,6 kB; generación, de 91 a 109 ms de mediana según el nivel; tarea más larga, de 109 a 114 ms de mediana (una carga de 63 pasó de 200 y no se ha repetido: §6); VRAM 44,5 MB (alta) y 23,3 MB (baja); 144 fps en los tres niveles; 0 fps en reposo (`e2e/stage.spec.ts`); Lighthouse, 95 · 100 · 100 en `/` y 97 · 100 · 100 en `/sobre-el-proyecto`; LCP 2,47 y 2,16 s; CLS ≤ 0,001 |
| AA medido en todos los textos y controles; axe sin violaciones; teclado y sin WebGL | ✅ | `node scripts/contrast.mjs`: 72 de 72 pares AA (DISENO §2.1), con el foco de dos bandas sobre el marfil, el vinilo y las teclas, y el anillo ámbar de la capa elegida frente a su perfil (9,4:1). En la noche, donde el texto va sobre la imagen, medido sobre la propia imagen en cinco anchos: 6,9:1 como poco el titular y 8:1 el texto. axe: `e2e/static.spec.ts` (tres rutas y la portada recorrida entera) y `e2e/a11y.spec.ts` (320 px, zum al 200 % y espaciado 1.4.12). Teclado y sin WebGL: `e2e/instrument.spec.ts`, con el e2e nuevo de las zonas del plato |
| 0 cookies y 0 peticiones a terceros, también con las fuentes nuevas | ✅ | `e2e/static.spec.ts`: «0 cookies y 0 peticiones a terceros, recorrida entera» en las tres rutas, y «las fuentes son solo las tres del subconjunto latino y no hay peticiones a terceros» |
| e2e en verde; referencias visuales borradas para el CI | ✅ | Entero, el 22-12, sobre el código final: 221 pasan, 10 se saltan a propósito y ninguno falla (§6). Las 14 referencias de Linux, borradas (`70cd803`); el primer CI las escribe (PENDIENTES) |

## 3. Tareas del plan

| Tarea | Estado | Notas |
|---|---|---|
| 11.a · El antes | hecha | `1b2e2e5`; `capture-tone.mjs` en JPEG (`6077611`, backlog #12) |
| 11.b · Tokens y fuentes | hecha | el subagente: `9e0cbb1`, `f7c2bcd`, `5ea4dba`, `7cb3ba3`. Los pares del aparato, al día al cerrar (`a30babb`) |
| 11.c · El aparato nuevo | hecha | `b4691e3`, `99e2745` |
| 11.d · El instrumento HTML | hecha | `c456e3f`, `ecf6579`, `f24744e`; la fila de delante, en su componente (`257c087`) |
| 11.e · La web | hecha | el subagente, 17 commits de `906bb0c` a `cbe2e04` (rama `fase-11-web`, fusionada aquí por avance rápido) |
| 11.f · Pósteres, OG y README | hecha | `70cd803` (imágenes, OG, GIF, referencias visuales), `51ff30e` (README) |
| 11.g · El después y la documentación | hecha | `c3ecfc2` (capturas y ficha), `199e42d` y `0ea9914` (DISENO), `96240b7` (D23), `a4bad29` (cifras del modelo) |
| Revisión de estrategia del 17-12 | hecha | `bd0b655` (el aparato), `59eec39` (el espejo fuera de las capturas), `fb92a80` (la rueda, en el móvil), `41bf6aa` (las teclas), `cbca252` (DISENO y PENDIENTES), `7138075` (las parejas del modelo); «Respuesta a la revisión de estrategia» |
| Revisión independiente | hecha | `98a2562` (la lectura), `3fbc6cb` (el móvil tumbado), `3c51ad9` (el reposo), `3cc99fc` (el foco), `61e2655` (textos y comentarios), `7537c0c` (el peso); tras la comprobación, `cca097a` (la tira) y `e468436`; «Respuesta a la revisión» |
| Segunda revisión de estrategia y las teclas, 22-12 | hecha | `e7879a9` (las teclas y «TORNO»), `cce11f4` (la franja de lectura), `da659b7` (la noche), `44618c4` («Pausar movimiento»), `d173646` (el autoguardado, a su eje), `6a5cbfc` (las imágenes de la web), `f006b59` (capturas, parejas, láminas y GIF), `d633831` (el móvil tumbado y la pantalla completa), `abae18d` (el peso), `12a3ee0` (la respuesta sobre el móvil); «Respuesta a la segunda revisión de estrategia» |
| Segunda revisión independiente | hecha | `d9383c2` (la cabecera), `84b71d1` (la pantalla completa); «Respuesta a la segunda revisión independiente» |
| 11.h · Cierre | hecha | `npm run check`, e2e, Lighthouse y `--medir` sobre el código final (§6), revisión, DIARIO y la propuesta de 1.2.0 (§10) |

## 4. Desviaciones del plan y motivo

- **Lo que el aparato tiene y la maqueta no enseña** (PLAN 11.c, «en un sitio discreto y coherente»), casi invisible desde delante desde la revisión de estrategia (punto 4):
  - **la rueda de volumen**, en el canto derecho: asoma 4 mm por una ranura, a media altura del cuerpo, entre la base del brazo y la junta del panel. Hacia arriba, más volumen, como una rueda de pulgar;
  - **el reposo**, un botón de aluminio con su bisel en la trasera, cerca de la esquina de la izquierda. Al pulsarlo se hunde hacia dentro;
  - **los pilotos de las capas**, un punto de luz al final de la raya de cada dial, y **el de grabar**, dentro del círculo del icono de su tecla.
- **Las teclas, juntas en todos los tamaños** (decisión de Iván del 22-12; D-11.19), como en la maqueta. PLAN §4.7 cambia solo para ellas: 44 px de alto y, de ancho, lo que hay de una tecla a la siguiente, nunca menos de 24 px ni pisando otra, y 44 × 44 en cuanto caben. El resto de controles sigue en 44 × 44. Hasta entonces, en el móvil iban a 50 mm entre ejes.
- **Con un móvil pequeño tumbado y en pantalla completa, el aparato se quedaba pequeño** (salió al medir las teclas en todos los tamaños). A 667 × 375 la tecla de reproducir medía 21,9 px de ancho y a 568 × 320, 15,2; en pantalla completa a 320 px, 22,5. Otros controles bajaban de 44. Ahora la caja toma todo lo que deja la barra y ninguna zona falla (D-11.27; la tabla de las zonas, en §6). Con eso se arreglan también dos cosas que venían de la v1.1: el aparato de 130 px o menos en ventanas muy bajas, y el de casi nada con el zum al 400 % (320 × 256 px, WCAG 1.4.10).
- **La pantalla del aparato, tan ancha como las teclas** (98 × 22 mm, delante del dial). En reposo dice «torno» en letras de puntos grandes: 15,4 px de alto (`screenFontPx`) en el escenario a 1440 px. Con el estado, su letra en el lienzo es de 5 px, y se lee en la franja de debajo.
- **La web, donde se separa de la maqueta** (el subagente, con su porqué):
  - la anatomía de un bucle, con un solo color de onda: los cuatro colores de la maqueta no pasaron el validador de `dataviz`. Cada fila lleva su nombre y la figura va descrita;
  - «Cómo se toca» en lugar de «Enséñame cómo»: en `ESTILO.md`, los enlaces dicen adónde llevan;
  - «Pausar movimiento» lleva la etiqueta fija y `aria-pressed`. En la maqueta cambiaban a la vez la etiqueta y el estado. Y va en la cabecera, no fijo en una esquina, donde tapaba texto (D-11.25);
  - la noche: la imagen, pegada a la derecha y fundida con el fondo, y el párrafo, más estrecho, para que el texto no pise el aparato a ningún ancho (D-11.26).
- **El detalle de la guía es un recorte, no un encuadre propio.** El motor no tiene un encuadre de cerca para `?captura=1` (los de la guía llevan el foco y su anillo). La imagen sale de la vista de tres cuartos, renderizada a 3840 × 3072 px y recortada en 4:3. Se ven el dial del tempo, la pantalla, las tres teclas y la punta del brazo. No se ha tocado el código de la app por una imagen.
- **Lo que salió al pasar los e2e enteros.** Los proyectos del 3D (`escena-dev` y `escena-estatico`) no se habían pasado con la web nueva. Fallaron cinco tests de `stage.spec.ts`:
  - **la cabecera fija tapaba lo que se desplazaba a la vista** entre 48 y 61,24 rem (D-11.14). Arreglado en `shell.css`, con un e2e nuevo en `a11y.spec.ts`;
  - **«Ver en el instrumento» ya no estaba a la vista:** la guía va en pestañas, y el test elige antes la del control;
  - **la oclusión, con otras piezas:** el test de antes contaba con piezas que ya no se tapan. Desde la revisión de estrategia usa las de los cantos, como `projection.spec.ts`: de frente, el cuerpo tapa el reposo, y desde 80° a la izquierda y 10° de altura, la rueda del volumen;
  - **las zonas del móvil, con el brazo sobre el disco:** el e2e permite ese par, como el test unitario (D-11.4).
- **La rueda del volumen no se podía tocar en el móvil** (salió en el e2e tras la revisión de estrategia). Al pasar al canto derecho, a su zona de 44 px le faltaban unos píxeles dentro del lienzo a 320 y a 360 px, y el control se ocultaba. Ahora la zona se mete en el lienzo antes de decidir si se ve (`fb92a80`), y `projection.spec.ts` comprueba que las doce están a la vista a 320, 360 y 390 px. Antes solo miraba que no se pisaran.
- **`npm run capturas` se quedaba esperando.** Para el aparato sonando, el script leía «40 BPM» en la lectura de la pantalla, que entre el punto 8 de la primera revisión de estrategia y el 22-12 no se veía en las capturas. Salió al rehacerlas. Desde que la lectura va en su franja se ve también en ellas, y el script vuelve a esperar a verla.
- **Las juntas del panel se veían a trazos** en una pantalla a 1×, con el aparato entero y de lado («Inspeccionar», la vista de tres cuartos). Son de 0,8 mm: ahí, menos de un píxel. Ahora van pintadas en la cubierta y son líneas continuas a cualquier distancia (D-11.21). Se vio al mirar las capturas finales, el 22-12.
- **La lectura de la pantalla cambia de sitio dos veces** (D-11.23). Empezó en la esquina de arriba, donde tapaba la del aparato y el reposo desde los 768 px de ancho y, a 1024 × 768, un filo del disco. Una versión anterior de este informe decía que no había ningún control debajo: no era verdad, faltaba el reposo en la cuenta. La revisión independiente la bajó al pie de la caja, y la segunda de estrategia la sacó de ella: una franja en su propia fila, que no tapa nada en ningún tamaño ni encuadre, tampoco en «Inspeccionar».
- **El reposo, solo desde detrás, y «Reproducir» despierta el aparato** (revisión, #2; D-11.22). Es el único cambio en cómo se comporta el instrumento, y también vale para el plato HTML y el teclado.
- **Con el móvil tumbado, dos fallos que no salían en las pruebas** (los encontró un barrido de 252 tamaños de ventana al aplicar la revisión):
  - **la portada se ensanchaba.** Entre 860 px y el escritorio, en una ventana apaisada de menos de 512 px de alto (un móvil grande tumbado), el titular y el aparato iban en dos columnas y la página se salía: 249 px a 932 × 430. En `main` pasaba de 1024 a 1366 px. Ahora, ahí, una columna (`home-page.ts`) y ningún tamaño se sale;
  - **«Pantalla completa» encogía el aparato.** A 667 × 375 pasaba de 302 × 241 px a 55 × 44, también en `main`. Ahora, en un móvil, nunca es más pequeña que en la página (`instrument-stage.ts`), y lo comprueba un e2e en cuatro tamaños. En una pantalla de pie casi cuadrada sí mide menos (D-11.27).
- **«TORNO» tocaba el hueco del primer dial,** y desde algunos encuadres el dial le tapaba el final. Se corrigió en dos veces. Ahora la letra es de 7,5 mm y acaba a 23 mm del dial, casi otro tanto de lo que mide (26 mm), como en la maqueta: la fila de diales va 20 mm más a la derecha. El test de lo impreso mira de punta a punta del rótulo; antes, solo su punto de anclaje.
- **El despiece de la ficha ya no se multiplica con la banda** (`mix-blend-mode: multiply`). Hacía falta para la imagen de relleno, que tenía otro fondo. El render lleva el fondo de la banda: multiplicado, oscurecía el marfil y el cobalto del aparato. La elipse que funde el canto pasa del 70 % al 88 %, y las piezas caben dentro.

## 5. Decisiones técnicas nuevas

- **D-11.1 · El deck, con `ExtrudeGeometry` y la UV en planta.** El cuerpo es un rectángulo redondeado extruido con bisel; el grano del lacado va en mosaico cada 80 mm en x y z, sin estirarse (`instrument.spec.ts`). *Alternativa:* un `RoundedBoxGeometry` de three/addons, que no deja el bisel de 2,5 mm ni el panel separado.
- **D-11.2 · Lo impreso, en un plano con las esquinas redondeadas.** El rectángulo transparente de antes asomaba por las esquinas redondeadas del deck y la silueta del encuadre se salía un 0,2 % (el test de la silueta lo pilló). *Alternativa:* recortar la textura con alfa, que deja la geometría igual de grande.
- **D-11.3 · El vinilo, sin brillo anisótropo.** Con `anisotropy` (aun a 0,3), el reflejo del estudio se partía en radios, uno por cada tramo del torneado. Los surcos los dibujan las texturas de color y de rugosidad. Desde la revisión de estrategia (punto 3), son finos y apretados (1 × 2048, tres octavas de anillos) y el barniz (`clearcoat` 0,6) lleva la misma rugosidad (`clearcoatRoughnessMap`): el reflejo se parte en anillos suaves.
- **D-11.4 · Las zonas de 44 px, dentro del lienzo y sin pisar el disco.** `separateZones` aparta las zonas solapadas dentro de los límites del lienzo y empuja fuera del disco (una elipse del tamaño de su caja) todas menos la del brazo, que acaba encima a propósito. Son 16 pasadas (antes 8).
- **D-11.5 · El foco, en dos bandas** (cobalto `#2544db` y halo crema `#f4f0e6`): sobre cada fondo, una de las dos pasa 3:1. Sobre el marfil de la cubierta y del plato (`#e9e4d6`), el cobalto: 5,65:1. Sobre el vinilo (`#121211`), el crema: 16,5:1 (el cobalto solo, 2,6:1). Sobre las teclas cobalto, el crema: 6,3:1. Lo usan el 3D (anillo y halo), las zonas proyectadas y el plato HTML. Resuelve el backlog #10: el foco es cobalto y el anillo de la capa elegida, ámbar, perfilado en oscuro por los dos lados (el ámbar sobre el marfil da 1,5:1; sobre el perfil, 9,4:1).
- **D-11.6 · El plato HTML, en una rejilla con dos filas.** Arriba, una zona con la proporción de la cubierta y las piezas grandes en su sitio (`plate.ts`); delante, la fila de diales y teclas, en flex. En lo absoluto, `grid-area: 1 / 1` deja las líneas de cierre en `auto`, que es el borde del plato: se dan las cuatro (`1 / 1 / 2 / 2`).
- **D-11.7 · La fila de delante del plato, en su componente** (`InstrumentFront`). Con el plato rectangular, los estilos del instrumento HTML llegaban a 5,58 kB, por encima del aviso de 4 kB por componente (`angular.json`). El presupuesto no se sube. Los diales de las capas, sus medidores y pilotos, «TORNO» y las teclas pasan a un componente hijo, y el plato pinta los medidores desde fuera (`front().meters()`). Quedan 4,63 kB entre los dos: menos de 4 kB cada uno. El orden del tabulador y los selectores de los e2e no cambian. *Alternativa:* pasar reglas a los estilos globales, que las sacaría del componente que las usa.
- **D-11.8 · Las imágenes del aparato, del propio motor y sobre el fondo de su sección.** `render-poster.mjs` captura el lienzo transparente en `?captura=1` y le pinta el color de su banda al pasarlo a WebP: el azul hondo para la vista desde arriba, `--color-surface-2` para el detalle y `--color-surface` para el despiece. Cada imagen se encaja (`fit`) para que el aparato, con su sombra, quepa dentro de la máscara que funde el canto con la banda (el 88 % del radio). El motor no pinta a más de 2× y, desde 1,5×, sin suavizado; por eso el script agranda la caja del escenario hasta el tamaño del render (2400 × 1920; 1600 × 1600 el del móvil; 3840 × 3072 el detalle), a 1× y con el suavizado del motor, y luego reduce. Hasta el 22-12 se subía la densidad de la página, y los bordes salían escalonados, sobre todo en el detalle. *Alternativa:* WebP con alfa. En la fase 10 el póster pesaba un 50 % más.
- **Las del subagente** (web; el detalle, en su nota y en `DISENO.md`):
  - **D-11.9 · Las pestañas de la guía son radios nativos** en un `fieldset`, con `:has()`. Funcionan antes de hidratar y con las flechas. El primero se marca en el servidor y, si no hay ninguno, al hidratar: la hidratación deshacía lo elegido antes de hidratar (e2e con la CPU ×6);
  - **D-11.10 · La intro y las preguntas van con `@defer (hydrate never)`**, porque son estáticas y un `[open]` reaplicado al hidratar cerraba un `details`;
  - **D-11.11 · Los estilos del armazón, globales** (`src/styles/shell.css`): los de un componente viajan en su JS. El JS inicial de `/` pasa de 332,7 a 327,6 kB (aviso > 330);
  - **D-11.12 · Las medidas del texto, en `em`, y reservas con métricas para Plex Mono.** Con `ch` la portada cambiaba de líneas al llegar las fuentes: CLS de 0,071 en un móvil lento simulado. Ahora, 0,001;
  - **D-11.13 · «Pausar movimiento», fijo abajo**, con `scroll-padding` arriba y abajo. *Sustituida por D-11.25 el 22-12.*
- **D-11.14 · El `scroll-padding` de arriba, con las filas de la cabecera.** De 48 a 61,24 rem la cabecera sigue fija, pero la navegación baja a su fila: mide 7,25 rem (115 px), no los 4 rem de `--header-height`. Con 76 px de `scroll-padding`, el foco, un ancla o el control que enseña «Ver en el instrumento» podían quedar debajo. Lo pilló un e2e del 3D a 800 × 600: la zona de la capa 1 acababa bajo «Sobre el proyecto». En ese tramo, `scroll-padding-block-start` pasa a 7,25 + 0,75 rem (`shell.css`, junto a los cortes de la cabecera). Lo vigila un e2e nuevo: a 800 y 1440 px recorre la portada con el tabulador hacia delante y hacia atrás, y salta a cinco anclas. Ningún foco ni título queda tapado. *Alternativa:* una cabecera de una sola fila en ese tramo; habría que esconder o encoger la navegación, que la maqueta enseña entera.
- **D-11.15 · La pantalla en reposo dice «torno» en grande, y no alterna** (revisión de estrategia, punto 2). `restingDisplay` (`instrument/display.ts`) reconoce la pantalla de recién abierto: 90 BPM en pausa, la capa 1 vacía, toma libre, sin pilotos y sin menú. Entonces el pintor dibuja la palabra con su propia letra de 5 × 7 puntos en una retícula de 9 de alto (`bannerDots`, sacada de la proporción de la pantalla), y el *shader* cambia de retícula (`uScreenDots` y `uScreenGap`). En cuanto cambia algo, el estado (dos líneas y los carriles de las capas), con la retícula fina. *Alternativa:* alternar o desplazar el estado con un temporizador; pintaría fotogramas en reposo (0 fps, PLAN §5), y el estado ya está en la franja de lectura.
- **D-11.16 · Las piezas del canto** (punto 4). `Placement` lleva la cara de la pieza (`face`: `top`, `right` o `back`): la rueda y el reposo van en los cantos, a media altura del cuerpo (`EDGE_HEIGHT`). La proyección usa su forma de verdad (la caja que asoma de la rueda; el círculo de pie del reposo) y su punto visible para la oclusión, y el anillo del foco gira hacia su cara (`highlightFace`). En el encuadre del móvil, una zona que asoma por el borde del lienzo (la de la rueda, en el canto derecho) se mete en él lo que le sobra a su pieza (`zoneRange`), antes de decidir si el control se ve y antes de apartarse de las demás. El reposo va a 176 mm del centro, para que su zona del móvil no pise el disco, y la rueda, a 40 mm detrás del centro, para que en el plato HTML su ranura quede entre la arandela del brazo y el dial del tempo.
- **D-11.17 · La lectura de la pantalla, oculta en `?captura=1`** (punto 8 de la primera revisión de estrategia). *Ya no hace falta desde D-11.23:* la franja no tapa el aparato, así que se ve en las capturas como la ve quien entra. Los pósteres y las imágenes de la web fotografían solo la caja del 3D.
- **D-11.18 · La luz, blanca** (punto 5): la principal pasa de `#fff6ea` a `#ffffff`, el entorno de 0,5 a 0,4 y el marfil de `#e4ddcc` a `#e9e4d6`, en el 3D y en el plato HTML. El *tone mapping* (Khronos PBR Neutral) y la exposición (1) no cambian.
- **D-11.19 · Las teclas, juntas en todos los tamaños** (decisión de Iván del 22-12). `KEY_ROW` guarda una sola fila: teclas de 32 × 28 mm, a 2 mm y en una cama, un bloque de 100 mm centrado bajo la pantalla, que mide lo mismo (98 mm).
  - **Las medidas** salen de `docs/maqueta/marfil/img/detalle.webp`: el bloque y la pantalla, igual de anchos, ocupan allí cerca del 69 % del panel y aquí el 67 %; el ancho de cada tecla es 1,14 veces su fondo, y su icono, algo más de un tercio de la cara.
  - **Las zonas:** donde dos no caben, se recortan a medio camino entre sus piezas (`trim`, en `projection.ts`), y luego las de los lados crecen hacia fuera hasta 44 px si hay sitio (`widen`). La de en medio, reproducir, mide el paso entre teclas, 34 mm.
  - **En «Inspeccionar»** hace falta el mismo recorte: a 38° de giro, casi toda la cara de grabar y de reproducir caía en dos zonas a la vez, y un clic podía ir a la tecla de al lado. Un test recorre 45 ángulos: el centro de cada tecla es solo suyo, y al menos tres cuartas partes de su cara también.
  - *Antes,* y hasta la decisión, iban juntas en el escritorio y separadas en el móvil (`keySpacing`, ya borrado). Los gestos, los atajos y el orden del tabulador no cambian. *Alternativa (B):* separadas siempre, que se aparta de la maqueta.
- **D-11.20 · El anillo del foco rodea la pieza, no su zona.** La zona no se ve, y la de una tecla (44 px de alto) llega hasta la pantalla: el anillo la tapaba justo al tocar con el teclado, y en los diales tapaba el número de la capa. `place()` escribe también la caja de la pieza (`--ring-*`), con 24 px como poco. En las teclas, con el teclado, el anillo de luz del 3D no se enciende: iría por el mismo sitio, uno dentro de otro. Con el ratón encima, sí. *Alternativa:* encoger la zona de las teclas; perderían toque.
- **D-11.21 · Las juntas de la cubierta, en la textura de lo impreso; por los cantos, en relieve.** `deckSeams` (`print.ts`) da las dos líneas en mm, y se pintan con lo demás: la textura lleva mipmaps y filtrado anisótropo, así que una línea de menos de un píxel sale más clara, no a trazos. Por los cantos siguen siendo geometría y ahora doblan con el redondeo, con sus mismos cuatro tramos y a una décima de él. Antes dejaban un hueco de 3 mm ahí, y por detrás no bajaban. *Alternativa:* ensancharlas; de cerca se verían gruesas, y de lejos seguirían a trazos con menos inclinación.
- **D-11.22 · En reposo, «Reproducir» despierta el aparato, y el puntero solo llega al botón de reposo desde detrás** (revisión, #2). El botón va en la trasera, como pidió la revisión de estrategia, y era la única salida anunciada: con el ratón se entraba sin querer, pulsando una esquina en la que no se ve nada, y no se encontraba cómo volver. Ahora `play` (y «Empezar con sonido») llama a `wake()` dentro del propio gesto, y los dos avisos dicen «Reproducir». La proyección da la dirección a la que mira la pieza (`ControlShape.facing`, `facesAway`), y con la cámara delante su zona no recibe el puntero (`is-away`), pero conserva el foco y las teclas. Grabar no despierta: `record()` necesita el motor listo y esa pulsación se perdería. *Alternativas:* un botón «Volver» en el aviso, que es un control más fuera del aparato; o un icono impreso en la cubierta, que cambia lo decidido en el punto 4 (queda para Iván, §9).
- **D-11.23 · La lectura del estado, en una franja con su propia fila** (segunda revisión de estrategia, punto 2; antes, la revisión independiente, #1). Va debajo del aparato y encima de la barra, en tinta sobre el fondo de la página y entre dos líneas finas.
  - **Una línea** donde la barra va en una fila (a 768, 1280 y 1440 px) y **dos** en las columnas estrechas (el móvil y, al lado del titular, a 1024 px), sin líneas vacías.
  - **El menú, las preguntas y la ayuda** ocupan una línea más, que tiene su sitio siempre guardado (`--stage-reading-height`): al abrirlos no se mueven ni el aparato ni la barra. Solo con el texto más largo (sonando, en silencio, con un nombre largo y una toma de 2 compases) la barra baja una línea a 320 px y en algún móvil tumbado; el aparato, nunca.
  - **Clara y no negra.** Se pintaron las dos en todos los estados. La clara no deja una masa oscura bajo el aparato, que competía con él en el móvil (idea del backlog desde la fase 10, #9), y habla como la franja de rasgos de la portada.
  - **La misma en el plato HTML,** que tenía un recuadro negro de cuatro líneas con dos vacías. Esto no lo pedía la revisión: es para que la lectura sea una sola.
  - **La línea del autoguardado,** centrada en el mismo eje que la franja y la barra: iba 30 px a la izquierda. Tampoco lo pedía.
  - **Los lectores de pantalla** oyen lo mismo que antes: la franja no es una región viva, y el resumen con antirrebote va aparte.
  - *Alternativas:* al pie de la caja, como hasta ese día, que tapaba el aparato en «Inspeccionar»; o solo dentro de la pantalla del 3D, donde el estado se queda en 5 px.
- **D-11.24 · El contexto de WebGL y las texturas del 3D, en dos tareas.** Crear el `WebGLRenderer` y generar las texturas de los materiales iban seguidos, y en la rama eran la tarea más larga de la carga: 120 ms de mediana y, en una carga suelta, 172. Ahora `create()` cede el hilo entre los dos (`engine.ts`), como ya hacía `#rebuild` entre sus tramos desde la fase 8. En cinco cargas por build, alternadas y con el PC tranquilo, la del 3D baja de 120 a 90 ms (107 en `main`) y la más larga de la carga, de 120 a 99 (107 en `main`). *Alternativa:* dejarlo, porque entraba en los 200 ms de §5; en un equipo más lento quedaba menos margen.
- **D-11.25 · «Pausar movimiento», en la cabecera** (segunda revisión de estrategia, punto 5). Es un botón de icono de 44 px en la cabecera de todas las páginas, con su nombre en una etiqueta al pasar por encima o con el foco. En el móvil, donde la cabecera no es fija, hay otro en la barra del instrumento, junto a lo que se mueve; los dos son el mismo ajuste. Entre 600 y 980 px (560 hasta D-11.28), donde la navegación baja a su fila, se queda en la de la llamada; en el móvil va al final de la de la navegación. El tabulador sigue las filas que se ven (`reading-flow`), y en los navegadores que aún no lo admiten sigue el HTML y sube una sola vez. Su etiqueta sale donde no tapa ningún enlace de la cabecera, de 320 a 1920 px (salvo la larga, la del movimiento reducido por el sistema, por debajo de 360 px: §10). La maqueta lo tiene fijo en una esquina: ahí tapa texto en algún punto de la página, esté donde esté. Sobran el foco de dos bandas de ese botón y sus siete pares de contraste (de 79 a 72), el hueco del pie y el `scroll-padding` de abajo. *Alternativas:* esconderlo al desplazarse, que lo quita de la vista mientras algo se mueve (WCAG 2.2.2); o dejarle un margen a todas las secciones.
- **D-11.26 · La noche, con la imagen a la derecha** (punto 4). La imagen se ancla a la derecha con su proporción, su lado izquierdo (la mesa) se funde con el color de la noche y el párrafo es más estrecho (24 letras por línea). Entre el texto y el aparato quedan siempre más de 24 px, de 861 a 2560 px de ancho (e2e con seis anchos). La imagen es la misma.
- **D-11.27 · La caja del 3D, nunca tan pequeña que falle una zona.** En el móvil mide 21 rem de ancho como poco (`--stage-min-width`), o toda la pantalla si es más estrecha: con eso la tecla de reproducir pasa de 24 px.
  - **Tumbado,** la columna de la barra se queda en lo que mide su fila más larga (16 rem; antes, 18) y la caja llega al borde izquierdo de la pantalla si le hace falta. Con menos de 40 rem de ancho no caben las dos cosas, y la página va como de pie.
  - **En pantalla completa** se ve todo a la vez: la caja deja sitio a la lectura y a la barra. En un móvil mide lo mismo que en la página o más. En una pantalla de pie casi cuadrada mide menos, porque en la página la barra queda más abajo: en un plegable abierto (673 × 841), de 673 a 581 px, con todas las zonas en su medida. Si no cabe todo, se desplaza: solo pasa en tres de los 17 tamaños medidos, los de 320 px de alto o menos.
  - **El póster** de un móvil pequeño tumbado es el del escritorio, con la proporción de su caja. Antes salía el cuadrado en una caja de 5:4, también en la v1.1.
  - *Alternativas:* dejar la barra en iconos, que quita los nombres de los encuadres; o, en pantalla completa, la caja siempre como en la página, que en esas pantallas deja la barra fuera de la vista.
- **D-11.28 · Lo que depende del ancho de la letra** (al publicar, con el primer CI de la rama). En Linux la letra se coloca en píxeles enteros y sale algo más ancha: la línea del autoguardado mide 592 px, y no 580. Dos sitios no tenían margen para eso:
  - **Esa línea** iba centrada bajo la lectura, y las dos empezaban a la vez solo porque medían casi lo mismo (la franja, 576 px): en Linux empezaba 8 px antes. Ahora empieza donde la franja, mida lo que mida su texto.
  - **La etiqueta de «Pausar movimiento»,** a 560 px de ancho, pasaba a 1 px de «Sobre el proyecto», y en Linux lo tapaba. El reparto del móvil llega ahora hasta 600 px, donde quedan 38 px.
  - **Los dos e2e** piden el margen de verdad: 1 px de desvío (antes, 3) y 8 px de aire (antes, ninguno). Medido también con 0,2 y 0,4 px más por letra: la línea, en 13 tamaños de ventana; la etiqueta, de 320 a 1100 px.
  - *Alternativa:* subir la tolerancia de las pruebas, que deja el defecto a quien use Linux.
- **D-11.29 · Las imágenes que cambian de dibujo sin cambiar de nombre llevan la versión en la dirección** (`?v=1.2`; al publicar, `55e8b76`): los dos pósteres, la imagen para compartir y el favicon. `/img/*` y el favicon no llevan hash y se guardan un día. En `torno.ivanchesa.com` los guarda además la caché de Cloudflare de la zona (`cf-cache-status: HIT`; en `*.pages.dev` no pasa), y un despliegue de Pages no la vacía. Hasta un día después, la web nueva habría salido a ratos con el póster del aparato anterior.
  - *Alternativas:* vaciar la caché de la zona en cada despliegue, que pide otra credencial y no llega a lo que ya guardan los navegadores; `max-age=0` para `/img/*`, que no arregla las copias ya guardadas; o los nombres con hash, como los del JS, que es lo mejor a la larga (§10, backlog).

## 6. Salida de los checks

`npm run check`, en verde y sin avisos de presupuesto (el build ya no avisa por los estilos del plato, D-11.7). Pasado por partes el 22-12, para que ninguna orden dure más de dos minutos: `npm run lint`; `test:node` y `test:ng` a la vez; el build, y `check-bundles`.

```
All files pass linting.
All matched files use Prettier code style!
 Test Files  45 passed (45)          ← Node: núcleo de audio, síntesis, archivos, modelo e instrumento
      Tests  659 passed (659)
 Test Files  14 passed (14)          ← Angular (jsdom)
      Tests  98 passed (98)
✔ JS inicial de /                           328.6 kB  (aviso > 330.0 kB · error > 400.0 kB)  4 archivos
✔ JS inicial de /404                        308.1 kB  (aviso > 330.0 kB · error > 400.0 kB)  3 archivos
✔ JS inicial de /sobre-el-proyecto          325.6 kB  (aviso > 330.0 kB · error > 400.0 kB)  4 archivos
✔ Desbloqueo de audio en el inicial           1.9 kB  (error > 2.0 kB)
✔ Motor de audio (engine.ts)                 25.4 kB  (error > 60.0 kB)
✔ Worker export.worker.ts                    41.9 kB  (error > 60.0 kB)
✔ Worker synth.worker.ts                     17.4 kB  (error > 60.0 kB)
✔ Worklet                                    41.0 kB  (error > 60.0 kB)
✔ Chunk 3D (three + escena)                 669.1 kB  (aviso > 800.0 kB)
✔ Fuentes                                    74.3 kB  (error > 150.0 kB)  3 archivos
✔ Primera visita a /                        536.4 kB  (error > 650.0 kB)  HTML, 4 JS, 3 más y 3 fuentes
✔ Primera visita a /404                     422.8 kB  (error > 650.0 kB)
✔ Primera visita a /sobre-el-proyecto       457.9 kB  (error > 650.0 kB)
✔ Archivo más grande (Pages)                0.61 MiB  (error > 25.00 MiB)
✔ Archivos del despliegue (Pages)        47 archivos  (error > 20000 archivos)
✔ Bundle inicial sin motor de audio, síntesis, worklet ni 3D.
```

`npm run e2e` (todos los proyectos: `dev`, `estatico`, `webkit`, `escena-dev` y `escena-estatico`), el 22-12 sobre el código final (`84b71d1`): **221 pasan, 10 se saltan a propósito y ninguno falla.** De los que se saltan, siete comparan el marcador, que solo está en el build, y tres usan el panel de desarrollo: cada uno se pasa en el otro proyecto. Por partes: primero `dev`, `estatico` y `webkit`, solos, porque miden tiempos de audio (155, en 2 minutos); después, los dos del 3D a la vez (31 y 35, en menos de 7). La pasada que la sesión de estrategia vio a medias (169 de 205) no cuenta.

### Los presupuestos de §5

| Presupuesto | Límite | Medido | Cómo |
|---|---|---|---|
| Fuentes | ≤ 150 kB | 74,3 kB (Barlow 22,4 · DM Sans 36,9 · Plex Mono 14,9) | `check-bundles` |
| JS inicial de cada ruta | aviso > 330 kB | 328,6 · 325,6 · 308,1 kB | ídem |
| Primera visita, sin el 3D | ≤ 650 kB | `/` 536,4 kB · `/sobre-el-proyecto` 457,9 · `/404` 422,8 | ídem (sin la precarga del audio, como dice §5) |
| Primera visita, con el 3D | ≤ 1,5 MB | 1359,4 kB (las tres cargas en frío) | `npm run capturas -- --medir` |
| Chunk 3D | aviso > 800 kB | 669,1 kB (663,3 en `main`) | `check-bundles` |
| Generación del modelo | ≤ 150 ms | 96–113,5 ms en frío (alta); 102 (media) y 101,1 (baja) | `--medir`; y la tabla del modelo, debajo: la peor de sus 15 cargas, 117,4 |
| Tarea más larga | < 200 ms | 144 ms como mucho en 62 de 63 cargas; en la otra, 220 | `--medir` y la tabla del modelo, debajo |
| VRAM | ≤ 96 MB alta · ≤ 48 MB baja | 44,5 MB (alta) · 26,8 (media) · 23,3 (baja) | `--medir`, a 1440 × 900 |
| FPS | la frecuencia de la pantalla | 144 · 143,6 · 143,6 fps en alta, media y baja (p95, 7,1 ms como mucho; pantalla de 144 Hz) | `--medir`, panel de la escena, «Medir 5 s» |
| Reposo | 0 fps | 0 fotogramas en reposo | `e2e/stage.spec.ts` («el 3D sigue lo que se toca (pose) sin pintar en reposo») |
| Lighthouse (móvil), rendimiento · accesibilidad · buenas prácticas | ≥ 90 · 95 · 95 en `/`; ≥ 95 en rendimiento en `/sobre-el-proyecto` | 95 · 100 · 100 en `/`; 97 · 100 · 100 en `/sobre-el-proyecto` | `npm run lighthouse`, abajo |
| LCP · CLS | ≤ 2,5 s · ≤ 0,05 | 2,47 s · 0,0010 en `/`; 2,16 s · 0,0003 en `/sobre-el-proyecto`; aparte, CLS 0,0002–0,0011 en las tres rutas (el subagente, Chromium a 1440 y a 375 con la CPU ×4) | ídem |
| Estilos de cada componente | aviso > 4 kB | sin avisos (D-11.7) | `ng build` |

Salida de `npm run capturas -- --medir` (RTX 3060, D3D11), sobre el build final (`84b71d1`), el 22-12. Un 0 en la tarea más larga quiere decir que ninguna pasó de 50 ms:

```
En frío 1: primer fotograma a los 3897 ms; tarea más larga, 220 ms; generación 96 ms; VRAM 44.5 MB; con el 3D, 1359.4 kB
En frío 2: primer fotograma a los 2650 ms; tarea más larga, 105 ms; generación 113.5 ms; VRAM 44.5 MB; con el 3D, 1359.4 kB
En frío 3: primer fotograma a los 2669 ms; tarea más larga, 0 ms; generación 109.2 ms; VRAM 44.5 MB; con el 3D, 1359.4 kB
Nivel high, en frío: generación 113 ms; VRAM 44.5 MB; tarea más larga, 121 ms
Nivel medium, en frío: generación 102 ms; VRAM 26.8 MB; tarea más larga, 0 ms
Nivel low, en frío: generación 101.1 ms; VRAM 23.3 MB; tarea más larga, 144 ms
Sin el 3D (?sin3d=1): 709.2 kB
FPS en alta (lienzo de 637×509 px): 144 fps · p95 7 ms · 720 fotogramas
FPS en media (lienzo de 637×509 px): 143.6 fps · p95 7.1 ms · 718 fotogramas
FPS en baja (lienzo de 637×509 px): 143.6 fps · p95 7 ms · 718 fotogramas
```

**Una carga de 63 pasa de 200 ms, y no se ha repetido.** Es la primera de esa salida: 220 ms, y el primer fotograma 1,2 s más tarde que en las demás. Se ha buscado la causa. La versión final, alternada con la anterior (12 cargas de cada una), da 119 y 118 ms como mucho; y arrancando de cero el servidor y el navegador (12 cargas más), 114. Con las 15 de la tabla del modelo y las 12 de las dos tandas de `--medir` son 63, y las otras 62 no pasan de 144. Parece otro proceso del PC, no la página. Antes de la segunda revisión de estrategia pasó lo mismo: una de 27, 223 ms.

**Los 709,2 kB «sin el 3D» de esa salida no son la cifra de §5.** Esa línea suma todo lo que ha bajado la página con `?sin3d=1` al quedarse quieta: los 536 kB de la primera visita; el instrumento, que llega al acercarse (el plato HTML, su estado y el modelo), 87 kB; y la precarga del audio, que §5 deja fuera (el motor, el worklet y el worker de la síntesis), 86 kB. En `main`, medido igual, son 744,8 kB.

### Las zonas de toque

`trn-stage-controls .zone` en el build final, en la página y en pantalla completa, con el dedo salvo donde se dice. Ninguna zona pisa otra, y **todos los controles que no son teclas miden 44 × 44 px como poco en los 19 tamaños** (320, 344, 360, 375, 390, 430 y 673 de ancho, de pie; 568, 640, 667, 844 y 932, tumbados; dos tabletas de pie y una tumbada; y 1024, 1280, 1440 y 1920 con ratón). De las teclas, grabar y deshacer llegan siempre a 44 × 44. Reproducir mide 44 de alto y, de ancho:

| Ventana | Lienzo | Reproducir, en la página | En pantalla completa |
|---|---|---|---|
| 320 × 640 | 320 × 320 | 25,1 px | 25,1 px |
| 360 × 640 | 360 × 360 | 28,3 px | 28,3 px |
| 375 × 812 | 375 × 375 | 29,5 px | 29,5 px |
| 390 × 844 | 390 × 390 | 30,7 px | 30,7 px |
| 430 × 932 | 430 × 430 | 33,9 px | 33,9 px |
| 568 × 320 | 336 × 336 | 26,4 px | 26,4 px |
| 640 × 360 | 342 × 274 | 25,0 px | 25,7 px |
| 667 × 375 | 368 × 295 | 26,9 px | 27,7 px |
| 844 × 390 | 448 × 358 | 32,8 px | 32,8 px |
| 932 × 430 | 498 × 398 | 36,5 px | 36,5 px |
| 1024 × 768 (tableta y ratón) | 531 × 425 | 39,0 px | 46,7 px |
| 673 × 841 (plegable abierto) | 673 × 673 | 53,4 px | 46,0 px |
| 768 × 1024 y mayores | desde 615 × 492 | desde 45,2 px | desde 54,2 px |

Un barrido aparte, de 252 tamaños de ventana (de 320 a 1920 px de ancho y de 320 a 1180 de alto), en reposo y con el menú abierto: nada se sale ni se pisa, y la barra no se mueve al abrir el menú en ninguno. Otro, de la portada con el plato HTML, «Sobre el proyecto» y la 404 (408 combinaciones): nada se sale ni se corta.

### El modelo frente a `main`

Medido el 22-12 en el PC de desarrollo (RTX 3060, D3D11). `main` es `e49f73b`, servido desde su propio build en un *worktree* con el mismo `serve-pages.mjs`. Cada carga, en un navegador nuevo, cinco por nivel, a 1440 × 1100, y con la CPU por debajo del 20 % antes de cargar. `main` se midió alternándolo con la rama de antes de la segunda revisión de estrategia (`e1dbc2b`); la rama de ahora (`f006b59`), alternándola con ese mismo build, que volvió a dar lo suyo (108,1 · 109,5 · 89,3 ms de generación). Después el aparato no ha cambiado, y la versión final da lo mismo en otras 12 cargas: 104,4 · 101,3 · 92,2 ms.

| Medida | `main` | Rama | Cómo |
|---|---|---|---|
| Triángulos (alta · media · baja) | 111 132 · 81 304 · 54 564 | 54 997 · 41 289 · 28 433 | `data-estadisticas` (`renderer.info`) en `?captura=1`; en el móvil, los mismos |
| Llamadas de dibujo · geometrías | 61 · 61 | 58 · 58 | ídem |
| Texturas · programas | 13 · 10 | 14 · 10 | ídem (una más: los surcos del vinilo) |
| VRAM estimada (alta · media · baja) | 59,5 · 37,8 · 32,8 MB | 44,5 · 26,8 · 23,3 MB | ídem; presupuesto ≤ 96 MB (alto) y ≤ 48 MB (bajo) |
| Generación en frío (alta · media · baja), mediana de 5 | 115,7 · 118,6 · 83,1 ms | 109,3 · 104,1 · 91,4 ms | presupuesto ≤ 150 ms. La peor de 15 cargas: 117,4 ms en la rama y 124,4 en `main` |
| Tarea más larga (alta · media · baja), mediana de 5 | 99 · 105 · 81 ms | 109 · 114 · 110 ms | presupuesto < 200 ms. La peor de 15 cargas: 123 ms en la rama y 128 en `main` |
| Chunk 3D (three y la escena) | 663,3 kB | 669,1 kB | `check-bundles`; aviso > 800 kB |
| Primera visita a `/`, sin el 3D | 579,2 kB | 536,4 kB | ídem |
| Letra de la pantalla en el lienzo (a 1440 px) | 9,1 px | 15,4 px en reposo («torno»); 5 px el estado | `screenFontPx`; el del estado, calculado con las mismas medidas (`firstRowFont`). Se lee en la franja de debajo |
| FPS (alta · media · baja) | 144 · 144 · 144 | 144 · 143,6 · 143,6 | panel de la escena, `--medir` (arriba) |

**La mitad de triángulos, y la generación, parecida:** el deck es una extrusión y no un torneado de muchos tramos, y el moleteado, los surcos y el grano van en texturas. Sale algo más rápida en alta y en media, y algo más lenta en baja. En una tanda anterior de 15 cargas, con el build de antes de D-11.24, una pasó en 4,8 ms el límite de 150.

**La tarea más larga sube de 9 a 29 ms, según el nivel, y es el arranque de la página.** Cada carga tiene dos (desglosadas en la tanda alternada con `main`): el arranque (leer el HTML, estilos y arrancar Angular), de 80 a 84 ms de mediana en `main` y de 108 a 111 en la rama, porque la portada nueva es más larga; y la primera del 3D, de 80 a 105 en `main` y de 71 a 91 en la rama desde que va en dos (D-11.24).

**Una carga suelta pasa de 200 ms** en la rama, de 63 (arriba, con `--medir`). Con un build anterior, otra llegó a 244, con otro proceso arrancando a la vez.

**El peso baja** aunque la portada sea más larga: las fuentes pesan 74,3 kB, frente a los 144,1 kB de Fraunces y Geist Mono, y el póster, 28,1 kB frente a 51,6. El JS inicial sube a 328,6 kB (320,2 en la fase 10) por la portada nueva: quedan 1,4 kB hasta el aviso.

### Lighthouse (móvil: Moto G Power, 4G lento y CPU ×4; mediana de 3 pasadas)

| Ruta | Medida | `main` | Rama |
|---|---|---|---|
| `/` | Rendimiento · accesibilidad · buenas prácticas | 93 · 100 · 100 | 95 · 100 · 100 |
| `/` | FCP · LCP | 2,45 · 2,61 s | 2,28 · 2,47 s |
| `/` | TBT · CLS | 0 ms · 0,0005 | 15 ms · 0,0010 |
| `/` | Peso total | 301,6 KiB | 232,4 KiB |
| `/sobre-el-proyecto` | Rendimiento · accesibilidad · buenas prácticas | 96 · 100 · 100 | 97 · 100 · 100 |
| `/sobre-el-proyecto` | FCP · LCP | 2,29 · 2,29 s | 2,13 · 2,16 s |
| `/sobre-el-proyecto` | TBT · CLS | 0 ms · 0,0002 | 27 ms · 0,0003 |
| `/sobre-el-proyecto` | Peso total | 237,3 KiB | 200,6 KiB |

`npm run lighthouse` en los dos el 22-12 y en el mismo PC (Lighthouse 12.6.1 de `@lhci/cli`, Chrome 159). La rama, sobre el código final (`84b71d1`); `main`, con su build y el mismo `serve-pages.mjs`. Las tres pasadas de cada ruta se separan 0,02 s como mucho.

**La rama pasa los umbrales y `main`, no.** `lhci assert` sale en verde en la rama; en `main` falla, como en la fase 10, por el LCP de `/` (2,61 s, con 2,5 de límite). Lo que se gana son 69 KiB menos de descarga: las fuentes nuevas y el póster.

**El margen del LCP de `/` es de 0,03 s.** El LCP ya no es el póster, sino un párrafo de la portada (`.hero__note`), y el 81 % es el retraso hasta el primer pintado, igual que en `main`. En el CI, con otra máquina, puede salir algo distinto: hay que mirar ese job en el primer push (PENDIENTES).

## 7. Capturas

- **Antes:** `docs/informes/img/fase-11/antes/` (24 JPEG, `capture-tone.mjs`: la portada, el 3D, el plato, «Sobre el proyecto», los créditos y la 404 con el foco del teclado, y las dos páginas enteras, a 1440, 375 y 320 px).
- **Después:** `docs/informes/img/fase-11/despues/`, las mismas 24. Las de la portada entera (`inicio-pagina-*.jpg`) enseñan las imágenes renderizadas en su banda y la ficha con las cifras nuevas.
- **El modelo junto a la maqueta** (rehechas el 22-12, con las teclas juntas y «TORNO» separado): `docs/informes/img/fase-11/modelo/`:
  - `portada-vs-frente.jpg`: `portada.webp` y la vista de frente;
  - `cenital-vs-cenital.jpg`: la vista cenital;
  - `detalle-vs-tres-cuartos.jpg`: el detalle y la vista de tres cuartos;
  - `detalle-vs-detalle.jpg`: el detalle y la imagen de la guía, que sale del motor;
  - `despiece-vs-despiece.jpg`: el despiece y la vista despiezada.
- **El 3D** (`npm run capturas -- --fase=11 --solo=escenario`), en escritorio y móvil: las cuatro vistas con su hoja (`escenario-vistas-*.jpg`), los encuadres de «Tocar» e «Inspeccionar» con la suya (`instrumento3d-encuadres-*.jpg`) y el aparato sonando (`escenario-sonando-*.jpg`).
- **La lectura del estado** (sin `?captura=1`, con el aparato en directo):
  - `lectura-escritorio.jpg`: 1440 × 900 en «Completo», con el menú y en «Capas»; 1024 × 768, 860 × 700 y 768 × 1024; y 1280 × 540, una ventana baja, en «Completo» y en «Controles», sin menú y con él;
  - `lectura-movil.jpg`: 375 × 812 y 320 × 640, en reposo y con el menú;
  - `lectura-tumbado.jpg`: 932 × 430 y 667 × 375, en la página y en pantalla completa.
- **Las imágenes de la web:** `public/img/` (`escenario`, `escenario-movil`, `cenital`, `detalle`, `despiece` y `og.jpg`) y el GIF del README (`docs/img/torno.gif`, 2,1 MB; antes, 2,8).

## 8. Dependencias añadidas

| Paquete | Versión | Motivo | ¿Está en la lista permitida? |
|---|---|---|---|
| `@fontsource/barlow-condensed` | 5.3.1 | Los titulares (700, subconjunto latino) | Sí: aprobada para la fase 11 (PLAN §1) |
| `@fontsource-variable/dm-sans` | 5.3.1 | El texto (variable `wght`, subconjunto latino) | Sí: ídem |
| `@fontsource/ibm-plex-mono` | 5.3.2 | Los rótulos, las cifras y la pantalla del aparato (500) | Sí: ídem |

Salen `@fontsource-variable/fraunces` y `@fontsource-variable/geist-mono`. Sus licencias, en `docs/FUENTES.md`, `public/licencias/` y `NOTICE`.

## 9. Pendientes y `TODO(ivan)`

También en `docs/PENDIENTES.md`.
- **«Marfil» y la versión 1.2.0: hecho.** Iván dio el OK el 22-12 («Publícalo»). El CI de la rama (run 51155400582) escribió las 14 referencias visuales de Linux, miradas una a una y subidas en `a7a6c5d`; en ese mismo CI, Lighthouse da 98 · 100 · 100 en `/`, con LCP de 2,03 s, y 99 · 100 · 100 en `/sobre-el-proyecto`, con 1,68 s.
- **Las teclas:** decidido por Iván el 22-12, juntas en todos los tamaños (D-11.19). Queda verlo en un móvil de verdad: la de reproducir mide de 25 a 37 px de ancho, según el móvil (`docs/PRUEBAS-MOVIL.md`, prueba 17).
- **TODO(ivan): los créditos** (revisión, #9): de TAPE vienen la idea, la familia de colores y letras y el tipo de aparato. La frase, en PENDIENTES; la decide Iván.
- **Opcional: el botón de reposo a la vista** (revisión, #2). «Reproducir» ya despierta el aparato. Si además se quiere ver desde delante, un icono pequeño impreso en la cubierta, que cambia el punto 4 de la revisión de estrategia.
- **TODO(ivan): los textos nuevos o adaptados**, con `reviewed: false`: los de la portada (`src/app/features/product/*.content.ts` y `pages/home/home.content.ts`), «Sobre el proyecto» (`about.content.ts`), la 404 (`not-found.content.ts`), el armazón (`app.content.ts`), la leyenda del plato HTML (`html-instrument.content.ts`), el texto alternativo de la imagen para compartir (`site.content.ts`) y el aviso del reposo (`state/session.content.ts`: «En reposo: pulsa «Reproducir» para volver.»; los demás avisos ya los revisó).
- La ficha de Torno en ivanchesa.com (`../ivan-chesa.es`) sigue con la paleta y el aparato de antes: para la sesión de estrategia.
- La prueba 15 en un móvil real (de la fase 10) sigue pendiente: el móvil emulado no mide una GPU de móvil.

## 10. Propuestas de cambio al plan

### La versión: 1.2.0

Se propone **1.2.0** (menor, como pide el plan): todo lo visible cambia, pero no los controles, los atajos ni lo que se guarda (los proyectos `.torno` y el autoguardado siguen igual). Solo el reposo se comporta distinto: «Reproducir» lo quita. Aplicada el 22-12, con el OK de Iván (`f0ff483`). La entrada propuesta, que es la del CHANGELOG salvo la fecha y un título («Arreglado», como en las otras versiones):

```markdown
## [1.2.0] - AAAA-MM-DD

Un rediseño entero, «Marfil»: la web y el aparato, con los mismos controles y atajos.

### Cambiado
- Dirección visual «Marfil» en toda la web: fondo marfil, tinta casi negra, un solo azul cobalto para la acción y bandas de color (azul hondo, noche y cobalto). Contraste AA medido en 72 combinaciones (docs/DISENO.md §2.1).
- Tipografías nuevas, autoalojadas: Barlow Condensed para los titulares, DM Sans para el texto e IBM Plex Mono para los rótulos (74 kB en total; antes, 144).
- Aparato 3D nuevo, rectangular: aluminio lacado en marfil sobre un zócalo grafito con patas, el disco de vinilo a la izquierda, el brazo arriba a la derecha (acaba en un fieltro que descansa sobre el disco y sigue siendo el filtro), el dial del tempo, la pantalla ámbar (en reposo, «torno» en grande), tres teclas cobalto y cuatro diales delante, con los pilotos en su raya. El volumen asoma por el canto derecho y el reposo, por detrás. Los controles y sus atajos no cambian. Las tres teclas van juntas, también en el móvil: su zona de toque mide 44 px de alto y, de ancho, lo que hay de una a otra, 24 px como poco; los demás controles siguen en 44 × 44.
- En reposo, «Reproducir» despierta el aparato. El botón de reposo va en la trasera: con el ratón o el dedo se pulsa desde detrás («Inspeccionar»), y con el teclado, siempre.
- La lectura de la pantalla, en una franja fina debajo del aparato, en el 3D y en el plato HTML (antes, un recuadro oscuro encima). No tapa nada, y al abrir el menú no se mueve nada.
- «Pausar movimiento», también en la cabecera de todas las páginas (antes, solo junto al instrumento).
- El instrumento sin WebGL, con la misma forma rectangular y los mismos colores.
- La portada, como un catálogo del aparato: guía de los nueve controles con pestañas, los detalles, la noche, la anatomía de un bucle, la ficha técnica, las preguntas y el cierre. «Sobre el proyecto» y la 404, con el sistema nuevo.
- El foco del teclado sobre el aparato, en dos bandas (cobalto y crema), visible sobre el marfil, el vinilo y las teclas.
- Pósteres, imágenes del aparato e imagen para compartir, renderizados con el propio motor; favicon nuevo.
- La ficha técnica: los FPS y el peso de la primera visita, medidos otra vez (536 kB · 1,36 MB).
- Los créditos dicen también qué viene de TAPE en el diseño: la familia de colores y letras y el tipo de aparato.

### Corregido
- «Pantalla completa» en un móvil pequeño tumbado encogía el aparato (55 × 44 px a 667 × 375). Ahora mide ahí lo mismo que en la página o más.
- El aparato no se queda en nada en una ventana muy baja ni con el zum al 400 %.
- En una ventana baja y apaisada de 1024 a 1366 px de ancho, la portada se salía por la derecha.
```

### Ideas para el backlog (§9 del plan)

- **La letra del estado en la pantalla del 3D** (5 px a 1440; en reposo, «torno» ya se lee en grande): se lee en la franja de debajo, pero una vista de cerca la haría legible también en el aparato.
- **Un encuadre de cerca para `?captura=1`** (`?encuadre=control:main`, sin foco): las imágenes de detalle saldrían del motor sin recortar.
- **El vinilo, más gris en el encuadre del móvil** que en el del escritorio, y el reflejo blanquecino del cristal sobre el principio de «torno» en «Controles», también en el móvil. Parece la luz del estudio desde ese ángulo: habría que probar a mover el foco o a bajar el barniz, y comparar otra vez con la maqueta.
- **Los bordes del 3D en pantallas a 1,5× o más** (Windows al 150 %, por ejemplo): desde la fase 5, el suavizado se apaga a partir de esa densidad (`antialiasFor`, en `scene/quality.ts`), y los cantos del aparato se ven algo dentados. En la v1.1 pasa igual. Encenderlo hasta 2× cuesta memoria de vídeo: hay que medirlo antes.
- **Las etiquetas de los botones de icono** (la barra del 3D, desde la fase 8, y ahora la cabecera): salen con el puntero o con el foco, pero no se cierran con Escape ni se puede pasar el puntero por encima. WCAG 1.4.13 pide las dos cosas cuando tapan algo. Dejar que el puntero pase por encima choca con los botones de al lado (la etiqueta se quedaría delante de «Despiezar» en el móvil), así que es un cambio de diseño: por ejemplo, `popover="hint"` cuando lo admitan todos los navegadores. Y a menos de 360 px, con el movimiento reducido por el sistema, la etiqueta larga de «Pausar movimiento» tapa media llamada mientras el botón tiene el foco.
- ~~«Grabar» nada más salir del reposo se pierde~~: arreglado el 22-12 («Arreglos tras publicar», más abajo).
- **Los nombres de `/img/*`, con hash** (o que se revaliden siempre): ahora, al volver a renderizar los pósteres o la imagen para compartir, hay que acordarse de subir su `?v=` (D-11.29). Y que `verify-pages.mjs` compare también esas imágenes con las del build.

**Hechas en esta fase, para tacharlas de §9:** la 9 (el espejo de la pantalla, lo más oscuro del móvil: ahora es una franja clara, D-11.23), la 10 (en el plato HTML, un foco distinto del anillo de la capa elegida, D-11.5) y la 12 (las capturas, en JPEG). No se ha tocado `docs/PLAN.md` por ellas: la rama `plan-fase-12` también lo edita.

## 11. Cómo probarlo

```powershell
git switch --detach v1.2.0
npm ci
npm run build
node scripts/serve-pages.mjs --port 4300
```

En http://127.0.0.1:4300:
- la portada entera, de arriba abajo, y con el tabulador: el foco de la web y el de dos bandas sobre el aparato;
- «Despiezar», «Inspeccionar» y los encuadres; en la guía, «Ver en el instrumento» en cualquiera de los nueve controles;
- `?sin3d=1`: el plato HTML, también a 320 px;
- «Pausar movimiento»: se para el sello, la flotación y la aparición;
- `?diagnostico=1`: los FPS.

Para comparar con `main`, otro *worktree* con su build. Las cifras:
- `node scripts/contrast.mjs`: la tabla de contraste;
- `npm run capturas -- --medir`: el escenario;
- `npm run lighthouse`.

## Respuesta a la revisión de estrategia (17-12)

La sesión de estrategia revisó el aparato de 11.c frente a la maqueta aprobada y pidió ocho cambios. Los ocho están hechos. Tres cambiaron otra vez el 22-12 y aquí se cuentan como están ahora: las teclas, el tamaño de la pantalla y el panel de las capturas. Bien, según la revisión, y sin tocar: los diales moleteados y el dial del tempo. Las juntas del panel, también bien, son las mismas, pero desde el 22-12 van pintadas en la cubierta (D-11.21). Las parejas de `img/fase-11/modelo/` están rehechas con el aparato corregido, y con ellas las capturas del 3D, `despues/`, los pósteres, la imagen para compartir y el GIF (§7).

1. **Teclas: hecho** (D-11.19). Un bloque de tres teclas a 2 mm en una sola cama oscura, centrado bajo la pantalla y tan ancho como ella (100 mm; la pantalla, 98). El perfil de tecla, más marcado: arriba mide un 80 % de abajo, con un bisel de 1,6 mm. En la primera entrega iban separadas en el móvil, porque juntas no caben sus zonas de 44 × 44 px (PLAN §4.7), y se preguntó. Iván decidió el 22-12 que juntas en todos los tamaños, y el criterio cambió para ellas.
2. **Pantalla: hecho.** En reposo (recién abierto, sin tocar nada), «torno» en letras de puntos grandes, en una línea: 15,4 px de alto (`screenFontPx`) en el escenario a 1440 px, frente a los 5 px de la letra del estado (D-11.15). En cuanto se toca algo, el estado, como antes (dos líneas y los carriles de las capas). No alterna ni se desplaza: haría falta pintar en reposo, y el PLAN pide 0 fps; el estado está siempre en la franja de debajo.
3. **Surcos: hecho.** En lugar de los 5 o 6 anillos gruesos, una textura de 1 × 2048 a lo largo del radio (antes, 512) con tres octavas de anillos (40, 170 y 700 por radio) en el color y en la rugosidad, más las cuatro pausas lisas entre pistas. Sin geometría. El barniz lleva la misma rugosidad (`clearcoatRoughnessMap`): el reflejo se parte en anillos suaves (D-11.3). Con filtrado anisótropo a 8, los anillos no centellean al girar.
4. **Piezas de sobra: hecho.** Siguen funcionando, con su control enfocable y su zona de toque (D-11.16):
   - la rueda del volumen asoma 4 mm por el canto derecho, a media altura del cuerpo; hacia arriba, más volumen;
   - el reposo, en la trasera, cerca de la esquina de la izquierda; desde delante no se ve, y en «Inspeccionar» sale del orden del tabulador mientras está tapado, como cualquier pieza (visible desde detrás, a 150°);
   - el piloto rojo de grabar, dentro del círculo del icono de su tecla: apagado, crema como el icono; grabando, rojo (3,4:1 sobre el crema);
   - los pilotos verdes, un punto de 2 mm al final de la raya de cada dial, en un aro oscuro: apagado, es el punto de la raya; se enciende solo si la capa tiene sonido (o en cola o grabando). Sobre el aro, el verde da 10,6:1;
   - la marca de la etiqueta, un punto de 3 mm casi del color del papel (`#cfc6b2` sobre `#ece5d3`). En el plato HTML sigue cobalto: allí no hay luz y es la única señal de que el disco gira;
   - fuera también lo impreso que ya no hacía falta: el «+» y el «−» de la rueda y los puntos del recorrido del brazo.
5. **Color: hecho** (D-11.18). La base pasa de `#e4ddcc` a `#e9e4d6`; la luz principal, de `#fff6ea` a blanca, y el entorno, de 0,5 a 0,4. El *tone mapping* y la exposición no cambian: el amarillo venía del color y de la luz. Medido en la vista de frente (2×): la cubierta va de (233, 228, 214) en el panel derecho a (240, 236, 223) delante a la izquierda, y (236, 231, 217) en el centro del frente. Es decir, de `#e9e4d6` a `#f0ecdf`: en el punto que más luz recibe, 2 o 3 niveles por encima del tope de la horquilla pedida (`#eee9dc`). Bajar la luz para meter ese punto oscurecería el panel derecho por debajo de la horquilla. Antes, (237, 228, 208). La cara de delante, (163, 159, 148), algo más clara y más neutra que en la maqueta (154, 144, 118). Los 72 pares de contraste, medidos otra vez: todos AA.
6. **Zócalo: hecho.** Un zócalo grafito de 9 mm, 1 mm hacia dentro, con una línea oscura de 1,2 mm que lo separa del cuerpo, y cuatro patas de goma de Ø 24 × 6 mm cerca de las esquinas, como en `portada.webp`. La cubierta pasa de 42 a 45 mm sobre la mesa.
7. **Brazo: hecho, sin pose aparte.** En reposo, el fieltro descansa sobre el vinilo, abajo a la derecha, a un 80 % del radio. El brazo es más largo (224 mm), su ángulo de reposo es −45° y el recorrido, de 11,5°: girado del todo, el fieltro queda más dentro. El reposo funcional sigue siendo 0 (sin filtro): no hace falta una pose sin filtro para los pósteres, la portada y la imagen para compartir, que ya lo enseñan sobre el disco.
8. **Panel de capturas: hecho.** Primero se escondió con `?captura=1` (D-11.17). Desde el 22-12 no hay panel: la lectura va en una franja debajo del aparato, y las capturas la enseñan como la ve quien entra (D-11.23). Los pósteres y la imagen para compartir fotografían solo la caja del 3D.

Lo demás que tocó la revisión: la leyenda del plato HTML en el móvil dice dónde están ahora el reposo, el brazo y el volumen (`reviewed: false`), y `DISENO.md` §7 describe el aparato corregido.

## Respuesta a la revisión

`docs/revisiones/fase-11.md`: CAMBIOS NECESARIOS, sin Bloqueantes (3 Importantes, 6 Menores y 1 Sugerencia). Los diez, corregidos. Las siete pruebas nuevas de los Importantes y del móvil tumbado fallan con el build de antes y pasan con el de ahora.

| # | Severidad | Respuesta |
|---|---|---|
| 1 | Importante | **Corregido** (`98a2562`), y desde el 22-12, en su propia fila fuera de la caja (`cce11f4`, D-11.23). Entonces: la lectura baja al pie de la caja, en una tira de dos líneas, y no tapa ningún control en los tres encuadres, tampoco con el menú abierto ni en una ventana baja (`cca097a`): e2e nuevo. El marcador reserva el mismo sitio, y el e2e que lo compara mide ahora también la lectura. Las capturas con ella a la vista: `lectura-escritorio.jpg` y `lectura-tumbado.jpg` |
| 2 | Importante | **Corregido** (`3c51ad9`, D-11.22), con las dos cosas que proponía. «Reproducir» despierta el aparato, y los dos avisos dicen «Reproducir», no «Reposo». Con la cámara delante, la zona del reposo no recibe el puntero: pulsar en esa esquina no hace nada. Desde detrás («Inspeccionar») se pulsa, y con el teclado, siempre. El punto 4 de la revisión de estrategia no cambia: la pieza sigue en la trasera. Ponerla a la vista queda como opción para Iván (§9) |
| 3 | Importante | **Corregido** (`3cc99fc`). Desde el 22-12 el botón va en la cabecera, sobre el marfil, y ya no le hacen falta (`44618c4`, D-11.25). Entonces: el foco de «Pausar movimiento» lleva las dos bandas del instrumento, cobalto y crema. Siete pares nuevos en `contrast.mjs`, uno por fondo: el cobalto, de 4,85 a 5,71:1 en las secciones claras; el crema, de 6,30 a 16,86:1 en el cierre, la banda azul, la noche y el pie. Un e2e comprueba el anillo y el halo, y la frase de «Skills usadas» está corregida |
| 4 | Menor | **Corregido** (`61e2655`). La respuesta dice «Con el móvil en vertical […] la zona de toque de cada control mide 44 píxeles como poco» |
| 5 | Menor | **Corregido.** «Hacia el centro del disco» en la guía y en los detalles, y los comentarios de `layout.ts`, `pose.ts` y `projection.ts` |
| 6 | Menor | **Corregido.** «Su piloto dice si tiene sonido» |
| 7 | Menor | **Corregido.** Las cifras de §6, del README, de PENDIENTES y de la ficha salen de las mismas medidas, sobre el build final. La primera visita pasa de 532 a 533 kB con el código de estas correcciones |
| 8 | Menor | **Corregido.** 11.h se da por hecha con el e2e, Lighthouse, `--medir` y esta respuesta |
| 9 | Menor | **Corregido, a la espera de Iván.** «Sobre el proyecto» y el README dicen qué viene de TAPE: la idea, la familia de colores y letras y el tipo de aparato. El pie nombra TAPE y dice qué es propio, sin «diseño». Van con `reviewed: false`, y la frase, en PENDIENTES |
| 10 | Sugerencia | **Aplicada,** con los demás comentarios que quedaban de la fase 10 (`exploded.ts`, `shots.ts`), un ejemplo de `ESTILO.md` y las pruebas 14 y 20 de `PRUEBAS-MOVIL.md`, que describían el aparato de antes |

**Lo que salió al corregirlos.** Un barrido de 252 tamaños de ventana (de 320 a 1920 px de ancho y de 320 a 1180 de alto) encontró los dos fallos del móvil tumbado de §4: la portada que se salía por la derecha y la pantalla completa que encogía el aparato (`3fbc6cb`). Con el build final, ningún tamaño se sale. Otro, de la portada con el plato HTML, «Sobre el proyecto» y la 404 (408 combinaciones), no encontró nada que se salga ni texto cortado.

**La comprobación del revisor** (el 22-12, al final de `docs/revisiones/fase-11.md`): los diez, resueltos, y tres detalles Menores, también corregidos.
- **La tira, en una ventana baja.** De 512 a 560 px de alto aún pisaba el pie de deshacer y de reproducir en «Controles» (14 px como mucho). Al medirlo salió otro caso: con el menú abierto crecía a tres líneas y, hasta unos 640 px de alto, tapaba más (36 px de deshacer en el peor caso). Ahora la caja del 3D tiene un ancho mínimo y el menú cabe en las dos líneas (`cca097a`). No se ha subido el corte de altura, como proponía: a 1280 × 540, la portada pasaba a una columna y el aparato se iba del primer pantallazo. El e2e de la tira cubre estos casos: falla con el build de antes y pasa con el de ahora.
- **`session.content.ts`,** con el aviso nuevo del reposo, vuelve a `reviewed: false` (`e468436`).
- **La respuesta al #9** decía que el pie explica qué viene de TAPE. Solo lo nombra: corregida, arriba.

## Respuesta a la segunda revisión de estrategia (22-12)

La sesión de estrategia miró la web a 1440 y a 375 px, en `7138075`, y pidió cinco cambios. Después llegó la decisión de Iván sobre las teclas, «Juntas», que se hizo primero para renderizar las imágenes una sola vez. Está todo hecho.

| # | Qué pedía | Respuesta |
|---|---|---|
| Teclas | Un bloque de tres, como en la maqueta, en todos los tamaños; en el móvil, zonas tan anchas como el paso entre teclas, nunca menos de 24 px | **Hecho** (`e7879a9` y `d633831`, D-11.19 y D-11.27). Medido en 19 tamaños, en la página y en pantalla completa: la más estrecha, 25,0 px (640 × 360, tumbado); ninguna pisa otra y todos los demás controles miden 44 × 44 (tabla en §6). PLAN §4.7 cambia solo para ellas, `projection.spec.ts` y los e2e miden ese criterio y el TODO de PENDIENTES está cerrado |
| 1 | Las imágenes de `public/img/`, las capturas y el GIF, con el aparato corregido | **Hecho** (`6a5cbfc` y `f006b59`). Las seis imágenes ya se habían renderizado otra vez en `253d972`, después del commit que miró la revisión, y se han vuelto a hacer con el aparato final. También las 24 capturas de `despues/`, las 22 del 3D, las cinco parejas con la maqueta, las tres láminas de la lectura y el GIF del README. Al cargar no hay salto: el póster y el 3D que lo sustituye tienen la misma silueta, a 1 px como mucho, y el mismo fondo |
| 2 | El recuadro negro de la portada, sin tapar nada | **Hecho** (`cce11f4`, D-11.23). Una franja fina debajo del aparato y encima de la barra: una línea en el escritorio y dos en el móvil, sin líneas vacías. Al abrir el menú no se mueve nada. Lo que oyen los lectores de pantalla no cambia |
| 3 | «TORNO», separado del dial 1 | **Hecho** (`e7879a9`). Quedan 23 mm entre el rótulo y el dial, casi lo que mide el rótulo, como en la maqueta |
| 4 | La noche, sin que el texto pise el aparato | **Hecho** (`da659b7`, D-11.26). Más de 24 px entre los dos, de 861 a 2560 px de ancho. Por debajo, la imagen va arriba y el texto, debajo |
| 5 | «Pausar movimiento», sin tapar texto | **Hecho** (`44618c4`, D-11.25). En la cabecera, y en el móvil también en la barra del instrumento. Ya no hay nada fijo sobre la página, salvo la cabecera |

**Lo que ha entrado sin que lo pidiera la revisión:**
- la misma franja en el plato HTML, que tenía su propio recuadro negro;
- la línea del autoguardado, en el eje de la franja y la barra (`d173646`);
- la caja del 3D con el móvil tumbado y en pantalla completa (`d633831`): sin eso, las teclas juntas bajaban de 24 px;
- la respuesta de la web sobre el móvil, que prometía 44 px en todos los controles (`12a3ee0`).

## Respuesta a la segunda revisión independiente (22-12)

`docs/revisiones/fase-11.md`, «Segunda revisión»: APROBADA CON CAMBIOS MENORES, sin Bloqueantes ni Importantes. Los tres Menores, corregidos.

| # | Severidad | Respuesta |
|---|---|---|
| 11 | Menor | **Corregido** (`84b71d1`): la frase, en los cuatro sitios. La caja no cambia: en pantalla completa interesa ver a la vez el aparato, la lectura y la barra (D-11.27). Lo vigila un e2e nuevo a 600 × 800 |
| 12 | Menor | **Corregido** (`d9383c2`, D-11.25), con lo que proponía y algo más. Entre 560 y 980 px, la pausa sube a la fila de la llamada: el orden del HTML sube una sola vez, como antes de este botón. Con `reading-flow`, el tabulador sigue las filas que se ven y no sube ninguna. Un e2e lo comprueba en seis anchos, en el HTML y pulsando el tabulador |
| 13 | Menor | **Corregido.** El póster, 28,1 kB; el GIF, 2,1 MB; y todo, otra vez sobre el código final (§6) |

**Lo que salió al corregirlos.** Con la pausa en la fila de arriba, su etiqueta caía sobre la navegación mientras el botón tenía el foco. Por debajo de 360 px ya caía sobre la llamada. Ahora sale hacia la derecha o, en esos móviles, entre la marca y el botón, y no tapa ningún enlace en 194 anchos, de 320 a 1920 px (`d9383c2`). Queda un caso, y va al backlog con lo demás de las etiquetas (§10).

**Lo que el revisor dejó sin comprobar,** y dónde está comprobado: el e2e entero, Lighthouse, los tiempos y los fps, en §6; el contraste de la noche sobre la imagen, en §2 (medido en cinco anchos); y la lectura con preguntas, ayuda y el texto más largo, en D-11.23. El GIF, mirado después por fotogramas (88, 7,9 s): enseña el aparato final. El zum se prueba con ventanas equivalentes también en el e2e (`a11y.spec.ts`); el del navegador, no.

## Publicación (22-12)

Iván dio el OK el 22-12 («Publícalo»). Como en la fase 10, la rama pasó antes por su propio CI: así `main` no se queda en rojo mientras faltan las referencias visuales.

1. **La versión:** 1.2.0 en `package.json` y su entrada del CHANGELOG (`f0ff483`). El build salió idéntico, byte a byte, al que había pasado los e2e.
2. **El primer CI de la rama** (run 51151398176), y la primera vez que «Marfil» corre en Linux: lint, tests, banco, build y Lighthouse, en verde. De los e2e, 218 pasaron, 10 se saltaron a propósito y fallaron dos: la línea del autoguardado (en `escena-dev` y en `escena-estatico`) y la etiqueta de «Pausar movimiento» a 560 px. Los dos, corregidos en `d71e18d` (D-11.28).
3. **Las referencias visuales,** miradas una a una. En la de la ficha técnica en el móvil faltaba la imagen del aparato: la sección es más alta que la ventana, la imagen se crea al verse y la captura salía con su hueco. En la web aparece bien al bajar; el fallo era de la prueba, que ahora baja hasta la imagen y espera a que esté lista (`3247e89`).
4. **Otra vez todo, con los retoques:** `npm run check`, en verde y con las mismas cifras de §6; el e2e entero en este PC (pasan las 221: 218 a la primera, y tres que miden tiempos, al repetirlas solas, porque otra sesión cargaba el PC) y en el CI de la rama (run 51155400582: 221 pasan, 10 se saltan a propósito y ninguno falla). Lighthouse en ese CI: `/`, 98 · 100 · 100, con LCP de 2,03 s (2,32 en la primera vuelta); `/sobre-el-proyecto`, 99 · 100 · 100, con 1,68 s. Las 14 referencias, en `a7a6c5d`.
5. **La fusión** en `main` con `--no-ff` (`44081ae`).
6. **Antes de etiquetar, las cachés:** al mirar las cabeceras de producción se vio que el póster, la imagen para compartir y el favicon podían salir un día más con el dibujo anterior. Llevan ahora la versión en la dirección (`55e8b76`, D-11.29). `npm run check`, otra vez en verde, con 660 tests en Node (uno nuevo) y los mismos pesos.
7. **El CI de `main`** (run 51160743135), en verde. **Staging,** en rojo a la primera: 64 de 67, 11 s después de desplegar, porque la 404 todavía era la de antes; al repetirlo, 67 de 67. **La etiqueta `v1.2.0`** (run 51164173795): 66 de 66 a la primera. En torno.pages.dev y en torno.ivanchesa.com, los 47 archivos son idénticos a los del build que probó el CI.

**Una de esas tres destapó un fallo pequeño del motor de audio, que ya está en la 1.1.1.** `microphone.spec.ts:123` falló dos veces y luego pasó cinco seguidas. Al salir del reposo, el motor queda en «cargando» hasta que el navegador reanuda el audio (de 14 a 108 ms en este PC), y si se pulsa «Grabar» en ese hueco, no graba ni avisa. Medido igual en la 1.2.0 y en la 1.1.1 de producción, cinco veces por retardo: a los 0 y a los 20 ms se pierde siempre; a los 50, una de cinco; desde los 100, ninguna. En un PC nadie pulsa tan rápido; en un móvil lento, el hueco puede ser mayor. No se tocó al publicar; se arregló después (abajo).

Las capturas del informe no se han repetido: con los retoques, en este PC la línea del autoguardado se mueve 2 px, y la cabecera solo cambia entre 560 y 600 px de ancho.

## Arreglos tras publicar: la 1.2.1 (22 y 23-12)

Iván pidió arreglar los dos fallos pequeños que habían salido al publicar («Arréglalos»). Al revisarlos salió un tercero, también de «Grabar». Con su OK («Publícala», 22-12), están en la **1.2.1**, publicada el 23-12:

- **`main`:** la versión y el CHANGELOG, en `ba553cd`; la fusión de `fix/grabar-tras-reposo`, con `--no-ff`, en `319a2ca`, que lleva la etiqueta `v1.2.1`.
- **En verde:** el CI de la rama (run 51177973849) y el de `main` (run 51180754427), con 230 e2e y 10 comparaciones visuales cada uno, staging (run 51182529687) y producción (run 51285557354).
- **La comprobación nueva del despliegue ya ha hecho falta.** En la primera vuelta faltaban por llegar la 404 o algún chunk en los tres sitios (3 comprobaciones de 67 en staging, 5 de 67 en `torno.pages.dev` y 2 de 66 en el dominio), y la segunda salió entera. Con el guion anterior, los dos despliegues habrían acabado en rojo.
- **«Grabar», en la web de verdad,** con 30 intentos cada vez, de 0 a 400 ms después de salir del reposo. En producción, con la 1.2.0, justo antes de publicar: se perdían 5 de 5 al instante y 1 de 5 a los 20 ms. Con la 1.2.1, en staging y en producción: ninguno. Una toma entera, pulsada en el mismo instante de salir del reposo, queda grabada en su capa.
- **Los 47 archivos** que sirve torno.ivanchesa.com son, byte a byte, los del build. La portada con el 3D y «Sobre el proyecto», sin errores en la consola, sin peticiones a terceros y sin cookies.

| Fallo | Desde | Arreglo |
|---|---|---|
| Si se pulsaba «Grabar» nada más salir del reposo, no grababa ni avisaba | 1.0.0 | `bff5511`. La toma espera a que vuelva el audio, 10 s como mucho, igual que ya esperaba a la primera carga. Si se cancela mientras espera, no empieza después |
| Si se pulsaba «Grabar» con el audio aún cargando y se ocultaba la pestaña, el micrófono se abría igual | 1.0.0 | `5ba1e67`. Si la carga acaba con la pestaña oculta, no se abre, y al volver hay que pulsar otra vez. Si se vuelve antes, la toma empieza como siempre |
| La comprobación del despliegue daba la alarma sin motivo: 62 de 63 en la 1.1.1; 64 de 67 en staging con la 1.2.0 | Fase 4 | `c1ec356`. Solo esperaba a la portada, y un despliegue no llega a la vez a todos los servidores. Ahora, si algo falla, se repite entera hasta que va bien o se acaba el plazo, y dice a la de cuántas |

**«Grabar», medido** en este PC con el build de la 1.2.0 y con el de la rama, cinco veces por retardo. Es otra tanda que la de «Publicación», con el PC menos cargado (el audio tardaba de 14 a 25 ms en volver), y por eso las cifras de la 1.2.0 no coinciden. Con la rama no se pierde ninguna:

| Tomas perdidas, según cuándo se pulsa tras salir del reposo | 0 ms | 20 ms | 50 ms | 100 ms | 200 ms | 400 ms |
|---|---|---|---|---|---|---|
| 1.2.0 | 5 de 5 | 1 de 5 | 0 | 0 | 0 | 0 |
| 1.2.0, con el audio 300 ms más lento en volver (simulado, por un móvil lento) | 5 de 5 | — | — | 5 de 5 | 5 de 5 | 0 |

**El despliegue, medido** en local con un intermediario que da la portada nueva a los 5 s y la 404 a los 14, con `--esperar 6`: con el guion de la 1.2.0, en rojo (62 de 65); ahora, en verde a la tercera vuelta. Contra los despliegues de verdad, producción (66 de 66) y staging (67 de 67) pasan a la primera, y con un build que no es el publicado sigue saliendo en rojo.

**Pruebas:** cinco e2e nuevos, que fallan con el código de la 1.2.0, y cinco tests del guion. `npm run check`, en verde: 665 tests en Node, 98 en Angular y los mismos pesos. Los e2e de audio, archivos, instrumento y cabeceras, en desarrollo y en el build, en verde: 83 de 83.

**La revisión independiente** (un subagente, sin mis conclusiones), en dos vueltas y sin ningún Bloqueante. En la primera, un Importante y seis Menores:
- El Importante: la primera versión esperaba a la promesa de `resume()`, y si el navegador la dejaba pendiente y el audio volvía con otro gesto, «Grabar» se quedaba esperando para siempre. Ahora espera al estado del motor. Reproducido en Chromium antes de cambiarlo.
- De «Grabar»: una toma cancelada revivía si se volvía a pulsar durante la espera (se pedía el micrófono dos veces), y la espera no tenía límite.
- Del despliegue: si la portada apuraba el plazo, lo demás se quedaba sin margen (ahora, 30 s al menos); un `--esperar` que no fuera un número repetía sin fin; un corte de red terminaba sin otra vuelta, y el e2e podía morir por tiempo antes de decir qué fallaba.
- El fallo de la pestaña oculta también lo encontró ella.

La segunda, sobre la versión final, solo cuatro Menores, casi todos de precisión en este texto.

**Queda así:**
- Lo que falla en una vuelta anterior del despliegue sale en el registro, no en el resumen del job.
- Si el audio no vuelve en 10 s, la toma se descarta sin más aviso; en la pantalla sigue «Preparando el audio…».
- Dos casos vistos solo en una simulación, que dependen del navegador y de pulsar en un momento muy justo. Al salir del reposo, el motor puede pasar un instante por «Toca el instrumento para activar el sonido», y esa toma se pierde, como antes. Y si `resume()` se resuelve con la suspensión aún en marcha, el micrófono queda abierto, con el aviso de que el audio está en pausa, hasta otro toque o hasta cancelar.

**Sin probar:** Safari y un iPhone de verdad (el WebKit de Playwright para Windows no trae Web Audio), y un móvil lento de verdad.

## Skills usadas

| Skill | Versión | Para qué y qué cambió gracias a ella |
|---|---|---|
| `threejs-materials` | sin número; copia local del 24-10 | Anisotropía, *clearcoat* y mapas de rugosidad: el aluminio torneado con `anisotropy` 0,6 (cepillado en círculo), el barniz del cuerpo y de las teclas, y el grano y los surcos en texturas. Al probar la anisotropía en el vinilo salieron los radios de D-11.3 |
| `threejs-performance` | ídem | Llamadas de dibujo, fusión e instancias: una malla por material (58 llamadas, 61 en `main`) y el detalle en texturas y no en geometría (la mitad de triángulos). Las medidas, alternando con `main` |
| `threejs-geometry`, `threejs-lighting`, `60fps-animation`, `webapp-testing` | — | No se consultaron en esta fase: la geometría y la luz siguen el camino de la fase 10 (extrusión y torneado propios; la misma luz), y los e2e y scripts de Playwright, los de siempre |
| `taste-skill` | tasteskill v2 (`lint.mjs`) | El subagente: 33 FAIL y 16 WARN en las fuentes de la web. Son decisiones de la maqueta aprobada (rótulos «01 / …», Plex Mono, columnas numeradas, máscaras y velo sobre las fotos) o falsos positivos (`data-audio-unlock` leído como «unlock», «T—01», `backdrop-filter: none`). Sin cambios; el porqué, anotado |
| `frontend-design` | 1.1.1 | El subagente: donde la maqueta decide, manda la maqueta; donde no (sobre el proyecto, 404, anatomía, ficha, fichas del escenario), el sistema sin adornos nuevos |
| `impeccable` | 0.1.33 (el binario ya en la caché; sin descargas ni `font-fetch`) | El subagente: `detect` marcó la pista de la guía (92 letras en mayúsculas, pasa a minúsculas) y líneas de 90–106 letras en «Sobre el proyecto» (`--measure` de 35 em) |
| `web-design-guidelines` | 1.1.0 | El subagente: `scroll-padding` para la cabecera y el botón fijo, `translate="no"` en la marca, sin `transition: all`, un solo objetivo por pestaña |
| `modern-web-guidance` | 1.0.3, guías del 26-11 (`--offline`) | El subagente: pestañas con radios y `:has()` que funcionan antes de hidratar; la aparición con `IntersectionObserver`, sin dejar nada oculto con el movimiento reducido. En la segunda revisión, cuatro guías más: la franja de lectura parte en dos líneas según el ancho de su columna (*container query*), sin cortar texto, y los 24 px son el mínimo absoluto de una zona, con 44 para el dedo. La de esconder cosas al desplazarse se descartó: «Pausar movimiento» tiene que estar a la vista. La de maquetación desaconseja reordenar con `order` lo que lleva foco: de ahí `reading-flow` en la cabecera |
| `micro-interaction` | — | No está instalada en este equipo |
| `accessible-animation` | 0.1.0 | El subagente: la red global del movimiento reducido (0 animaciones); en reducido o en pausa no se esconde nada; el sello y la flotación, con la pausa siempre a la vista (2.2.2) |
| `design:ux-copy` | 1.2.0 | El subagente: botones en infinitivo y enlaces que dicen adónde llevan («Cómo se toca»); «Pausar movimiento» con etiqueta fija y `aria-pressed` |
| `dataviz` | la de Claude Code | El subagente: el validador suspendió la paleta de carriles de la maqueta → un solo color de onda, el nombre en cada fila y la figura descrita |
| `design:design-critique` | 1.2.0 | El subagente: la portada al lado de la maqueta. Arreglados la barra del escenario en una fila a 1440, el estado de la anatomía dentro de su panel y el «·» que abría línea en los rótulos. En la segunda revisión, la franja de lectura pintada en claro y en oscuro en todos sus estados: gana la clara, porque la oscura seguía siendo lo más negro bajo el aparato. De ahí sale también el autoguardado, en el mismo eje |
| `design:accessibility-review` | 1.2.0 | El subagente: el tabulador por las tres páginas a 1440 y 375 (72 focos en la portada), todos con indicador y ninguno tapado. Lo comprobó con la página arriba: sobre la banda cobalto y las oscuras, el de «Pausar movimiento» no se veía (revisión, #3; corregido). «Saltar al contenido» de 42 a 44 px y los enlaces a los informes de 21 a 29 px. En la segunda revisión: el contraste del texto de la noche, medido sobre la imagen; el nombre del botón de icono, a la vista con el foco y sin salirse de la pantalla a ningún ancho; las zonas de toque en 19 tamaños, y el zum al 400 % (320 × 256 px), que sacó el aparato de casi nada |
| `cloudflare:web-perf` | 1.0.4 (sin el MCP de DevTools: Playwright y `PerformanceObserver`) | El subagente: encontró el CLS de 0,071 al llegar las fuentes (D-11.12) |
