# Diseño: dirección «Marfil» (desde la fase 11)

Desde la fase 11, la web y el aparato siguen la dirección **«Marfil»**, decidida por Iván el 08-12-2026 y el 17-12-2026 (`docs/PLAN.md` §1 y D23; `CLAUDE.md`, «Original: inspiración, no fuente»). Su referencia es **nuestra maqueta aprobada**, `docs/maqueta/marfil/` (con su `LEEME.md`), no la web de TAPE: medidas, detalles, textos e imágenes son propios. Hasta la v1.1, la dirección era «Barro» en su tono claro «Yeso» (§2.2). Este documento es la referencia de todo lo visual; los valores viven en un solo sitio, `src/styles/tokens.css`, y aquí se explican.

- **Fuente única:** `src/styles/tokens.css`. Ningún componente escribe a mano un color, un tamaño de letra, un peso, un interlineado, un espaciado o una duración: usa un token. Las medidas propias de un componente (el ancho de una columna, la altura de una fila) sí pueden ir en el componente.
- **Comprobado por tests:** el contraste de cada combinación (`scripts/contrast.spec.ts`), el color de la barra del navegador frente al fondo (`site.config.spec.ts`) y la ausencia de violaciones de axe (`e2e/static.spec.ts` y `e2e/a11y.spec.ts`).
- **La web y el aparato, por separado:** §1–§6 y §8 son la web (la sesión de la web); §7, el aparato y el plato HTML (la sesión del aparato).

---

## 1. La idea

Torno es **un aparato de estudio sobre una mesa**: aluminio lacado en marfil, un disco negro con su etiqueta, teclas cobalto y diales moleteados. La web es **su catálogo**: mucho marfil, titulares condensados en mayúsculas, rótulos de máquina en monoespaciada, un solo azul y bandas de color que marcan el ritmo de la página (la idea, la vista cenital en azul hondo, los controles, los detalles, la noche, la anatomía, la ficha, las preguntas y el cierre cobalto).

- **El aparato manda.** La portada lo pone junto al titular, y es el de verdad: el escenario 3D (o el plato HTML), no una imagen.
- **Imágenes:** la noche (`src/images/noche.webp`, generada con Gemini por Iván) y tres vistas del aparato renderizadas con el propio motor (`scripts/render-poster.mjs`): desde arriba en la banda azul, de cerca en la guía y despiezado en la ficha técnica, cada una sobre el fondo de su sección.
- **El cobalto es poco y significa algo:** la acción principal, los enlaces, la última línea de cada titular y lo elegido.

**Lo que no es** (anti-referencias): nada de la web de TAPE (ni sus textos, ni sus imágenes, ni su maquetación calcada); nada del aspecto genérico de las páginas generadas: sin degradados de adorno ni texto con degradado, sin tarjetas con icono en fila, sin sombras en reposo y sin monoespaciada de adorno (la mono es para rótulos de máquina, datos y teclas).

---

## 2. Color de la web

Proporciones: **marfil y sus escalones** en casi toda la página, tinta para el texto, **cobalto por debajo del 5 %** y bandas de color (azul hondo, noche, panel oscuro, cobalto y tinta) una vez cada una. Las secciones se separan por su tono o por una línea fina (`--color-line`), nunca por una sombra.

| Token | Valor | Uso |
|---|---|---|
| `--color-bg` | `#eee9dc` | Marfil: el suelo de todas las páginas. También `theme-color`. |
| `--color-surface-soft` / `--color-surface` / `--color-surface-2` | `#eae5d9` / `#e4dfd1` / `#dad4c4` | Los escalones de las secciones (la guía, la ficha, los detalles) y `kbd`. |
| `--color-cream` | `#f4f0e6` | Crema: la tecla principal sobre el cobalto, el foco sobre lo oscuro, el texto de las bandas. |
| `--color-ink` / `--color-ink-soft` / `--color-ink-muted` | `#20201e` / `#3b3a35` / `#5c5a52` | Texto principal; respuestas y valores; rótulos y texto secundario. |
| `--color-ink-faint` | `#77716a` | Solo el pulgar de la barra de desplazamiento y lo decorativo grande. |
| `--color-line` / `--color-line-strong` | `#c9c2b0` / `#b5ad99` | Líneas finas entre filas y columnas (decorativas: no separan controles). |
| `--color-accent` / `--color-accent-hover` / `--color-accent-text` | `#2544db` / `#1a35b8` / `#2544db` | Cobalto: la tecla principal, los enlaces, lo destacado de los titulares y lo elegido. Texto blanco encima (`--color-on-accent`). |
| `--color-focus` / `--color-focus-on-dark` | `#2544db` / `#f4f0e6` | El foco: cobalto sobre lo claro, crema sobre lo oscuro (las bandas lo cambian con la variable). |
| `--color-deep` (+ `on-deep`, `on-deep-muted`, `on-deep-accent`) | `#093670` | La banda azul honda de la vista cenital, con su sello. |
| `--color-night` (+ `on-night`, `on-night-muted`) | `#130e09` | La sección de la noche: la imagen, pegada a la derecha, se funde con ella por la izquierda, y ahí va el texto, sin pisar el aparato. |
| `--color-on-ink` / `--color-on-ink-muted` | `#f4f0e6` / `#8f8a7e` | El pie, en tinta. |
| `--color-panel` (+ `on-panel`, `on-panel-muted`, `panel-line`, `panel-line-strong`) | `#1e1d1b` | El panel oscuro de la anatomía de un bucle. |
| `--color-wave` / `--color-playhead` | `#8fa2ff` / `#ff5a3c` | Las ondas de las capas (un solo color) y el cabezal. |
| `--color-screen` / `--color-phosphor` | `#14100b` / `#ffab40` | La pantalla de puntos ámbar del aparato (iguales que en el 3D: lo comprueba un test de la escena) y las de los diagramas. |
| `--color-on-screen` / `--color-on-screen-muted` | `#f4f0e6` / `#c9c0ae` | El texto sobre la pantalla en los diagramas. |
| `--color-warning` / `--color-error` | `#765300` / `#a3271d` | Avisos y errores, siempre con texto. |

Reglas:

- **El texto corrido va en la tinta completa;** la suave y la tenue, para lo secundario. Sobre una banda oscura, su crema.
- **El estado nunca va solo en el color:** la pestaña elegida de la guía lleva además una raya encima; las capas que suenan, su nombre en la región viva; error y aviso, texto (WCAG 1.4.1).
- **Las ondas de la anatomía son de un solo color.** Cada capa ya tiene su fila y su nombre; los cuatro colores de la maqueta no pasaban el validador de la skill `dataviz` (el verde y el tostado, ΔE 4,1 con deuteranopía).
- **Tono claro único:** `color-scheme: light`; las bandas oscuras son secciones, no un tema.

### 2.1 Contraste comprobado (WCAG 2.1 AA)

Generada con `node scripts/contrast.mjs` a partir de `tokens.css`; `scripts/contrast.spec.ts` falla si alguna combinación baja de su mínimo. Mínimos: 4,5:1 para texto, 3:1 para texto grande, para los componentes de la interfaz y para el foco (WCAG 1.4.3 y 1.4.11). La tinta sobre el marfil se exige a 7:1 (AAA) por ser el texto de lectura. Los pares del aparato (`--instrument-*`) son de la sesión del aparato (§7).

| Texto o componente | Fondo | Contraste | Mínimo | Uso |
|---|---|---|---|---|
| `--color-ink` #20201e | `--color-bg` #eee9dc | ✅ 13,46:1 | 7,00:1 | Texto principal |
| `--color-ink` #20201e | `--color-surface-soft` #eae5d9 | ✅ 12,98:1 | 7,00:1 | Texto en la sección de los controles |
| `--color-ink` #20201e | `--color-surface` #e4dfd1 | ✅ 12,26:1 | 7,00:1 | Texto en la ficha técnica |
| `--color-ink` #20201e | `--color-surface-2` #dad4c4 | ✅ 11,03:1 | 7,00:1 | Texto en los detalles y teclas (`kbd`) |
| `--color-ink-muted` #5c5a52 | `--color-bg` #eee9dc | ✅ 5,70:1 | 4,50:1 | Texto secundario y rótulos |
| `--color-ink-muted` #5c5a52 | `--color-surface-soft` #eae5d9 | ✅ 5,50:1 | 4,50:1 | Rótulos de la guía |
| `--color-ink-muted` #5c5a52 | `--color-surface` #e4dfd1 | ✅ 5,19:1 | 4,50:1 | Texto secundario en la ficha |
| `--color-ink-muted` #5c5a52 | `--color-surface-2` #dad4c4 | ✅ 4,67:1 | 4,50:1 | Rótulos de los detalles |
| `--color-ink-soft` #3b3a35 | `--color-bg` #eee9dc | ✅ 9,40:1 | 4,50:1 | Respuestas de las preguntas |
| `--color-ink-soft` #3b3a35 | `--color-surface` #e4dfd1 | ✅ 8,56:1 | 4,50:1 | Valores de la ficha técnica |
| `--color-accent-text` #2544db | `--color-bg` #eee9dc | ✅ 5,92:1 | 4,50:1 | Lo destacado de los titulares y los enlaces |
| `--color-accent-text` #2544db | `--color-surface-soft` #eae5d9 | ✅ 5,71:1 | 4,50:1 | Control elegido de la guía |
| `--color-accent-text` #2544db | `--color-surface` #e4dfd1 | ✅ 5,39:1 | 4,50:1 | Enlaces de la ficha |
| `--color-accent-text` #2544db | `--color-surface-2` #dad4c4 | ✅ 4,85:1 | 4,50:1 | Cifras de los detalles |
| `--color-on-accent` #ffffff | `--color-accent` #2544db | ✅ 7,17:1 | 4,50:1 | Texto del botón principal y del cierre |
| `--color-on-accent` #ffffff | `--color-accent-hover` #1a35b8 | ✅ 9,35:1 | 4,50:1 | Botón principal con el puntero encima |
| `--color-accent` #2544db | `--color-bg` #eee9dc | ✅ 5,92:1 | 3,00:1 | Botón principal frente al fondo (WCAG 1.4.11) |
| `--color-accent` #2544db | `--color-surface-soft` #eae5d9 | ✅ 5,71:1 | 3,00:1 | Botón principal frente a los controles |
| `--color-accent` #2544db | `--color-surface` #e4dfd1 | ✅ 5,39:1 | 3,00:1 | Botón principal frente a la ficha |
| `--color-accent` #2544db | `--color-cream` #f4f0e6 | ✅ 6,30:1 | 3,00:1 | Botón principal de los avisos a pantalla completa |
| `--color-cream` #f4f0e6 | `--color-accent` #2544db | ✅ 6,30:1 | 3,00:1 | Botón crema del cierre frente al cobalto |
| `--color-ink` #20201e | `--color-cream` #f4f0e6 | ✅ 14,34:1 | 7,00:1 | Texto del botón crema del cierre, de la lista de canciones y de los avisos a pantalla completa |
| `--color-ink-muted` #5c5a52 | `--color-cream` #f4f0e6 | ✅ 6,07:1 | 4,50:1 | Texto secundario de la lista de canciones y de los avisos a pantalla completa |
| `--color-focus` #2544db | `--color-bg` #eee9dc | ✅ 5,92:1 | 3,00:1 | Anillo de foco |
| `--color-focus` #2544db | `--color-surface-soft` #eae5d9 | ✅ 5,71:1 | 3,00:1 | Anillo de foco en los controles |
| `--color-focus` #2544db | `--color-surface` #e4dfd1 | ✅ 5,39:1 | 3,00:1 | Anillo de foco en la ficha |
| `--color-focus` #2544db | `--color-surface-2` #dad4c4 | ✅ 4,85:1 | 3,00:1 | Anillo de foco en los detalles |
| `--color-focus` #2544db | `--color-cream` #f4f0e6 | ✅ 6,30:1 | 3,00:1 | Anillo de foco en la lista de canciones y en los avisos a pantalla completa |
| `--color-focus-on-dark` #f4f0e6 | `--color-accent` #2544db | ✅ 6,30:1 | 3,00:1 | Anillo de foco sobre el cobalto (el cierre) |
| `--color-focus-on-dark` #f4f0e6 | `--color-deep` #093670 | ✅ 10,41:1 | 3,00:1 | Anillo de foco sobre la banda azul |
| `--color-focus-on-dark` #f4f0e6 | `--color-night` #130e09 | ✅ 16,86:1 | 3,00:1 | Anillo de foco sobre la noche |
| `--color-focus-on-dark` #f4f0e6 | `--color-ink` #20201e | ✅ 14,34:1 | 3,00:1 | Anillo de foco sobre el pie |
| `--color-focus-on-dark` #f4f0e6 | `--color-panel` #1e1d1b | ✅ 14,80:1 | 3,00:1 | Anillo de foco sobre el panel de la anatomía |
| `--color-bg` #eee9dc | `--color-ink` #20201e | ✅ 13,46:1 | 7,00:1 | «Saltar al contenido» y conmutadores pulsados (invertidos) |
| `--color-ink-faint` #77716a | `--color-bg` #eee9dc | ✅ 3,98:1 | 3,00:1 | Borde de los controles y pulgar de la barra de desplazamiento |
| `--color-ink-faint` #77716a | `--color-surface-soft` #eae5d9 | ✅ 3,84:1 | 3,00:1 | Borde de los controles en la guía |
| `--color-ink-faint` #77716a | `--color-surface` #e4dfd1 | ✅ 3,62:1 | 3,00:1 | Borde de los controles en la ficha |
| `--color-ink-faint` #77716a | `--color-surface-2` #dad4c4 | ✅ 3,26:1 | 3,00:1 | Borde de los controles en los detalles |
| `--color-error` #a3271d | `--color-bg` #eee9dc | ✅ 6,05:1 | 4,50:1 | Mensajes de error |
| `--color-error` #a3271d | `--color-surface` #e4dfd1 | ✅ 5,51:1 | 4,50:1 | Mensajes de error en paneles |
| `--color-error` #a3271d | `--color-cream` #f4f0e6 | ✅ 6,44:1 | 4,50:1 | Mensajes de error a pantalla completa |
| `--color-warning` #765300 | `--color-bg` #eee9dc | ✅ 5,76:1 | 4,50:1 | Avisos |
| `--color-warning` #765300 | `--color-surface` #e4dfd1 | ✅ 5,24:1 | 4,50:1 | Avisos en paneles |
| `--color-on-deep` #f4f0e6 | `--color-deep` #093670 | ✅ 10,41:1 | 7,00:1 | Texto de la banda azul |
| `--color-on-deep-muted` #b9c6e6 | `--color-deep` #093670 | ✅ 6,93:1 | 4,50:1 | Rótulos de la banda azul |
| `--color-on-deep-accent` #9db4ff | `--color-deep` #093670 | ✅ 5,87:1 | 4,50:1 | Lo destacado del titular de la banda azul |
| `--color-on-night` #f4f0e6 | `--color-night` #130e09 | ✅ 16,86:1 | 7,00:1 | Titular de la noche |
| `--color-on-night-muted` #d9cfbd | `--color-night` #130e09 | ✅ 12,44:1 | 4,50:1 | Texto de la noche |
| `--color-on-ink` #f4f0e6 | `--color-ink` #20201e | ✅ 14,34:1 | 7,00:1 | Texto del pie y etiquetas de los botones de icono |
| `--color-on-ink-muted` #8f8a7e | `--color-ink` #20201e | ✅ 4,74:1 | 4,50:1 | Rótulos del pie |
| `--color-on-panel` #ece6d8 | `--color-panel` #1e1d1b | ✅ 13,54:1 | 7,00:1 | Texto del panel de la anatomía |
| `--color-on-panel-muted` #a39d90 | `--color-panel` #1e1d1b | ✅ 6,24:1 | 4,50:1 | Rótulos y tiempos del panel de la anatomía |
| `--color-wave` #8fa2ff | `--color-panel` #1e1d1b | ✅ 7,04:1 | 3,00:1 | Las ondas de las capas |
| `--color-playhead` #ff5a3c | `--color-panel` #1e1d1b | ✅ 5,44:1 | 3,00:1 | Cabezal de la anatomía |
| `--color-phosphor` #ffab40 | `--color-screen` #14100b | ✅ 10,06:1 | 7,00:1 | Pantalla del aparato |
| `--color-on-screen` #f4f0e6 | `--color-screen` #14100b | ✅ 16,64:1 | 7,00:1 | Texto sobre la pantalla (diagrama de los hilos) |
| `--color-on-screen-muted` #c9c0ae | `--color-screen` #14100b | ✅ 10,49:1 | 4,50:1 | Texto secundario sobre la pantalla |
| `--instrument-ink` #57534c | `--instrument-plate` #e9e4d6 | ✅ 6,02:1 | 4,50:1 | Rótulos impresos en la cubierta y en el plato |
| `--instrument-key` #2544db | `--instrument-plate` #e9e4d6 | ✅ 5,65:1 | 3,00:1 | Teclas cobalto sobre la cubierta (WCAG 1.4.11) |
| `--instrument-key-ink` #f4f0e6 | `--instrument-key` #2544db | ✅ 6,30:1 | 4,50:1 | Iconos y rótulos de las teclas |
| `--instrument-recess` #1a1815 | `--instrument-plate` #e9e4d6 | ✅ 13,95:1 | 3,00:1 | El pozo de los diales sobre la cubierta (WCAG 1.4.11) |
| `--instrument-aluminium` #c8cbcf | `--instrument-recess` #1a1815 | ✅ 10,88:1 | 3,00:1 | Diales de aluminio en su pozo |
| `--instrument-focus` #2544db | `--instrument-plate` #e9e4d6 | ✅ 5,65:1 | 3,00:1 | Foco sobre el plato HTML |
| `--instrument-focus` #2544db | `--instrument-body` #e9e4d6 | ✅ 5,65:1 | 3,00:1 | Foco y su anillo de luz sobre la cubierta del 3D |
| `--instrument-focus` #2544db | `--color-bg` #eee9dc | ✅ 5,92:1 | 3,00:1 | Foco del 3D sobre el fondo de la página |
| `--instrument-focus` #2544db | `--instrument-focus-halo` #f4f0e6 | ✅ 6,30:1 | 3,00:1 | Las dos bandas del foco (técnica C40) |
| `--instrument-focus-halo` #f4f0e6 | `--instrument-vinyl` #121211 | ✅ 16,47:1 | 3,00:1 | El halo del foco sobre el disco |
| `--instrument-focus-halo` #f4f0e6 | `--instrument-key` #2544db | ✅ 6,30:1 | 3,00:1 | El halo del foco sobre las teclas cobalto |
| `--color-phosphor` #ffab40 | `--instrument-recess` #1a1815 | ✅ 9,41:1 | 3,00:1 | El anillo ámbar de la capa elegida, entre su perfil oscuro (WCAG 1.4.11) |
| `--instrument-led-on` #5ee08a | `--instrument-graphite` #2c2c2a | ✅ 8,33:1 | 3,00:1 | Piloto de una capa con sonido (plato HTML) |
| `--instrument-led-rec` #f23a2a | `--instrument-graphite` #2c2c2a | ✅ 3,61:1 | 3,00:1 | Piloto grabando (plato HTML) |
| `--instrument-led-pending` #eec469 | `--instrument-graphite` #2c2c2a | ✅ 8,49:1 | 3,00:1 | Piloto de un sonido en cola (plato HTML) |
| `--instrument-led-on` #5ee08a | `--instrument-recess` #1a1815 | ✅ 10,55:1 | 3,00:1 | Piloto de una capa con sonido, en el aro de la raya de su dial (3D) |
| `--instrument-led-rec` #f23a2a | `--instrument-recess` #1a1815 | ✅ 4,57:1 | 3,00:1 | Piloto de una capa grabando, en su aro (3D) |
| `--instrument-led-pending` #eec469 | `--instrument-recess` #1a1815 | ✅ 10,74:1 | 3,00:1 | Piloto de un sonido en cola, en su aro (3D) |
| `--instrument-led-rec` #f23a2a | `--instrument-key-ink` #f4f0e6 | ✅ 3,41:1 | 3,00:1 | Piloto de grabar, dentro del círculo crema del icono de su tecla (3D) |
| `--instrument-label-song` #2544db | `--instrument-label` #ece5d3 | ✅ 5,71:1 | 3,00:1 | La etiqueta del disco con una canción, frente a la de sin ella |
| `--instrument-key-ink` #f4f0e6 | `--instrument-label-song` #2544db | ✅ 6,30:1 | 3,00:1 | La marca de la etiqueta con una canción |

Una combinación nueva se añade a `WEB_PAIRS` (o a `INSTRUMENT_PAIRS`) en `scripts/contrast.mjs` antes de usarla.

### 2.2 Lo de antes: «Barro» y «Yeso» (hasta la v1.1)

De la fase 0 a la 10, la web fue «Barro» (el olivar de noche) y después su tono claro «Yeso» (piedra clara, tinta de barro y oliva), con Fraunces y Geist Mono. Sus valores están en la etiqueta `v1.1` del repositorio, y las razones, en los informes de las fases 0 y 10 (`docs/informes/`).

**Por qué se deja «Yeso».** No por un fallo: era AA, ligera y estaba publicada (v1.1.0). Se deja porque Iván eligió otra idea del objeto: aprobó la maqueta «Marfil» el 08-12 («Me gusta así», `docs/maqueta/marfil/LEEME.md`) y mandó llevarla a la web el 17-12 (D23). «Yeso» aclaraba «Barro» sin cambiar su idea, una pieza de cerámica redonda, de barro y latón, con letra de libro; «Marfil» cambia la idea, y con ella todo lo visual: un aparato de estudio rectangular sobre una mesa y una web que es su catálogo (§1). Las dos cosas a la vez, el aparato y la web, porque en la portada van juntos: un aparato de aluminio y cobalto no casaba con la piedra y el oliva de «Yeso». Lo que no cambia: el fondo claro, la tinta casi negra, el AA medido en cada par (§2.1), el movimiento que se pausa y se apaga con `prefers-reduced-motion`, y todo lo funcional.

---

## 3. Tipografías

Tres familias, autoalojadas con `@fontsource*` (OFL 1.1, `docs/FUENTES.md`), solo con el subconjunto latino y los pesos que se usan: **74,3 kB en total** (presupuesto, 150 kB; lo mide `scripts/check-bundles.mjs`).

| Familia (`font-family`) | Archivo | Tamaño | Uso |
|---|---|---|---|
| **Barlow Condensed** (`'Barlow Condensed'`) | `barlow-condensed-latin-700-normal.woff2` | 22.444 B | Titulares (`h1`, `h2`, `.display`), cifras grandes y la marca. Solo el 700. |
| **DM Sans** (`'DM Sans'`) | `dm-sans-latin-wght-normal.woff2` (variable) | 36.932 B | Todo el texto, de 400 a 600 (`wght` 100–1000 en un archivo). |
| **IBM Plex Mono** (`'IBM Plex Mono'`) | `ibm-plex-mono-latin-500-normal.woff2` | 14.904 B | Rótulos (`.label`, `.kicker`), datos de la ficha, `kbd` y las fichas de la barra del escenario. Solo el 500. También la pantalla del aparato (§7). |

- **Mayúsculas por CSS:** los titulares y los rótulos se escriben como una frase y se ven en mayúsculas (`text-transform`); los lectores de pantalla leen la frase (`docs/ESTILO.md`).
- **Sin cursiva:** no se carga ninguna; el énfasis va con el peso.
- **Reservas medidas:** cada familia de texto y de titulares tiene sus caras de reserva (Arial, Liberation y DejaVu) con `size-adjust` y `ascent`/`descent-override` medidos con `node scripts/font-fallbacks.mjs`; los rótulos, las de Cascadia Mono y Consolas (las otras monoespaciadas ya miden los 0,6 em de Plex Mono). Sus `@font-face` van en el `<head>` de cada página (`scripts/pages.mjs`): el texto no cambia de líneas al llegar la fuente. Sin precarga (subía el LCP en el 4G simulado, fase 8).
- **Medidas en em, no en ch:** el `ch` es el ancho del «0» de la fuente que se esté usando, y el de DM Sans (0,684 em) es mucho más ancho que el de su reserva: con `ch`, el texto de la portada cambiaba de líneas al llegar la fuente (CLS 0,071 en un móvil lento simulado; 0,001 con em). `--measure` es 35 em, unas 72 letras por línea.

### 3.1 Escala

| Token | Valor | Uso |
|---|---|---|
| `--text-hero` | `clamp(4rem, 2.29rem + 7.6vw, 8.25rem)` | El titular de la portada, de «Sobre el proyecto» y de la 404 |
| `--text-display` / `--text-display-s` | `clamp(3.25rem, …, 6.75rem)` / `clamp(2.75rem, …, 4.75rem)` | Los titulares de las secciones |
| `--text-figure` / `--text-figure-l` | `clamp(2.5rem, …, 3.875rem)` / `clamp(3.5rem, …, 5rem)` | Cifras y números de columna |
| `--text-colossal` | `clamp(5rem, 29vw, 26rem)` | «TORNO» del pie (decorativo) |
| `--text-xl` / `--text-l` | `clamp(1.75rem, …, 2.125rem)` / `clamp(1.625rem, …, 2.125rem)` | Titulares pequeños (`h3`, el lema del pie) |
| `--text-lead` / `--text-m` / `--text-body` / `--text-s` | 17–19 / 17 / 16 / 15 px | Entradillas, texto y texto secundario |
| `--text-xs` / `--text-label` | 13 / 12 px | Notas y rótulos en Plex Mono |

Interlineados: `--leading-display` 0,87 (titulares), `--leading-heading` 1,1, `--leading-lead` 1,5 y `--leading-text` 1,6. Interletraje: `--tracking-display` −0,035 em, `--tracking-label` 0,06 em (rótulos en mayúsculas).

---

## 4. Espacio y retícula

Base de 4 px (`--space-1` 4 px … `--space-10` 128 px). Una sola retícula: `.wrap` (`base.css`) centra el contenido en `--max-width` (`77.5rem`, 1240 px) con `--page-margin` (`max(4vw, 1rem)`) a los dos lados; las bandas van a todo el ancho con su tono y llevan dentro su `.wrap`. Entre secciones, `--section-pad` (`clamp(3.5rem, 8vw, 7rem)`) arriba y abajo. Las columnas se apilan por debajo de 53,75 rem (860 px) y las de la guía y las cifras, por debajo de 35 rem.

---

## 5. Forma, foco y movimiento

| Token | Valor | Uso |
|---|---|---|
| `--radius-pill` | `999px` | Fichas, conmutadores y los botones de escuchar |
| `--radius-panel` | `0` | Botones rectangulares, paneles y bandas: esquinas rectas, como la maqueta |
| `--shadow-float` | `0 0.5rem 3rem`, tinta al 35 % | Lo que flota de verdad sobre lo demás: la lista de canciones y, a pantalla completa, los avisos. Nada en reposo lleva sombra |
| `--focus-width` / `--focus-offset` | `3px` / `3px` | Foco visible con teclado (`:focus-visible`): cobalto sobre lo claro, crema sobre lo oscuro |
| `--target-min` | `2.75rem` (44 px) | Altura mínima de todo lo que se pulsa |
| `--duration-fast` / `--duration` / `--duration-slow` | 150 / 200 / 400 ms | Respuesta de los controles y transiciones |
| `--duration-reveal` / `--reveal-distance` | 700 ms / `1.5rem` | La aparición escalonada |
| `--duration-float` / `--float-distance` | 7 s / `0.5rem` | La flotación de la vista cenital |
| `--duration-spin` | 26 s | El sello que gira en la banda azul |

**Movimiento** (solo `opacity`, `translate` y `transform`):

- **Aparición escalonada** (`core/reveal.ts`): al llegar a una sección, sus piezas suben y se funden, cada una 70 ms después de la anterior (como mucho, 420 ms). Lo que ya se ve al cargar no se esconde (ni parpadea ni retrasa el LCP); sin JS, todo se ve.
- **Flotación** de la vista cenital y **sello que gira**: en bucle, decorativos.
- **El cabezal de la anatomía** recorre el bucle solo mientras suena.
- **«Pausar movimiento»** (`core/motion.ts`): un botón de icono en la cabecera de todas las páginas, con su nombre en una etiqueta al pasar o con el foco, que para todo (WCAG 2.2.2) y se recuerda (`localStorage`). No va fijo en una esquina, como en la maqueta, porque ahí tapaba texto al desplazarse (D-11.25). En el móvil, donde la cabecera no es fija, también está en la barra del instrumento. Con `prefers-reduced-motion: reduce` o en `?captura=1`, nada se esconde ni se mueve (`base.css`). El lienzo 3D va aparte (bajo demanda, §7).

**Contraste forzado** (`forced-colors`, los temas de contraste de Windows; fase 13). El modo pone sus colores y quita fondos, degradados y sombras, así que nada puede depender solo de ellos:

- Lo que no tiene filo propio lleva uno de 1 px: los botones, las teclas (`kbd`), la barra de encuadres, las etiquetas de los iconos y, a pantalla completa, la hoja de los avisos.
- Lo pulsado o elegido va en `SelectedItem`, y el foco y el control de la guía, en `Highlight`. Donde el fondo es del sistema, `forced-color-adjust: none`: si no, Chromium pinta un recuadro detrás del texto y puede taparlo.
- El plato HTML se dibuja a línea (§7.1), y las ondas de la anatomía y el sello, con el color del texto. El 3D y las imágenes no cambian: son imágenes.

---

## 6. Componentes base

Los compartidos, en `src/styles/base.css`; el armazón (cabecera y pie), en `src/styles/shell.css`; el resto, en el componente que los usa.

| Componente | Cómo es |
|---|---|
| **Botón principal** (`.button`) | Rectángulo cobalto, texto blanco en peso 600, ≥ 46 px de alto. Encima, cobalto hondo. Sobre el cobalto del cierre, crema (`.button--cream`). |
| **Botón secundario** (`.button--secondary`) y **fantasma** (`.button--ghost`) | Filo de tinta / solo texto, subrayado al pasar. |
| **Ficha y conmutador** (`.toggle`, la barra del escenario) | Píldora con filo de tinta, Plex Mono 12 px; la puesta, en tinta (`aria-pressed`). |
| **«Poner una canción»** (`trn-song-picker`, fase 12) | Una ficha más, la primera de la barra del 3D y de los botones del plato HTML, con un disco pequeño por icono: su etiqueta es la del aparato, marfil o, con una canción puesta, cobalto. El 3D y la lectura están justo encima, y la barra pasa a dos filas: lo que se toca (la canción y las opciones) y cómo se mira (las cinco vistas). |
| **Lista de canciones** | Un `popover` del navegador, en crema y con esquinas rectas: 36 rem de ancho en dos columnas, las de Torno y los clásicos, centrada encima de su botón. Si ahí no cabe, debajo; en una ventana muy baja, sobre él. En el móvil, una hoja que sube desde abajo a todo lo ancho (tumbado, también a dos columnas). Cada fila, el título y lo que dura (en Plex Mono, alineado) y, debajo, quién la compuso o a qué suena; la puesta, en negativo, como las fichas. Todo de 44 px o más. Se cierra al elegir, con Esc o tocando fuera. Al elegir una canción, el foco pasa a «Reproducir», donde Espacio la pausa; si no, vuelve al botón. |
| **Rótulo** (`.label`) y **rótulo del titular** (`.kicker`) | Plex Mono 500, 12 px, mayúsculas espaciadas. El de un titular va dentro del `h2`, con su número oculto a los lectores: «Rótulo: Titular». |
| **Titular** (`h1`, `h2`, `.display`) | Barlow 700 en mayúsculas, un renglón por frase (`.line`); el último, en cobalto (`b`). |
| **Enlace de texto** (`.text-link`) | Cobalto, peso 600, subrayado al pasar. |
| **Pestañas de la guía** | Un grupo de opciones nativo (`fieldset` y `radio`): funciona sin JS y la selección sigue al foco. La elegida, cobalto con una raya encima. |
| **Preguntas** | `details`/`summary` entre líneas, con un «+» que gira al abrir. |
| **Cabecera** | Fija y translúcida sobre el marfil (en el móvil, no se fija): la marca, la navegación (el aparato, la idea, el caso de estudio), el autor, «Pausar movimiento» (un icono) y «Aprende los controles». Hasta 61,24 rem, la navegación baja a su propia fila, y en el móvil, la pausa con ella. El tabulador sigue las filas que se ven. |
| **Pie** | En tinta: el lema, tres columnas de enlaces, «TORNO» de borde a borde (decorativo, `aria-hidden`) y la línea legal. |
| **Saltar al contenido** (`.skip-link`) | Píldora de tinta. Su `href` lleva la ruta actual (`/ruta#contenido`). |
| **Tecla** (`kbd`) | Plex Mono sobre `--color-surface-2`. |
| **Etiqueta de un icono** (`.toggle__tip`) | El nombre de un botón de icono, en crema sobre tinta, al pasar el puntero o con el foco del teclado. Aguanta que el puntero pase a ella y se cierra con Escape sin mover nada (WCAG 1.4.13; `core/icon-tips.ts`). No tapa ningún otro botón: sale por encima, y por debajo donde encima hay más botones (la cabecera y la barra del instrumento en tres filas). |
| **Avisos del instrumento** (`InstrumentNotices`) | En la página, debajo de la barra y nunca encima de un control. Los errores, en una línea; recuperar la sesión, la chuleta de atajos y «Hay una versión nueva» (fase 13, con «Recargar» y «Ahora no»), en un panel sobre `--color-surface`. El de la versión no sale mientras se graba o se guarda, y espera a que se responda al de la sesión anterior. |
| **Los mismos avisos, a pantalla completa** | En una hoja crema con sombra, como la lista de canciones, que no pisa el aparato ni mueve nada (solo lo pisa en una ventana tan baja que él solo ya no cabe). En una pantalla ancha, a la derecha del aparato, sin tapar ningún botón; en una tableta tumbada, lo corto, en la esquina; en un móvil tumbado, en la columna de la barra; y en lo demás, abajo y a todo lo ancho. Si no cabe debajo de la barra, la tapa: se destapa al desplazarse y al llegar a ella con el foco. Cuando un aviso se va con el foco dentro, el foco pasa a «Reproducir» o, si esa tecla no se ve (despiezado, por ejemplo), al botón de la vista elegida en la barra; tras «Cancelar», vuelve a la pregunta. El aviso de que la sesión se autoguarda, que está siempre, ahí no sale. |

---

## 7. Materiales y colores del instrumento

Desde la fase 11, el aparato es el **«Marfil»** de la maqueta aprobada por Iván (`docs/maqueta/marfil/`, 08-12 y 17-12): un deck rectangular de aluminio lacado en marfil, con el disco a la izquierda, el brazo arriba a la derecha, el dial del tempo, la pantalla de puntos ámbar, las teclas cobalto y los cuatro diales delante. Los colores se escriben en sRGB (`three` los pasa a lineal) y están en `tokens.css` (`--instrument-*`), para que el plato HTML use los mismos, y en `src/app/scene/materials/palette.ts`, que un test compara con `tokens.css`. Todo es procedural: sin GLB ni texturas descargadas.

| Pieza | Material | Color base (sRGB) | `metalness` | `roughness` | Otros parámetros |
|---|---|---|---|---|---|
| **Cuerpo y cubierta** | Aluminio lacado en marfil, casi neutro | `--instrument-body` `#e9e4d6` | 0 | 0,52 | El grano de la cerámica de antes, muy suave, como la piel de naranja del lacado: rugosidad y mapa normal (escala 0,18) en mosaico de 80 mm en planta, sin estirarse. Barniz fino (`clearcoat` 0,25, `clearcoatRoughness` 0,35): el canto redondeado recoge una línea de luz. |
| **Vinilo** | Vinilo casi mate | `--instrument-vinyl` `#121211`, sin tono y × 6,5 | 0 | 0,32 | Igual de negro desde todos los encuadres (fase 13): refleja poco (`specularIntensity` 0,15 y `clearcoat` 0,1, con `clearcoatRoughness` 0,42) y la luz que da la pone su color. Con el reflejo de antes, desde arriba (el móvil) la luz del techo lo dejaba gris. Surcos finos y apretados, sin geometría: una textura de 1 × 2048 a lo largo del radio (`grooveMaps`) con tres octavas de anillos (40, 170 y 700 por radio, `GROOVE_RINGS`), sobre todo en el color (del 60 al 100 %) y también en la rugosidad, cuatro pausas lisas y la entrada lisa del borde. Con `anisotropy` 8 en las dos texturas, los anillos no centellean. Sin brillo anisótropo (D-11.3). |
| **Plato, zócalo y patas** | Grafito | `--instrument-graphite` `#2c2c2a` | 0 | 0,62 | El plato, debajo del vinilo. Bajo el cuerpo, un zócalo de 9 mm, 1 mm hacia dentro, con una línea de 1,2 mm en el color de los huecos que lo separa del cuerpo, y cuatro patas de goma de Ø 24 mm y 6 de alto, a 42 mm de los lados y 15 del frente y del fondo (`PLINTH` y `FEET`). |
| **Etiqueta del disco y arandela del brazo** | Papel marfil; la etiqueta, con una canción puesta, cobalto | `--instrument-label` `#ece5d3`; `--instrument-label-song` `#2544db` | 0 | 0,8 | La marca de la etiqueta, un punto de Ø 3 mm casi del color del papel (`#cfc6b2`, `labelMark`), da una vuelta por compás. En el plato HTML sigue en cobalto. Con una canción (fase 12), la etiqueta es cobalto, el azul de las teclas, y su marca, crema: el cambio se ve de lejos (5,7:1 contra la marfil; el ámbar de la pantalla se quedaba en 1,5:1) y no depende solo del color, porque la lectura dice «CANCIÓN». |
| **Diales, brazo, eje, reposo y rueda** | Aluminio torneado | `--instrument-aluminium` `#c8cbcf` | 1 | 0,3 | `anisotropy` 0,6: cepillado en círculo, con la pátina por vértice al pie de cada pieza torneada. |
| **Moleteado de los diales y de la rueda** | Aluminio moleteado | `--instrument-aluminium` × 0,8 | 1 | 0,38 | Mapa normal de estrías en V. Más oscuro que el liso: las estrías recogen sombra. |
| **Teclas** | Plástico cobalto con barniz | `--instrument-key` `#2544db` | 0 | 0,38 | `clearcoat` 0,45; icono en `--instrument-key-ink` `#f4f0e6`. Se hunden 2 mm mientras reproducen o graban. Un bloque de tres en todos los tamaños (medidas, debajo). El icono mide algo más de un tercio de la cara, como en la maqueta. |
| **Fieltro del brazo** | Fieltro | `#6b6965` | 0 | 1 | El brazo acaba en un fieltro gris, no en una aguja. |
| **Lo impreso** | Tinta | `--instrument-ink` `#57534c` | 0 | 0,6 | «TORNO» (letra de 7,5 mm, 26 mm de largo y 23 de aire hasta el primer dial), los números de las capas y la escala de 11 marcas del tempo, en un plano con las esquinas redondeadas (D-11.2). |
| **Pantalla** | Vidrio sobre puntos | fondo `--color-screen` `#14100b`, puntos `--color-phosphor` `#ffab40` | 0 | 0,2 | Textura de canvas emisiva con una retícula de puntos encima (en el *shader*, suavizada con `fwidth`). En reposo (lo de arriba, sin tocar nada: `restingDisplay`), «torno» en letras de puntos grandes, en una línea, con su propia letra de 5 × 7 y una retícula de 9 puntos de alto; los puntos apagados se intuyen (10 %). En cuanto se toca algo, el estado (dos líneas y los carriles de las capas), con la retícula fina (cuatro texeles por punto). De cerca, en «Controles», dos filas cortas a todo el alto y sin carriles: la capa con el tempo, y el estado con la toma (letra de 11,7 px de alto a 1440 y de 9,9 a 375); la que no cabe se estrecha hasta 0,8 antes de encogerse. Casi sin reflejos (`specularIntensity` 0,2, `clearcoat` 0,06): la luz del techo tapaba el texto (fase 13). |
| **Pilotos** | Emisivos | `--instrument-led-on` `#5ee08a` (con sonido), `--instrument-led-pending` `#eec469` (en cola), `--instrument-led-rec` `#f23a2a` (grabando) | 0 | 0,3 | El de cada capa, un punto de Ø 2 mm al final de la raya de su dial, en un aro oscuro de Ø 2,9 (`DIAL_PILOT`): apagado, es el punto de la raya; encendido, 10,6:1 sobre el aro el verde. El de grabar, dentro del círculo del icono de su tecla: apagado, crema como el icono; grabando, rojo (3,4:1 sobre el crema). Todo en `scripts/contrast.mjs`. |
| **Capa elegida** | Anillo de luz | `#ffab40`, el ámbar de la pantalla | 0 | 0,4 | Sobre el pozo oscuro del dial. |
| **Huecos** | Mate oscuro | `--instrument-recess` `#1a1815` | 0 | 0,9 | Las dos juntas del panel (en la cubierta, pintadas con lo impreso, para que una línea de menos de un píxel no se vea a trazos; por los cantos, en relieve y dobladas con el redondeo: D-11.21), el marco de la pantalla, la cama de las teclas (una para las tres), la ranura de la rueda en el canto derecho, la sombra del reposo en la trasera, los pozos de los diales, la raya de los diales, los aros de los pilotos y la línea del zócalo. |
| **Foco** | Anillo y halo | `--instrument-focus` `#2544db` y `--instrument-focus-halo` `#f4f0e6` | — | — | Dos bandas: sobre cada fondo, una pasa 3:1 (D-11.5). Rodea la pieza, no su zona de toque, que no se ve (D-11.20). |

Luz y color: `RoomEnvironment` + PMREM (intensidad 0,4, girado 25° hacia el fondo) y un **foco** blanco (`#ffffff`, 2,6), ancho y de borde muy suave como luz principal, arriba, a la izquierda y detrás. El foco cálido de la fase 10 (`#fff6ea`) y el entorno a 0,5 amarilleaban el marfil (revisión de estrategia del 17-12, punto 5): la cubierta se ve ahora entre `#e9e4d6` (el panel derecho) y `#f0ecdf` (delante a la izquierda, donde da más la luz), medido en la vista de frente. Sin sombras en tiempo real: la de contacto va pintada, ahora como un rectángulo redondeado con el borde difuminado (`contactShadowTexture`). Salida en sRGB con *tone mapping* **Khronos PBR Neutral**.

**Medidas** (`instrument/layout.ts`): deck de 420 × 330 mm con las esquinas de 20 mm, la cubierta a 45 mm de la mesa (30 de cuerpo sobre 9 de zócalo y 6 de patas) y un bisel de 2,5 mm. El panel derecho empieza a 60 mm del centro; la junta a lo ancho, a 20 mm detrás. El disco, de Ø 244 mm, a (−70, −18). En reposo, el fieltro del brazo descansa sobre el vinilo, abajo a la derecha (a un 80 % del radio). Lo que la maqueta no enseña casi no se ve desde delante (revisión de estrategia del 17-12, punto 4): la rueda de volumen asoma 4 mm por una ranura del canto derecho, a media altura del cuerpo (hacia arriba, más volumen), y el reposo, 2,5 mm por la trasera, cerca de la esquina de la izquierda. Los cuatro diales de las capas, de Ø 20 mm, van delante del disco, a 48 mm entre ejes y de −136 a 8 del centro. Las tres teclas (32 × 28 mm y 10 de alto; arriba, un 80 %) van bajo la pantalla y centradas con ella, juntas como en la maqueta: a 2 mm y en una sola cama, un bloque de 100 mm, tan ancho como la pantalla (98 × 22 mm). También en el móvil (decisión de Iván del 22-12, D-11.19): allí la zona de la de en medio mide de ancho lo que hay de una tecla a la siguiente (25 px a 320 de pantalla, 30 a 375) y las de los lados llegan a 44 hacia fuera (`KEY_ROW`; `separateZones`, en `scene/projection.ts`). A ningún tamaño baja de 24: con el móvil tumbado, la caja toma todo lo que deja la barra, hasta el borde de la pantalla (27 px a 667 × 375); y con menos de 40 rem de ancho no caben las dos cosas, y va como de pie (`--stage-min-width`, 21 rem).

**El reposo**, en la trasera, no se ve desde delante. El ratón y el dedo solo lo alcanzan desde detrás, en «Inspeccionar»; el teclado, siempre, y su anillo dice dónde está. Para salir del reposo basta «Reproducir» (D-11.22).

**La lectura de la pantalla** (`InstrumentScreen`, el texto legible de los puntos ámbar): una franja fina debajo del aparato y encima de la barra, en tinta sobre el fondo de la página y entre dos líneas finas, como la franja de rasgos (D-11.23; segunda revisión de estrategia del 22-12, punto 2). No tapa nada: tiene su propia fila en todos los tamaños.

- **En reposo,** el tempo, la capa elegida y la toma: en una línea si su columna da para 37,5 rem, y en dos si no (el móvil y las columnas estrechas), con la capa en la segunda. Sin líneas vacías. Con una canción como destino del disco (fase 12), su título en lugar de la capa y, a la derecha, por dónde va y cuánto dura (`0:32 / 1:53`).
- **El menú, las preguntas y la ayuda** ocupan una línea más: el título y la toma y, debajo, las dos filas del menú (la elegida, en tinta invertida), las dos respuestas o la explicación. El sitio de esa línea está siempre guardado (`--stage-reading-height`): al abrir el menú no se mueven ni el aparato ni la barra.
- Mide 36 rem como mucho (`--stage-reading-width`). La barra, debajo, son dos filas en el escritorio (`--stage-toolbar-height`), tres en el móvil o si la columna no da para las cinco vistas (30 rem) y cuatro con el móvil tumbado. En el móvil tumbado, las dos van a la derecha de la caja, en una columna de 16 rem como poco (`--stage-side-width`, la fila más larga de la barra).
- La del plato HTML es la misma, debajo del panel. Ninguna de las dos es una región viva: lo que anuncian los lectores de pantalla va aparte y no cambia.

**La guía «Tu primer bucle»** (`FirstLoop`, fase 13): en la primera visita, otra fila entre la lectura y la barra (en el plato, debajo de la lectura), del mismo ancho. No tapa nada y el aparato no cambia de tamaño: su sitio está guardado desde el primer pintado (`--stage-guide-height`), y al cerrarla se recoge.

- **Arriba, cinco tramos** de línea: en tinta el paso de ahora, en cobalto los hechos. Debajo, el rótulo con «1 de 5», «Saltar paso» y «Cerrar» (botones de texto) y la frase, con lo que hay que tocar en negrita.
- **El control del paso:** en el 3D, el anillo de luz de «Ver en el instrumento»; en el plato, un anillo cobalto a trazos (`--instrument-guide-ring`), para no confundirse con el del foco, que es continuo. Ninguno parpadea.

### 7.1 El instrumento HTML (fases 2 y 5.b; rectangular desde la 11)

La alternativa sin WebGL (`?sin3d=1`), y lo que se toca hasta que llega el 3D. Es la cubierta del aparato vista desde arriba, con sus colores:

- **Plato:** `--instrument-plate` `#e9e4d6` con las esquinas de 20 mm del aparato, sobre su zócalo grafito. Arriba, una zona con la proporción de la cubierta (`instrument/plate.ts`, sacado de `layout.ts`): el disco a la izquierda; a la derecha, el dial del tempo; detrás, el reposo a la izquierda y el brazo a la derecha (una ranura del reposo hacia el disco, con su arandela); en el canto derecho, entre el brazo y el dial, la rueda (una ranura a lo hondo, más volumen hacia el fondo). Delante, en una fila, los cuatro diales a la izquierda y las tres teclas a la derecha, en flex: por debajo de 35 rem no caben los dos grupos y las teclas pasan a una fila propia; en el móvil, de canto a canto.
- **Diales** de aluminio moleteado en su pozo oscuro (el pozo les da el contraste sobre el marfil), con la raya de −135° a 135°. El medidor de cada capa, a su izquierda; el piloto, delante a la derecha. La capa elegida lleva un anillo ámbar perfilado en oscuro por los dos lados (el ámbar solo, sobre el marfil, se queda en 1,5:1).
- **Teclas** cobalto con su icono crema (el nombre, en el rótulo de debajo y en `aria-label`), juntas en una sola cama como en el 3D, a 2 mm; hundidas (`aria-pressed`) mientras reproduce o graba.
- **Pantalla:** la franja de lectura del 3D, debajo del panel. Hasta el 22-12 era un recuadro oscuro de cuatro líneas, con dos vacías en reposo.
- **Disco:** vinilo con surcos (gradientes), etiqueta marfil y la marca cobalto, que da una vuelta por compás (solo con el transporte en marcha y sin movimiento reducido). Con una canción puesta, al revés: etiqueta cobalto y marca crema.
- **Foco:** el del aparato, cobalto con halo crema (`--instrument-focus-ring` y `--instrument-focus-halo-shadow`).
- **Rótulos:** en la tinta del aparato, 6:1 sobre el marfil. En el móvil (contenedor de menos de 30 rem), los de la zona de arriba pasan a una leyenda debajo del plato, y «TORNO» se queda en el 3D.
- **Con los colores forzados** (fase 13): a línea. El cuerpo, el disco, la etiqueta, las ranuras, los diales y las teclas, en `CanvasText`; la capa elegida, la marca del disco y el control de la guía, en `Highlight`; y las teclas pulsadas, en `SelectedItem`.
- **Toque:** 44 px como poco y ninguna zona pisa otra, ni el disco (salvo el brazo, que acaba encima), ni se sale del plato, a 320, 375 y 1440 px (`e2e/instrument.spec.ts`).

### 7.2 Los aparatos de antes

- **«Terracota» (fases 5 a 9)** y **«Torno» (fase 10):** un aparato redondo de barro y latón, con el disco de esmalte oliva en el centro. Se deja en la fase 11 por la dirección «Marfil» que eligió Iván. Sus capturas siguen en `docs/informes/img/fase-5/` y `fase-10/`, y su descripción, en el historial de este archivo (`git log -p docs/DISENO.md`).

## 8. Comprobaciones

| Qué | Cómo |
|---|---|
| Contraste AA de cada combinación | `scripts/contrast.spec.ts` (en `npm test`) y la tabla de §2.1 (`node scripts/contrast.mjs`) |
| Peso de las fuentes ≤ 150 kB | `scripts/check-bundles.mjs` (en `npm run check`) |
| Solo las tres fuentes latinas y ninguna petición a terceros | `e2e/static.spec.ts` |
| axe sin violaciones (graves, críticas, moderadas ni leves) en las tres rutas | `e2e/static.spec.ts` |
| Con los colores forzados, todo botón tiene contorno y lo pulsado se distingue; las etiquetas de los iconos, con el puntero y con Escape | `e2e/a11y.spec.ts` y `e2e/stage.spec.ts` |
| `theme-color` = fondo, idioma = `es` | `src/app/core/site.config.spec.ts` |
| Que se parezca a lo que dice este documento | Capturas `?captura=1` de cada fase (`npm run capturas -- --fase=N`) |
