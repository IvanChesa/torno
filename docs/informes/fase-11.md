# Informe: Fase 11 (rediseño «Marfil»)

- **Rama:** `fase-11-marfil` (desde `main`, `e49f73b`)
- **Fecha:** del 2026-12-17 al 2026-12-22
- **Estado:** en revisión (con la revisión de estrategia del 17-12 aplicada). El e2e entero, Lighthouse y `--medir` se pasan otra vez sobre el commit final, después de la revisión: las marcas ⏳ son eso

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

La web y el aparato pasan a «Marfil», la maqueta que aprobó Iván. El aparato 3D es nuevo y sigue siendo procedural: tiene la mitad de triángulos que el de la fase 10 y se genera en el mismo tiempo. El plato HTML (sin WebGL) tiene su misma forma y sus colores. La web sigue la maqueta sección a sección. Usa tres tipografías autoalojadas que suman 74,3 kB, y su contraste es AA en 79 pares medidos. Las tres vistas del aparato que enseña la web son renders del propio motor; solo la de la noche es de Gemini. Nada de lo que hace el instrumento cambia, con una excepción que salió en la revisión: en reposo, «Reproducir» lo despierta (D-11.22). `npm run check` está en verde, el e2e completo pasa (⏳ sobre el commit final) y los presupuestos de §5 se cumplen (§6).

**El aparato «Marfil» (11.c, con la revisión de estrategia del 17-12).** Un deck rectangular de 420 × 330 mm, lacado en un marfil casi neutro (`#e9e4d6`) con grano fino, con las esquinas redondeadas (20 mm) y un panel derecho separado por dos juntas finas, sobre un zócalo grafito de 9 mm con su línea de separación y cuatro patas de goma:
- a la izquierda, el disco: plato grafito, vinilo con surcos finos y apretados y cuatro pausas entre pistas (textura procedural de 1 × 2048, sin geometría) que dan un brillo suave en anillos, etiqueta marfil con su marca casi invisible y eje de acero;
- arriba a la derecha, el brazo de aluminio: poste con su arandela, cubo, contrapeso, barra y una cabeza que acaba en fieltro gris. En reposo, el fieltro descansa sobre el vinilo, abajo a la derecha, como en la maqueta; girado del todo, más dentro. Sigue siendo el filtro;
- el dial del tempo, grande y moleteado, con su escala de 11 marcas impresa; debajo, la pantalla de puntos ámbar, que en reposo dice «torno» en letras grandes;
- delante a la derecha, las tres teclas cobalto con perfil de tecla y su icono crema, en un bloque bajo la pantalla (en el móvil, separadas: D-11.19): grabar (con su piloto dentro del círculo del icono), reproducir y deshacer;
- delante a la izquierda, «TORNO» impreso y los cuatro diales moleteados, con su número y su piloto en el punto de la raya;
- la rueda del volumen asoma por el canto derecho y el reposo por la trasera: desde delante casi no se ven. El reposo se pulsa con el teclado o, con el ratón y el dedo, desde detrás («Inspeccionar»); para salir de él basta «Reproducir».

**El plato HTML (11.d).** La cubierta vista desde arriba, rectangular. Arriba, las piezas en su sitio (`instrument/plate.ts`, sacado de `layout.ts`): el disco, el dial del tempo, el reposo, la rueda y el brazo. Delante, la fila de los diales y las teclas, que en el móvil se parte en dos filas de canto a canto. Ninguna zona de 44 px pisa otra ni el disco, ni se sale del plato, a 320, 375 y 1440 px (e2e nuevo).

**La web (11.b y 11.e, el subagente).** Paleta y tipografías de la maqueta, el armazón (cabecera, pie con «TORNO» gigante y el botón fijo «Pausar movimiento»), la portada entera, «Sobre el proyecto» y la 404 con el sistema nuevo. Las pestañas de la guía son radios nativos y funcionan antes de hidratar. El movimiento de la maqueta se para con la pausa y con `prefers-reduced-motion`.

**Las imágenes (11.f).** `render-poster.mjs` renderiza con el motor los dos pósteres del escenario y tres imágenes de la portada, cada una sobre el fondo de su sección: el aparato desde arriba (la banda azul), de cerca (la guía) y despiezado (la ficha). Renderiza también la imagen para compartir, con las tipografías nuevas. El GIF del README está grabado otra vez.

## 2. Criterios de aceptación

| Criterio | ✅/❌ | Evidencia |
|---|---|---|
| Capturas antes/después y del modelo junto a la referencia, coherentes con la maqueta | ✅ | Antes y después, las mismas 24 capturas cada una (1440, 375 y 320 px, con el foco del teclado y las páginas enteras): `img/fase-11/antes/` y `despues/`. El modelo junto a la maqueta: `img/fase-11/modelo/` (5 parejas). Vistas y encuadres del 3D, en escritorio y móvil: `img/fase-11/`. La lectura de la pantalla, que las demás capturas esconden, con el aparato en seis tamaños de ventana: `lectura-escritorio.jpg` y `lectura-tumbado.jpg`. Lista en §7 |
| §5 medido y cumplido | ✅ (⏳ Lighthouse) | §6: fuentes 74,3 kB; primera visita a `/` 533,0 kB sin el 3D y 1,35 MB con él; chunk 3D 669,6 kB; JS inicial 328,0 kB; generación ≤ 116 ms; tarea más larga ≤ 124 ms; VRAM 44,7 MB (alta) y 23,4 MB (baja); 144 fps en los tres niveles; 0 fps en reposo (`e2e/stage.spec.ts`); Lighthouse y LCP/CLS, ⏳ |
| AA medido en todos los textos y controles; axe sin violaciones; teclado y sin WebGL | ✅ | `node scripts/contrast.mjs`: 79 de 79 pares AA (DISENO §2.1), con el foco de dos bandas sobre el marfil, el vinilo, las teclas y, en «Pausar movimiento», sobre cada sección de la web, y el anillo ámbar de la capa elegida frente a su perfil (9,4:1). axe: `e2e/static.spec.ts` (tres rutas y la portada recorrida entera) y `e2e/a11y.spec.ts` (320 px, zum al 200 % y espaciado 1.4.12). Teclado y sin WebGL: `e2e/instrument.spec.ts`, con el e2e nuevo de las zonas del plato |
| 0 cookies y 0 peticiones a terceros, también con las fuentes nuevas | ✅ | `e2e/static.spec.ts`: «0 cookies y 0 peticiones a terceros, recorrida entera» en las tres rutas, y «las fuentes son solo las tres del subconjunto latino y no hay peticiones a terceros» |
| e2e en verde; referencias visuales borradas para el CI | ⏳ | El 22-12, sobre `41bf6aa`: 198 pasan, 5 se saltan y 2 fallan. Los dos, por la prisa de la máquina (un gesto que tardó más de los 500 ms de «mantener» y una lectura antes de que llegara el sonido): arreglados en `48bd6f9` y repetidos 20 veces sin fallos. ⏳ Entero, sobre el commit final. Las 14 referencias de Linux, borradas (`70cd803`); el primer CI las escribe (PENDIENTES) |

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
| Revisión independiente | hecha | @@COMMITS@@; «Respuesta a la revisión» |
| 11.h · Cierre | en curso | `npm run check`, e2e, Lighthouse, revisión, DIARIO y la propuesta de 1.2.0 (§10) |

## 4. Desviaciones del plan y motivo

- **Lo que el aparato tiene y la maqueta no enseña** (PLAN 11.c, «en un sitio discreto y coherente»), casi invisible desde delante desde la revisión de estrategia (punto 4):
  - **la rueda de volumen**, en el canto derecho: asoma 4 mm por una ranura, a media altura del cuerpo, entre la base del brazo y la junta del panel. Hacia arriba, más volumen, como una rueda de pulgar;
  - **el reposo**, un botón de aluminio con su bisel en la trasera, cerca de la esquina de la izquierda. Al pulsarlo se hunde hacia dentro;
  - **los pilotos de las capas**, un punto de luz al final de la raya de cada dial, y **el de grabar**, dentro del círculo del icono de su tecla.
- **Las teclas, separadas en el móvil.** En el escritorio y la tableta van juntas en un bloque, como en la maqueta. En el móvil, de pie o tumbado, van a 50 mm entre ejes: juntas no caben sus zonas de 44 px (PLAN §4.7; D-11.19). Lo que arrastra:
  - las imágenes de la portada con el encuadre ancho (la banda azul, el detalle, la ficha y la imagen para compartir) las enseñan juntas también en el móvil, donde el 3D las lleva separadas;
  - con el móvil tumbado, el póster es el del escritorio, y las teclas se separan al llegar el 3D. De pie, el póster es el suyo y coincide;
  - en el escritorio y la tableta, las zonas de las teclas bajan de 44 px de ancho (el alto es siempre 44), porque entre ellas quedan 2 mm: grabar, 43; deshacer, unos 42,5; reproducir, de 32 (a 1024 × 768) a 43. Cubren su tecla entera y pasan de los 24 px de WCAG 2.2 (2.5.8). En una tableta de pie de 820 px, las doce llegan a 44.
- **Con un móvil pequeño tumbado, algunas zonas no llegan a 44 px de ancho.** El encuadre del móvil (el cuadrado) cumple a 320, 360 y 390 px, y tumbado a 844 × 390 también. A 667 × 375 el escenario mide 302 px de ancho y cinco zonas se quedan entre 31 y 44; a 568 × 320 mide 211, y la menor baja a 16. En `main`, ahí, las zonas medían 44 px pero se pisaban (dos pares a 667 px, siete a 568), y un toque podía ir al control de al lado. Ahora se recortan y ninguna pisa otra. En pantalla completa, a 667 × 375 quedan dos por debajo de 44 (la menor, 34), y a 568 × 320, siete (la menor, 22).
- **La pantalla, algo más pequeña** (84 × 20 mm, delante del dial). En reposo dice «torno» en letras de puntos grandes: 14 px de alto (`screenFontPx`) y unos 85 de ancho en el escenario a 1440 px. Con el estado, su letra en el lienzo es de 5,6 px a 1440 px y se lee en el espejo HTML de la pantalla, como en el móvil desde la fase 6.
- **La web, donde se separa de la maqueta** (el subagente, con su porqué):
  - la anatomía de un bucle, con un solo color de onda: los cuatro colores de la maqueta no pasaron el validador de `dataviz`. Cada fila lleva su nombre y la figura va descrita;
  - «Cómo se toca» en lugar de «Enséñame cómo»: en `ESTILO.md`, los enlaces dicen adónde llevan;
  - «Pausar movimiento» lleva la etiqueta fija y `aria-pressed`. En la maqueta cambiaban a la vez la etiqueta y el estado.
- **El detalle de la guía es un recorte, no un encuadre propio.** El motor no tiene un encuadre de cerca para `?captura=1` (los de la guía llevan el foco y su anillo). La imagen sale de la vista de tres cuartos, renderizada a 3840 × 3072 px y recortada en 4:3. Se ven el dial del tempo, la pantalla, las tres teclas y la punta del brazo. No se ha tocado el código de la app por una imagen.
- **Lo que salió al pasar los e2e enteros.** Los proyectos del 3D (`escena-dev` y `escena-estatico`) no se habían pasado con la web nueva. Fallaron cinco tests de `stage.spec.ts`:
  - **la cabecera fija tapaba lo que se desplazaba a la vista** entre 48 y 61,24 rem (D-11.14). Arreglado en `shell.css`, con un e2e nuevo en `a11y.spec.ts`;
  - **«Ver en el instrumento» ya no estaba a la vista:** la guía va en pestañas, y el test elige antes la del control;
  - **la oclusión, con otras piezas:** el test de antes contaba con piezas que ya no se tapan. Desde la revisión de estrategia usa las de los cantos, como `projection.spec.ts`: de frente, el cuerpo tapa el reposo, y desde 80° a la izquierda y 10° de altura, la rueda del volumen;
  - **las zonas del móvil, con el brazo sobre el disco:** el e2e permite ese par, como el test unitario (D-11.4).
- **La rueda del volumen no se podía tocar en el móvil** (salió en el e2e tras la revisión de estrategia). Al pasar al canto derecho, a su zona de 44 px le faltaban unos píxeles dentro del lienzo a 320 y a 360 px, y el control se ocultaba. Ahora la zona se mete en el lienzo antes de decidir si se ve (`fb92a80`), y `projection.spec.ts` comprueba que las doce están a la vista a 320, 360 y 390 px. Antes solo miraba que no se pisaran.
- **`npm run capturas` se quedaba esperando.** Para el aparato sonando, el script leía «40 BPM» en el espejo de la pantalla, que desde el punto 8 de la revisión no se ve en las capturas. Ahora espera a que el espejo lo diga, no a que se vea (`capture.mjs`). Salió al rehacer las capturas el 22-12.
- **Las juntas del panel se veían a trazos** en una pantalla a 1×, con el aparato entero y de lado («Inspeccionar», la vista de tres cuartos). Son de 0,8 mm: ahí, menos de un píxel. Ahora van pintadas en la cubierta y son líneas continuas a cualquier distancia (D-11.21). Se vio al mirar las capturas finales, el 22-12.
- **La lectura de la pantalla cambia de sitio: de la esquina de arriba al pie de la caja** (revisión, #1; D-11.23). En la esquina tapaba la del aparato y el reposo desde los 768 px de ancho, y a 1024 × 768, un filo del disco. Una versión anterior de este informe decía que no había ningún control debajo: no era verdad, faltaba el reposo en la cuenta. Ahora es una tira de dos líneas que no tapa ningún control a ningún tamaño ni en ningún encuadre de «Tocar» (`lectura-escritorio.jpg`). En «Inspeccionar», donde el aparato gira libre, aún puede tapar alguno mirando casi desde arriba (80°): a 860 × 700, la capa 1, deshacer o el reposo enteros; a 1440 × 900, el reposo en un 81 % como mucho. Girando un poco más se ven. En la esquina de antes, a 860 × 700 eran ocho controles, enteros o casi, y también a 40° de altura.
- **El reposo, solo desde detrás, y «Reproducir» despierta el aparato** (revisión, #2; D-11.22). Es el único cambio en cómo se comporta el instrumento, y también vale para el plato HTML y el teclado.
- **Con el móvil tumbado, dos fallos que no salían en las pruebas** (los encontró un barrido de 252 tamaños de ventana al aplicar la revisión):
  - **la portada se ensanchaba.** Entre 860 px y el escritorio, en una ventana apaisada de menos de 512 px de alto (un móvil grande tumbado), el titular y el aparato iban en dos columnas y la página se salía: 249 px a 932 × 430. En `main` pasaba de 1024 a 1366 px. Ahora, ahí, una columna (`home-page.ts`) y ningún tamaño se sale;
  - **«Pantalla completa» encogía el aparato.** A 667 × 375 pasaba de 302 × 241 px a 55 × 44, también en `main`. Ahora crece a 323 × 258 (`instrument-stage.ts`).
- **«TORNO» tocaba el hueco del primer dial.** Se vio al comparar otra vez con la maqueta. Ahora la letra es de 6 mm (antes, 7) y el rótulo acaba a unos 10 mm del dial. El test de lo impreso solo miraba el punto de anclaje del texto; ahora mira de punta a punta.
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
  - **D-11.13 · «Pausar movimiento», fijo abajo**, con `scroll-padding` arriba y abajo: el foco no queda bajo la cabecera ni bajo el botón.
- **D-11.14 · El `scroll-padding` de arriba, con las filas de la cabecera.** De 48 a 61,24 rem la cabecera sigue fija, pero la navegación baja a su fila: mide 7,25 rem (115 px), no los 4 rem de `--header-height`. Con 76 px de `scroll-padding`, el foco, un ancla o el control que enseña «Ver en el instrumento» podían quedar debajo. Lo pilló un e2e del 3D a 800 × 600: la zona de la capa 1 acababa bajo «Sobre el proyecto». En ese tramo, `scroll-padding-block-start` pasa a 7,25 + 0,75 rem (`shell.css`, junto a los cortes de la cabecera). Lo vigila un e2e nuevo: a 800 y 1440 px recorre la portada con el tabulador hacia delante y hacia atrás, y salta a cinco anclas. Ningún foco ni título queda tapado. *Alternativa:* una cabecera de una sola fila en ese tramo; habría que esconder o encoger la navegación, que la maqueta enseña entera.
- **D-11.15 · La pantalla en reposo dice «torno» en grande, y no alterna** (revisión de estrategia, punto 2). `restingDisplay` (`instrument/display.ts`) reconoce la pantalla de recién abierto: 90 BPM en pausa, la capa 1 vacía, toma libre, sin pilotos y sin menú. Entonces el pintor dibuja la palabra con su propia letra de 5 × 7 puntos en una retícula de 9 de alto (`bannerDots`, sacada de la proporción de la pantalla), y el *shader* cambia de retícula (`uScreenDots` y `uScreenGap`). En cuanto cambia algo, las tres líneas del estado con la retícula fina. *Alternativa:* alternar o desplazar el estado con un temporizador; pintaría fotogramas en reposo (0 fps, PLAN §5), y el estado ya está en el espejo HTML.
- **D-11.16 · Las piezas del canto** (punto 4). `Placement` lleva la cara de la pieza (`face`: `top`, `right` o `back`): la rueda y el reposo van en los cantos, a media altura del cuerpo (`EDGE_HEIGHT`). La proyección usa su forma de verdad (la caja que asoma de la rueda; el círculo de pie del reposo) y su punto visible para la oclusión, y el anillo del foco gira hacia su cara (`highlightFace`). En el encuadre del móvil, una zona que asoma por el borde del lienzo (la de la rueda, en el canto derecho) se mete en él lo que le sobra a su pieza (`zoneRange`), antes de decidir si el control se ve y antes de apartarse de las demás. El reposo va a 176 mm del centro, para que su zona del móvil no pise el disco, y la rueda, a 40 mm detrás del centro, para que en el plato HTML su ranura quede entre la arandela del brazo y el dial del tempo.
- **D-11.17 · El espejo de la pantalla, oculto en `?captura=1`** (punto 8): `:host-context(:root[data-captura]) .mirror { visibility: hidden }` en el escenario. Guarda su sitio (no se mueve nada) y `render-poster.mjs` ya no necesita su propio estilo. Fuera de las capturas sigue ahí: es el texto legible de la pantalla.
- **D-11.18 · La luz, blanca** (punto 5): la principal pasa de `#fff6ea` a `#ffffff`, el entorno de 0,5 a 0,4 y el marfil de `#e4ddcc` a `#e9e4d6`, en el 3D y en el plato HTML. El *tone mapping* (Khronos PBR Neutral) y la exposición (1) no cambian.
- **D-11.19 · Las teclas, con dos separaciones** (punto 1). La revisión las pide juntas, como en la maqueta, y el PLAN, zonas de 44 px en el móvil. `KEY_ROW` guarda las dos filas: `joined`, a 2 mm y en una sola cama (82 mm de bloque; la pantalla mide 84), y `apart`, a 50 mm entre ejes con una cama para cada una. `keySpacing` (`scene/camera/views.ts`) elige según el lienzo: separadas en el cuadrado del móvil y, con el dedo (`pointer: coarse`), en uno de 5:4 de menos de 500 px, que es el del móvil tumbado. Con el ratón, juntas mientras a cada una le queden 24 px de ancho. Los gestos, los atajos y el orden del tabulador no cambian. Las zonas que no caben se recortan a medio camino entre las piezas, por el eje en el que más se separan (`trim`, en `projection.ts`). Hacía falta también al girar en «Inspeccionar»: a 38° de giro, casi toda la cara de grabar y de reproducir caía en dos zonas a la vez y un clic podía ir a la tecla de al lado. Un test recorre 45 ángulos: el centro de cada tecla es solo suyo, y al menos tres cuartas partes de su cara también. *Alternativas:* juntas siempre, con el criterio de 44 px cambiado (A), o separadas siempre (B); las dos salen cambiando `KEY_ROW` y `keySpacing`.
- **D-11.20 · El anillo del foco rodea la pieza, no su zona.** La zona no se ve, y la de una tecla (44 px de alto) llega hasta la pantalla: el anillo la tapaba justo al tocar con el teclado, y en los diales tapaba el número de la capa. `place()` escribe también la caja de la pieza (`--ring-*`), con 24 px como poco. En las teclas, con el teclado, el anillo de luz del 3D no se enciende: iría por el mismo sitio, uno dentro de otro. Con el ratón encima, sí. *Alternativa:* encoger la zona de las teclas; perderían toque.
- **D-11.21 · Las juntas de la cubierta, en la textura de lo impreso; por los cantos, en relieve.** `deckSeams` (`print.ts`) da las dos líneas en mm, y se pintan con lo demás: la textura lleva mipmaps y filtrado anisótropo, así que una línea de menos de un píxel sale más clara, no a trazos. Por los cantos siguen siendo geometría y ahora doblan con el redondeo, con sus mismos cuatro tramos y a una décima de él. Antes dejaban un hueco de 3 mm ahí, y por detrás no bajaban. *Alternativa:* ensancharlas; de cerca se verían gruesas, y de lejos seguirían a trazos con menos inclinación.

- **D-11.22 · En reposo, «Reproducir» despierta el aparato, y el puntero solo llega al botón de reposo desde detrás** (revisión, #2). El botón va en la trasera, como pidió la revisión de estrategia, y era la única salida anunciada: con el ratón se entraba sin querer, pulsando una esquina en la que no se ve nada, y no se encontraba cómo volver. Ahora `play` (y «Empezar con sonido») llama a `wake()` dentro del propio gesto, y los dos avisos dicen «Reproducir». La proyección da la dirección a la que mira la pieza (`ControlShape.facing`, `facesAway`), y con la cámara delante su zona no recibe el puntero (`is-away`), pero conserva el foco y las teclas. Grabar no despierta: `record()` necesita el motor listo y esa pulsación se perdería. *Alternativas:* un botón «Volver» en el aviso, que es un control más fuera del aparato; o un icono impreso en la cubierta, que cambia lo decidido en el punto 4 (queda para Iván, §9).
- **D-11.23 · La lectura de la pantalla, en una tira al pie de la caja** (revisión, #1). El aparato es más ancho que alto: en «Completo» deja libre una franja abajo, no una esquina. La tira mide 30 rem como mucho y dos líneas, tres con el menú, y crece hacia arriba. El marcador reserva lo mismo (`--instrument-mirror-height`) y nada salta al llegar el 3D. Un e2e comprueba a 768, 860, 1024 y 1440 px, en los tres encuadres y con el menú abierto, que no corta la zona de ningún control. *Alternativa:* fuera de la caja, encima, como en el móvil; en el escritorio bajaría el aparato en el primer pantallazo.

## 6. Salida de los checks

`npm run check`, en verde y sin avisos de presupuesto (el build ya no avisa por los estilos del plato, D-11.7). Pasado por partes el 22-12, para que ninguna orden dure más de dos minutos: `npm run lint`; `test:node` y `test:ng` a la vez; el build, y `check-bundles`.

```
All files pass linting.
All matched files use Prettier code style!
 Test Files  45 passed (45)          ← Node: núcleo de audio, síntesis, archivos, modelo e instrumento
      Tests  653 passed (653)
 Test Files  14 passed (14)          ← Angular (jsdom)
      Tests  97 passed (97)
✔ JS inicial de /                           328.0 kB  (aviso > 330.0 kB · error > 400.0 kB)  4 archivos
✔ JS inicial de /404                        307.8 kB  (aviso > 330.0 kB · error > 400.0 kB)  3 archivos
✔ JS inicial de /sobre-el-proyecto          325.3 kB  (aviso > 330.0 kB · error > 400.0 kB)  4 archivos
✔ Desbloqueo de audio en el inicial           1.9 kB  (error > 2.0 kB)
✔ Motor de audio (engine.ts)                 25.4 kB  (error > 60.0 kB)
✔ Worker export.worker.ts                    41.9 kB  (error > 60.0 kB)
✔ Worker synth.worker.ts                     17.4 kB  (error > 60.0 kB)
✔ Worklet                                    41.0 kB  (error > 60.0 kB)
✔ Chunk 3D (three + escena)                 669.6 kB  (aviso > 800.0 kB)
✔ Fuentes                                    74.3 kB  (error > 150.0 kB)  3 archivos
✔ Primera visita a /                        533.0 kB  (error > 650.0 kB)  HTML, 4 JS, 3 más y 3 fuentes
✔ Primera visita a /404                     421.1 kB  (error > 650.0 kB)
✔ Primera visita a /sobre-el-proyecto       456.4 kB  (error > 650.0 kB)
✔ Archivo más grande (Pages)                0.61 MiB  (error > 25.00 MiB)
✔ Archivos del despliegue (Pages)        47 archivos  (error > 20000 archivos)
✔ Bundle inicial sin motor de audio, síntesis, worklet ni 3D.
```

`npm run e2e` (todos los proyectos: `dev`, `estatico`, `webkit`, `escena-dev` y `escena-estatico`): ⏳ sobre el commit final. El de `41bf6aa`, en los criterios (§2).

### Los presupuestos de §5

| Presupuesto | Límite | Medido | Cómo |
|---|---|---|---|
| Fuentes | ≤ 150 kB | 74,3 kB (Barlow 22,4 · DM Sans 36,9 · Plex Mono 14,9) | `check-bundles` |
| JS inicial de cada ruta | aviso > 330 kB | 328,0 · 325,3 · 307,8 kB | ídem |
| Primera visita, sin el 3D | ≤ 650 kB | `/` 533,0 kB · `/sobre-el-proyecto` 456,4 · `/404` 421,1 | ídem (sin la precarga del audio, como dice §5) |
| Primera visita, con el 3D | ≤ 1,5 MB | 1346,9 kB (las tres cargas en frío) | `npm run capturas -- --medir` |
| Chunk 3D | aviso > 800 kB | 669,6 kB (663,3 en `main`) | `check-bundles` |
| Generación del modelo | ≤ 150 ms | 102,7–114,8 ms en frío (alta); 101,7 (media) y 76,1 (baja) | `--medir`; y la tabla del modelo, debajo |
| Tarea más larga | < 200 ms | 66–124 ms en frío; 85 · 113 · 57 ms por nivel | `--medir` |
| VRAM | ≤ 96 MB alta · ≤ 48 MB baja | 44,7 MB (alta) · 26,9 (media) · 23,4 (baja) | `--medir`, a 1440 × 900 |
| FPS | la frecuencia de la pantalla | 144 fps en alta, media y baja (p95 7,0–7,1 ms, 720 fotogramas) | `--medir`, panel de la escena, «Medir 5 s» |
| Reposo | 0 fps | 0 fotogramas en reposo | `e2e/stage.spec.ts` («el 3D sigue lo que se toca (pose) sin pintar en reposo») |
| Lighthouse (móvil) | ≥ 90 · 95 · 95 | ⏳ Lighthouse | `npm run lighthouse` |
| LCP · CLS | ≤ 2,5 s · ≤ 0,05 | ⏳ Lighthouse; CLS 0,0002–0,0011 en las tres rutas (el subagente, Chromium a 1440 y a 375 con la CPU ×4) | ídem |
| Estilos de cada componente | aviso > 4 kB | sin avisos (D-11.7) | `ng build` |

Salida de `npm run capturas -- --medir` (RTX 3060, D3D11; `0ea9914`, antes de la revisión de estrategia; ⏳ sobre el commit final):

```
En frío 1: primer fotograma a los 2726 ms; tarea más larga, 124 ms; generación 108.9 ms; VRAM 44.7 MB; con el 3D, 1346.9 kB
En frío 2: primer fotograma a los 2669 ms; tarea más larga, 119 ms; generación 114.8 ms; VRAM 44.7 MB; con el 3D, 1346.9 kB
En frío 3: primer fotograma a los 2958 ms; tarea más larga, 66 ms; generación 102.7 ms; VRAM 44.7 MB; con el 3D, 1346.9 kB
Nivel high, en frío: generación 103.9 ms; VRAM 44.7 MB; tarea más larga, 85 ms
Nivel medium, en frío: generación 101.7 ms; VRAM 26.9 MB; tarea más larga, 113 ms
Nivel low, en frío: generación 76.1 ms; VRAM 23.4 MB; tarea más larga, 57 ms
Sin el 3D (?sin3d=1): 700.8 kB
FPS en alta (lienzo de 637×509 px): 144 fps · p95 7.1 ms · 720 fotogramas
FPS en media (lienzo de 637×509 px): 144 fps · p95 7 ms · 720 fotogramas
FPS en baja (lienzo de 637×509 px): 144 fps · p95 7.1 ms · 720 fotogramas
```

**Los 700,8 kB «sin el 3D» de esa salida no son la cifra de §5.** Esa línea suma todo lo que ha bajado la página con `?sin3d=1` al quedarse quieta. Eso incluye la precarga del audio, que §5 deja fuera: la síntesis, el worklet, el worker y su chunk, 259 kB que se preparan en silencio con el instrumento a la vista. También incluye el plato HTML. En `main`, medido igual (todo lo que baja `?sin3d=1` hasta quedarse quieta), son 744,8 kB. La cifra de §5 es la de `check-bundles`: 533,0 kB.

### El modelo frente a `main`

⏳ La columna de la rama, sobre el commit final. Medido el 17-12 en el PC de desarrollo (RTX 3060, D3D11). `main` es `e49f73b`, servido desde su propio build en un *worktree*; la rama, en `96240b7` (el aparato y el plato nuevos, sin la web nueva todavía), servida igual (`serve-pages.mjs`). Cada carga, en un navegador nuevo, alternando `main` y la rama, cinco por nivel.

| Medida | `main` | Rama | Cómo |
|---|---|---|---|
| Triángulos (alta · media · baja) | 111 132 · 81 304 · 54 564 | 58 475 · 44 255 · 31 127 | `data-estadisticas` (`renderer.info`) en `?captura=1` |
| Llamadas de dibujo · geometrías | 61 · 61 | 52 · 52 | ídem |
| Texturas · programas | 13 · 10 | 14 · 10 | ídem (una más: los surcos del vinilo) |
| VRAM estimada (alta · media · baja) | 59,5 · 37,8 · 32,8 MB | 50,8 · 33,0 · 29,5 MB | ídem, a 1440 × 1100; presupuesto ≤ 96 MB (alto) y ≤ 48 MB (bajo) |
| Generación en frío (alta · media · baja), mediana de 5 | 113,6 · 106,5 · 80,0 ms | 108,4 · 105,6 · 78,2 ms | presupuesto ≤ 150 ms. La peor de la rama, 115,8 ms (alta) |
| Tarea más larga (alta · media · baja), mediana de 5 | 92 · 98 · 78 ms | 102 · 105 · 84 ms | la peor de la rama, 115 ms; presupuesto < 200 ms |
| Chunk 3D (three y la escena) | 663,3 kB | 664,5 kB | `check-bundles`; aviso > 800 kB |
| Primera visita a `/`, sin el 3D | 579,2 kB | 579,9 kB | ídem (sin la web nueva ni sus fuentes) |
| Letra de la pantalla en el lienzo (a 1440 px) | 9,1 px | 5,6 px | `screenFontPx` (§4: la pantalla es más pequeña; se lee en el espejo HTML) |
| FPS (alta · media · baja) | 144 · 144 · 144 | 144 · 144 · 144 | panel de la escena; con la web nueva, `--medir` (arriba) |

La mitad de triángulos con la misma generación: el deck es una extrusión y no un torneado de muchos tramos, y el moleteado, los surcos y el grano van en texturas. La tarea más larga sube de 6 a 10 ms, dentro del presupuesto; no se ha aislado de qué tramo sale.

**Con la web nueva** (la rama entera): la primera visita a `/` baja a 533,0 kB. Las fuentes pesan 74,3 kB, frente a los 144,1 kB de Fraunces y Geist Mono, y el póster, 27,2 kB frente a 51,6. El JS inicial sube a 328,0 kB (320,2 en la fase 10) por la portada nueva.

### Lighthouse (móvil: Moto G Power, 4G lento y CPU ×4; mediana de 3 pasadas)

⏳ Lighthouse

## 7. Capturas

- **Antes:** `docs/informes/img/fase-11/antes/` (24 JPEG, `capture-tone.mjs`: la portada, el 3D, el plato, «Sobre el proyecto», los créditos y la 404 con el foco del teclado, y las dos páginas enteras, a 1440, 375 y 320 px).
- **Después:** `docs/informes/img/fase-11/despues/`, las mismas 24. Las de la portada entera (`inicio-pagina-*.jpg`) enseñan las imágenes renderizadas en su banda y la ficha con las cifras nuevas.
- **El modelo junto a la maqueta** (rehechas tras la revisión de estrategia, con el aparato corregido): `docs/informes/img/fase-11/modelo/`:
  - `portada-vs-frente.jpg`: `portada.webp` y la vista de frente;
  - `cenital-vs-cenital.jpg`: la vista cenital;
  - `detalle-vs-tres-cuartos.jpg`: el detalle y la vista de tres cuartos;
  - `detalle-vs-detalle.jpg`: el detalle y la imagen de la guía, que sale del motor;
  - `despiece-vs-despiece.jpg`: el despiece y la vista despiezada.
- **El 3D** (`npm run capturas -- --fase=11 --solo=escenario`), en escritorio y móvil: las cuatro vistas con su hoja (`escenario-vistas-*.jpg`), los encuadres de «Tocar» e «Inspeccionar» con la suya (`instrumento3d-encuadres-*.jpg`) y el aparato sonando (`escenario-sonando-*.jpg`).
- **La lectura de la pantalla a la vista** (sin `?captura=1`, que la esconde): `lectura-escritorio.jpg` (1440 × 900 en «Completo», con el menú y en «Capas»; 1024 × 768, 860 × 700 y 768 × 1024) y `lectura-tumbado.jpg` (932 × 430 y 667 × 375, en la página y en pantalla completa).
- **Las imágenes de la web:** `public/img/` (`escenario`, `escenario-movil`, `cenital`, `detalle`, `despiece` y `og.jpg`) y el GIF del README (`docs/img/torno.gif`, 2,0 MB; antes, 2,8).

## 8. Dependencias añadidas

| Paquete | Versión | Motivo | ¿Está en la lista permitida? |
|---|---|---|---|
| `@fontsource/barlow-condensed` | 5.3.1 | Los titulares (700, subconjunto latino) | Sí: aprobada para la fase 11 (PLAN §1) |
| `@fontsource-variable/dm-sans` | 5.3.1 | El texto (variable `wght`, subconjunto latino) | Sí: ídem |
| `@fontsource/ibm-plex-mono` | 5.3.2 | Los rótulos, las cifras y la pantalla del aparato (500) | Sí: ídem |

Salen `@fontsource-variable/fraunces` y `@fontsource-variable/geist-mono`. Sus licencias, en `docs/FUENTES.md`, `public/licencias/` y `NOTICE`.

## 9. Pendientes y `TODO(ivan)`

También en `docs/PENDIENTES.md`.
- **TODO(ivan): ver «Marfil» y dar el OK** a la rama y a la versión 1.2.0 (§10). Con él: fusionar con `--no-ff`, la fila de «Fases» del DIARIO, el push y la etiqueta `v1.2.0`. El primer CI escribirá las 14 referencias visuales de Linux y fallará hasta que se suban: hay que descargarlas del artefacto «referencias-visuales», mirarlas y commitearlas.
- **Las teclas, para el mismo OK:** juntas en el escritorio y la tableta, separadas en el móvil (D-11.19). Si Iván las prefiere iguales en los dos, es cambiar `KEY_ROW` y `keySpacing` y sus tests.
- **TODO(ivan): los créditos** (revisión, #9): de TAPE vienen la idea, la familia de colores y letras y el tipo de aparato. La frase, en PENDIENTES; la decide Iván.
- **Opcional: el botón de reposo a la vista** (revisión, #2). «Reproducir» ya despierta el aparato. Si además se quiere ver desde delante, un icono pequeño impreso en la cubierta, que cambia el punto 4 de la revisión de estrategia.
- **TODO(ivan): los textos nuevos o adaptados**, con `reviewed: false`: los de la portada (`src/app/features/product/*.content.ts` y `pages/home/home.content.ts`), «Sobre el proyecto» (`about.content.ts`), la 404 (`not-found.content.ts`), el armazón (`app.content.ts`), la leyenda del plato HTML (`html-instrument.content.ts`) y el texto alternativo de la imagen para compartir (`site.content.ts`).
- La ficha de Torno en ivanchesa.com (`../ivan-chesa.es`) sigue con la paleta y el aparato de antes: para la sesión de estrategia.
- La prueba 15 en un móvil real (de la fase 10) sigue pendiente: el móvil emulado no mide una GPU de móvil.

## 10. Propuestas de cambio al plan

### La versión: 1.2.0

Se propone **1.2.0** (menor, como pide el plan): todo lo visible cambia, pero no los controles, los atajos ni lo que se guarda (los proyectos `.torno` y el autoguardado siguen igual). Solo el reposo se comporta distinto: «Reproducir» lo quita. **No está aplicada:** ni `package.json` ni `CHANGELOG.md` cambian hasta el OK de Iván. La entrada propuesta:

```markdown
## [1.2.0] - AAAA-MM-DD

Un rediseño entero, «Marfil»: la web y el aparato, con los mismos controles y atajos.

### Cambiado
- Dirección visual «Marfil» en toda la web: fondo marfil, tinta casi negra, un solo azul cobalto para la acción y bandas de color (azul hondo, noche y cobalto). Contraste AA medido en 79 combinaciones (docs/DISENO.md §2.1).
- Tipografías nuevas, autoalojadas: Barlow Condensed para los titulares, DM Sans para el texto e IBM Plex Mono para los rótulos (74 kB en total; antes, 144).
- Aparato 3D nuevo, rectangular: aluminio lacado en marfil sobre un zócalo grafito con patas, el disco de vinilo a la izquierda, el brazo arriba a la derecha (acaba en un fieltro que descansa sobre el disco y sigue siendo el filtro), el dial del tempo, la pantalla ámbar (en reposo, «torno» en grande), tres teclas cobalto y cuatro diales delante, con los pilotos en su raya. El volumen asoma por el canto derecho y el reposo, por detrás. Los controles y sus atajos no cambian; en el escritorio y la tableta, las tres teclas van juntas y sus zonas son algo más estrechas.
- En reposo, «Reproducir» despierta el aparato. El botón de reposo va en la trasera: con el ratón o el dedo se pulsa desde detrás («Inspeccionar»), y con el teclado, siempre.
- La lectura de la pantalla, en el escritorio, en una tira al pie del aparato (antes, en una esquina).
- El instrumento sin WebGL, con la misma forma rectangular y los mismos colores.
- La portada, como un catálogo del aparato: guía de los nueve controles con pestañas, los detalles, la noche, la anatomía de un bucle, la ficha técnica, las preguntas y el cierre. «Sobre el proyecto» y la 404, con el sistema nuevo.
- El foco del teclado sobre el aparato, en dos bandas (cobalto y crema), visible sobre el marfil, el vinilo y las teclas.
- Pósteres, imágenes del aparato e imagen para compartir, renderizados con el propio motor; favicon nuevo.
- La ficha técnica: los FPS y el peso de la primera visita, medidos otra vez (533 kB · 1,35 MB).
- Los créditos dicen también qué viene de TAPE en el diseño: la familia de colores y letras y el tipo de aparato.

### Corregido
- «Pantalla completa» en un móvil pequeño tumbado encogía el aparato (55 × 44 px a 667 × 375).
- En una ventana baja y apaisada de 1024 a 1366 px de ancho, la portada se salía por la derecha.
```

### Ideas para el backlog (§9 del plan)

- **La letra del estado en la pantalla del 3D** (5,6 px a 1440; en reposo, «torno» ya se lee en grande): se lee en el espejo HTML, pero una pantalla algo mayor o una vista de cerca la haría legible también en el aparato.
- **Un encuadre de cerca para `?captura=1`** (`?encuadre=control:main`, sin foco): las imágenes de detalle saldrían del motor sin recortar.
- **«Pausar movimiento», fijo abajo, tapa texto al desplazarse** en el móvil (las capturas de 375 px lo enseñan sobre la leyenda del plato): el foco no queda debajo (`scroll-padding`), pero el texto sí, de paso.
- **Una ventana en vertical muy baja** (menos de 480 × 430 px: dos apps a la vez en el móvil) deja el aparato en 130 px o menos. En la v1.1 pasa igual: la caja sale del alto de la ventana menos un margen fijo para la cabecera, la lectura y la barra.

## 11. Cómo probarlo

```powershell
git switch fase-11-marfil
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

La sesión de estrategia revisó el aparato de 11.c frente a la maqueta aprobada y pidió ocho cambios. Los ocho están hechos; el primero, con una salvedad en el móvil. Bien, según la revisión, y sin tocar: los diales moleteados y el dial del tempo. Las juntas del panel, también bien, son las mismas, pero desde el 22-12 van pintadas en la cubierta (D-11.21). Las parejas de `img/fase-11/modelo/` están rehechas con el aparato corregido, y con ellas las capturas del 3D, `despues/`, los pósteres, la imagen para compartir y el GIF (§7).

1. **Teclas: hecho, salvo en el móvil** (D-11.19). En el escritorio y la tableta, un bloque de tres teclas a 2 mm en una sola cama oscura, centrado bajo la pantalla y casi tan ancho como ella (82 mm; la pantalla, 84), como en `portada.webp`. El perfil de tecla, más marcado: arriba mide un 80 % de abajo, con un bisel de 1,6 mm. En el móvil siguen separadas, porque juntas no caben sus zonas de 44 × 44 px (PLAN §4.7, criterio de aceptación con test). A 320 px el aparato se ve a unos 0,75 px/mm: dos zonas de 44 px que cubren cada una su tecla (de 20 px) piden unos 43 mm entre ejes. Además, la de deshacer no puede salirse del lienzo y la de grabar no puede pisar la de la capa 4. Se probó a 46 mm, y a 320 px las de grabar y reproducir ya se pisan. El 17-12 se preguntó a la sesión de estrategia si cambiar el criterio o dejarlas separadas en todas partes, sin respuesta. Esta solución cumple las dos cosas y se deshace cambiando dos constantes.
2. **Pantalla: hecho.** En reposo (recién abierto, sin tocar nada), «torno» en letras de puntos grandes, en una línea: 14 px de alto (`screenFontPx`) y unos 85 de ancho en el escenario a 1440 px, frente a los 5,6 px de la letra del estado (D-11.15). En cuanto se toca algo, el estado en tres líneas, como antes. No alterna ni se desplaza: haría falta pintar en reposo, y el PLAN pide 0 fps; el estado está siempre en el espejo HTML.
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
8. **Panel de capturas: hecho** (D-11.17). El espejo HTML de la pantalla no se ve con `?captura=1`: ni en las capturas, ni en los pósteres, ni en la imagen para compartir. Guarda su sitio, así que nada se mueve. Fuera de las capturas sigue ahí, porque es el texto legible de la pantalla.

Lo demás que tocó la revisión: la leyenda del plato HTML en el móvil dice dónde están ahora el reposo, el brazo y el volumen (`reviewed: false`), y `DISENO.md` §7 describe el aparato corregido.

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
| `modern-web-guidance` | 1.0.3, guías del 26-11 (`--offline`) | El subagente: pestañas con radios y `:has()` que funcionan antes de hidratar; la aparición con `IntersectionObserver`, sin dejar nada oculto con el movimiento reducido |
| `micro-interaction` | — | No está instalada en este equipo |
| `accessible-animation` | 0.1.0 | El subagente: la red global del movimiento reducido (0 animaciones); en reducido o en pausa no se esconde nada; el sello y la flotación, con la pausa siempre a la vista (2.2.2) |
| `design:ux-copy` | 1.2.0 | El subagente: botones en infinitivo y enlaces que dicen adónde llevan («Cómo se toca»); «Pausar movimiento» con etiqueta fija y `aria-pressed` |
| `dataviz` | la de Claude Code | El subagente: el validador suspendió la paleta de carriles de la maqueta → un solo color de onda, el nombre en cada fila y la figura descrita |
| `design:design-critique` | 1.2.0 | El subagente: la portada al lado de la maqueta. Arreglados la barra del escenario en una fila a 1440, el estado de la anatomía dentro de su panel y el «·» que abría línea en los rótulos |
| `design:accessibility-review` | 1.2.0 | El subagente: el tabulador por las tres páginas a 1440 y 375 (72 focos en la portada), todos con indicador y ninguno tapado. Lo comprobó con la página arriba: sobre la banda cobalto y las oscuras, el de «Pausar movimiento» no se veía (revisión, #3; corregido). «Saltar al contenido» de 42 a 44 px y los enlaces a los informes de 21 a 29 px |
| `cloudflare:web-perf` | 1.0.4 (sin el MCP de DevTools: Playwright y `PerformanceObserver`) | El subagente: encontró el CLS de 0,071 al llegar las fuentes (D-11.12) |
