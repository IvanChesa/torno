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
