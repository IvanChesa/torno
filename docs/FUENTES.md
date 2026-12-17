# Fuentes y licencias

Todo recurso de terceros, archivo a archivo. Torno no usa imágenes, texturas, modelos 3D ni audio de terceros: el instrumento, sus texturas y sus sonidos se generan con código propio.

El modelo «Torno» de la fase 10 sigue igual de propio: procedural en Three.js (`src/app/scene/model/instrument.ts`, con las medidas en `src/app/instrument/layout.ts`), sin GLB, sin Blender y sin texturas descargadas. El favicon nuevo es un SVG dibujado a mano (`public/favicon.svg`). No hay recursos nuevos de terceros.

**Fase 11 («Marfil»):** las tipografías cambian (Barlow Condensed, DM Sans e IBM Plex Mono en lugar de Fraunces y Geist Mono, que salen del `package.json`), el favicon es otro SVG dibujado a mano (el aparato nuevo visto desde arriba) y la web lleva imágenes generadas con Gemini por Iván, todas en `public/img/` (fuera de la MIT: `NOTICE`). Las tres del aparato (`cenital`, `detalle` y `despiece`) son de relleno: las sustituyen los renders del propio motor (tarea 11.f del plan).

| Recurso | Archivo o paquete | Autor | Licencia | URL |
|---|---|---|---|---|
| Angular (lo que llega al navegador: `core`, `common`, `platform-browser`, `router`) | `@angular/*` 22.2 | Google LLC | MIT | https://github.com/angular/angular |
| RxJS (lo usa el router de Angular) | `rxjs` 7.8 | RxJS authors | Apache-2.0 | https://github.com/ReactiveX/rxjs |
| tslib (ayudantes del compilador de TypeScript) | `tslib` 2 | Microsoft | 0BSD | https://github.com/microsoft/tslib |
| Barlow Condensed 700, subconjunto latino, redonda (los titulares y la marca) | `@fontsource/barlow-condensed` 5.3.1 → `files/barlow-condensed-latin-700-normal.woff2` | Copyright 2017 The Barlow Project Authors (Jeremy Tribby) | SIL Open Font License 1.1 | https://github.com/jpt/barlow · https://fontsource.org/fonts/barlow-condensed |
| DM Sans (variable: `wght`), subconjunto latino, redonda (el texto) | `@fontsource-variable/dm-sans` 5.3.1 → `files/dm-sans-latin-wght-normal.woff2` | Copyright 2014 The DM Sans Project Authors (Colophon Foundry) | SIL Open Font License 1.1 | https://github.com/googlefonts/dm-fonts · https://fontsource.org/fonts/dm-sans |
| IBM Plex Mono 500, subconjunto latino, redonda (los rótulos, las cifras y la pantalla del aparato) | `@fontsource/ibm-plex-mono` 5.3.2 → `files/ibm-plex-mono-latin-500-normal.woff2` | Copyright 2017 IBM Corp. | SIL Open Font License 1.1 | https://github.com/IBM/plex · https://fontsource.org/fonts/ibm-plex-mono |
| El torno de noche, en una mesa de nogal (la sección nocturna de la portada) | `public/img/noche.webp` (1280 × 800) | Generada con Gemini por Iván a partir de una descripción propia, 08-12-2026 | Propia; fuera de la MIT (`NOTICE`) | — |
| **Relleno:** el torno visto desde arriba (la banda azul) | `public/img/cenital.webp` (1024 × 1024) | Generada con Gemini por Iván a partir de una descripción propia, 08-12-2026 (la de la maqueta) | Propia; fuera de la MIT (`NOTICE`) | — (la sustituye un render del motor) |
| **Relleno:** el dial, la pantalla y las teclas de cerca (la guía) | `public/img/detalle.webp` (1152 × 864) | Generada con Gemini por Iván a partir de una descripción propia, 08-12-2026 (la de la maqueta) | Propia; fuera de la MIT (`NOTICE`) | — (la sustituye un render del motor) |
| **Relleno:** el torno despiezado (la ficha técnica) | `public/img/despiece.webp` (1120 × 895) | Generada con Gemini por Iván a partir de una descripción propia, 08-12-2026 (la de la maqueta) | Propia; fuera de la MIT (`NOTICE`) | — (la sustituye un render del motor) |
| Three.js (se instala en la fase 5) | `three` | three.js authors | MIT | https://github.com/mrdoob/three.js |

El prerenderizado usa además `@angular/ssr` y `@angular/platform-server` (MIT), `beasties` (Apache-2.0) y `xhr2` (MIT) en el build; no llegan al navegador. Las herramientas de desarrollo (Vitest, Playwright, ESLint, esbuild, wrangler…) no se distribuyen.

**Dónde están los textos de las licencias en la web publicada:**
- `licencias/terceros.txt`: los avisos de todo el JS de terceros, que genera el build de Angular (`3rdpartylicenses.txt`) y copia `scripts/publish-licenses.mjs` dentro de lo que se despliega.
- `licencias/barlow-condensed-OFL.txt`, `licencias/dm-sans-OFL.txt` y `licencias/ibm-plex-mono-OFL.txt`: la OFL de cada tipografía (copiadas de su paquete en `public/licencias/`), como pide la licencia al redistribuir las fuentes.
- `/sobre-el-proyecto` los enlazará en la fase 7. Uso y pesos de las fuentes en `docs/DISENO.md` §3.

## Inspiración (sin código, textos ni recursos copiados)
- TAPE, de Ethan (`ethanplusai/tape`, https://tape.ethanplus.ai). Su código es MIT; su marca, sus imágenes y sus recursos creativos están excluidos de esa licencia. Torno no usa nada de él.
