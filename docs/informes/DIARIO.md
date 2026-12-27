# Diario

Lo escribe Claude Code (CLAUDE.md, «Ciclo de cada fase» y «Paradas»):

- **Al fusionar cada fase**, una fila en «Fases».
- **Al terminar cada bloque** (o en una parada), un apartado en «Bloques» con lo hecho, las métricas, las desviaciones y lo pendiente para Iván.

## Fases

| Fase | Fecha | Veredicto de la revisión | Métricas clave |
|---|---|---|---|
| 0 · Cimientos y pruebas técnicas (`fase-0-cimientos`, fusión `1924d2a`) | 2026-10-24 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 2 Importantes y los 8 Menores, corregidos ([revisión](../revisiones/fase-0.md), [informe](fase-0.md)) | JS inicial de `/` 293,5 kB (aviso a 300) · desbloqueo de audio 0,7 kB · worklet 1,9 kB · worker 1,3 kB · fuentes 144,1 kB · pitido por el worklet −12,0 dBFS y 24.000/24.000 muestras · tono del worker 48.000/48.000 en 5,2 ms · 122 tests en Node (100 % de líneas en el TS puro) + 31 en Angular + 31 e2e · axe: 0 violaciones |
| 1 · Núcleo de audio en TS puro (`fase-1-nucleo-audio`, fusión `e170652`) | 2026-10-24 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 2 Importantes, los 10 Menores y 3 de las 4 Sugerencias, corregidos (la #14 queda para la fase 3) ([revisión](../revisiones/fase-1.md), [informe](fase-1.md)) | `LoopCore` a 240–242× tiempo real · 0,0 KiB reservados por `process()` en 60 s · peor caso de memoria 195,84 MB a 48 kHz (≤ 220) · limitador −0,342 dBFS · cola y tomas exactas a la muestra, deriva 0 en 10 min · `LoopCore` minificado 34,1 kB · 314 tests en Node (98,35 % de sentencias y 94,38 % de ramas en el TS puro) + 31 en Angular + 31 e2e |
| 2 · Motor en el navegador, archivos e instrumento HTML (`fase-2-motor-navegador`, fusión `40d75e5`) | 2026-10-26 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 6 Importantes, los 8 Menores de código y las 6 Sugerencias, corregidos o anotados (la #20, para la fase 5.a; la mitad de la #21, decisión de Iván) ([revisión](../revisiones/fase-2.md), [informe](fase-2.md)) | primer sonido tras pulsar 7–14 ms · toma alineada a −2 muestras (0,04 ms) tras calibrar · mezcla exportada = render del núcleo (≤ 1 LSB de 24 bits) · remuestreo: 15 kHz a 0,00 dB, imágenes < −87 dB · copia de la sesión por tramos: peor bloque 0,26 ms (de golpe, 7,8 ms) · 1000 `.torno` malformados rechazados · 0 peticiones de red al grabar, guardar y exportar · CI de `main` en verde, con WebKit y audio en Linux · JS de `/` 301,4 kB · desbloqueo 1,8 kB · worklet 37,7 kB · worker de exportación 38,6 kB · `LoopCore` a 204–233× · 398 tests en Node (98,23 % de sentencias y 94,65 % de ramas en el TS puro) + 41 en Angular + 81 e2e · axe: 0 violaciones |
| 3 · Biblioteca de sonidos y menú completo (`fase-3-sonidos`, fusión `acef572`) | 2026-10-26 | CAMBIOS NECESARIOS: 0 Bloqueantes; el Importante (clic con saltos de tempo grandes y el filtro antialias encendido), los 6 Menores y 1 de las 2 Sugerencias, corregidos; la #9, razonada ([revisión](../revisiones/fase-3.md), [informe](fase-3.md)) | 12 bucles propios en Re menor a 90 BPM, deterministas (hash fijado) y sin junta · picos −1,1 a −14,1 dBFS, RMS en su objetivo por papel · fundamentales de los bajos, nota a nota, a ≤ 15 cents · render ≤ 32 ms en caliente a 48 kHz (en frío, hasta 43–61 ms; a 96 kHz, hasta 93) · tono de 12 kHz a 240 BPM: imagen a −68,7 dB · LoopCore 237× (97 BPM), 65× a 240 BPM, 36× en el peor caso · la cola entra en la muestra 128 000 (el compás siguiente) · JS de `/` 301,5 kB · worklet 40,8 kB · worker de exportación 41,7 kB · worker de síntesis 17,4 kB · 430 tests en Node (98,4 % de sentencias) + 50 en Angular + 89 e2e |
| 4 · Vista previa en Cloudflare Pages, entrega continua y pruebas en el móvil (`fase-4-staging`, fusión `45c5df7`) | 2026-10-27 | CAMBIOS NECESARIOS: 0 Bloqueantes; el Importante (la lista de proyectos de la cuenta habría salido en el registro público), los 6 Menores y 6 de las 8 Sugerencias, corregidos; la #10, para la fase 7, y la #14, propuesta a Iván ([revisión](../revisiones/fase-4.md), [informe](fase-4.md)) | `staging.torno.pages.dev` publicada con el build que probó el CI: `verify-pages` 52/52 (50/50 en local) · rutas sin barra final (308), 404 propia y CSP con 3 hashes · 24 archivos, el mayor 0,28 MiB de 25 · e2e 97/97, 57 de ellos contra `wrangler pages dev` · JS de `/` 302,1 kB · desbloqueo 1,9 kB · worklet 40,8 kB · worker de exportación 41,7 kB · 453 tests en Node + 67 en Angular · primera reproducción en frío hasta el altavoz: 157–238 ms en el escritorio y 203–251 ms en el CI |
| 5 · Diseño del instrumento y modelo 3D (`fase-5-modelo-3d`, fusión `673ad51`) | 2026-10-31 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 2 Importantes (los medidores pisaban los pilotos del plato y el lienzo cortaba la sombra de contacto), los 5 Menores y 3 de las 4 Sugerencias, corregidos; la #11 (commits más pequeños), para la fase 6 ([revisión](../revisiones/fase-5.md), [informe](fase-5.md)) | aparato redondo aprobado por Iván (Terracota, Neutral) · 51 llamadas de dibujo; 49 158, 36 498 y 25 454 triángulos por nivel · VRAM estimada de 61,2 MB en alto y 36,3 MB en bajo en el escritorio · generación 71–85 ms · tarea más larga del arranque 53–63 ms (antes, 610–630 en frío) · 144 fps en el escritorio (RTX 3060) · chunk 3D 622,6 kB · JS de `/` 303,7 kB · primera visita de 594 kB sin el 3D y 1,22 MB con él · 518 tests en Node + 70 en Angular + 107 e2e · el compás, exacto a la muestra a cualquier tempo |
| 6 · Interacción y sincronía (`fase-6-interaccion`, fusión `cc4f6be`) | 2026-10-31 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 2 Importantes (en «Capas» la página se ensanchaba; el plato HTML no tenía «Pausar movimiento»), 11 de los 12 Menores y la Sugerencia, corregidos; el #13 (320 px), para Iván ([revisión](../revisiones/fase-6.md), [informe](fase-6.md)) | el 3D es el instrumento: controles nativos encima de cada pieza (ratón, dedo y teclado) · zonas de 44 px sin pisarse en 360 y 390 px · disco = transporte 0,00 % con la GPU (±1 % en Node con estados que llegan tarde) · respuesta tecla → audio 0,4–1,1 ms y ratón 3,9–4,3 ms · 0 animaciones con «Pausar movimiento» o movimiento reducido · pantalla del 3D a 10 px de cuerpo en el escritorio (antes ~5) · primera visita sin el 3D 596,0 kB y con él 1328,9 kB · chunk 3D 650,7 kB · JS de `/` 306,6 kB · 144 fps · tarea más larga 57–64 ms · VRAM 60,6 MB en alto · 551 tests en Node + 72 en Angular + 130 e2e |
| 7 · Web de producto, guía y contenido (`fase-7-web-producto`, fusión `d1545e9`) | 2026-11-01 | CAMBIOS NECESARIOS: 1 Bloqueante (los e2e de la anatomía no bajaban hasta su sección), 2 Importantes (dos e2e inestables por tiempo; el TBT sin medir), 9 Menores y 4 Sugerencias: corregidos todos salvo 2 Sugerencias, razonadas ([revisión](../revisiones/fase-7.md), [informe](fase-7.md)) | portada con el instrumento, guía de 9 controles con «Ver en el instrumento» (sin audio ni micrófono, e2e), vista despiezada en el 3D, anatomía de un bucle con formas de onda reales, ficha técnica medida, preguntas, cierre y `/sobre-el-proyecto` · móvil (4G lento, CPU ×4): `/` LCP 568–592 ms, CLS 0,003, TBT 369–397 ms; `/sobre-el-proyecto` LCP 280–364 ms, TBT 102–105 ms · JS inicial de `/` 317,9 kB · primera visita 1352 kB con el 3D y 625 kB sin él (§5: 600, propuesta a Iván) · PageSpeed Insights móvil: `/` 70–72 en rendimiento (TBT del 3D), 100 en accesibilidad y buenas prácticas; `/sobre-el-proyecto` 100/100/100 · CI en paralelo: 8,6–9,7 min (antes 18) · 559 tests en Node y 72 en Angular |
| 8 · Pulido y calidad (`fase-8-pulido`, fusión `01371ca`) | 2026-11-03 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 5 Importantes (la barra se salía de su columna entre 1024 y 1100 px; el 3D no llegaba con el clic de un lector de pantalla; el ancla de otra página; el plazo del contexto con la pestaña oculta; la pantalla completa del móvil), los 6 Menores y la Sugerencia, corregidos ([revisión](../revisiones/fase-8.md), [informe](fase-8.md)) | Lighthouse móvil en el CI (mediana de tres): `/` 99, 100 y 100, LCP 1,8 s y CLS 0,001 (una pasada en frío, 89); `/sobre-el-proyecto` 100/100/100 (antes, PageSpeed: `/` 70–72) · el 3D, con un gesto o con la página quieta 6 s (tope de 15 s); su llegada, con la tarea más larga de 104–139 ms con la CPU ×4 (antes, 189–449) · primera visita sin el 3D 564,8 kB en el navegador (≤ 650) · JS inicial de `/` 318,5 kB · chunk 3D 658,4 kB · VRAM 56,2 · 35,4 · 31,2 MB por nivel · 144 fps · `LoopCore` 223–224× · 0 violaciones de axe (también 320 px, zum al 200 % y espaciado de texto) · regresión visual con 14 capturas de Linux · primera reproducción en frío por red 205–225 ms en el escritorio · 569 tests en Node + 89 en Angular · CI de la rama en verde entero (`e47674d`) |
| 9 · Lanzamiento, parte sin el dominio (`fase-9-lanzamiento`, fusión `c6326f9`) | 2026-11-05 | CAMBIOS NECESARIOS: 0 Bloqueantes; el Importante («probado en seco» sin run), los 7 Menores y las 2 Sugerencias, corregidos ([revisión](../revisiones/fase-9.md), [informe](fase-9.md)) | `production.yml` en seco en verde (run 42099608489: encuentra el CI de `main` 42098128498, descarga su build, prepara wrangler y pregunta por el proyecto; publicar y comprobar, saltados) y, en real sin etiqueta, rechazado (42099761316) · Lighthouse móvil contra staging: 98/100/100 (una pasada) · JS inicial de `/` 320,2 kB (Angular 22.2.4) · 580 tests en Node + 90 en Angular · CI de `main` (42098128498) en verde entero y despliegue (42099433718), 64 de 64 · Dependabot: #7, #8 y #9 fusionados en verde |
| 10 · Tono claro y modelo nuevo (`fase-10-tono-claro`, fusión `e2d9778`) | 2026-12-03 | CAMBIOS NECESARIOS: 0 Bloqueantes; el Importante (en el móvil, el borde del lienzo cortaba en recto la sombra de contacto) y los 6 Menores, corregidos; 2 de las 4 Sugerencias aplicadas y 2 al backlog ([revisión](../revisiones/fase-10.md), [informe](fase-10.md)) | Tono «Yeso» (de tres prototipos) y modelo «Torno» (de dos) · 39 pares de contraste AA medidos · 596 tests en Node + 91 en Angular · 194 e2e en verde (tras la revisión, por partes, por la carga de la máquina) · JS inicial de `/` 320,2 kB · chunk 3D 663,3 kB (659,3 en `main`) · primera visita 579,2 kB sin el 3D y 1,39 MB con él · las 14 referencias visuales de Linux, escritas por el CI de la rama (run 47197710723) y revisadas · publicada como v1.1.0 por orden de Iván («Cuando acabe la sesión de diseño aplica los cambios») |
| 11 · Rediseño «Marfil» (`fase-11-marfil`, fusión `44081ae`) | 2026-12-22 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 3 Importantes (la lectura tapaba el aparato; el reposo no se veía desde delante y era la única salida que se anunciaba; el foco de «Pausar movimiento», invisible sobre el cobalto), los 6 Menores y la Sugerencia, corregidos. Segunda revisión, solo de los cambios del 22-12: APROBADA CON CAMBIOS MENORES, y sus 3 Menores, corregidos ([revisión](../revisiones/fase-11.md), [informe](fase-11.md)) | Dirección «Marfil» (la maqueta aprobada) y aparato 3D rectangular · 72 pares de contraste AA medidos · 660 tests en Node + 98 en Angular · 221 e2e en verde (10 saltados a propósito) · JS inicial de `/` 328,6 kB (el aviso salta en 330) · chunk 3D 669,1 kB · fuentes 74,3 kB (144,1 en la v1.1) · primera visita 536,4 kB sin el 3D y 1,36 MB con él (579,2 kB y 1,39 MB) · VRAM 44,5 MB en alto (59,5) · 144 fps en el escritorio · Lighthouse móvil en el CI (mediana de tres): `/` 98 · 100 · 100 con LCP de 2,03 s y `/sobre-el-proyecto` 99 · 100 · 100 con LCP de 1,68 s · las 14 referencias visuales de Linux, escritas por el CI de la rama (run 51155400582) y revisadas · publicada como v1.2.0 por orden de Iván («Publícalo») |
| 12 · Canciones (`fase-12-canciones`, dentro de la fusión de la 13, `36f43ed`) | 2026-12-26 | CAMBIOS NECESARIOS: 0 Bloqueantes; los 5 Importantes de los dos revisores y los 2 del tercero, corregidos, con todos los Menores y las Sugerencias. Veredicto final: APROBADA CON CAMBIOS MENORES, hechos ([revisión](../revisiones/fase-12.md), [informe](fase-12.md)) | Seis canciones propias y «Tu archivo» · una incluida se oye a los 0,32 s del toque · núcleo con cuatro capas y canción, 168–182× · canciones 89,1 kB (límite 100) · las demás cifras, con la 13 |
| 13 · Mejoras (`fase-13-mejoras`, con la 12 dentro, fusión `36f43ed`) | 2026-12-26 | CAMBIOS NECESARIOS: 0 Bloqueantes; el Importante (la portada saltaba al llegar el 3D en la primera visita) y los demás hallazgos de las cuatro rondas, corregidos. Las dos fases juntas, revisadas por la sesión de estrategia: sin hallazgos ([revisión](../revisiones/fase-13.md), [informe](fase-13.md)) | Las dos juntas: 1240 tests en Node (seis, canciones enteras) + 186 en Angular · 342 e2e en verde (19 saltados a propósito) · JS inicial de `/` 329,1 kB (el aviso salta en 330) · chunk 3D 674,7 kB · primera visita 545,6 kB sin el 3D y 1,47 MB con él (límite, 1,5) · VRAM 49,9 MB en alto · 144 fps en el escritorio · Lighthouse móvil en el CI (mediana de tres): `/` 99 · 100 · 100 con LCP de 1,86 s y `/sobre-el-proyecto` 99 · 100 · 100 con LCP de 1,83 s · nueve referencias visuales de Linux, escritas por el CI de la rama (runs 51986499650 y 51989164483) y revisadas · versión 1.3.0, publicada el 26-12 con el OK de Iván («Bien, publícala») |

## Bloques

### Bloque 0 · 2026-10-24 · terminado (parada de fin de bloque)

**Hecho.** Fase 0 completa y fusionada en `main`:
- Repositorio con el plan como primer commit.
- Angular 22 estático y zoneless con las tres rutas prerenderizadas.
- ESLint que hace cumplir las capas de §4.2 (también `import()`, `new URL()` de los workers y rodeos por `window.`).
- tsconfig sin DOM para el TS puro y dos ejecutores de Vitest (Node para el núcleo, jsdom para Angular).
- Presupuestos de §5 comprobados con el metafile del build y CI con acciones fijadas por SHA.
- Las dos pruebas técnicas de riesgo superadas: el **AudioWorklet** (compilado con esbuild y con hash) y el **worker de síntesis** funcionan en `ng serve` y en el build estático. El contexto se crea y se reanuda dentro del `click` y no espera al módulo.
- `docs/DISENO.md` con la dirección «Barro», contrastes AA comprobados por test, Fraunces (eje `SOFT`) y Geist Mono autoalojadas, y materiales de partida del instrumento.

**Métricas.** Las de la fila de la fase 0. Además:
- **Tiempos:** e2e 31/31 en 15,4 s y `npm run check` completo en 21 s (medido en `main` tras la fusión, en el PC de Iván).
- **Calidad:** cobertura del TS puro del 100 % en líneas y del 94 % en ramas.

**Desviaciones** (detalle en el informe, §4):
- Regla de capas propia en ESLint, en lugar de `no-restricted-imports`.
- `audio/engine/index.ts` como API diminuta en el bundle inicial, con la implementación cargada con `import()`.
- Fraunces con todos los ejes (121 kB), sin cursiva.
- `noindex` en todo hasta el lanzamiento.
- Licencias de terceros publicadas en `licencias/`.
- Dos límites de Chromium con Playwright, ya resueltos en los tests:
  - no deja ver ni retrasar la descarga del módulo del worklet (se instrumenta `addModule`);
  - deja sonar un contexto sin gesto (se comprueba con `window.event`).

**Para la sesión de revisión del bloque** (informe, §9 y §10):
- **Margen del JS inicial:** quedan 6,5 kB hasta el aviso, porque Angular ya ocupa casi todo.
- **Fase 2:**
  - con la repetición de eventos de la hidratación, un toque antes de hidratar se repite fuera del gesto (riesgo en iOS);
  - los errores del motor deberían ser códigos traducidos desde un archivo de contenido.
- **Fase 4:**
  - CSP con los scripts en línea de Angular;
  - aviso de `npm audit` de `vite` dentro de `@angular/build`, que solo afecta al servidor de desarrollo.
- **Cuatro propuestas de cambio al plan:**
  - patrón de las API de `index.ts`;
  - retraso del worklet por instrumentación;
  - definición del «JS inicial»;
  - activar la indexación en la fase 9.

**Pendientes para Iván** (`docs/PENDIENTES.md`):
- **Ahora:** mirar `docs/DISENO.md` y las capturas de `docs/informes/img/fase-0/`: paleta, Fraunces con `SOFT` y Geist Mono.
- **Antes del bloque A (si quieres cambiarlo):** el autoguardado, que por defecto está activado.
- **Antes del bloque B (fase 4):**
  - GitHub CLI y el repo privado;
  - staging en cPanel con AutoSSL, contraseña, FTP limitado y secrets;
  - un iPhone y unos auriculares con cable.
- **Decisiones abiertas:**
  - subdominio definitivo;
  - licencia del código;
  - `@lhci/cli` (fase 8);
  - indexación al lanzar (fase 9).

**Siguiente.** Revisión del bloque 0 por la sesión de plan (`docs/revisiones/bloque-0.md`). Después, el bloque A (fases 1 y 2) con el prompt de `docs/prompts/PROMPTS.md`.

### Bloque A · 2026-10-26 · terminado (parada de fin de bloque)

**Hecho.** Fases 1 y 2 completas y fusionadas en `main`. Torno ya se toca en el navegador, con el instrumento HTML:
- **Fase 1, núcleo de audio en TS puro** (`LoopCore`, PLAN §4.4): transporte por muestras sin deriva, 4 capas con lectura de Hermite, *varispeed*, reverso, juntas, filtro SVF, limitador, metrónomo y cuenta previa, tomas libres y fijas, sobregrabación, deshacer con copia en escritura, cola exacta al compás, disco y bloqueos. Todo probado a nivel de muestras en Node.
- **Fase 2, motor en el navegador:**
  - desbloqueo nativo en el gesto (1,8 kB en el inicial), que reintenta en cada gesto mientras el contexto no suena;
  - `AudioEngine` con el núcleo en el AudioWorklet: 5 s de espera con «Reintentar», interrupciones, reposo y pestaña oculta;
  - micrófono solo al grabar y suelto siempre; latencia automática, calibrada por clic y manual;
  - `.torno` validado entero, WAV de 24 bits y pistas en ZIP con el mismo núcleo, y autoguardado en IndexedDB;
  - modelo del instrumento en TS puro (catálogo, gestos, menú, pantalla y atajos) y `SessionStore` con signals ≤ 10/s;
  - instrumento HTML accesible en la portada, diferido con `@defer`.

**Métricas.** Las de las filas de las fases 1 y 2. Además:
- **Tiempos:** e2e 81/81 en 57 s y `npm run check` completo en 76 s (en `main` tras la fusión, en el PC de Iván con otras aplicaciones abiertas).
- **CI de `main`:** en verde en GitHub Actions (`40ae336`): lint, tests, build, presupuestos y 81 e2e en 2,4 min, sin reintentos, con WebKit de Linux reproduciendo y pausando con audio. Para llegar ahí, cuatro commits en `main` tras la fusión (informe de la fase 2, #14):
  - la prueba de WebKit ya no puede pasar sin audio fuera de Windows;
  - los tests del DSP en Node tienen 120 s de límite (uno, que tarda 19 s con la cobertura, se pasó de 30 en un runner lento);
  - los fallos de los e2e salen como anotaciones del commit (reporter `github`), que se leen sin credenciales;
  - el e2e del autoguardado espera a que termine el borrado antes de recargar. Era una carrera del test, no un fallo del flujo: reproducida en local frenando la CPU (6 de 6) y arreglada (6 de 6).

  En el CI siguiente, también en verde, la prueba del micrófono sintético pasó al reintentar: la captura falsa de Chromium había perdido o repetido un bloque de 10 ms (441 muestras a 44,1 kHz), lo mismo que se vio en local con el PC cargado. La prueba admite ahora como mucho un salto de 10 ms justos (`c85c42f`).

**Desviaciones** (detalle en los informes, §4):
- **Fase 1:**
  - la junta del bucle se cruza al grabar (10 ms, tras la revisión), no al leer;
  - fundidos de 10 ms en los cambios;
  - el «heap estable», medido con el perfil de muestreo de V8;
  - campos privados de JavaScript (`#campo`), que esbuild acorta;
  - banco de rendimiento aparte (`npm run test:bench`).
- **Fase 2:**
  - la alineación de ±2 ms se prueba con un retorno determinista (`DelayNode`), no con el micrófono sintético;
  - el WebKit de Playwright para Windows no tiene Web Audio: reproducir y pausar con audio solo se prueban en el CI de Linux;
  - el worker de exportación se crea al arrancar el motor, para que exportar no haga peticiones de red;
  - un sonido de prueba por categoría;
  - `@defer` cuesta unos 10 kB en el `main`;
  - token nuevo `--instrument-plate`, para el contraste AA del instrumento HTML;
  - en el menú, la flecha abajo va al elemento siguiente.

**Para la sesión de revisión del bloque** (informes, §9 y §10):
- **Propuestas de cambio al plan:**
  - Fase 1: la junta de 10 ms al grabar y la regla de la toma libre (§4.4), y el «heap estable» con el perfil de V8.
  - Fase 2:
    - si la latencia del micrófono cambia en cada apertura, mantenerlo abierto entre tomas o recalibrar con la cuenta previa (lo decide Iván con las medidas de la fase 4);
    - el criterio de alineación: ±2 ms con un retorno determinista en el e2e y ±5 ms en dispositivos reales;
    - anotar en §5 lo que cuesta `@defer`;
    - el pico de memoria de una copia de la sesión que coincide con el principio de una toma: 241,92 MB, por encima de los 220 de §5, durante menos de 1 s y solo en el peor caso.
- **Riesgos y avisos:**
  - el worklet (37,7 kB) y el worker de exportación (38,6 kB) están cerca de los 40 kB: los dos llevan el núcleo entero;
  - con el PC muy cargado (otras aplicaciones al 83 % de CPU), el banco bajó a 27–50× (el test pide ≥ 100×) y un e2e del micrófono sintético perdió un bloque de captura de 10 ms. Con el PC tranquilo: 204–233× y 8 de 8. En el CI, el banco pasó en las cuatro ejecuciones en las que llegó a correr;
  - los runners de GitHub son más lentos e irregulares que el PC: los tests que dependen del tiempo (banco, copia por tramos < 2 ms y esperas de los e2e) son los primeros candidatos si el CI vuelve a fallar;
  - la maqueta 2D recuerda en parte la distribución del original (revisión de la fase 2, #20): se alinea en la fase 5.a.
- **Para la fase 3:**
  - los 12 bucles sustituyen a los de prueba (mismos ids por categoría) y se sintetizan sin junta, con un test;
  - el alias del *varispeed* hacia arriba a 240 BPM (revisión de la fase 1, #14);
  - el tempo por pulsaciones y la primera reproducción con la batería en la capa 1.
- **Para la fase 4:**
  - la CSP y el `.htaccess`, con el worklet, los dos workers y `blob:`;
  - en la lista de los móviles: tomas seguidas tras calibrar y 5 min sin cortes con capas largas.

**Pendientes para Iván** (`docs/PENDIENTES.md`):
- **Ahora:** probar el instrumento (`npm start`, sección «Tócalo») y mirar las capturas de `docs/informes/img/fase-2/`: en reposo, menú, atajos, cargando, error y recuperar.
- **Decisión nueva:** qué hacer con el autoguardado mientras el panel de recuperar sigue sin contestar. La propuesta es un segundo hueco en IndexedDB.
- **Antes del bloque B (fase 4):**
  - GitHub CLI y `gh auth login`;
  - staging en cPanel con AutoSSL, contraseña, FTP limitado y secrets;
  - un iPhone y unos auriculares con cable.

  Si no están, la fase 4 se aplaza.
- **Decisiones abiertas:**
  - subdominio definitivo;
  - licencia del código;
  - `@lhci/cli` (fase 8);
  - indexación al lanzar (fase 9);
  - tras la fase 4, el micrófono entre tomas.

**Siguiente.** Revisión del bloque A por la sesión de plan (`docs/revisiones/bloque-A.md`). Después, el bloque B (fases 3 y 4) con el prompt de `docs/prompts/PROMPTS.md`.

### Bloque B · 2026-10-26 · terminado con la fase 4 aplazada (parada de fin de bloque)

**Hecho.**
- **Revisión del bloque A**, aplicada en `main` (respuesta al final de `docs/revisiones/bloque-A.md`):
  - el banco de rendimiento fuera de `check`, y en el CI con un suelo de 50×;
  - worklet y workers a 60 kB;
  - CI en `ubuntu-24.04`;
  - autoguardado con dos huecos (decisión de Iván): mientras el panel de recuperar sigue sin contestar, lo nuevo va al segundo hueco; «Recuperar» pide confirmación si la sesión actual tiene sonido.
- **Fase 3, fusionada:**
  - síntesis propia en TS puro y la colección de 12 bucles (BATERÍA ALFAR, HORNO y ADOBE; BAJO RAÍZ, CINCA y SURCO; ACORDES OLIVO, VEGA y ALMENDRO; TEXTURA CIERZO, ACEQUIA y BRASA);
  - el *varispeed* ya no pliega frecuencias al acelerar (Chebyshev II en secciones TPT antes de interpolar);
  - la primera reproducción arranca con ALFAR y deja elegida la capa 2;
  - BUCLE → MARCAR TEMPO;
  - `npm run demo:sounds` para escuchar la colección.
- **Fase 4, aplazada** (CLAUDE.md, «Decisiones ya tomadas»): el repo no tiene secrets (`gh secret list` vacío) y `staging-torno.ivanchesa.es` no resuelve. No he tocado nada de la fase 4.

**Métricas.** Las de la fila de la fase 3. Además: `npm run check` en 72 s y `npm run e2e` 89/89 en 1,1 min (PC de Iván).

**Desviaciones** (detalle en el informe de la fase 3, §4):
- ids nuevos para la colección (la misma estructura por categoría);
- «MARCAR TEMPO» como nombre del tempo por pulsaciones;
- el banco de la síntesis empaquetado como el worker (script, no Vitest), con el criterio medido en caliente.

**Para la sesión de revisión del bloque** (informe de la fase 3, §9 y §10):
- **Propuestas de cambio al plan:**
  - anotar en §5 la CPU a 240 BPM con el filtro (65×; peor caso 36×);
  - el criterio de −60 dB se refiere a las imágenes del plegado, no a las de la interpolación de Hermite;
  - el render ≤ 50 ms, medido en caliente y a 48 kHz (en frío llega a 43–61 ms; a 96 kHz, a 93).
- **Riesgos:**
  - el filtro en el peor caso (grabaciones de 40 BPM a 240, 4 capas) puede pesar en un móvil de gama media: entra en la prueba de 5 min de la fase 4;
  - la primera reproducción en frío (crear el worker y renderizar ALFAR) no está medida en un móvil;
  - el desbloqueo del bundle inicial está en 1,9 kB de 2.
- **Fase 4:** sigue todo pendiente (CSP, `.htaccess`, despliegue, Dependabot y móviles). Las partes que no necesitan credenciales (`.htaccess`, CSP con su e2e, Dependabot) se podrían adelantar si Iván quiere, aunque el staging no esté.

**Pendientes para Iván** (`docs/PENDIENTES.md`):
- **Ahora:** escuchar la colección con `npm run demo:sounds` (12 bucles y 3 combinaciones en `demo-sounds/`) y decir qué cambiar; mirar las capturas de `docs/informes/img/fase-3/`.
- **Para la fase 4 (y antes del bloque C):**
  - staging en cPanel: `staging-torno.ivanchesa.es` con AutoSSL, contraseña y FTP limitado;
  - los secrets con `gh secret set` (GitHub CLI ya está autenticado);
  - un iPhone y unos auriculares con cable.
- **Decisiones abiertas:** subdominio definitivo, licencia, `@lhci/cli` (fase 8), indexación al lanzar (fase 9) y el micrófono entre tomas (tras la fase 4).

**Siguiente.** Revisión del bloque B por la sesión de plan. Después, la fase 4 en cuanto estén el staging y los secrets. El bloque C no puede empezar sin las pruebas de la fase 4 en móviles.

### Fase 4, entrega 4.a · 2026-10-26 · parada (sin credenciales; la 4.b espera al staging)

**Hecho.**
- **Revisión del bloque B:** el plan y la revisión, en `main` (`b255c2d`). El CI de `main` que se había colgado instalando los navegadores se canceló y el siguiente salió en verde.
- **Entrega 4.a**, en la rama `fase-4-staging` (sin fusionar: la fase se revisa y se fusiona en la 4.b):
  - CI con caché de los navegadores de Playwright, 10 min como mucho para instalarlos y también en las ramas de fase. En `main`, el build se guarda como artefacto para el despliegue.
  - `public/.htaccess`:
    - HTTPS, URLs sin barra y 404;
    - caché `immutable` para lo que lleva hash y `no-cache` para el HTML;
    - Permissions-Policy, nosniff, COOP/CORP y HSTS;
    - una CSP con `script-src 'self'` y los hashes de los scripts en línea, que el build calcula y escribe (`scripts/htaccess.mjs`).
  - El servidor local sirve el build con esas cabeceras: los 55 e2e del build y el de WebKit corren bajo la CSP de producción, sin ninguna violación (con control negativo).
  - `deploy-staging.yml`, escrito e inactivo sin secrets: sube por FTPS el artefacto del CI, con noindex y la contraseña de cPanel.
  - Dependabot.
  - `docs/PRUEBAS-MOVIL.md`, con 14 pruebas, y el panel `?diagnostico=1`. El panel mide del toque al primer sonido hasta el altavoz, con la hora del propio audio, y copia el informe sin red.

**Métricas.**
- `npm run check` en 66 s: 442 tests en Node y 65 en Angular.
- e2e: 96/96 en 65 s.
- CI de la rama en verde: 4 min 22 s sin caché y 4 min 51 s con ella.
- Presupuestos: JS de `/` 302,1 kB y motor 22,3 kB; desbloqueo 1,9 kB, sin cambios.
- Primera reproducción en frío en el escritorio: 157–238 ms hasta el altavoz; después, 48–54 ms.

**Desviaciones** (informe de la fase 4, §4):
- el CI también corre en los *push* a `fase-*`;
- la CSP se completa en el build, no con `autoCsp`;
- el despliegue sube el artefacto del CI;
- la contraseña del staging la vuelve a poner el despliegue;
- el panel mide hasta el altavoz.

**Para la sesión de revisión** (§10): propuesta de precargar ALFAR ya en la 4.b. En el escritorio, la primera reproducción en frío ya pasa de los 150 ms de la revisión del bloque B, #2.

**Pendientes para Iván** (`docs/PENDIENTES.md`): el staging en cPanel (subdominio con AutoSSL, privacidad de directorios y FTP limitado) y los cuatro secrets: `STAGING_FTP_SERVER`, `STAGING_FTP_USERNAME`, `STAGING_FTP_PASSWORD` y `STAGING_AUTH_USER_FILE`. Después, las pruebas de `docs/PRUEBAS-MOVIL.md` en Android e iPhone.

**Siguiente.** Con el staging listo, el prompt de la 4.b (`docs/prompts/PROMPTS.md`).

### Bloque B, cierre con la fase 4 · 2026-10-27 · terminado (parada de fin de bloque)

**Hecho.**
- **Plan:** Iván cambia el hosting a Cloudflare Pages (D19) y pone los secrets. Sus cambios en el plan, `CLAUDE.md`, los pendientes y los prompts van en un commit aparte (`3d4e8c3`).
- **Entrega 4.b; fase 4 revisada y fusionada** (`45c5df7`):
  - el build se prepara para Pages tras el prerenderizado (`scripts/pages.mjs`): rutas como `ruta.html` (URLs sin barra final), `404.html` en la raíz, fuera `index.csr.html` y `_headers` con la CSP por hashes de la 4.a. Se borran el `.htaccess` y sus scripts;
  - `check-bundles` añade los límites de Pages (25 MiB por archivo y 20 000 archivos);
  - los 57 e2e del build y las capturas corren contra `wrangler pages dev` (`scripts/serve-pages.mjs`), que aplica las reglas de Pages;
  - `deploy.yml` sustituye al FTPS. Con el CI de `main` en verde, publica su artefacto en `staging.torno.pages.dev` y lo comprueba con `scripts/verify-pages.mjs`. Pregunta a la API solo por el proyecto `torno` y usa el wrangler del `package-lock.json`, sin el token en el entorno.
- **Revisión de la fase 4:** CAMBIOS NECESARIOS, sin Bloqueantes. Corregidos el Importante (la lista de proyectos de la cuenta habría salido en el registro público), los 6 Menores y 6 Sugerencias. Entre ellos, «en frío» del panel ya es la primera reproducción, y la medida empieza en el toque.
- **CI de `main` tras la fusión:** los dos intentos se colgaron instalando los navegadores, porque el espejo de `apt` de Azure se paraba a mitad de una descarga y en `main` aún no había caché. Corregido en `main` (`b434f25`): `apt` con 20 s de tiempo límite, 5 reintentos y sin *pipelining*. Como el espejo volvió a colgarse a cuentagotas en el CI de `79e3eed` (solo documentos: el despliegue se saltó y la vista previa siguió con el mismo build), cada instalación va ahora en intentos de 3–4 min, hasta 3 (`scripts/ci-playwright.sh`). Tras un intento cortado, cierra aparte el `apt-get` que lanza Playwright con `sudo` (el primer intento de la corrección chocó con él) y pasa a `archive.ubuntu.com`.
- **La vista previa:** `https://staging.torno.pages.dev`, publicada por `deploy.yml`, que creó el proyecto en el primer despliegue. La comprobé con el artefacto desplegado: 52 de 52 (rutas, 308, 404, CSP, `noindex`, `http` → `https`, sin cookies y el HTML idéntico al del CI). La comprobación del propio job falló esa primera vez por un corte de TLS: el certificado recién emitido aún no estaba en todos los nodos de Cloudflare. `verify-pages` ya reintenta esos cortes (`e71669a`). El segundo despliegue (`cbf0849`) sale en verde de principio a fin: 52 de 52 en el propio job.

**Métricas.** Las de la fila de la fase 4. Además:
- **Tiempos:** `npm run check` en 80 s y e2e 97/97 en 1,2 min (PC de Iván); CI de la rama en 6 min 16 s (e2e en 3,0 min).
- **Primera reproducción en frío, hasta el altavoz:** 157–238 ms en el escritorio y 203–251 ms en el CI de Linux.

**Desviaciones** (informe de la fase 4, §4):
- la comprobación en la vista previa va tras la fusión, porque el `workflow_run` solo usa el flujo de `main`;
- la versión de wrangler del despliegue sale del `package.json` del commit probado;
- el despliegue comprueba la vista previa cada vez;
- el HTML lleva la caché por defecto de Pages (`max-age=0, must-revalidate`);
- sin COOP; CORP se queda;
- «`/_headers` no se sirve» admite el 502 de `wrangler pages dev` en Linux.

**Para la sesión de revisión del bloque** (informe, §9 y §10):
- **Propuesta 1:** aprobar ya la precarga de ALFAR. La primera reproducción en frío pasa de 150 ms ya en el escritorio.
- **Propuesta 2:** vistas previas de las ramas de fase, para probar en el móvil antes de fusionar (fases 5, 6 y 8).
- **Dependabot ya está activo y ha abierto dos PR, que no he tocado:**
  - **#1:** wrangler 4.149.0 → 4.152.0. Ojo: los avisos de `undici` se arreglan en la 4.153.0;
  - **#2:** `@types/node` 22 → 26, una versión mayor que no corresponde (`engines`: Node 22 o 24). He añadido a `dependabot.yml` que no proponga versiones mayores de `@types/node`. Se puede cerrar la #2.
- **Fase 7:** CORP `same-origin` y la imagen Open Graph (revisión, #10).

**Pendientes para Iván** (`docs/PENDIENTES.md`):
- **Ahora:** las pruebas de `docs/PRUEBAS-MOVIL.md` en Android e iPhone, en `https://staging.torno.pages.dev/?diagnostico=1`. Desbloquean el bloque C.
- Decidir las dos PR de Dependabot y la precarga de ALFAR.
- Opcional: Cloudflare Access para la vista previa.

**Siguiente.** Revisión del bloque B por la sesión de plan. El bloque C empieza cuando estén las pruebas en el móvil.

### Bloque C, entrega 5.a · 2026-10-30 · parada prevista (aprobación del diseño)

**Hecho.**
- **En `main`, al empezar el bloque** (revisión del bloque B, fase 4; respuesta al final de `docs/revisiones/bloque-B.md`):
  - los documentos de la revisión y la decisión de Iván: el bloque C empieza sin las pruebas del móvil, que hacen falta antes de la 5.b (`0298e30`);
  - el PR #1 de Dependabot (wrangler 4.152.0), fusionado con su CI en verde (`3bc5bbb`);
  - **vistas previas de las ramas de fase:** un *push* a `fase-*` con el CI en verde se publica en `https://<rama>.torno.pages.dev`; `staging` sigue siendo solo `main` (`7bd30da`);
  - **precarga de ALFAR** al acercarse el puntero, el foco o la vista al instrumento: carga el motor, descarga el módulo del worklet y renderiza ALFAR en el worker, sin contexto ni sonido (`765ba8a`). Destapó una carrera que ya estaba: pausar justo después de arrancar no pausaba. Corregida, con su test.
- **Entrega 5.a** (rama `fase-5-modelo-3d`, sin fusionar; [informe](fase-5.md)):
  - **Torno es redondo**, como un torno de alfarero visto desde arriba: Ø 300 mm y el disco en el centro. Las capas van a la izquierda, las teclas delante y el brazo (una costilla de alfarero) a la derecha. Detrás, la bandeja con la pantalla curva, el dial principal, el volumen y el reposo. Las medidas están en `instrument/layout.ts`, con tests de que todo cabe, nada se solapa y las zonas táctiles de 44 px no se pisan en el móvil;
  - **maqueta 3D en bloques** (`scene/`): piezas torneadas, materiales provisionales en 3 variantes, entorno con PMREM y sombra de contacto. El render es bajo demanda y `dispose()` libera todo;
  - **visor** en la portada con `?maqueta=1`: variante, mapeo de tonos y vista con botones nativos, y lo elegido en la URL;
  - **capturas:** 3 variantes × 4 vistas y Neutral frente a AgX, en escritorio y móvil, con hojas de contactos. También la **propuesta del instrumento HTML** (un plato redondo con las mismas posiciones y la pantalla encima);
  - **publicada** en `https://fase-5-modelo-3d.torno.pages.dev/?maqueta=1`.

**Métricas.**
- **Primera reproducción en frío** (panel de diagnóstico, build estático, escritorio): 200–272 ms sin la precarga y 68–93 ms con ella.
- **Pruebas:** `npm run check` sin errores, con 473 tests en Node (+20) y 74 en Angular (+5); e2e 101/101 en local.
- **Peso:** JS inicial de `/` 302,4 kB (302,1 antes); chunk 3D 631,8 kB (aviso a 800), fuera del bundle inicial.
- **La maqueta:** 44 llamadas de dibujo, 41 234 triángulos y 24–41 ms para generar el modelo y sus texturas.
- **Separación de las zonas táctiles** en el móvil (1,1 px/mm): 49,9 px desde arriba y 45,6 px a 45°.

**Desviaciones** (informe de la fase 5, §4):
- las medidas, en `instrument/` (la fuente única también para el instrumento HTML y la guía);
- la maqueta, en la portada con `?maqueta=1`, sin ruta propia;
- las capturas del 3D, en JPEG, con hojas de contactos;
- en esta entrega, solo las capturas de la maqueta (`--solo=maqueta`).

Además, el e2e del tempo por pulsaciones comprueba ahora el tempo con el momento real de cada pulsación: con la precarga, Playwright espaciaba las pulsaciones algo más de 500 ms en el servidor de desarrollo.

**Para Iván** (`docs/PENDIENTES.md`):
- **Aprobar el diseño** en `https://fase-5-modelo-3d.torno.pages.dev/?maqueta=1`:
  - la distribución redonda;
  - la variante (recomendada: Terracota);
  - el mapeo de tonos (recomendado: Neutral);
  - el instrumento HTML como plato redondo.
- **Las pruebas del móvil** (`docs/PRUEBAS-MOVIL.md`), que hacen falta antes de la 5.b. La prueba 1 ya da la cifra de antes y la de después de la precarga.

**Siguiente.** Con la aprobación y las pruebas del móvil, la 5.b en la misma rama: el modelo definitivo con la variante elegida, `SceneEngine`, la calidad, la pérdida de contexto e `instrument-stage`. Después vienen la revisión de la fase 5, la fusión y la fase 6.

**Después de la parada (30-10).** Iván aprueba el diseño tal cual:
- la distribución redonda;
- la variante Terracota y el mapeo de tonos Neutral;
- el instrumento HTML como plato redondo con la pantalla encima.

La 5.b sigue parada: falta lo otro que pide, las pruebas del móvil en `docs/PRUEBAS-MOVIL.md`, que siguen sin rellenar.

### Bloque C · 2026-10-31 · terminado (parada de fin de bloque)

**Hecho.**
- **Fase 5, fusionada** (`673ad51`): el modelo definitivo (Terracota y Neutral, aprobados por Iván), `SceneEngine`, el escenario en la portada con su póster y el plato HTML redondo. El detalle, en la sección de la entrega 5.a y en su fila.
- **Revisión parcial del bloque C** (`docs/revisiones/bloque-C.md`, con commit en la rama de la fase 6): la fase 5, aprobada. Para la 6 pedía dos cosas: la pantalla legible y la carrera del autoguardado.
- **Fase 6, fusionada** (`cc4f6be`; [informe](fase-6.md), [revisión](../revisiones/fase-6.md)): el 3D es el instrumento de la portada.
  - **Controles:** cada pieza lleva encima su control nativo, con los gestos, el teclado y los nombres del plato HTML. Se toca con el ratón, el dedo y el teclado, con zonas de 44 px como poco en el móvil.
  - **Cámara:** encuadres de «Tocar» (completo, capas y controles, con los del móvil 1:1), «Inspeccionar» con órbita limitada y pantalla completa.
  - **Sincronía:** el disco va al reloj del worklet; los pilotos laten, y la pantalla lleva en todo el ancho la forma de onda, el cabezal y el medidor de cada capa.
  - **«Pausar movimiento»** y movimiento reducido en todo, también en el plato.
  - **La carrera del autoguardado**, corregida y con su test.
  - **Lo común de los dos instrumentos**, en `instrument-common`, y cada uno en su trozo.

**Métricas** (las de la fila de la fase 6):
- disco = transporte con un 0,00 % de diferencia con la GPU, y ±1 % en el test en Node con estados que llegan tarde;
- respuesta de 0,4–4,3 ms;
- zonas de 44 px sin pisarse en 360 px;
- primera visita: 596 kB sin el 3D y 1,33 MB con él;
- 144 fps; chunk 3D de 650,7 kB; JS de `/` de 306,6 kB;
- `npm run check` en verde con 551 tests en Node y 72 en Angular; e2e 130/130, con 3 saltados;
- CI de GitHub en 12 min (los e2e, 9,6 min): los e2e del 3D, con el WebGL por software del CI y uno detrás de otro, se llevan la mayor parte.

**Desviaciones** (informe de la fase 6, §4):
- formas de onda de las cuatro capas (§0.2), no solo de la elegida;
- la pantalla del 3D no se lee en el móvil (4,2 px de cuerpo a 360 px de ancho): se lee el espejo HTML de encima;
- «Inspeccionar» va sin zum: la órbita, a una distancia fija;
- el motor de la 6.a, en un commit;
- el plato HTML ya no pinta los medidores con movimiento reducido.

**Para Iván** (`docs/PENDIENTES.md`):
- **Tocar el 3D en el móvil**: tras la fusión, en `https://staging.torno.pages.dev`.
- **Propuesta 1 del informe de la fase 6:** con los dos huecos de recuperar ofrecidos, lo que se toca espera a que se conteste (añadirlo a PLAN §4.8).
- **Propuesta 2:** el espejo HTML de la pantalla, siempre encima del 3D (decidir en la fase 7, con la maqueta de la web).
- **Las zonas táctiles a 320 px** (revisión de la fase 6, #13): la capa 1 y el volumen se pisan unos 4 px. Encogerlas por debajo de 360 px o dejarlo así; se decide en la fase 8, con tu móvil.
- Siguen para la fase 8 las cifras del móvil: primer sonido en frío, latencia calibrada, tomas seguidas y FPS del 3D tocando.

**Siguiente.** El bloque D (la fase 7: la web de producto, la guía y el contenido). No lo empiezo: espera a la revisión del bloque C y al prompt de Iván.

### Bloque D · 2026-11-01 · terminado (parada de fin de bloque)

**Hecho.**
- **Revisión del bloque C, parte 2** (en `main`, `eafcacf` y `a2373be`): el CI en jobs paralelos (build, comprobaciones y los e2e en tres grupos con una máquina cada uno; el despliegue sigue esperando al workflow entero): de 18 a 8,6–9,7 min. `.claude/launch.json`, fuera del repo. El disco lavado en el «Completo» del móvil, en la fase 7.
- **Fase 7** (fusión `d1545e9`):
  - el dominio, a `torno.ivanchesa.com`, con el autor y los enlaces en ivanchesa.com;
  - `docs/ESTILO.md` y la maqueta de alta fidelidad, con las dos opciones del espejo;
  - la portada con el titular junto al instrumento y el espejo en la esquina (opción B);
  - la guía de los 9 controles con «Ver en el instrumento» (viaje de cámara a un encuadre de cerca y foco; nunca suena);
  - los materiales con la vista despiezada en el 3D;
  - la anatomía de un bucle, con las formas de onda reales y «Escuchar» sin tocar la sesión;
  - la ficha técnica, con cada cifra medida y su informe;
  - las preguntas, el cierre con compartir y `/sobre-el-proyecto` con el diagrama de hilos y los créditos;
  - Open Graph con la imagen renderizada por el motor (`scripts/render-poster.mjs`), sin CORP;
  - hidratación incremental: las secciones, en el HTML y su JS al verse.

**Métricas:** las de la fila de la fase 7.

**Desviaciones** (informe de la fase 7, §4): sin `sharp`; Lighthouse sin pasar; el peso sin el 3D, por encima del presupuesto; la hidratación incremental; «Despiezar» también en la barra.

**Lighthouse (después de la parada, 01-11).** Iván elige PageSpeed Insights. Contra staging (`831a12d`), en el móvil: **`/` 70–72 en rendimiento** (§5: ≥ 90 ❌; TBT 2050–2860 ms por la llegada del 3D), 100 en accesibilidad y 100 en buenas prácticas; **`/sobre-el-proyecto` 100, 100 y 100**. El criterio de la fase 7 queda sin cumplir en el rendimiento de `/`: las opciones, en el informe de la fase 7 (§10, propuesta 2), para que Iván decida antes de la fase 8.

**Para Iván** (`docs/PENDIENTES.md`):
- **El rendimiento de `/` en Lighthouse (70–72):** elegir cómo bajar el TBT del 3D (informe de la fase 7, §10, propuesta 2).
- **El peso de la primera visita sin el 3D:** 625 kB en bruto (unos 310 kB con brotli) frente a 600. Propuesta: subirlo a 650 kB, o el plan B de las fuentes en la fase 8. Y que §5 diga si se mide en bruto o transferido.
- **Confirmar el espejo de la pantalla (opción B).**
- **Revisar los textos** (la lista, en el informe de la fase 7, §9).
- **ivanchesa.com no resuelve** (01-11): los enlaces legales y de contacto, sin comprobar con `curl`.
- **Probar en el móvil** la portada nueva en `https://staging.torno.pages.dev`: la guía, el despiece, la anatomía y el disco.

**Tras la fusión.** El primer CI de `main` (`280e863`) falló en un e2e de la guía con el ratón (el clic en el primer control, justo al cargar, mientras la guía se hidrataba: el foco no llegaba a su control). Es el mismo caso que el del teclado de la revisión (#2): el test espera ahora a que la guía esté hidratada (20 de 20 con seis trabajadores a la vez). **Para la fase 8:** que un clic o un Intro en plena hidratación de la guía también lleve el foco al control.

**Siguiente.** El bloque E (la fase 8: pulido y calidad). No lo empiezo: espera a la revisión del bloque D y al prompt de Iván.

### Bloque E · 2026-11-03 · terminado salvo las pruebas de Iván en el móvil (parada de fin de bloque)

**Hecho.**
- **Revisión del bloque D** (en `main`, `2ce6047`): las decisiones de Iván del 01-11 (`@lhci/cli` y el tope de 650 kB) ya en el plan.
- **Fase 8** (fusión `01371ca`; informe `docs/informes/fase-8.md`):
  - **el 3D fuera de la carga** (propuesta 2b, aprobada el 03-11): llega con el primer gesto o con la página quieta 6 s; la generación del aparato, en tres tramos;
  - **Lighthouse en el CI** con `@lhci/cli` (móvil, `/` y `/sobre-el-proyecto`, mediana de tres pasadas, umbrales de §5);
  - **sin saltos**: el marcador reserva todo lo del escenario y el tic entre los `@defer`, y las reservas de Fraunces llevan sus métricas ajustadas desde el primer pintado;
  - **el peso de la primera visita** (≤ 650 kB) en `check-bundles` y en un e2e;
  - **la guía** funciona en plena hidratación; **el foco** va al `h1` al cambiar de página; **las zonas táctiles** no se pisan a 320 px; **el contexto perdido** deja paso al plato HTML;
  - **la barra del 3D** en tres grupos (una fila en el escritorio; tres si su caja no da), y **el móvil en horizontal y en pantalla completa** con su disposición;
  - **accesibilidad**: axe en el móvil, en la chuleta y en las vistas del 3D, 320 px, zum al 200 % y espaciado de texto (e2e), y el árbol de accesibilidad revisado;
  - **regresión visual** con 14 capturas y referencias de Linux generadas por el CI;
  - **la tabla de todos los presupuestos de §5**, medida (informe de la fase 8, §6), y la revisión final de diseño.

**Métricas:** las de la fila de la fase 8.

**Desviaciones** (informe de la fase 8, §4): la prueba con lector de pantalla, por el árbol de accesibilidad y en la lista del móvil (TalkBack, VoiceOver y Narrador); `impeccable` sin su lanzador (descargaría un binario); la precarga de las fuentes, probada y revertida; el 3D a los 6 s (no 3), con tope de 15 s; de la 2c, solo trocear la generación.

**Revisión del subagente** (`docs/revisiones/fase-8.md`): CAMBIOS NECESARIOS, sin Bloqueantes; los 5 Importantes, los 6 Menores y la Sugerencia, corregidos (informe, §12). Después, el CI de la rama destapó otro clic perdido en plena hidratación («Despiezar el instrumento»), arreglado como la guía.

**Para Iván** (`docs/PENDIENTES.md` y `docs/PRUEBAS-MOVIL.md`):
- **Las pruebas en tu móvil y en un iPhone**, con la lista ampliada (pruebas 1 a 26, con Narrador en el PC y cambiar de app con el 3D a la vista). Es el criterio que falta de la fase 8. Sobre todo las cifras: el primer sonido en frío (1), la latencia calibrada y las tomas seguidas (5 y 7), los 5 minutos sin cortes (10) y los FPS del 3D tocando (15).
- **Confirmar cómo llega el 3D** (prueba 16): con un gesto o a los 6 s; se deshace en un solo sitio.
- Siguen: el espejo B, los textos y los enlaces de ivanchesa.com (fase 9).
- **Para la sesión de plan:**
  - la primera reproducción en frío da 205–225 ms en el escritorio por red (la cifra de 68–93 del bloque C no se reproduce con el mismo método: informe de la fase 8, §6);
  - Lighthouse en el CI: en el último run, una pasada de `/` con la máquina en frío dio 89 (la mediana, 99, es la que cuenta y pasa). Si el job se vuelve inestable, el plan ya prevé medir contra la vista previa (fase 8, tarea 7).

**Tras la fusión.** El CI de `main` (`fe8193a`, run 41720529657), en verde entero: lint, tests y banco, build y presupuestos, Lighthouse, la regresión visual y los cuatro grupos de e2e. El despliegue (run 41722316419), en verde: `https://staging.torno.pages.dev` sirve la fase 8, y `node scripts/verify-pages.mjs` da 32 de 32 (rutas, cabeceras, caché y sin cookies).

**Parada.** Todo lo del bloque está hecho y fusionado, salvo las pruebas de Iván en su móvil y en un iPhone, que no han llegado. Son el último criterio de la fase 8 (`docs/PRUEBAS-MOVIL.md`, pruebas 1 a 26, en `https://staging.torno.pages.dev`).

**Siguiente.** El bloque F (la fase 9, el lanzamiento). No lo empiezo: espera a las pruebas de Iván en el móvil, a la revisión del bloque E y a su prompt.

### Bloque F (fase 9, sin el dominio) · 2026-11-05 · parado antes de la etiqueta `v1.0.0`

**Hecho:**
- **Revisión del bloque E:** #1, Dependabot con un solo grupo para todo Angular (los PR #3 y #5, cerrados; el #7, el #8 y el #9, fusionados con su CI en verde); #2, la ficha técnica con el primer toque por red (205–225 ms), con sus referencias visuales nuevas.
- **Licencia MIT** del código, con `NOTICE`: fuera, la marca, los textos de las páginas y las imágenes.
- **README de portfolio** con un GIF del aparato grabado con Playwright y `sharp` (`scripts/readme-gif.mjs`), stack, arquitectura, cifras medidas enlazadas a su informe y el crédito a TAPE.
- **`CHANGELOG.md`** de la 1.0.0 (sin fecha) y `package.json` en 1.0.0.
- **Producción:** `.github/workflows/production.yml` publica con `--branch=main` el build del CI de `main` del commit de la etiqueta `v*`, sin construir; el build de `main` se guarda 90 días; tests de los tres flujos (`scripts/workflows.spec.ts`). Probado en seco tras la fusión.

**Métricas:** las de la fila de la fase 9.

**Desviaciones:** sin etiqueta, sin `indexable: true` y sin el dominio, como pedía el bloque (ivanchesa.com aún no existe y faltan las pruebas del móvil). `package.json` ya en 1.0.0, porque el flujo exige que coincida con la etiqueta.

**Para Iván** (`docs/PENDIENTES.md`, «Fase 9: lo que falta para lanzar», con las órdenes exactas):
1. ivanchesa.com en Cloudflare (la otra sesión).
2. Las pruebas del móvil y del iPhone (`docs/PRUEBAS-MOVIL.md`, 1 a 26).
3. (Claude) los cinco enlaces de ivanchesa.com con `curl`.
4. (Claude) `indexable: true`, cuando marques la decisión de la indexación, con sus tres tests al revés.
5. (Claude) la fecha del CHANGELOG.
6. (Claude) la etiqueta `v1.0.0` → `production.yml` publica en `torno.pages.dev`.
7. Tú: `torno.ivanchesa.com` en Pages → *Custom domains*.
8. (Claude) comprobar producción: `verify-pages`, Lighthouse y que solo la 404 lleva `noindex`.
9. Tú: la ficha en ivanchesa.com y la difusión.

Y confirmar qué textos quedan fuera de la MIT (`TODO(ivan)`).

**Parada.** Todo lo que no depende del dominio ni de las pruebas del móvil está hecho, fusionado y con el CI y el despliegue en verde. No se ha creado la etiqueta.

### Bloque F, lanzamiento sin el dominio · 2026-11-06 · parado: solo falta ivanchesa.com

**Hecho** (rama `fix/bloque-F`, fusión `088dc55` en `main`):
- La revisión del bloque F y las decisiones de Iván del 05-11 (`b50485e`): indexar, la línea de la licencia de los textos, las pruebas del móvil («bien están») y los textos aprobados.
- **Paso 2:** `reviewed: true` en los 20 `*.content.ts` (y su test); fuera «En el móvil, pendiente de medir.» de las tres filas de la ficha técnica y de su cabecera, y la frase del móvil del README (`8eaa07b`). Las referencias `seccion-ficha-*`, generadas por el CI (`506c7dc`).
- **Paso 4:** `indexable: true` con sus tres tests al revés (`site.config.spec.ts`, `app.routes.spec.ts` y `e2e/static.spec.ts`) (`8628d8e`). Solo la 404 lleva `noindex`; staging sigue fuera por la cabecera de Pages.

**Métricas:** `npm run check` en verde (580 tests en Node + 90 en Angular; JS inicial de `/` 320,2 kB). CI de `fix/bloque-F` (42276040857) en verde, tras relanzar «e2e (escena-dev)», que cayó porque el espejo de apt no respondía. CI de `main` (42279325175) en verde entero y despliegue (42280929800): `verify-pages` 64 de 64; staging, con `x-robots-tag: noindex`, `index, follow` en la portada y `noindex` en la 404.

**Parada antes del paso 3:** **solo falta ivanchesa.com** (el 06-11 todavía no resuelve; comprobado por la sesión de plan). Cuando responda, siguen en orden los pasos de `PENDIENTES.md`: 3 (los enlaces con `curl`), 5 (la fecha del CHANGELOG), 6 (la etiqueta `v1.0.0`), 7 (el dominio en Pages, Iván), 8 (las comprobaciones en producción), 9 (el repo apunta a producción y la *release*) y 10 (la ficha en ivanchesa.com). No he puesto la fecha del CHANGELOG, ni la etiqueta, ni el dominio.

**Visto de paso (para la sesión de plan):** el proyecto no tiene `robots.txt` (D18 pedía uno básico): `/robots.txt` cae en la 404. No bloquea la indexación (sin `robots.txt` se puede rastrear todo), pero quizá convenga añadirlo antes de la etiqueta.


### Lanzamiento, pasos 3, 5 y 9 (README) · 2026-11-09 · parado: la etiqueta la tiene que poner Iván

ivanchesa.com responde desde el 09-11 y la sesión de ivanchesa.com ha conectado `torno.ivanchesa.com` al proyecto `torno` de Pages (paso 7: *Active*; da 404 hasta que haya producción). Esta sesión (abierta desde la de estrategia de ivanchesa.com) sigue la lista de `PENDIENTES.md`.

**Hecho** (en `main`, sin rama: tres cambios de documentación):
- **Paso 3:** los cinco enlaces de `site.config.ts` (`ivanchesa.com`, `/contacto/`, `/aviso-legal/`, `/privacidad/`, `/cookies/`) dan 200 sin redirigir. Sin cambios en el código.
- **Paso 5:** `## [1.0.0] - 2026-11-09` en el CHANGELOG (`01f557d`; CI 42679471015 en verde).
- **Paso 9, el README:** `torno.ivanchesa.com` como enlace principal y en el caso de estudio; staging queda como vista previa de `main` (`7db7fee`; CI 42680929936 en verde).
- Las notas de la *release* (la sección 1.0.0 del CHANGELOG) están listas para `gh release create`.

**Parada: el paso 6.** El modo automático de Claude Code **deniega el `git push origin v1.0.0`** («Production Deploy») y no se rodea. No hay etiqueta, ni local ni remota, ni se ha lanzado `production.yml`. Para Iván (o una sesión con ese permiso), desde `torno`:
```bash
git tag -a v1.0.0 7db7fee -m "Torno 1.0.0"
git push origin v1.0.0
```
Con eso, `production.yml` publica en `torno.pages.dev` y `torno.ivanchesa.com` el build del CI 42680929936 y comprueba los dos. Después quedan el **paso 8** (`node scripts/verify-pages.mjs https://torno.ivanchesa.com`, Lighthouse contra producción y `noindex` solo en la 404) y el resto del **9** (la *release* y, con el OK de Iván, el *About* del repo).

**Visto de paso:** `/robots.txt` ya no cae en la 404 en staging: lo sirve Cloudflare (sus *content signals*), no el repo. El `NEL`/`Report-To` que quita la regla de la zona no lo comprueba `verify-pages`: nada que ajustar.

### Lanzamiento: Torno 1.0.0 en producción · 2026-11-09 · parado: la *release* y el *About*, para Iván

**La etiqueta la puso la sesión de estrategia de ivanchesa.com** (`git tag -a v1.0.0 7db7fee` y push), con el OK de Iván, porque el modo automático de esta sesión la deniega. `production.yml` (run 42684131629) en verde: **https://torno.ivanchesa.com sirve la 1.0.0** (build del CI 42680929936), y `torno.pages.dev`, la misma con `noindex`.

**Paso 8, comprobado desde aquí (09-11):**
- `node scripts/verify-pages.mjs https://torno.ivanchesa.com`: **31 de 31** (cabeceras de seguridad y CSP, caché inmutable, tipos, redirecciones, sin cookies ni inyecciones, http → https). El run de producción lo hizo además con `--build`.
- `noindex`: 0 en `/` y en `/sobre-el-proyecto`, 1 en `/404`. `torno.pages.dev` sigue con `x-robots-tag: noindex`.
- **Lighthouse móvil** (`lhci collect` con la configuración del repo, tres pasadas por ruta, y `lhci assert` en verde), contra producción por red desde el PC de desarrollo:
  - `/`: **100 · 100 · 100** en las tres pasadas; LCP 1266 / 1543 / 1686 ms (mediana 1,5 s); CLS 0; TBT 1–26 ms.
  - `/sobre-el-proyecto`: **100 · 100 · 100** en las tres; LCP 1390 / 1392 / 1401 ms (mediana 1,4 s); CLS 0; TBT 45–52 ms.
  Los umbrales de §5 (90/95 · 95 · 95, LCP ≤ 2,5 s, CLS ≤ 0,05) se cumplen con margen. Las cifras del CI contra el servidor local eran 99 · 100 · 100 en `/`.

**Denegado por el modo automático (no se rodea):** `gh release create v1.0.0` («Create Public Surface»). Para Iván o la sesión de estrategia, desde `torno`:
```bash
awk '/^## \[1.0.0\]/{f=1;next} /^\[1.0.0\]:/{f=0} f' CHANGELOG.md | sed '1{/^$/d}' > /tmp/release-1.0.0.md && gh release create v1.0.0 --verify-tag --title "Torno 1.0.0" --notes-file /tmp/release-1.0.0.md
```
**Para Iván:** si da el OK al *About* del repo (`gh repo edit IvanChesa/torno --homepage https://torno.ivanchesa.com --description "Instrumento de bucles de cuatro capas, en 3D, que se toca en el navegador (Angular, Three.js, AudioWorklet)"` y unos temas: `angular`, `threejs`, `web-audio`, `audioworklet`, `looper`), lo hace él o la sesión de estrategia; la imagen social (`public/img/og.jpg`), a mano en *Settings → Social preview*. Y el paso 10: la ficha de Torno en ivanchesa.com con el enlace a producción.

**Torno queda publicado.** Lo que falta es solo de escaparate: la *release*, el *About* y la ficha en ivanchesa.com.

### Lanzamiento: cerrado · 2026-11-09 · hecho fuera de esta sesión, comprobado con `gh`

Lo que quedaba del paso 9 y el 10 se hizo el mismo 09-11 fuera de esta sesión (su modo automático lo denegaba) y está comprobado desde aquí con `gh` y `curl`:
- **La *release* `v1.0.0`**, «Torno 1.0.0», con las notas del CHANGELOG: https://github.com/IvanChesa/torno/releases/tag/v1.0.0 (Iván, desde su terminal, con el comando del diario).
- **El *About* del repo** (Iván, `gh repo edit`): *homepage* `https://torno.ivanchesa.com`; temas `angular`, `threejs`, `web-audio`, `audioworklet` y `looper`, además de `typescript`, `vitest` y `playwright`; la descripción, sin cambios.
- **La imagen para redes** (`public/img/og.jpg`, 1200 × 630), subida por la sesión de estrategia desde Chrome; `usesCustomOpenGraphImage: true`.
- **Paso 10:** la ficha de Torno en ivanchesa.com enlaza a `https://torno.ivanchesa.com` («Publicado», «Abrir la aplicación» y «Abrir»; fases 15 y 16 de ivanchesa.com).

**Torno 1.0.0 está lanzado y la lista del lanzamiento, completa.** Solo queda la difusión, de Iván.

- 01-12-2026 · Enlace a la ficha (rama `enlace-ficha`) · Hecho: «Sobre el proyecto» → «Autor» enlaza la ficha del proyecto en ivanchesa.com, tras la revisión de SEO de ivanchesa.com del 01-12; `npm run check` en verde. Publicado como v1.0.1, por orden de Iván («revísalo y publícalo automáticamente»).

### Fase 10, tono claro y modelo nuevo · 2026-12-03 · publicada como v1.1.0

Encargo de la sesión de estrategia, de parte de Iván: «cambia todo el tono visual a uno más claro» y, a mitad de fase, «dile que haga un nuevo modelo». Rama `fase-10-tono-claro`, solo en local: sin fusionar, sin push y sin etiqueta. Informe: `docs/informes/fase-10.md`. Al fusionar, su fila en «Fases».

**Hecho.**
- **El tono claro «Yeso»**, elegido entre tres prototipos (A «Hoja de olivo», B «Yeso» y C «Cierzo»): fondo de piedra clara casi neutro, tinta de barro casi negra, la acción en el oliva del esmalte y el aparato como lo único cálido. En todas partes: tokens, páginas, escena 3D (un foco suave en lugar de la luz direccional), instrumento HTML, foco, error y aviso, pósteres, `og.jpg` y su texto, `theme-color`, favicon, y capturas y GIF del README. La pantalla del aparato sigue oscura (D-10.2).
- **El modelo nuevo «Torno»**, elegido frente a «Losa»: procedural, más bajo y sobre un zócalo, con chaflán, filete y biseles de latón, diales torneados y moleteados, teclas de gres en su cama y materiales con grano. Los controles siguen en las mismas posiciones en planta.
- **El antes y el después** a 1440, 375 y 320 px con el foco puesto, DISENO al día (§2.1–§2.3 y §7.2) y la versión 1.1.0 con su entrada del CHANGELOG, propuestas (informe, §10).

**Métricas:** 39 pares de contraste AA medidos · 596 tests en Node + 91 en Angular · los 194 e2e en verde (5 saltados a propósito); después de la revisión, por partes, por la carga de la máquina · JS inicial de `/` 320,2 kB · chunk 3D 663,3 kB (659,3 en `main`) · primera visita 579,2 kB sin el 3D y 1,39 MB con él (567,6 kB y 1,38 MB en `main`) · triángulos 111 132 · 81 304 · 54 564 por nivel (49 158 · 36 498 · 25 454 en `main`) · 61 llamadas de dibujo (51) · VRAM 59,5 MB en alto (56,2) · generación en frío, 95–122 ms de mediana (75–104 en `main`; presupuesto, 150) · 144 fps en el escritorio · Lighthouse, como en `main`: en local, el LCP de `/` pasa de 2,5 s en las dos ramas (2,62 s frente a 2,61 s, con Chrome 159).

**Desviaciones** (informe, §4): el encargo creció con el modelo; los pósteres llevan pintado su fondo (con alfa, la primera visita pasaba de 600 kB); la ficha técnica cambia la cifra de la primera visita; tres arreglos que salieron al comprobar (la barra de desplazamiento, la silueta del encuadre y los rótulos del plato HTML), y las 14 referencias visuales de Linux, borradas para que las regenere el CI.

**Revisión del subagente** (`docs/revisiones/fase-10.md`): CAMBIOS NECESARIOS, sin Bloqueantes. Corregidos el Importante (en el móvil, el borde del lienzo cortaba en recto la sombra de contacto) y los 6 Menores; de las 4 Sugerencias, 2 aplicadas y 2 al backlog (informe, «Respuesta a la revisión»).

**Para Iván** (`docs/PENDIENTES.md`, «Fase 10»):
- **El OK** al tono, al modelo y a la versión 1.1.0. Con él: fusionar con `--no-ff`, la fila de «Fases», el push (el primer CI escribe las referencias visuales de Linux, que hay que mirar y commitear) y la etiqueta `v1.1.0`.
- **El texto alternativo nuevo** de la imagen para compartir (`reviewed: false`).
- **La prueba 15 en tu móvil**: los FPS del modelo nuevo, con el doble de triángulos.
- **El LCP de `/` en el primer CI**: en local pasa de 2,5 s también en `main`.
- Para la sesión de estrategia: **la ficha de Torno en ivanchesa.com** sigue con la paleta oscura.

- 03-12-2026 · Publicada por la sesión de estrategia con el OK de Iván («Cuando acabe la sesión de diseño aplica los cambios»): las 14 referencias visuales de Linux del CI de la rama (`364ed07`), la versión 1.1.0 con su entrada del CHANGELOG (`92f489a`), la fusión con `--no-ff` (`e2d9778`) y la etiqueta `v1.1.0`. Siguen para Iván: el texto alternativo de la imagen para compartir, la prueba 15 en su móvil y el LCP de `/` en el CI.
- 04-12-2026 · El rol del autor (rama `fix/rol-full-stack`, fusión `b142e36`) · Hecho:
  - El pie de todas las páginas y «Sobre el proyecto» → «Autor» dicen «desarrollador full stack», el rol que usa ivanchesa.com desde su fase 36. También el README y `PLAN.md:15`.
  - El CI regeneró las dos referencias visuales de la 404, las únicas que enseñan el pie.
  - `CLAUDE.md:4` no cambia hasta que lo pida Iván.
  - Publicado como v1.1.1 por la sesión de estrategia, por decisión de Iván («Sí, iguálalo»).

### Fase 11, rediseño «Marfil» (bloque G) · 2026-12-22 · publicada como v1.2.0

Encargo de la sesión de estrategia: «Haz el BLOQUE G (fase 11, rediseño «Marfil») en modo autónomo […] Para antes de fusionar y avísame.» Rama `fase-11-marfil`, solo en local: sin fusionar, sin push y sin etiqueta. Informe: `docs/informes/fase-11.md`. Al fusionar, su fila en «Fases».

**Hecho.**
- **La web, en «Marfil»** (el subagente de la web, rama `fase-11-web`, fusionada aquí): paleta y tres tipografías autoalojadas (74,3 kB), armazón, portada según la maqueta, «Sobre el proyecto» y la 404.
- **El aparato 3D nuevo**, rectangular y procedural, y **el plato HTML** con su forma y sus colores.
- **La revisión de estrategia del 17-12** sobre el aparato, aplicada entera: las teclas juntas en un bloque, «torno» en grande en la pantalla en reposo, surcos finos con brillo en anillos, la rueda y el reposo en los cantos, los pilotos en la raya de los diales y dentro de la tecla de grabar, un marfil casi neutro con luz blanca, zócalo con línea y patas, el fieltro sobre el vinilo y la lectura de la pantalla fuera de las capturas.
- **Las imágenes**, del propio motor: pósteres, vistas de la portada, imagen para compartir y GIF. Antes y después, parejas del modelo junto a la maqueta y capturas del 3D.
- **Con la revisión independiente:** «Reproducir» despierta el aparato, porque su botón de reposo va en la trasera (D-11.22); el móvil tumbado, sin salirse por la derecha; y los créditos, que dicen qué viene de TAPE.
- **La segunda revisión de estrategia (22-12)** y la decisión de Iván sobre las teclas, «Juntas»: van en un bloque también en el móvil, y PLAN §4.7 cambia solo para ellas (D-11.19); la lectura del estado, en una franja debajo del aparato que no tapa nada, también en el plato HTML (D-11.23); «TORNO», separado del primer dial; la noche, sin texto sobre el aparato (D-11.26); y «Pausar movimiento», en la cabecera (D-11.25). Al medir las teclas en todos los tamaños salió que, con el móvil tumbado y en pantalla completa, el aparato se quedaba pequeño: corregido (D-11.27). Con todo hecho, las imágenes, las capturas y el GIF, otra vez.

**Métricas:** 72 pares de contraste AA medidos · 659 tests en Node + 98 en Angular · los 221 e2e en verde (10 saltados a propósito) · fuentes 74,3 kB (144,1 en `main`) · JS inicial de `/` 328,6 kB (el aviso salta en 330) · chunk 3D 669,1 kB (663,3) · primera visita 536,4 kB sin el 3D y 1,36 MB con él (579,2 kB y 1,39 MB) · triángulos 54 997 · 41 289 · 28 433 por nivel (111 132 · 81 304 · 54 564) · 58 llamadas de dibujo (61) · VRAM 44,5 MB en alto (59,5) · generación en frío, 91–109 ms de mediana (83–119; presupuesto, 150) · 144 fps en el escritorio · tarea más larga, 144 ms como mucho en 62 de 63 cargas y 220 en una, que no se ha repetido (presupuesto, 200) · zonas de toque de 44 × 44 px en 19 tamaños, salvo la tecla de reproducir (de 25 a 37 px de ancho en el móvil) · Lighthouse en local, 95 · 100 · 100 en `/` con LCP de 2,47 s (93 · 100 · 100 y 2,61 s) y 97 · 100 · 100 en `/sobre-el-proyecto`.

**Desviaciones** (informe, §4): la tecla de reproducir no llega a 44 px de ancho en el móvil (de 25 a 37), por decisión de Iván; la web se separa de la maqueta en cuatro detalles con su porqué; el detalle de la guía es un recorte; los e2e del 3D sacaron la cabecera que tapaba el foco (D-11.14), arreglada; el arranque del 3D va en una tarea más (el contexto de WebGL, aparte de las texturas).

**Revisión del subagente** (`docs/revisiones/fase-11.md`): CAMBIOS NECESARIOS, sin Bloqueantes. Los 3 Importantes (la lectura tapaba el aparato; el reposo no se veía desde delante y era la única salida que se anunciaba; el foco de «Pausar movimiento», invisible sobre el cobalto), los 6 Menores y la Sugerencia, corregidos (informe, «Respuesta a la revisión»). Después comprobó las correcciones: APROBADA CON CAMBIOS MENORES, y sus tres detalles, también corregidos.

**Segunda revisión** (otro subagente, solo los cambios del 22-12): APROBADA CON CAMBIOS MENORES. Tres Menores, corregidos: el tabulador iba y venía entre las dos filas de la cabecera; el informe decía que en pantalla completa el aparato nunca es más pequeño que en la página, y en una pantalla casi cuadrada sí; y tres cifras atrasadas (informe, «Respuesta a la segunda revisión independiente»).

**Para Iván** (`docs/PENDIENTES.md`, «Fase 11»):
- **El OK** a «Marfil» y a la versión 1.2.0. Con él: fusionar con `--no-ff`, la fila de «Fases», el push (el primer CI escribe las 14 referencias visuales de Linux, que hay que mirar y commitear) y la etiqueta `v1.2.0`.
- **La frase de los créditos:** qué viene de TAPE y qué es propio. La decides tú.
- Opcional: **un icono de reposo** impreso en la cubierta, para que se vea desde delante.
- **Los textos nuevos** (`reviewed: false`) y la **ficha técnica**, con sus cifras medidas otra vez.
- **La prueba 15 en tu móvil** con el aparato nuevo, y la 17: si aciertas con la tecla de reproducir, que va entre las otras dos.
- **El LCP de `/` en el primer CI:** 2,47 s en local, con 2,5 de límite.
- Para la sesión de estrategia: **la ficha de Torno en ivanchesa.com** sigue con el aparato y la paleta de antes.

- 22-12-2026 · Publicada con el OK de Iván («Publícalo»): la versión 1.2.0 con su entrada del CHANGELOG (`f0ff483`), las 14 referencias visuales de Linux del CI de la rama (`a7a6c5d`), la fusión con `--no-ff` (`44081ae`) y la etiqueta `v1.2.0`. El primer CI de la rama, el primero de «Marfil» en Linux, destapó dos sitios sin margen para una letra algo más ancha, corregidos antes de fusionar (`d71e18d`; informe, D-11.28). Antes de etiquetar, el póster, la imagen para compartir y el favicon pasaron a llevar la versión en la dirección (`55e8b76`, D-11.29): si no, la caché de Cloudflare del dominio podía servir un día más los del aparato anterior. El LCP de `/` en el CI, 2,03 s (2,32 en la primera vuelta), con 2,5 de límite. Al backlog, un fallo pequeño que ya estaba en la 1.1.1: «Grabar» se pierde si se pulsa nada más salir del reposo (informe, §10). Siguen para Iván: la frase de los créditos, los textos nuevos, la ficha técnica y las pruebas 15 y 17 en su móvil.
- 22-12-2026 · Arreglados con el OK de Iván («Arréglalos») los dos fallos pequeños que salieron al publicar la 1.2.0, y fusionados en `main` con su OK («Publícala») para la **1.2.1** (`ba553cd`, fusión `319a2ca`): «Grabar» nada más salir del reposo espera al audio en vez de perderse (`bff5511`), y la comprobación del despliegue se repite mientras termina de llegar, en vez de dar la alarma (`c1ec356`). La revisión independiente encontró otro, desde la 1.0.0: con el audio aún cargando, el micrófono podía abrirse con la pestaña oculta (`5ba1e67`). `npm run check` en verde (665 tests en Node, 98 en Angular, los mismos pesos). Detalle en el informe de la fase 11, «Arreglos tras publicar». El CI de la rama, en verde (run 51177973849: 230 e2e y 10 comparaciones visuales). Las fases 12 y 13 tocan los mismos archivos (`engine.ts` y `verify-pages.mjs`): conviene que traigan `main` a su rama cuanto antes.
- 23-12-2026 · Publicada la **1.2.1** en torno.ivanchesa.com (etiqueta `v1.2.1` sobre `319a2ca`), con el CI de `main` (run 51180754427), staging (run 51182529687) y producción (run 51285557354) en verde. La publicación se quedó a medias la noche del 22, al cerrarse la app, y se retomó por la mañana. En la web de verdad, «Grabar» ya no se pierde al salir del reposo (30 intentos), y la comprobación nueva del despliegue hizo falta en los dos: faltaban archivos por llegar en la primera vuelta y la segunda salió entera. Detalle en el informe de la fase 11, «Arreglos tras publicar».

### Fase 12, canciones: entrega 12.a (bloque H) · 2026-12-23 · parada prevista: Iván escucha las canciones

Encargo de la sesión de estrategia: «Haz la entrega 12.a del BLOQUE H (fase 12, canciones) en modo autónomo […] Para al terminarla: Iván tiene que escuchar las canciones.» Rama `fase-12-canciones`, solo en local: sin fusionar, sin push y sin etiqueta. Informe: `docs/informes/fase-12.md`.

**Hecho.**
- **Seis canciones** de 1:39 a 2:12, por síntesis propia y deterministas (`src/app/audio/synth/songs/`): CANDIL, RONDA y RIBERA, originales; y el Preludio en do mayor de Bach, «Para Elisa» de Beethoven y la «Gymnopédie n.º 1» de Satie, con arreglo propio y las ediciones consultadas en `docs/FUENTES.md`.
- **El motor que las toca:** partitura en texto, interpretación, 22 instrumentos nuevos, batería, ambientes, sala, mesa de mezclas y acabado con la sonoridad y el pico medidos.
- **Los WAV,** con `npm run export:songs`, en `torno-canciones\`, fuera del repo, con un `LEEME.md`.
- En la web no cambia nada todavía: conectarlas al instrumento es la 12.b.

**Métricas:** de −15,3 a −18,0 LUFS y −1,2 dBTP de pico como mucho · 880 tests de Node, las seis canciones enteras y 98 tests de Angular, con el 98,68 % de sentencias y el 95,09 % de ramas cubiertas · la misma huella en Windows, Linux, Chromium y WebKit · 85,3 kB de código, fuera de la web por ahora (JS inicial, sin cambios) · un render a 48 kHz, de 5,0 a 12,6 s de procesador

**Desviaciones** (informe, §4): el render en `synth.worker` y el aviso de carga pasan a la 12.b, con los mensajes nuevos del protocolo; el Preludio dura 2:12, doce segundos más de los dos minutos, porque va entero; a «Para Elisa» le falta el segundo episodio y la Gymnopédie no repite; y `npm test` tiene una parte nueva, `test:songs`, sin cobertura.

**Segunda opinión sobre la música** (otro subagente, como si fuera un productor): de sus dos primeras rondas salen los arreglos nuevos de RONDA, RIBERA, «Para Elisa» y la Gymnopédie. En la tercera da por resueltos sus ocho puntos y dice que sí a las seis. Trabaja con medidas, como yo: oírlas de verdad le toca a Iván.

**Revisión del subagente** (`docs/revisiones/fase-12.md`): CAMBIOS NECESARIOS, sin Bloqueantes. El Importante (el vibrato de la ocarina y la flauta se aceleraba según avanzaba la canción), los ocho Menores y las tres Sugerencias, corregidos (informe, «Respuesta a la revisión»). Segunda pasada: APROBADA CON CAMBIOS MENORES, con un Menor (el volumen no seguía los finales estirados) y una Sugerencia, también corregidos.

**Para Iván** (`docs/PENDIENTES.md`, «Fase 12»):
- **Escuchar las seis** y decir cuáles se quedan y qué cambiarías.
- **El Preludio:** ¿entero o recortado?

**Para la sesión de estrategia, antes de la 12.b:** en un móvil, una canción tardaría entre 19 y 46 s en estar lista (medido con la CPU frenada ×4). La propuesta es que empiece a sonar en cuanto estén los primeros segundos (informe, §10). Y traer `main` a la rama, que ya va por la 1.2.1 y cambia `audio/engine/engine.ts`.

### Bloque H, fase 12 (canciones): entregas 12.b a 12.h · 2026-12-24 · terminado, parada antes de fusionar

Encargo de la sesión de estrategia: «Sigue con el resto del bloque H y para antes de fusionar.» Iván aprobó las canciones dos veces: el 23-12, la primera versión («Se quedan todas»), y el 24-12, la que lleva la rama («Todas las nuevas», sobre los WAV exportados el 23-12 a las 13:21). Rama `fase-12-canciones`, solo en local: sin fusionar, sin push y sin etiqueta. Lleva dentro la 1.2.1 (`548cf0a`). Informe: `docs/informes/fase-12.md`; cómo funciona por dentro, `docs/AUDIO.md` §9.

**Hecho.**
- **«Poner una canción»,** junto a la barra de vistas, y el menú CANCIÓN, el primero: las seis incluidas y «Tu archivo». Con dos toques suena; el disco la arrastra, el brazo la filtra y el dial del tempo la mueve con los bucles. También con el teclado, en el plato HTML y sin WebGL.
- **El motor:** una pista aparte de las capas, sin reloj propio (en diez minutos girando el tempo no se separa de los bucles ni una muestra). Las incluidas se renderizan por orden y suenan mientras tanto.
- **El archivo propio:** MP3, WAV, M4A u OGG de hasta seis minutos, leído en el equipo, sin una petición de red y decodificado por partes para no agotar la memoria. El tempo se marca con pulsaciones, y «MARCAR EL 1» lo cuadra y lo afina.
- **Las sesiones:** la canción va en el `.torno` (de un archivo, solo sus datos), en el autoguardado y, si se pide, en la mezcla exportada, que ahora sale por trozos. Los `.torno` de la 1.1 y la 1.2 se abren igual.
- **Los textos,** la guía, las preguntas, la ficha técnica y el README, con `reviewed: false`.

**Métricas:** una incluida se oye a los 0,32 s del toque · un archivo de seis minutos, abierto en 1,0–2,4 s con 126–188 MB más en la página en el peor momento · CPU del núcleo con cuatro capas y canción, 168–182× (sin ella, 204–233×) · JS inicial de `/`, 329,1 kB (avisa en 330) · primera visita, 540 kB sin el 3D y 1,43 MB con él (límite, 1,5) · 1170 tests en Node (seis, con las canciones enteras) + 166 en Angular · los 295 e2e en verde (11 saltados a propósito)

**Desviaciones** (informe, §4): el archivo se decodifica por partes, no entero; «MARCAR TEMPO» sale también en CANCIÓN; la mezcla con canción, 8 minutos como mucho; y un caso extremo, abrir un archivo de seis minutos con las cuatro capas y su deshacer llenos, pasa un momento del pico de memoria de PLAN §5 (hasta +362 MB, medidos; autoguardar esas mismas capas ya llegaba a +436 en la 1.2.1). No se ha subido ningún presupuesto.

**Revisión independiente** (`docs/revisiones/fase-12.md`): dos revisores, cada uno con su parte. 0 Bloqueantes, 5 Importantes, 16 Menores y 11 Sugerencias: todos resueltos; el de la licencia de la música, con la decisión de Iván del 24-12: con la MIT («Déjalos libres»). Un tercero ha mirado los arreglos en dos vueltas y ha encontrado otros 2 Importantes, 4 Menores y 8 Sugerencias, también resueltos. Veredicto final: APROBADA CON CAMBIOS MENORES, y los cambios, hechos.

**Para Iván** (`docs/PENDIENTES.md`, «Fase 12»):
- ~~El OK para fusionar.~~ Publicada el 26-12 junto con la fase 13, como 1.3.0 (lo decidió Iván el 23-12).
- **Probarla en un iPhone o un Mac con Safari y en un Android:** es lo único que aquí no se puede comprobar.
- **Los textos nuevos,** y si los créditos de las tres originales, «de Torno», le valen.

**Para la sesión de estrategia:** las propuestas del informe (§10). Y el primer CI de la rama fallará a propósito: las ocho referencias visuales que cambian las tiene que escribir él.

### Fase 13, mejoras (bloque I) · 2026-12-24 · en la 1.3.0, junto con la fase 12

Encargo de la sesión de estrategia: «Haz el BLOQUE I (fase 13, mejoras) en modo autónomo […] Para antes de fusionar y avísame.» Rama `fase-13-mejoras`, solo en local y en su propio worktree (`../torno-fase-13`): sin fusionar, sin push y sin etiqueta. Informe: `docs/informes/fase-13.md`. Al fusionar, su fila en «Fases».

**Hecho.**
- **«Tu primer bucle»** (13.a): una guía de cinco pasos para la primera visita, en su propia fila debajo del aparato. Avanza sola con el gesto (ratón, dedo o teclado), señala el control, se salta, se cierra y no vuelve; se relanza en «Atajos». Nunca suena nada por su cuenta.
- **El aparato, más nítido** (13.b): cantos lisos a cualquier densidad y también a pantalla completa, hasta en un 5K, donde se pinta por franjas para no pasar de la memoria de §5; el vinilo, igual de negro en el móvil; el estado, legible en la pantalla del aparato con «Controles»; las imágenes de detalle, renderizadas de cerca.
- **Instalable y sin conexión** (13.c). La condición de parada del plan no se ha dado: el HTML sale siempre de la red y todo lo demás lleva el hash en el nombre, así que una publicación llega a la primera. Probado con cuatro publicaciones seguidas de builds de verdad, incluida la vuelta a la 1.2.
- **Accesibilidad** (13.d): las etiquetas de los iconos se cierran con Escape y aguantan el puntero; los temas de contraste de Windows, con todo a la vista.
- **Cabos sueltos** (13.e): puertos del e2e por variable de entorno, imágenes con hash en el nombre, `verify-pages` comparándolas con el build, y §9 al día.
- De paso, un fallo que ya estaba publicado: en el plato HTML, con el dedo, los diales de las capas se soltaban solos a los 22 px.

**Métricas:** 732 tests en Node + 118 en Angular · 276 e2e en verde (18 saltados a propósito) · JS inicial de `/` 328,7 kB (328,6 en `main`; el aviso salta en 330) · chunk 3D 674 kB (669,1) · primera visita 541,6 kB sin el 3D (536,4) y 1,39 MB con él · VRAM en alto 49,9 MB a 1× (47,5), 68,5 a 1,5× y 94,5 a 2× (≤ 96), con 3 MB del entorno que el panel no contaba y que van sumados en las dos versiones; a pantalla completa, 95,9 como mucho · 144 fps en los nueve casos de densidad y nivel, y de 139 a 144 a pantalla completa · sin conexión, 39 archivos y 1,63 MB, que se bajan al tocar · Lighthouse móvil en este equipo, `/`: 95 · 100 · 100 con LCP de 2,50 s (`main`, en el mismo rato, 2,50); por HTTP/2, como en producción, 1,95 s (1,98).

**Desviaciones** (informe, §4): en el móvil, «Controles» ya no enseña el aparato entero; a pantalla completa, en una pantalla grande, el aparato se pinta por franjas (solo se pasa de la memoria un 4K al 100 % en el nivel bajo: 50,6 MB, para 48); el diagrama de las capas no necesitaba cambios con «Marfil»; `session.store.ts` tiene un método más.

**Revisión independiente** (`docs/revisiones/fase-13.md`), en cuatro rondas y sin Bloqueantes en ninguna:
- **La primera:** CAMBIOS NECESARIOS. El Importante (en la primera visita, la página saltaba al llegar el 3D), los 3 Menores y las 3 Sugerencias, corregidos.
- **La segunda,** de los arreglos: APROBADA CON CAMBIOS MENORES. Sus 3 Menores, corregidos: de ahí salen las franjas, en lugar de un filtro que emborronaba, y que la prueba en el iPhone sea condición.
- **La tercera,** de las franjas: APROBADA CON CAMBIOS MENORES. Sus 3 Menores y la Sugerencia, corregidos: en un 4K, bajar de nivel ya no va peor, y la memoria cuenta esos 3 MB.
- **La cuarta,** solo de «Controles»: APROBADA CON CAMBIOS MENORES. Sus 2 Menores y la Sugerencia, corregidos.

**La sesión de estrategia probó el build en el navegador** el 24-12: bien, salvo «Controles» en el escritorio, donde el lienzo cortaba la carcasa al lado del titular. Corregido: el aparato sale entero y la letra del estado, más alta que con el corte (11,7 px a 1440; 4,5 en la 1.2.1).

**Las dos fases, juntas** (24-12). La rama de la 12 está traída a esta, con nueve conflictos resueltos. Las seis canciones salen idénticas a las que aprobó Iván. Al juntarlas se han corregido dos cosas: la guía no contaba con una canción puesta, y la etiqueta de «Pantalla completa» tapaba dos botones en ventanas estrechas. Primera visita, 546 kB sin el 3D y 1,47 MB con él (el límite, 1,5). `npm run check` en verde; el e2e entero, 342 pasan y 19 se saltan a propósito.

**Para Iván** (`docs/PENDIENTES.md`, «Fase 13»):
- ~~El OK para publicar la 1.3.0,~~ con las dos fases: dado y publicada el 26-12 (abajo).
- **Los textos nuevos** (`reviewed: false`): la guía, el aviso de versión nueva y dos preguntas de la portada.
- **En tus móviles**, las pruebas 27 a 29, la 30 en un Android, los fps y otra vez la 20.
- ~~Aparte, y ya pasaba: a pantalla completa no se ven la chuleta de «Atajos» ni los avisos.~~ Arreglado el 27-12 y publicado en la 1.3.1 (abajo).

- 26-12-2026 · Publicada la **1.3.0** en torno.ivanchesa.com, con las fases 12 y 13 (fusión y etiqueta `v1.3.0` en `36f43ed`). Dos OK de Iván: «Sí, súbela a pruebas», para `main` y la vista previa, y «Bien, publícala», a la pregunta «¿Cómo ha ido la prueba en el iPhone?», para la etiqueta. En verde, el CI de `main` (run 51990929477), staging (run 51992821448) y producción (run 51998918451); lo que sirve la web es, byte a byte, el build que probó el CI. Por el camino, el CI de la rama paró tres cosas que no eran de la web: las referencias visuales y dos pruebas del 3D que no cabían en su tiempo. Detalle en el informe de la fase 13, §6.
- 27-12-2026 · Arreglado, con el OK de Iván («Sí, arréglalo», 26-12), que a pantalla completa no se vieran los avisos ni la chuleta de «Atajos», en la rama `fix/avisos-pantalla-completa` (desde `7cacf01`), **sin fusionar ni publicar**. A pantalla completa va ahora el bloque entero del instrumento, con sus avisos, y no solo el marco (`1f0b0ab`): salen en una hoja que no mueve nada ni pisa el aparato (salvo en una ventana tan baja que él solo ya no cabe), y las regiones vivas son las mismas. Una revisión independiente encontró seis cosas, sin Bloqueantes; las seis, corregidas (`a661e80`). Siete e2e nuevos, que fallan con la 1.3.0 (`3d5e89f` y `7fe40ef`). `npm run check` en verde (1236 Node, 6 canciones, 193 Angular) y el e2e entero también (350 pasan, 26 se saltan a propósito). El JS inicial no crece (329,1 kB en `/`); la primera visita con el 3D, 1,47 MB (7 kB más). Fuera de la pantalla completa, idéntico píxel a píxel a la 1.3.0. Detalle en el informe de la fase 13, «Arreglo tras publicar». Falta el OK para la 1.3.1.
- 27-12-2026 · Publicada la **1.3.1** en torno.ivanchesa.com, con el arreglo de los avisos y «Atajos» a pantalla completa (fusión y etiqueta `v1.3.1` en `da84a92`). OK de Iván: «Si pasan las pruebas, publica la 1.3.1». Repetido por la sesión de estrategia antes de fusionar: `npm run check` por partes, en verde, y el e2e entero, 350 en verde (seis fallaron a la primera con el equipo al 100 % y pasaron al repetirlas). En verde también el CI de `main` (run 52029034108), staging (run 52031233843) y producción (run 52031441875). Probado a pantalla completa en local, en la vista previa y en producción, en 1440×900, 844×390 y 390×844.
- 27-12-2026 · Publicada la **1.3.2** en torno.ivanchesa.com, la versión estable con los fallos conocidos arreglados (fusión y etiqueta `v1.3.2` en `f26e593`). Encargo y OK de Iván: «arregla tu los fallos estos los subes y dejamos una version final acabada y estable». Lo ha programado la sesión de estrategia, por petición suya. Son cuatro:
  - **El chasquido al sobregrabar** una capa más corta que la toma: la copia que crece se cruza con su continuación en la junta (10 ms). El salto en la vuelta pasa de 0,29 a menos de 0,01, también en reverso (`6c23621`).
  - **La canción que volvía al principio** al parar y seguir antes de que llegara la primera toma sobre un archivo sin tempo: la línea de tiempo va a donde suena (`6c23621`).
  - **La portada entre 860 y 1023 px:** las dos columnas, arriba. Con la CPU frenada ×4, alternando los dos builds: más de 0,05 en 4 de 48 cargas con la 1.3.1 y en ninguna de 48 ahora (`ce85470`).
  - **El foco en la página** al contestar un aviso: pasa a «Reproducir», y con el ratón o el dedo no desplaza la página (`75a9f55`).
  - Comprobado: 1239 pruebas de Node, 6 de canciones, 193 de Angular y 350 e2e, en verde; CI de `main` (run 52130973650), staging (run 52133213299) y producción (run 52133439406), también. El *worker* de exportación queda en 59.965 bytes de 60.000: lo próximo que se añada al núcleo tendrá que quitar algo antes.
