# Informe: Fase 11 (rediseño «Marfil»)

- **Rama:** `fase-11-marfil` (desde `main`, `e49f73b`)
- **Fecha:** 2026-12-17
- **Estado:** en curso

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

⏳ (se completa al cerrar).

**El aparato «Marfil» (11.c).** Un deck rectangular de 420 × 330 mm, lacado marfil con grano fino, con las esquinas redondeadas (20 mm) y un panel derecho separado por dos juntas finas, sobre un zócalo grafito con cuatro patas de goma:
- a la izquierda, el disco: plato grafito, vinilo casi negro con surcos y cuatro pausas entre pistas (textura procedural de 1 × 512, sin geometría), etiqueta marfil, eje de acero y la marca cobalto que da una vuelta por compás;
- arriba a la derecha, el brazo de aluminio: poste con su arandela, cubo, contrapeso, barra y una cabeza que acaba en fieltro gris. En reposo descansa en su soporte, fuera del vinilo; girado del todo, el fieltro queda sobre el disco. Sigue siendo el filtro;
- el dial del tempo, grande y moleteado, con su escala de 11 marcas impresa; debajo, la pantalla de puntos ámbar y, a su izquierda, el piloto de grabar;
- delante a la derecha, las tres teclas cobalto con su icono crema: grabar, reproducir y deshacer;
- delante a la izquierda, «TORNO» impreso y los cuatro diales moleteados, con su número y su piloto delante a la derecha.

## 2. Criterios de aceptación

| Criterio | ✅/❌ | Evidencia |
|---|---|---|
| Capturas antes/después y del modelo junto a la referencia, coherentes con la maqueta | ⏳ | Antes: `img/fase-11/antes/` (24 JPEG). Modelo: `img/fase-11/modelo/` (4 parejas, §7) |
| §5 medido y cumplido | ⏳ | §6 |
| AA medido en todos los textos y controles; axe sin violaciones; teclado y sin WebGL | ⏳ | |
| 0 cookies y 0 peticiones a terceros, también con las fuentes nuevas | ⏳ | |
| e2e en verde; referencias visuales borradas para el CI | ⏳ | |

## 3. Tareas del plan

| Tarea | Estado | Notas |
|---|---|---|
| 11.a · El antes | hecha | `1b2e2e5`; `capture-tone.mjs` en JPEG (`6077611`, backlog #12) |
| 11.b · Tokens y fuentes | ⏳ | subagente, rama `fase-11-web` |
| 11.c · El aparato nuevo | hecha | `b4691e3`, `99e2745` |
| 11.d · El instrumento HTML | hecha | `c456e3f` |
| 11.e · La web | ⏳ | subagente, rama `fase-11-web` |
| 11.f · Pósteres, OG y README | ⏳ | |
| 11.g · El después y la documentación | ⏳ | |
| 11.h · Cierre | ⏳ | |

## 4. Desviaciones del plan y motivo

- **Lo que el aparato de ahora tiene y las imágenes no enseñan** (PLAN 11.c, «en un sitio discreto y coherente»):
  - **la rueda de volumen**, en la trasera del panel derecho, entre el reposo del brazo y el canto: una rueda moleteada que asoma de una ranura, como el volumen de una radio de bolsillo. Gira de delante (menos) a detrás (más), con «+» y «−» impresos a su derecha;
  - **el reposo**, un botón de aluminio con su bisel en la esquina de detrás a la izquierda, lejos del disco y de las manos al tocar;
  - **los pilotos de las capas**, un punto de luz delante a la derecha de cada dial (donde cae la vista al girarlo), y **el de grabar**, a la izquierda de la pantalla, junto a la tecla de grabar.
- **El brazo, en reposo, fuera del vinilo.** En `portada.webp` el fieltro descansa sobre el disco. Aquí el brazo es el filtro: 0 es sin filtro y se lee como «levantado», en su soporte; al girarlo hacia el disco se oscurece. Así el estado de reposo se ve de un vistazo.
- **Las teclas, separadas.** En la maqueta las tres teclas van juntas. Aquí van a 50 mm, en la mitad derecha de delante: en el móvil, con el aparato entero en 320 px, cada tecla necesita su zona de 44 px sin pisar la de al lado ni la del dial de la capa 4 (`projection.spec.ts`).
- **La pantalla, más pequeña y más abajo** (84 × 20 mm, delante del dial). Su letra en el lienzo baja de 9 a 5,6 px a 1440 px. Se lee en el espejo HTML de la pantalla, como en el móvil desde la fase 6; en el 3D es la pantalla del aparato.

## 5. Decisiones técnicas nuevas

- **D-11.1 · El deck, con `ExtrudeGeometry` y la UV en planta.** El cuerpo es un rectángulo redondeado extruido con bisel; el grano del lacado va en mosaico cada 80 mm en x y z, sin estirarse (`instrument.spec.ts`). *Alternativa:* un `RoundedBoxGeometry` de three/addons, que no deja el bisel de 2,5 mm ni el panel separado.
- **D-11.2 · Lo impreso, en un plano con las esquinas redondeadas.** El rectángulo transparente de antes asomaba por las esquinas redondeadas del deck y la silueta del encuadre se salía un 0,2 % (el test de la silueta lo pilló). *Alternativa:* recortar la textura con alfa, que deja la geometría igual de grande.
- **D-11.3 · El vinilo, sin brillo anisótropo.** Con `anisotropy` (aun a 0,3), el reflejo del estudio se partía en radios, uno por cada tramo del torneado. Los surcos los dibuja la textura de color y de rugosidad; el *clearcoat* baja a 0,12.
- **D-11.4 · Las zonas de 44 px, dentro del lienzo y sin pisar el disco.** `separateZones` aparta las zonas solapadas dentro de los límites del lienzo y empuja fuera del disco (una elipse del tamaño de su caja) todas menos la del brazo, que acaba encima a propósito. Son 16 pasadas (antes 8).
- **D-11.5 · El foco, en dos bandas** (cobalto `#2544db` y halo crema `#f4f0e6`): sobre cada fondo, una de las dos pasa 3:1. Sobre el marfil del plato (`#e4ddcc`), el cobalto: 5,3:1. Sobre el vinilo (`#121211`), el crema: 16,5:1 (el cobalto solo, 2,6:1). Sobre las teclas cobalto, el crema: 6,3:1. Lo usan el 3D (anillo y halo), las zonas proyectadas y el plato HTML. Resuelve el backlog #10: el foco es cobalto y el anillo de la capa elegida, ámbar, perfilado en oscuro por los dos lados (el ámbar sobre el marfil da 1,4:1; sobre el perfil, 10:1).
- **D-11.6 · El plato HTML, en una rejilla con dos filas.** Arriba, una zona con la proporción de la cubierta y las piezas grandes en su sitio (`plate.ts`); delante, la fila de diales y teclas, en flex. En lo absoluto, `grid-area: 1 / 1` deja las líneas de cierre en `auto`, que es el borde del plato: se dan las cuatro (`1 / 1 / 2 / 2`).

## 6. Salida de los checks

⏳

### El modelo frente a `main`

Medido el 17-12 en el PC de desarrollo (RTX 3060, D3D11). `main` es `e49f73b`, servido desde su propio build en un *worktree*; la rama, en `96240b7` (el aparato y el plato nuevos, sin la web nueva todavía), servida igual (`serve-pages.mjs`). Cada carga, en un navegador nuevo, alternando `main` y la rama, cinco por nivel.

| Medida | `main` | Rama | Cómo |
|---|---|---|---|
| Triángulos (alta · media · baja) | 111 132 · 81 304 · 54 564 | 58 475 · 44 255 · 31 127 | `data-estadisticas` (`renderer.info`) en `?captura=1` |
| Llamadas de dibujo · geometrías | 61 · 61 | 52 · 52 | ídem |
| Texturas · programas | 13 · 10 | 14 · 10 | ídem (una más: los surcos del vinilo) |
| VRAM estimada (alta · media · baja) | 59,5 · 37,8 · 32,8 MB | 50,8 · 33,0 · 29,5 MB | ídem; presupuesto ≤ 96 MB (alto) y ≤ 48 MB (bajo) |
| Generación en frío (alta · media · baja), mediana de 5 | 113,6 · 106,5 · 80,0 ms | 108,4 · 105,6 · 78,2 ms | presupuesto ≤ 150 ms. La peor de la rama, 115,8 ms (alta) |
| Tarea más larga (alta · media · baja), mediana de 5 | 92 · 98 · 78 ms | 102 · 105 · 84 ms | la peor de la rama, 115 ms; presupuesto < 200 ms |
| Chunk 3D (three y la escena) | 663,3 kB | 664,5 kB | `check-bundles`; aviso > 800 kB |
| Primera visita a `/`, sin el 3D | 579,2 kB | 579,9 kB | ídem (sin la web nueva ni sus fuentes) |
| Letra de la pantalla en el lienzo (a 1440 px) | 9,1 px | 5,6 px | `screenFontPx` (§4: la pantalla es más pequeña; se lee en el espejo HTML) |

La mitad de triángulos con la misma generación: el deck es una extrusión y no un torneado de muchos tramos, y el moleteado, los surcos y el grano van en texturas. La tarea más larga sube unos 8 ms, dentro del presupuesto: la textura de los surcos y la de lo impreso, más grande (rectangular).

## 7. Capturas

- **Antes:** `docs/informes/img/fase-11/antes/` (24 JPEG, `capture-tone.mjs`).
- **El modelo junto a la maqueta:** `docs/informes/img/fase-11/modelo/`:
  - `portada-vs-frente.jpg`: `portada.webp` y la vista de frente;
  - `cenital-vs-cenital.jpg`: la vista cenital;
  - `detalle-vs-tres-cuartos.jpg`: el detalle y la vista de tres cuartos;
  - `despiece-vs-despiece.jpg`: el despiece y la vista despiezada.
- **Después:** ⏳

## 8. Dependencias añadidas

⏳ (las fuentes, aprobadas en PLAN §1).

## 9. Pendientes y `TODO(ivan)`

- La ficha de Torno en ivanchesa.com (`../ivan-chesa.es`) sigue con la paleta vieja: para la sesión de estrategia.

## 10. Propuestas de cambio al plan

⏳

## 11. Cómo probarlo

⏳
