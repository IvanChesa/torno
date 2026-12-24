# Fuentes y licencias

Todo recurso de terceros, archivo a archivo. Torno no usa imágenes, texturas, modelos 3D ni audio de terceros: el instrumento, sus texturas y sus sonidos se generan con código propio. Tres de las seis canciones incluidas (fase 12) son **obras de dominio público**: de ellas vienen las notas, y el arreglo y el sonido son propios («Las obras clásicas», más abajo).

El modelo «Torno» de la fase 10 sigue igual de propio: procedural en Three.js (`src/app/scene/model/instrument.ts`, con las medidas en `src/app/instrument/layout.ts`), sin GLB, sin Blender y sin texturas descargadas. El favicon nuevo es un SVG dibujado a mano (`public/favicon.svg`). No hay recursos nuevos de terceros.

**Fase 11 («Marfil»):** las tipografías cambian (Barlow Condensed, DM Sans e IBM Plex Mono en lugar de Fraunces y Geist Mono, que salen del `package.json`), el favicon es otro SVG dibujado a mano (el aparato nuevo visto desde arriba) y la web lleva una imagen generada con Gemini por Iván, `src/images/noche.webp` (fuera de la MIT: `NOTICE`). Las tres del aparato de la maqueta (`cenital`, `detalle` y `despiece`) fueron de relleno mientras se hacía la web: ya son renders del propio motor (`scripts/render-poster.mjs`, tarea 11.f), como los pósteres y la imagen para compartir.

| Recurso | Archivo o paquete | Autor | Licencia | URL |
|---|---|---|---|---|
| Angular (lo que llega al navegador: `core`, `common`, `platform-browser`, `router`, `service-worker`) | `@angular/*` 22.2 | Google LLC | MIT | https://github.com/angular/angular |
| RxJS (lo usa el router de Angular) | `rxjs` 7.8 | RxJS authors | Apache-2.0 | https://github.com/ReactiveX/rxjs |
| tslib (ayudantes del compilador de TypeScript) | `tslib` 2 | Microsoft | 0BSD | https://github.com/microsoft/tslib |
| Barlow Condensed 700, subconjunto latino, redonda (los titulares y la marca) | `@fontsource/barlow-condensed` 5.3.1 → `files/barlow-condensed-latin-700-normal.woff2` | Copyright 2017 The Barlow Project Authors (Jeremy Tribby) | SIL Open Font License 1.1 | https://github.com/jpt/barlow · https://fontsource.org/fonts/barlow-condensed |
| DM Sans (variable: `wght`), subconjunto latino, redonda (el texto) | `@fontsource-variable/dm-sans` 5.3.1 → `files/dm-sans-latin-wght-normal.woff2` | Copyright 2014 The DM Sans Project Authors (Colophon Foundry) | SIL Open Font License 1.1 | https://github.com/googlefonts/dm-fonts · https://fontsource.org/fonts/dm-sans |
| IBM Plex Mono 500, subconjunto latino, redonda (los rótulos, las cifras y la pantalla del aparato) | `@fontsource/ibm-plex-mono` 5.3.2 → `files/ibm-plex-mono-latin-500-normal.woff2` | Copyright 2017 IBM Corp. | SIL Open Font License 1.1 | https://github.com/IBM/plex · https://fontsource.org/fonts/ibm-plex-mono |
| El torno de noche, en una mesa de nogal (la sección nocturna de la portada) | `src/images/noche.webp` (1280 × 800) | Generada con Gemini por Iván a partir de una descripción propia, 08-12-2026 | Propia; fuera de la MIT (`NOTICE`) | — |
| Three.js (se instala en la fase 5) | `three` | three.js authors | MIT | https://github.com/mrdoob/three.js |

El prerenderizado usa además `@angular/ssr` y `@angular/platform-server` (MIT), `beasties` (Apache-2.0) y `xhr2` (MIT) en el build; no llegan al navegador. Las herramientas de desarrollo (Vitest, Playwright, ESLint, esbuild, wrangler…) no se distribuyen.

**Dónde están los textos de las licencias en la web publicada:**
- `licencias/terceros.txt`: los avisos de todo el JS de terceros, que genera el build de Angular (`3rdpartylicenses.txt`) y copia `scripts/publish-licenses.mjs` dentro de lo que se despliega.
- `licencias/barlow-condensed-OFL.txt`, `licencias/dm-sans-OFL.txt` y `licencias/ibm-plex-mono-OFL.txt`: la OFL de cada tipografía (copiadas de su paquete en `public/licencias/`), como pide la licencia al redistribuir las fuentes.
- `/sobre-el-proyecto` los enlazará en la fase 7. Uso y pesos de las fuentes en `docs/DISENO.md` §3.

## Las obras clásicas (fase 12)

Tres canciones parten de una obra de dominio público. De cada una se han tomado **solo las notas**, comprobadas contra ediciones de dominio público. El arreglo (instrumentos, contramelodías, percusión y dinámica) es de Torno, y el sonido sale de su propia síntesis: no hay grabaciones, muestras ni archivos MIDI de nadie, y no se ha descargado audio.

En España, una obra entra en el dominio público 70 años después de morir su autor; si murió antes del 7 de diciembre de 1987, 80 (Ley de Propiedad Intelectual, disposición transitoria cuarta). Los tres pasan de los 80.

| Obra | Autor | Edición y transcripción consultadas (dominio público) | Qué se comprobó |
|---|---|---|---|
| **Preludio en do mayor**, BWV 846/1, de *El clave bien temperado*, libro I (1722) | Johann Sebastian Bach, † 28-07-1750 | Transcripción de Mutopia 2011/09/12-5 (https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=5), que no dice de qué edición parte. Contrastada con otra de Mutopia, la 2017/11/06-2206 (para dos guitarras, a partir del manuscrito D-B Mus.ms. Bach P 202), y con la primera página del autógrafo (P 415), en Wikimedia Commons (`Bach-wtc1-prelude1-ms.jpg`) | La voz de arriba, igual en las dos transcripciones compás a compás; el autógrafo, a la vista en los compases 7–20. Sin el «compás de Schwencke», que es un añadido posterior y no es de Bach |
| **Para Elisa** (*Für Elise*), bagatela en la menor, WoO 59 (1810; primera edición, 1867) | Ludwig van Beethoven, † 26-03-1827 | *Ludwig van Beethovens Werke*, serie 25, n.º 298 (Leipzig, Breitkopf & Härtel, 1888), en Wikimedia Commons (`IMSLP51818-PMLP14377-Beethoven_Werke_Breitkopf_Serie_25_No_298_WoO_59_Fuer_Elise.pdf`). Transcripción de Mutopia 2015/08/18-931 (https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931) | La primera página de la edición de 1888, igual que la transcripción; el resto, solo por la transcripción. En el arreglo falta a propósito el segundo episodio, el de las notas repetidas en el bajo |
| **Gymnopédie n.º 1** (1888) | Erik Satie, † 01-07-1925 | La edición original francesa, en Wikimedia Commons (`IMSLP03213-Satie-GymnopediesOrEd.pdf`), y la transcripción de Mutopia 2014/12/14-37 (https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=37) | Las páginas 1, 2 y 4 de la edición original, contra la transcripción: los compases 1–35 y del 57 al final. La página 3 no se abrió, y sus compases no están en el arreglo, que toca del 1 al 31 y el segundo final (del 71 al 78) |

El tempo y el tono de cada obra, y qué cambia en el arreglo, están en la cabecera de su archivo (`src/app/audio/synth/songs/prelude.ts`, `elise.ts` y `gymnopedie.ts`). Los tests comprueban las notas (`classics.spec.ts`).

CANDIL, RONDA y RIBERA son originales, escritas para Torno sobre la progresión de su colección de bucles.

## Inspiración (sin código, textos ni recursos copiados)
- TAPE, de Ethan (`ethanplusai/tape`, https://tape.ethanplus.ai). Su código es MIT; su marca, sus imágenes y sus recursos creativos están excluidos de esa licencia. Torno no usa nada de él.
