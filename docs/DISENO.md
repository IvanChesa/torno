# Diseño: dirección B «Barro», en tono claro «Yeso»

Elegida por Iván el 24-10-2026 (`docs/PLAN.md` §10, D23). Desde la fase 10 (03-12-2026), la web va en un tono claro, **«Yeso»** (§2), y el aparato tiene un modelo nuevo, **«Torno»** (§7.2). La idea, las letras, los materiales y el aparato redondo siguen siendo los de «Barro». Este documento la desarrolla y es la referencia de todo lo visual: la web, el instrumento HTML (fase 2) y el aparato en 3D (fase 5). Los valores viven en un solo sitio, `src/styles/tokens.css`; aquí se explican.

- **Fuente única:** `src/styles/tokens.css`. Ningún componente escribe a mano un color, un tamaño de letra, un peso, un interlineado, un espaciado o una duración: usa un token. Las medidas propias de un componente (el ancho de una columna, el tamaño de una muestra de color) sí pueden ir en el componente.
- **Comprobado por tests:** el contraste de cada combinación (`scripts/contrast.spec.ts`), el color de la barra del navegador frente al fondo (`site.config.spec.ts`) y la ausencia de violaciones de axe (`e2e/static.spec.ts`).
- **Muestrario:** la portada de las fases 0 a 6 enseñaba los tokens (`features/design-sample`, quitado en la fase 7, cuando llegó la web de producto). Sus capturas siguen en `docs/informes/img/fase-0/`.

---

## 1. La idea

Torno es un **torno de alfarero**: un disco que gira y barro que se moldea a mano, como las capas de sonido que se repiten y se van modelando. La dirección «Barro» lleva esa idea a la materia y al color:

- **El objeto** es cálido y está hecho a mano: un cuerpo de **terracota mate** con textura de cerámica, metal de **latón envejecido**, teclas de **crema esmaltada**, un disco de **cerámica vidriada** con bisel de latón y una **pantalla de fósforo verde**.
- **La web** es la placa de yeso del alfarero, donde se deja el barro a secar: un fondo de **piedra clara casi sin color**, tinta **de barro casi negra** y un único acento, el **oliva del esmalte** del disco. El aparato es lo único cálido de la página. Hasta la fase 10 era el olivar de noche (fondo verde oliva oscuro, tinta de hueso y acento de terracota): §2.2 cuenta por qué se dejó.
- **Las letras** tienen la forma suave del barro: Fraunces con el eje `SOFT` al máximo en los títulos, como letras modeladas con los dedos; Geist Mono para lo que dice el aparato.

**Lo que no es** (anti-referencias):

- Nada del original (TAPE): ni su marfil con azul cobalto, ni Barlow Condensed, DM Sans o IBM Plex Mono, ni su distribución (cuerpo casi cuadrado, disco grande a la izquierda, brazo plateado arriba a la derecha, columna de teclas azules y dial a la derecha, cuatro diales delante). La distribución propia se decidió en la fase 5.a, y la forma del modelo nuevo, en la fase 10 (§7.2). El fondo claro **no** es marfil ni crema: es una piedra casi neutra (`#ecebe8`: saturación del 10 % y luz del 92 %), y el acento es el oliva del esmalte, nunca un azul.
- Nada del aspecto genérico de las páginas generadas: el fondo no es crema ni blanco puro, ni el gris frío de una aplicación; el acento se usa **poco** (la acción principal), sin etiquetas pequeñas encima de los títulos, sin degradados, sin texto con degradado, sin tarjetas con icono en fila, sin vidrio esmerilado y sin monoespaciada de adorno.

---

## 2. Color de la web

Proporciones: **fondo 70–90 %** de la pantalla, tinta para el texto, **acento por debajo del 5 %** (la acción principal y, como mucho, otra cosa recurrente). Las superficies se separan del fondo por un escalón de tono, nunca por una línea o una sombra.

| Token | Valor | Nombre | Uso |
|---|---|---|---|
| `--color-bg` | `#ecebe8` | Yeso | El suelo de todas las páginas. También `theme-color`. |
| `--color-surface` | `#e0ded7` | Superficie | Paneles (la prueba técnica, la guía, el plato HTML…). Un escalón de tono sobre el fondo. |
| `--color-surface-2` | `#d3d0c6` | Superficie elevada | Botón secundario, `kbd`. |
| `--color-ink` | `#241e1a` | Tinta de barro | Todo el texto corrido y los títulos. Anillo de foco (`--color-focus`). |
| `--color-ink-muted` | `#554c44` | Tinta suave | Texto secundario (notas, pie, estados). Teñida de barro, no gris. |
| `--color-ink-faint` | `#8a8279` | Tinta tenue | **Solo texto grande** (≥ 24 px) sobre el fondo, el nombre del pie, el filo de las muestras de color y el pulgar de la barra de desplazamiento (3,17:1 frente al carril; con `--color-surface-2` se quedaba en 1,3:1). |
| `--color-accent` | `#4d5a20` | Oliva del esmalte | Relleno del botón principal y de la selección de texto. |
| `--color-accent-hover` | `#3e491a` | Oliva hondo | El botón principal con el puntero encima. |
| `--color-on-accent` | `#f6f5ef` | — | Texto sobre el oliva. |
| `--color-accent-text` | `#4d5a20` | Oliva para texto | Texto de acento sobre el fondo o un panel (cifra destacada, estado activo). |
| `--color-warning` | `#765300` | Aviso | Avisos (p. ej., «usa auriculares»). |
| `--color-error` | `#a3271d` | Error | Errores visibles del audio, del micrófono o de los archivos. |
| `--color-screen` | `#0c1a0f` | Pantalla | Fondo de la pantalla del aparato, de su espejo HTML y de lo que la representa en los diagramas. |
| `--color-phosphor` | `#79f481` | Fósforo | Texto de la pantalla y pilotos de capa. |
| `--color-on-screen` | `#f1ece0` | Hueso | Texto sobre la pantalla en los diagramas (el hilo de audio) y cabezal del diagrama de las capas. |
| `--color-on-screen-muted` | `#c5c2ac` | Hueso suave | Texto secundario sobre la pantalla. |

Reglas:

- **El texto corrido va en la tinta completa.** La tinta suave es para lo secundario; la tenue, solo para texto grande decorativo.
- **El acento no es para títulos, iconos, viñetas ni bordes.** Un título es tinta. En los enlaces, el acento solo subraya (la palabra sigue en tinta).
- **El estado nunca va solo en el color:** error, aviso y estados del aparato llevan siempre texto (WCAG 1.4.1).
- **La pantalla es oscura en cualquier tono:** lo que representa la pantalla del aparato (su espejo HTML, la caja del hilo de audio del diagrama de los hilos y el plato del diagrama de las capas) va sobre `--color-screen`, con `--color-on-screen` para el texto.
- **Tono claro único:** `color-scheme: light` y `<meta name="color-scheme" content="light">`; no hay tema oscuro (§2.2).

### 2.1 Contraste comprobado (WCAG 2.1 AA)

Generada con `node scripts/contrast.mjs` a partir de `tokens.css`; `scripts/contrast.spec.ts` falla si alguna combinación baja de su mínimo. Mínimos: 4,5:1 para texto, 3:1 para texto grande y para los componentes de la interfaz (WCAG 1.4.3 y 1.4.11). La tinta sobre el fondo se exige a 7:1 (AAA) por ser el texto de lectura.

| Texto o componente | Fondo | Contraste | Mínimo | Uso |
|---|---|---|---|---|
| `--color-ink` #241e1a | `--color-bg` #ecebe8 | ✅ 13,81:1 | 7,00:1 | Texto principal |
| `--color-ink` #241e1a | `--color-surface` #e0ded7 | ✅ 12,23:1 | 7,00:1 | Texto en paneles |
| `--color-ink` #241e1a | `--color-surface-2` #d3d0c6 | ✅ 10,67:1 | 4,50:1 | Botón secundario, teclas (`kbd`) |
| `--color-ink-muted` #554c44 | `--color-bg` #ecebe8 | ✅ 7,04:1 | 4,50:1 | Texto secundario |
| `--color-ink-muted` #554c44 | `--color-surface` #e0ded7 | ✅ 6,23:1 | 4,50:1 | Texto secundario en paneles |
| `--color-ink-muted` #554c44 | `--color-surface-2` #d3d0c6 | ✅ 5,44:1 | 4,50:1 | Texto secundario en paneles elevados |
| `--color-ink-faint` #8a8279 | `--color-bg` #ecebe8 | ✅ 3,17:1 | 3,00:1 | Solo texto grande (≥ 24 px): el nombre del pie |
| `--color-accent-text` #4d5a20 | `--color-bg` #ecebe8 | ✅ 6,29:1 | 4,50:1 | Texto de acento |
| `--color-accent-text` #4d5a20 | `--color-surface` #e0ded7 | ✅ 5,57:1 | 4,50:1 | Texto de acento en paneles |
| `--color-on-accent` #f6f5ef | `--color-accent` #4d5a20 | ✅ 6,87:1 | 4,50:1 | Texto del botón principal y de la selección |
| `--color-on-accent` #f6f5ef | `--color-accent-hover` #3e491a | ✅ 8,85:1 | 4,50:1 | Botón principal con el puntero encima |
| `--color-accent` #4d5a20 | `--color-bg` #ecebe8 | ✅ 6,29:1 | 3,00:1 | Botón principal frente al fondo (WCAG 1.4.11) |
| `--color-accent` #4d5a20 | `--color-surface` #e0ded7 | ✅ 5,57:1 | 3,00:1 | Botón principal frente a un panel |
| `--color-focus` #241e1a | `--color-bg` #ecebe8 | ✅ 13,81:1 | 3,00:1 | Anillo de foco |
| `--color-focus` #241e1a | `--color-surface` #e0ded7 | ✅ 12,23:1 | 3,00:1 | Anillo de foco sobre un panel |
| `--color-bg` #ecebe8 | `--color-ink` #241e1a | ✅ 13,81:1 | 7,00:1 | Enlace «Saltar al contenido» (invertido) |
| `--color-error` #a3271d | `--color-bg` #ecebe8 | ✅ 6,15:1 | 4,50:1 | Mensajes de error |
| `--color-error` #a3271d | `--color-surface` #e0ded7 | ✅ 5,44:1 | 4,50:1 | Mensajes de error en paneles |
| `--color-warning` #765300 | `--color-bg` #ecebe8 | ✅ 5,86:1 | 4,50:1 | Avisos |
| `--color-warning` #765300 | `--color-surface` #e0ded7 | ✅ 5,19:1 | 4,50:1 | Avisos en paneles |
| `--color-phosphor` #79f481 | `--color-screen` #0c1a0f | ✅ 12,88:1 | 7,00:1 | Pantalla del aparato |
| `--color-on-screen` #f1ece0 | `--color-screen` #0c1a0f | ✅ 15,22:1 | 7,00:1 | Texto sobre la pantalla (diagrama de los hilos) |
| `--color-on-screen-muted` #c5c2ac | `--color-screen` #0c1a0f | ✅ 9,99:1 | 4,50:1 | Texto secundario sobre la pantalla |
| `--color-on-screen` #f1ece0 | `--color-screen` #0c1a0f | ✅ 15,22:1 | 3,00:1 | Cabezal del diagrama de las capas |
| `--instrument-body` #aa5c40 | `--color-screen` #0c1a0f | ✅ 3,69:1 | 3,00:1 | Anillo del barro en el diagrama de las capas |
| `--instrument-brass` #c4a269 | `--color-screen` #0c1a0f | ✅ 7,45:1 | 3,00:1 | Anillo del latón en el diagrama de las capas |
| `--instrument-glaze` #626838 | `--color-screen` #0c1a0f | ✅ 3,04:1 | 3,00:1 | Anillo del esmalte en el diagrama de las capas |
| `--instrument-key` #e7ddc8 | `--color-screen` #0c1a0f | ✅ 13,31:1 | 3,00:1 | Anillo de la crema en el diagrama de las capas |
| `--color-ink-faint` #8a8279 | `--color-bg` #ecebe8 | ✅ 3,17:1 | 3,00:1 | Filo de las muestras de color |
| `--color-ink-faint` #8a8279 | `--color-bg` #ecebe8 | ✅ 3,17:1 | 3,00:1 | Pulgar de la barra de desplazamiento |
| `--instrument-brass` #c4a269 | `--instrument-plate` #864230 | ✅ 3,07:1 | 3,00:1 | Diales y anillo del disco sobre el cuerpo (WCAG 1.4.11) |
| `--instrument-key` #e7ddc8 | `--instrument-plate` #864230 | ✅ 5,49:1 | 3,00:1 | Teclas sobre el cuerpo (WCAG 1.4.11) |
| `--instrument-ink` #252712 | `--instrument-key` #e7ddc8 | ✅ 11,31:1 | 7,00:1 | Iconos y rótulos de las teclas |
| `--instrument-ink` #252712 | `--instrument-brass` #c4a269 | ✅ 6,33:1 | 3,00:1 | Aguja de los diales |
| `--instrument-focus` #f1ece0 | `--instrument-plate` #864230 | ✅ 6,28:1 | 3,00:1 | Foco y capa elegida sobre el plato HTML |
| `--instrument-focus` #f1ece0 | `--instrument-body` #aa5c40 | ✅ 4,13:1 | 3,00:1 | Foco y anillo de luz sobre el barro del 3D |
| `--instrument-ink` #252712 | `--color-bg` #ecebe8 | ✅ 12,79:1 | 3,00:1 | Halo del foco del 3D sobre el fondo de la página |
| `--instrument-focus` #f1ece0 | `--instrument-ink` #252712 | ✅ 12,93:1 | 3,00:1 | Las dos bandas del foco del 3D, entre sí |
| `--instrument-ink` #252712 | `--color-surface` #e0ded7 | ✅ 11,32:1 | 3,00:1 | Banda del foco del brazo del plato HTML sobre el panel |

Una combinación nueva se añade a `PAIRS` en `scripts/contrast.mjs` antes de usarla.

La tinta oscura sobre el plato del instrumento HTML (`--instrument-plate`) ya no está en la tabla: con el tono claro no llegaría a 4,5:1, y los rótulos van siempre fuera del plato, sobre el panel. Se midió en el build entre 768 y 1920 px de ancho: el rótulo más cercano queda a 4,3 px del plato (informe de la fase 10). Los rótulos llevan el fondo del panel, que no se ve: axe mide el fondo con la caja cuadrada del plato y no con su círculo, y sin él leería la tinta sobre el barro.

### 2.2 Por qué se deja la «Barro» oscura (fase 10)

Iván pidió el 03-12 un tono más claro: el oscuro se veía apagado y sucio. Las capturas del antes (`docs/informes/img/fase-10/antes/`) enseñan por qué:

- **El aparato no se separaba del fondo.** Terracota sobre verde oliva oscuro: dos tonos cálidos y bajos, a 3,13:1 entre ellos (el disco de esmalte, a 2,58:1). Sobre «Yeso», el barro queda a 4,08:1 y el disco, a 4,95:1: el objeto se recorta solo, sin borde ni halo.
- **El acento competía con el aparato.** El botón principal era de terracota, casi el tono del cuerpo (1,84:1 entre ellos): la acción y el objeto se confundían. Con el oliva del esmalte, la acción lleva el color de una pieza del aparato (el disco, lo que se toca) sin pelearse con el barro.
- **Toda la página era de una sola gama y de una sola luz** (oliva oscuro, hueso y terracota): con poca diferencia de luz entre el fondo, las superficies y el aparato, se leía turbia, sobre todo en el móvil a pleno día.

Se queda todo lo demás: la idea, las letras, la escala, el espacio, la forma de los componentes y los colores del aparato. La tinta de hueso de antes pasa a la pantalla (`--color-on-screen`) y al foco del aparato (`--instrument-focus`); el verde oscuro del fondo, a la tinta del aparato (`--instrument-ink`: agujas, iconos y lo impreso), que ya no depende del fondo de la página.

### 2.3 Las tres direcciones claras que se probaron (fase 10)

Prototipos en tokens y escena, con capturas a 1440 y 375 en `docs/informes/img/fase-10/direcciones/`. Las tres pasan AA en todos los textos. Se eligió con cuatro criterios: el contraste, que el aparato 3D se lea sobre el fondo, la identidad «barro y latón» y que no sea genérica.

| Dirección | Fondo · tinta · acento | Tinta / fondo | Acento de texto / fondo | Texto / botón | Aparato / fondo | Acento / aparato |
|---|---|---|---|---|---|---|
| A «Hoja de olivo»: el olivar de día | `#e4e6da` · `#20230f` · `#a9492a` (barro) | 12,71 | 5,35 | 5,25 | 3,85 | 1,17 |
| **B «Yeso»: la placa del alfarero (elegida)** | `#ecebe8` · `#241e1a` · `#4d5a20` (oliva) | **13,81** | **6,29** | **6,87** | **4,08** | **1,54** |
| C «Cierzo»: el cielo tras el cierzo | `#e6e9e9` · `#1d2321` · `#b04d2c` (barro) | 13,08 | 5,08 | 5,02 | 3,99 | 1,09 |

1. **Contraste:** B tiene el mayor margen en todo.
2. **El aparato se lee mejor:** B da el mayor contraste al barro (4,08:1) y al disco de esmalte (4,95:1, frente a 4,68 y 4,84 en A y C); en A, además, el fondo verdoso tiene el mismo matiz que el esmalte.
3. **Identidad:** A y C ponen el acento en barro, el color del cuerpo (1,17 y 1,09:1 entre los dos): el botón y el objeto se confunden. En B, el acento sale del esmalte del propio aparato y el barro queda como lo único cálido de la página.
4. **No es genérica:** ni crema ni blanco, ni el gris frío de una aplicación (C), ni un verde claro que convierta el oliva en tema (A). El inspector de `taste-skill` (a 1440 y 390 px) marcó en A y en C el texto corrido como «gris suave sobre su fondo»; en B, no. El resto de lo que marcó es igual en las tres y no depende del tono (la monoespaciada de la pantalla, por ejemplo, es dato y va en Geist Mono a propósito: §3).

---

## 3. Tipografías

Dos familias, las dos **OFL 1.1**, autoalojadas desde Fontsource y **solo con el subconjunto latino** (cubre el español: á, é, í, ó, ú, ü, ñ, ¿, ¡, «», —, €, el signo menos −). Detalle de licencias en `docs/FUENTES.md`.

| Familia | Archivo (subconjunto latino) | Peso | Ejes | Papel |
|---|---|---|---|---|
| **Fraunces Variable** (Undercase Type) | `fraunces-latin-full-normal.woff2` | 121.016 B | `wght` 100–900, `opsz` 9–144, `SOFT` 0–100, `WONK` 0–1 | Títulos y texto: la voz de la web |
| **Geist Mono Variable** (Vercel) | `geist-mono-latin-wght-normal.woff2` | 23.128 B | `wght` 100–900 | Lo que dice el aparato, cifras medidas, código y atajos |
| **Total** | | **144.144 B** | | Presupuesto de §5: ≤ 150 kB ✅ (medido en el build por `scripts/check-bundles.mjs`) |

**Por qué el archivo con todos los ejes.** Se compararon tres cortes de Fraunces con capturas (fase 0): solo `opsz` (67 kB), solo `SOFT` con el tamaño óptico fijo en 14 (62 kB, los títulos quedan pesados) y el completo (121 kB). El eje `SOFT` es la firma de la dirección (los remates redondeados, de barro) y `opsz` hace que la misma familia funcione a 17 px y a 96 px; solo el corte completo tiene los dos. Si el rendimiento lo pidiera en la fase 8, el plan B es el corte `opsz` (−54 kB) con `SOFT` 0.

**Sin cursiva.** La cursiva de Fraunces (46 kB más) no cabe en el presupuesto. El énfasis se marca con el peso (`strong`); los extranjerismos se evitan en los textos (`docs/ESTILO.md`, fase 7). Si alguno es inevitable, el navegador sintetiza la cursiva.

Reglas de uso:

- **Títulos** (`h1`–`h3`): Fraunces, `SOFT` 100 (`--soft-display`), peso 560 (`--weight-heading`), interletraje negativo y `text-wrap: balance`. Dos líneas como máximo.
- **Texto:** Fraunces, `SOFT` 0, peso 400, tamaño óptico automático (`font-optical-sizing: auto`, por defecto). Interlineado 1,55 y medida de 65 caracteres (`--measure`).
- **Geist Mono** solo para lo que es dato o máquina: la pantalla del aparato y su espejo HTML, lecturas (BPM, dBFS, ms, Hz), la ficha técnica, `code` y `kbd`. Siempre con cifras tabulares (`font-variant-numeric: tabular-nums`). **Nunca** como etiqueta decorativa ni para «parecer técnico».
- Las pilas de reserva (Palatino, Georgia, DejaVu Serif y Liberation Serif, con sus métricas ajustadas a Fraunces; detrás, `Iowan Old Style`; para la mono, `ui-monospace`, Cascadia Mono y Consolas) mantienen el carácter mientras carga la fuente (`font-display: swap`). Desde la fase 8, las reservas llevan `size-adjust` y `ascent`/`descent-override` (medidos con `node scripts/font-fallbacks.mjs`) y sus `@font-face` van en el `<head>` de cada página: el texto no cambia de líneas al llegar Fraunces. La precarga de Fraunces se probó y se quitó (subía el LCP en el 4G simulado).

### 3.1 Escala

Escala fluida con `clamp()` entre 360 y 1440 px de ancho. **Cinco tamaños a la vista como mucho** en una pantalla; la relación entre el titular y el texto es de 5 a 1 en escritorio.

| Token | Valor | A 360 px | A 768 px | A 1440 px | Uso |
|---|---|---|---|---|---|
| `--text-xs` | `0.8125rem` | 13 | 13 | 13 | Solo Geist Mono: tokens, anotaciones |
| `--text-s` | `0.9375rem` | 15 | 15 | 15 | Pie, notas |
| `--text-m` | `clamp(1.0625rem, 1.02rem + 0.19vw, 1.1875rem)` | 17 | 17,8 | 19 | Texto corrido |
| `--text-l` | `clamp(1.25rem, 1.1rem + 0.65vw, 1.625rem)` | 20 | 22,6 | 26 | Entradilla, `h3`, marca de la cabecera |
| `--text-xl` | `clamp(1.75rem, 1.35rem + 1.8vw, 2.75rem)` | 28,1 | 35,4 | 44 | `h2` |
| `--text-display` | `clamp(3rem, 1.6rem + 6.4vw, 6rem)` | 48,6 | 74,8 | 96 | `h1` |
| `--text-colossal` | `clamp(5rem, 2rem + 18vw, 16rem)` | 96,8 | 170,2 | 256 | Solo el nombre que cierra la página (decorativo, fuera de la escala de lectura) |

| Token | Valor | Uso |
|---|---|---|
| `--leading-display` | 0,96 | `h1` |
| `--leading-heading` | 1,1 | `h2`, `h3` |
| `--leading-lead` | 1,4 | Entradillas |
| `--leading-text` | 1,55 | Texto corrido |
| `--leading-colossal` | 0,8 | El nombre del pie |
| `--tracking-display` | −0,03 em | `h1` |
| `--tracking-heading` | −0,015 em | `h2` y marca |
| `--tracking-colossal` | −0,04 em | El nombre del pie |
| `--weight-text` / `--weight-strong` / `--weight-heading` | 400 / 600 / 560 | Texto, énfasis y botones, títulos |
| `--weight-brand` | 640 | La marca «Torno» (cabecera y pie) |
| `--soft-display` / `--soft-text` | 100 / 0 | Eje `SOFT` de Fraunces en títulos / en texto |

---

## 4. Espacio y retícula

Base de 4 px. Los huecos dentro de un bloque son claramente menores que la separación entre secciones.

| Token | Valor | | Token | Valor |
|---|---|---|---|---|
| `--space-1` | 4 px | | `--space-6` | 32 px |
| `--space-2` | 8 px | | `--space-7` | 48 px |
| `--space-3` | 12 px | | `--space-8` | 64 px |
| `--space-4` | 16 px | | `--space-9` | 96 px |
| `--space-5` | 24 px | | `--space-10` | 128 px |

| Token | Valor | A 360 / 768 / 1440 px | Uso |
|---|---|---|---|
| `--page-margin` | `clamp(1rem, 0.6rem + 1.8vw, 2.5rem)` | 16 / 23 / 36 px | Márgenes laterales, iguales a los dos lados |
| `--max-width` | `76rem` | 1216 px | Ancho máximo del contenido |
| `--measure` | `65ch` | — | Medida del texto corrido |
| `--section-gap` | `clamp(5rem, 3rem + 7vw, 10rem)` | 80 / 102 / 149 px | Separación entre secciones |

Todo bloque de página usa `inline-size: min(var(--max-width), 100% - 2 * var(--page-margin))` centrado: una sola retícula con los mismos márgenes en todas las páginas.

---

## 5. Forma, foco y movimiento

| Token | Valor | Uso |
|---|---|---|
| `--radius-pill` | `999px` | Botones y controles: redondos del todo, como una pella de barro. Se decide una vez y no se mezcla con esquinas cuadradas. |
| `--radius-panel` | `1.25rem` | Paneles |
| `--radius-s` | `0.5rem` | `kbd`, la pantalla |
| `--focus-ring` / `--focus-offset` | `2px solid var(--color-focus)` / `3px` | Foco visible con teclado (`:focus-visible`), nunca con el ratón |
| `--target-min` | `2.75rem` (44 px) | Altura mínima de todo lo que se pulsa (enlaces de navegación incluidos) |
| `--duration-fast` / `--duration` | 120 / 220 ms | Respuesta de los controles / transiciones |
| `--ease-out` | `cubic-bezier(0.2, 0.7, 0.2, 1)` | Salida exponencial suave |

- **Sombras:** ninguna en reposo. Solo lo que de verdad flota (un menú, un diálogo) lleva sombra con desplazamiento y desenfoque.
- **Líneas:** ninguna de 1 px como separador. Se separa con espacio o con un escalón de tono.
- **Movimiento:** solo `transform` y `opacity`. Con `prefers-reduced-motion: reduce` y en `?captura=1` no hay transiciones ni animaciones (`base.css`); el botón «Pausar movimiento» del instrumento llega en la fase 6.

---

## 6. Componentes base

Todos en `src/styles/base.css` (compartidos) o en el componente que los usa.

| Componente | Cómo es | Estados |
|---|---|---|
| **Botón principal** (`.button`) | Relleno de oliva (`--color-accent`), texto `--color-on-accent` en peso 600, píldora, ≥ 44 px de alto | Encima: `--color-accent-hover`. Pulsado: escala 0,97. Foco: anillo de tinta a 3 px. Desactivado: `aria-disabled="true"` u opacidad 0,55 y cursor de prohibido. |
| **Botón secundario** (`.button--secondary`) | Relleno `--color-surface-2`, texto de tinta | Encima: `--color-surface` |
| **Enlace** | Tinta con subrayado de oliva (0,08 em, separado 0,2 em) | Encima: el subrayado pasa a tinta. En la navegación, el subrayado aparece solo en la página activa (`aria-current="page"`) y al pasar por encima. |
| **Saltar al contenido** (`.skip-link`) | Píldora invertida (fondo de tinta). Su `href` lleva la ruta actual (`/ruta#contenido`): con `<base href="/">`, un `#contenido` suelto llevaría a la portada. Con JS, el clic lleva el foco a `main` sin tocar la URL. | Oculta hasta que recibe el foco; es lo primero de la página (probado con teclado en e2e) |
| **Panel** | `--color-surface`, `--radius-panel`, relleno de 32 px, sin borde ni sombra | — |
| **Estado en vivo** | `role="status"`, Geist Mono, tinta suave; reserva 3 líneas para no mover el diseño | Reposo, cargando, hecho y error, siempre con texto |
| **Tecla** (`kbd`) | Geist Mono sobre `--color-surface-2`, `--radius-s` | — |
| **Cabecera** | Marca «Torno» (Fraunces `SOFT` 100, `--weight-brand`) y dos enlaces, todos con 44 px de zona pulsable. Sin barra ni fondo propio. | — |
| **Pie** | El nombre vuelve en grande (`--text-colossal` en `--color-ink-faint`, decorativo, `aria-hidden`), autor, nota de privacidad y enlaces legales | — |
**Superficies del navegador**, tematizadas también: selección (`--color-accent` con `--color-on-accent`), cursor de texto (`caret-color` de oliva), barra de desplazamiento (`scrollbar-color`: pulgar `--color-ink-faint` sobre el fondo, 3:1), `color-scheme: light` para los controles nativos y `theme-color` igual al fondo.

---

## 7. Materiales y colores del instrumento

Colores **definitivos** (fase 5.b), con la variante **Terracota**, la que eligió Iván el 30-10 tras la maqueta de la 5.a. La fase 10 cambia la forma (el modelo «Torno», §7.2) y ajusta los materiales y la luz para el fondo claro; los colores base no cambian. Se escriben en sRGB (como `three` espera con `ColorManagement` activo, que los pasa a lineal). Están en `tokens.css`, para que el instrumento HTML use los mismos, y en `src/app/scene/materials/palette.ts`, que un test compara con `tokens.css`.

| Pieza | Material | Color base (sRGB) | `metalness` | `roughness` | Otros parámetros (`MeshPhysicalMaterial`) |
|---|---|---|---|---|---|
| **Cuerpo, cubierta y bandeja** | Terracota mate: barro cocido sin esmaltar | `--instrument-body` `#aa5c40` | 0 | 0,85 ± 0,08 | Texturas procedurales en mosaico de 80 mm, sin juntas (`procedural.ts`): grano en el color (±4 %) y en la rugosidad, y poros hundidos en un mapa normal suave. Sin `clearcoat`. |
| **Disco** | Cerámica vidriada (esmalte oliva) | `--instrument-glaze` `#626838` | 0 | 0,3 | Con el grano de la cerámica (no parece plástico). `clearcoat` 0,12, `clearcoatRoughness` 0,1 y el brillo de la base casi nulo (`specularIntensity` 0,03): desde arriba (también desde los 64° del móvil) se lee oliva y no gris, y de frente conserva el brillo del vidriado (fases 7 y 10). Colores por vértice: se oscurece un 22 % hacia el borde, donde el esmalte se acumula, y se quiebra a tostado en el canto, donde es más fino. |
| **Bisel del disco, eje, filete de la cubierta, diales, biseles de los pilotos y del reposo, marco de la rueda y tornillos** | Latón envejecido | `--instrument-brass` `#c4a269` | 1 | 0,38 | `anisotropy` 0,4: cepillado en círculo (sale de las coordenadas de textura del torneado). Pátina por vértice: el pie de cada pieza torneada, un 34 % más oscuro en sus primeros 2,2 mm. |
| **Moleteado de los diales y canto de la rueda** | Latón moleteado | `--instrument-brass` × 0,82 | 1 | 0,44 | Mapa normal de estrías en V, una cada 1,1 mm. Más oscuro que el latón liso: las estrías guardan la pátina. |
| **Brazo** | Latón liso | `--instrument-brass` | 1 | 0,38 | Barra de 4,2 × 3,4 mm con los cantos redondeados, eje con collar moleteado y tapa, tornillo con su ranura y costilla en forma de riñón. |
| **Teclas de transporte y reposo** | Cerámica crema esmaltada | `--instrument-key` `#e7ddc8` | 0 | 0,45 | Con el grano de la cerámica; `clearcoat` 0,5, `clearcoatRoughness` 0,2; bisel de 1 mm; rótulos grabados en `--instrument-ink`. Se hunden 2 mm (1 el reposo) mientras reproducen, graban o reposan. |
| **Lo impreso en la cubierta** | Engobe crema | `--instrument-key` | 0 | 0,7 | Escalas de los diales (11 marcas, de −135° a 135°), números de las capas, TEMPO, `+`, `−` y VOL de la rueda, el recorrido del brazo y un filete alrededor del disco (`print.ts`), hasta el filete de latón. |
| **Pantalla** | Vidrio sobre fósforo | fondo `--color-screen` `#0c1a0f`, texto `--color-phosphor` `#79f481` | 0 | 0,05 | Textura de canvas emisiva, alimentada por el modelo de pantalla (§4.5) y repintada solo cuando cambia; `clearcoat` 1 para el reflejo del vidrio. Marco oscuro y tornillos de latón. |
| **Pilotos** | Emisivos | capas: `--color-phosphor` (con sonido), `--instrument-led-pending` `#eec469` (en cola) o `--instrument-led-rec` `#f6623d` (grabando) | 0 | 0,3 | Cúpulas de 2,2 mm en un bisel de latón. Apagado: un tono apagado del mismo color, no negro; en silencio, a media luz. Un anillo de fósforo rodea el dial de la capa elegida. |
| **Zócalo y hueco de dentro** | Goma | `#1d1d19` | 0 | 0,9 | El zócalo sobre el que flota el cuerpo y, en la misma pieza, la pared y el suelo del hueco, que solo se ven al despiezar. |
| **Huecos de la cubierta** | Mate oscuro | `#17110b` | 0 | 0,9 | El foso alrededor del disco, las camas de las teclas, la ranura de la rueda y la raya de los diales. |

Luz y color: `RoomEnvironment` + PMREM (intensidad 0,5, girado 25° hacia el fondo: visto desde arriba, el esmalte reflejaba entera la luz del techo y se lavaba) y, desde la fase 10, un **foco** como luz principal en lugar de una direccional: cálido (`#fff6ea`, intensidad 2,6), ancho (34°) y de borde muy suave (penumbra 0,9), arriba, a la izquierda y detrás, a algo más de un metro. Cae un poco de un lado a otro de la cubierta, como la luz de una ventana, y el barro deja de verse plano junto al fondo claro. Sin sombras en tiempo real: la de contacto va horneada (un degradado radial, más ligero fuera de la base desde la fase 10: sobre la web clara se ve entera). La salida, en sRGB con *tone mapping* **Khronos PBR Neutral** (decidido en la 5.a: AgX apagaba los colores). Lo que hace creíble la cerámica es la rugosidad alta y el grano del cuerpo frente al brillo del esmalte del disco y de las teclas.

**Variantes de la 5.a** (capturas en `docs/informes/img/fase-5/maqueta-*`):

1. **Terracota** (la de esta tabla, la elegida): cuerpo de barro rojo claro, disco de esmalte oliva, teclas crema.
2. **Barro oscuro** (descartada): cuerpo más rojo y oscuro (`#8e4632`), disco de esmalte crema, latón más brillante.
3. **Arcilla clara** (descartada): cuerpo de bizcocho claro (`#c9a27e`), disco de esmalte oliva oscuro, latón oscuro.

---

### 7.1 El instrumento HTML (fases 2 y 5.b)

La maqueta 2D que se toca hasta que llega el 3D (y que sigue siendo la alternativa sin WebGL, `?sin3d=1`). Usa los mismos materiales en plano, con una excepción:

- **Cuerpo:** `--instrument-plate` `#864230`, un barro más oscuro que el del 3D (`--instrument-body`). Sobre el terracota claro, el latón no llegaba a 3:1: con este tono, sí (tabla de §2.1). Los rótulos van fuera del plato, sobre el panel.
- **Diales de latón** con una aguja (`--instrument-ink`) que gira de −135° a 135° con el valor; la capa elegida lleva un anillo crema alrededor (`--instrument-focus`: forma, no solo color).
- **Foco:** sobre el plato, el anillo crema del aparato (`--instrument-focus-ring`), no el de la página, que es de tinta oscura (fase 10). La ranura del brazo llega al borde del plato: su anillo va entre dos bandas de la tinta del aparato, como en el 3D (técnica C40), y se ve también donde asoma sobre el panel.
- **Pilotos:** fósforo si la capa tiene sonido, aviso si hay un sonido en cola, rojo de grabación si se graba; vacíos (solo el aro) si la capa está vacía. El estado también está en la pantalla y en el nombre accesible.
- **Teclas** de cerámica crema con su icono (el nombre va en el rótulo de fuera y en `aria-label`); hundidas (`aria-pressed`) mientras reproduce o graba.
- **Disco:** esmalte oliva con anillo y cubo de latón, y una marca crema delante (como en el 3D) que da una vuelta por compás (solo con el transporte en marcha y sin movimiento reducido).
- **Pantalla:** fósforo sobre negro, en mayúsculas, con la fila elegida invertida.
- **Distribución (desde la 5.b):** un **plato redondo** con las mismas posiciones que el aparato en 3D (`instrument/plate.ts`, sacado de `layout.ts`), en un panel de `--color-surface`. El disco va en el centro, las capas a la izquierda y las teclas delante (abajo). El brazo, a la derecha, es una ranura a lo largo del recorrido de su costilla. Detrás van el dial principal, la rueda de volumen (una ranura radial) y el reposo. La pantalla, encima del plato. Las piezas miden en milímetros del aparato (unidades de contenedor), con 44 px de toque como poco. En el escritorio, los rótulos van alrededor del plato; en el móvil, el plato va a todo el ancho y los rótulos pasan a una leyenda debajo.

Capturas: `docs/informes/img/fase-2/instrumento-*.png` (la distribución de antes), `docs/informes/img/fase-5/instrumento-*.png` (el plato) y `docs/informes/img/fase-10/instrumento-*.png` (el plato sobre el tono claro).

### 7.2 El modelo «Torno» (fase 10)

Iván pidió un modelo nuevo el 03-12: el de la fase 5 parecía un juguete. El encargo: más acabado, con proporciones, chaflanes y biseles, materiales creíbles, detalle donde mira la cámara y una luz pensada para el fondo claro, sin cambiar ni un control.

**Dos conceptos** (capturas a 1440 y 375 y de detalle en `docs/informes/img/fase-10/modelos/`), con las mismas piezas, la misma distribución y el mismo coste (unos 113 000 triángulos en alta):

- **A «Torno» (el elegido):** una pieza redonda torneada, como sale del torno de alfarero.
- **B «Losa»:** el mismo aparato sobre una losa de esquinas redondeadas (una superelipse) y una bandeja de fondo recta.

Se elige A: es la idea de la dirección y del nombre (un torno es redondo), es la forma que más se aleja de una caja de bucles y del original, y es la misma que el plato HTML, el favicon y los diagramas; las esquinas de B no hacen nada.

**Qué cambia** (todo procedural, en `scene/model/instrument.ts`, con las medidas en `instrument/layout.ts`; sin GLB, sin texturas nuevas):

- **Proporciones:** más bajo y más recogido. Ø 300 mm, la cubierta a 40 mm de la mesa (antes, 46) y la panza recogida (un arco de 13 mm) sobre un **zócalo** oscuro de Ø 244 mm, que lo hace flotar sobre la mesa en lugar de las tres patas.
- **Cantos:** el de arriba, en chaflán de 2,5 mm (antes, un redondeo de 10 mm: lo que más lo hacía de juguete); dos anillos de torno en la pared (surcos de medio milímetro); un **filete de latón** embutido de 2 mm que tapa la junta entre la cubierta y el cuerpo.
- **El disco**, más fino (5 mm; antes, 12), flota a 1 mm sobre un foso oscuro, dentro de un **bisel de latón** de 5 mm; eje torneado.
- **Los diales**, de latón torneado: pestaña, cuerpo moleteado y tapa con chaflán y la cara un poco cóncava, con la raya grabada.
- **Las teclas**, de gres con bisel, cada una en su **cama** oscura; los pilotos y el reposo, en biseles de latón; la pantalla, en un marco oscuro con tornillos de cabeza achaflanada; la rueda, en un marco de latón.
- **El brazo**, más fino, con un collar moleteado en el eje.
- **Por dentro**, un hueco oscuro: al despiezar, la cubierta sube y se ve que es otra pieza.

Los controles siguen en las mismas posiciones en planta, y sus zonas de toque se miden igual (`projection.spec.ts`). Lo que cambia es la altura: la cubierta baja 6 mm (`DECK_HEIGHT`, de 46 a 40), las teclas pierden 2 mm (`KEY.height`, de 8 a 6) y el disco pasa de 12 a 5 mm de grueso. Por eso los encuadres acercan el aparato un poco menos, y en el completo del móvil entra también la sombra de delante (un 2,5 % más pequeño): a 320 px se apartan cuatro zonas en lugar de dos, menos de 3 px. Coste frente a `main` en el informe de la fase 10.

## 8. Comprobaciones

| Qué | Cómo |
|---|---|
| Contraste AA de cada combinación | `scripts/contrast.spec.ts` (en `npm test`) y la tabla de §2.1 (`node scripts/contrast.mjs`) |
| Peso de las fuentes ≤ 150 kB | `scripts/check-bundles.mjs` (en `npm run check`) |
| Solo las dos fuentes latinas y ninguna petición a terceros | `e2e/static.spec.ts` |
| axe sin violaciones (graves, críticas, moderadas ni leves) en las tres rutas | `e2e/static.spec.ts` |
| `theme-color` = fondo, idioma = `es` | `src/app/core/site.config.spec.ts` |
| Que se parezca a lo que dice este documento | Capturas `?captura=1` de cada fase (`npm run capturas -- --fase=N`) |
