# Pendientes

Decisiones y tareas que dependen de Iván. Claude Code añade aquí cada `TODO(ivan):`.

## Ya hecho
- [x] Proyecto: instrumento de bucles en 3D inspirado en TAPE, con paridad completa y mejoras (24-10).
- [x] Nombre y carpeta: **Torno** (`torno`) (24-10; antes «Bucle»).
- [x] Forma de trabajar: una sesión planifica y revisa; Claude Code (Opus 5.5) programa (24-10).
- [x] Dirección visual: **B «Barro»** (24-10).

## Antes del bloque B (fase 4)
- [x] Repo en GitHub: `IvanChesa/torno`, público; se conecta en el bloque A (24-10).
- [x] GitHub CLI instalado y `gh auth login` hecho (comprobado el 26-10).
- [x] ~~Staging en cPanel (subdominio, contraseña, FTP y sus 4 secrets)~~: ya no hace falta. Desde el 27-10, el hosting es **Cloudflare Pages** (PLAN D19).
- [x] **Secrets de Cloudflare en `IvanChesa/torno`** (para la entrega 4.b), como en tierra-luna-sol: puestos el 27-10 (`gh secret list`). Desde la carpeta `torno` (cada orden pide el valor, que no se ve):
  - `gh secret set CLOUDFLARE_API_TOKEN`: un token con **solo** «Account → Cloudflare Pages → Edit». Vale el mismo de tierra-luna-sol si está limitado a tu cuenta y no a un proyecto;
  - `gh secret set CLOUDFLARE_ACCOUNT_ID`: el *Account ID*, que sale en la columna derecha de la página de inicio de tu cuenta de Cloudflare.

  El proyecto `torno` lo crea el propio despliegue si no existe. Con los secrets, cada push a `main` con el CI en verde se publica en `staging.torno.pages.dev`.
- [ ] (Opcional) Proteger la vista previa con Cloudflare Access (Pages → `torno` → Settings). Por defecto queda pública con `noindex`, porque el repo ya es público.
- [ ] Conseguir un iPhone para probar (aunque sea prestado) y tener a mano unos auriculares, mejor con cable.

## Decisiones
- [x] **Subdominio definitivo:** `torno.ivanchesa.com` (31-10: la web de Iván pasa a ivanchesa.com y el .es se deja caducar). El código lo cambia la fase 7 en `src/app/core/site.config.ts`.
- [x] **Autoguardado local** (D16): activado por defecto, visible y borrable (sin cambios de Iván antes del bloque A).
- [x] **Licencia del código: MIT** (Iván, 04-11). Cubre el código; la marca «Torno», los textos de la web y las imágenes quedan fuera, y el README lo dice. La pone la fase 9.
- [x] `@lhci/cli` en el CI (fase 8): aprobado (01-11). Y el tope de la primera visita sin el 3D, a 650 kB en bruto (01-11).
- [x] **Autoguardado con el panel de recuperar sin contestar** (revisión de la fase 2, #21): **segundo hueco** (decisión de Iván, 26-10; PLAN §4.8). Se implementa al empezar el bloque B (`docs/revisiones/bloque-A.md`, #3).
- [ ] **Micrófono entre tomas** (si las pruebas del móvil lo piden; sus cifras, en la fase 8): mantenerlo abierto durante una «sesión de grabación» o recalibrar cada toma con la cuenta previa (informe de la fase 2, §10, propuesta 1).
- [x] **Indexación en el lanzamiento (fase 9): sí** (decisión de Iván, 05-11; revisión del bloque F). Hasta entonces todas las páginas llevan `noindex` (`indexable: false` en `src/app/core/site.config.ts`); al lanzar se pone a `true` y solo la 404 sigue con `noindex`. Solo se indexa `torno.ivanchesa.com`: `torno.pages.dev` y las vistas previas siguen con `noindex`.
- [x] **Precargar ALFAR al acercarse al instrumento** (revisión del bloque B, fase 4, #1): hecha al empezar el bloque C (30-10). En el escritorio, la primera reproducción en frío baja de 200–272 ms a 68–93 ms; la prueba 1 del móvil da la cifra de antes y la de después.
- [x] **Las dos PR de Dependabot:** la #1 (wrangler 4.152.0) fusionada con su CI en verde (30-10); la #2 (`@types/node` 26), cerrada.
- [x] **El autoguardado con los dos huecos ofrecidos** (informe de la fase 6, §10, propuesta 1): **aceptada** en la revisión del bloque C (01-11). Lo que se toca espera a que se conteste el panel, y el panel tiene que verse siempre; ya está en PLAN §4.8.
- [x] **Las zonas táctiles a 320 px de ancho** (revisión de la fase 6, #13): resuelto en la fase 8 sin encoger nada. Las zonas de 44 px que se pisaban (la capa 1 y el volumen, unos 4 px) se apartan lo que les sobra sin dejar de cubrir su pieza (menos de 4 px cada una), con test en Node y e2e a 320 y 360 px. Ninguna baja de 44 × 44 px.
- [x] **El rendimiento de `/` en Lighthouse móvil** (criterio de la fase 7; PageSpeed Insights daba 70–72, por el TBT de la llegada del 3D): la sesión de plan aprueba la **propuesta 2b** el 03-11 (Iván: «Continúa»). Desde la fase 8, el 3D llega con el primer gesto en la página o con la página quieta, y la generación del aparato va troceada (2c, en parte). Lighthouse en local: `/` de 87–90 a 98–99. Las cifras, en el informe de la fase 8.
- [x] **Cómo llega el 3D (propuesta 2b, fase 8): se queda así** (Iván, 05-11: las pruebas del móvil, incluida la 16, «bien están»). Hasta el primer gesto (mover el ratón, tocar o desplazar la página, o una tecla) se ve el póster, que es un render del mismo aparato; sin ningún gesto, el 3D llega cuando la página lleva 6 s quieta. Si no te gusta, se deshace en un solo sitio: el disparador del `@defer` del instrumento en `src/app/pages/home/home-page.ts` (y `QUIET_MS` en `src/app/core/page-presence.ts`).
- [x] **El peso de la primera visita sin el 3D:** tope a 650 kB en bruto (Iván, 01-11). Desde la fase 8 lo comprueban `check-bundles` y un e2e.
- [x] **El espejo de la pantalla: opción B** (Iván, 05-11, con las pruebas del móvil: «bien están») (informe de la fase 6, §10, propuesta 2; decidido con la maqueta de la fase 7). En el escritorio, una lectura pequeña en la esquina de la caja del 3D; en el móvil, encima, como antes. Capturas de las dos opciones: `docs/informes/img/fase-7/maqueta-espejo-{a,b}-*.png`. Volver a la A es cambiar solo el CSS del escenario.

## Revisiones y pruebas de Iván
- [ ] Ver `docs/DISENO.md` y las capturas de la fase 0 (`docs/informes/img/fase-0/`): paleta «Barro», Fraunces con el eje SOFT y Geist Mono (revisión del bloque 0).
- [x] **Escuchar los 12 sonidos y 3 combinaciones** (`npm run demo:sounds`): Iván los ha escuchado y «suenan bien», sin cambios (26-10).
- [x] **Pruebas en el móvil** en la vista previa (`https://staging.torno.pages.dev/?diagnostico=1`), con la lista de `docs/PRUEBAS-MOVIL.md`: **Iván, 30-10: probado en el móvil, funciona bien; sin cifras ni informe del panel.** Con eso empieza la entrega 5.b (decisión de Iván del 30-10). Las cifras pasan a la fase 8 (abajo).
- [x] **Diseño del instrumento aprobado (parada de la fase 5.a).** Iván lo aprueba tal cual el 30-10, con la maqueta de `https://fase-5-modelo-3d.torno.pages.dev/?maqueta=1` (informe de la fase 5, §2 y §10):
  1. la **distribución redonda** (el aparato como un torno de alfarero visto desde arriba);
  2. la variante **Terracota**;
  3. el mapeo de tonos **Neutral**;
  4. el **instrumento HTML** como plato redondo con la pantalla encima (`docs/informes/img/fase-5/propuesta-html-*.png`).

  Con las pruebas del móvil, empieza la 5.b.
- [x] **Tocar el 3D en el móvil** (fase 6; Iván, 05-11, con las pruebas del móvil: «bien están»): en la vista previa de la rama (`https://fase-6-interaccion.torno.pages.dev`) o, tras la fusión, en staging. Diales, disco y brazo con el dedo, y desplazar la página por encima del aparato.
- [x] **Los textos de la web, revisados y aprobados tal cual** (Iván, 05-11: «bien están»; la lista, en el informe de la fase 7, §9). En el lanzamiento, `reviewed: true` en todos los `*.content.ts` (paso 2 de la fase 9).
- [x] **Visto bueno final en el móvil y en el iPhone** (fase 8; Iván, 05-11: las pruebas 1 a 26, «bien están»). **Sin cifras ni informe del panel**, como el 30-10. La ficha técnica publica solo lo medido en el escritorio y, por decisión de Iván (05-11), deja de decir «En el móvil, pendiente de medir» (paso 2 de la fase 9). Las cifras que no llegaron, solo como registro (no bloquean nada):
  - el **primer sonido en frío con la precarga** (prueba 1, con la cifra de antes y la de después). En la fase 8 también se mide en la primera visita real, por red y con la pestaña visible, además de en local. La sesión de plan vio 803 ms en el escritorio, pero con la pestaña en segundo plano: no es una cifra fiable. **Medido en la fase 8** (03-11), por red y en una visita nueva, en el escritorio: 205–225 ms (el reparto, en el informe de la fase 8, §6);
  - **calibrar la latencia y grabar varias tomas seguidas** con auriculares (pruebas 5 y 7), para ver si quedan alineadas entre sí. En Chromium, la latencia del camino del micrófono cambia en cada apertura de la pista (12–21 ms medidos en un retorno; informe de la fase 2, §10, propuesta 1);
  - una de **5 min con las 4 capas largas** (tomas de 30–60 s) y el autoguardado activo, girando diales: sin cortes en el audio (prueba 10; revisión de la fase 2, #6).
  - los **FPS del 3D** en el móvil, con el panel «Escena 3D» de `?diagnostico=1` y su botón «Medir 5 s» (prueba 15). PLAN §5 pide 30 o más en un móvil de gama media, en calidad baja y tocando (revisión de la fase 5, #5).

## Fase 9: lo que falta para lanzar (en este orden)
Hecho el 04-11 (informe de la fase 9): la licencia MIT, el README, el CHANGELOG, la ficha técnica y el flujo de producción (`.github/workflows/production.yml`), probado en seco tras la fusión (informe de la fase 9, «Tras la fusión»). `package.json` ya está en 1.0.0. Desde el 05-11 (tus pruebas del móvil, los textos y las decisiones, hechos), lo que queda solo depende de ivanchesa.com:

1. [x] **Iván: ivanchesa.com en Cloudflare** (responde desde el 09-11) (comprado en Cloudflare Registrar y con su zona en la misma cuenta; lo lleva la sesión de ivanchesa.com). Comprobar que responde: `curl -sI https://ivanchesa.com/`.
2. [x] **Iván: las pruebas del móvil y del iPhone** (`docs/PRUEBAS-MOVIL.md`, pruebas 1 a 26): «bien están» (05-11), sin cifras. Los textos de la web, aprobados tal cual el mismo día. **Claude, junto al paso 4** (hecho el 06-11, `8eaa07b` y `506c7dc`, fusionado en `088dc55`):
   - `reviewed: true` en todos los `*.content.ts` (y en sus tests, si alguno lo comprueba);
   - **fuera lo del móvil** (Iván, 05-11): quitar «En el móvil, pendiente de medir.» de las tres filas de la ficha técnica (`src/app/features/product/spec-sheet.content.ts`: el primer toque, la latencia de salida y el 3D) y del comentario de cabecera, y la frase «Las del móvil, pendientes de las pruebas en dispositivos reales…» del README (§ Cifras medidas). Cada fila sigue diciendo dónde se midió (el PC de desarrollo). Cambia la captura `seccion-ficha-*`: se borra su referencia y se sube la que genere el CI, como en la fase 9.
3. [x] **Claude: los enlaces legales y de contacto** (09-11: las cinco dan 200 sin redirigir; sin cambios en `site.config.ts`) de `site.config.ts`, con `curl`; las cinco tienen que dar 200 (o una redirección a una página que dé 200):
   ```bash
   for u in https://ivanchesa.com https://ivanchesa.com/contacto/ https://ivanchesa.com/aviso-legal/ https://ivanchesa.com/privacidad/ https://ivanchesa.com/cookies/; do curl -sSIL -o /dev/null -w "%{http_code} $u\n" "$u"; done
   ```
   Si una URL es otra en la web nueva, se cambia solo en `src/app/core/site.config.ts`.
4. [x] **Claude: `indexable: true`** (hecho el 06-11, `8628d8e`, fusionado en `088dc55`; staging: `x-robots-tag: noindex`, la portada con `index, follow` y la 404 con `noindex`, y `verify-pages` 64 de 64) en `src/app/core/site.config.ts`, (decisión «Indexación en el lanzamiento», aprobada el 05-11). Con los tests al revés: `src/app/core/site.config.spec.ts` (el «no es indexable hasta el lanzamiento»), `src/app/app.routes.spec.ts` (la portada y `/sobre-el-proyecto` sin `noindex`; la 404, con él) y `e2e/static.spec.ts` (`noindex` solo en la 404). Commit en `main`, el CI y el despliegue en verde, y comprobar staging (`node scripts/verify-pages.mjs https://staging.torno.pages.dev`). Siguen con `noindex` por la cabecera `X-Robots-Tag`: `torno.pages.dev` por la regla de `public/_headers`, y las vistas previas (`staging` y las de cada rama) porque Pages se la pone sola.
5. [x] **Claude: la fecha en `CHANGELOG.md`** (09-11, `01f557d`, CI 42679471015 en verde) (`## [1.0.0] - AAAA-MM-DD`), commit en `main` y CI en verde.
6. [x] **La etiqueta `v1.0.0`** en `7db7fee` (`main`, CI 42680929936 en verde): la puso la sesión de estrategia de ivanchesa.com el 09-11 con el OK de Iván, porque el modo automático de la sesión de Torno deniega el `git push` de una etiqueta (despliegue a producción). `production.yml` (run 42684131629) en verde: publicado en `torno.pages.dev` y `torno.ivanchesa.com`.
   ```bash
   git tag -a v1.0.0 7db7fee -m "Torno 1.0.0"
   git push origin v1.0.0
   ```
   `production.yml` publica el build del CI de ese commit en `torno.pages.dev` (rama `main` de Pages) y lo comprueba. Si falla, se puede repetir a mano: `gh workflow run production.yml -f etiqueta=v1.0.0 -f en_seco=false`.
7. [x] **Iván: `torno.ivanchesa.com`** (hecho el 09-11 por la sesión de ivanchesa.com: el dominio está *Active* en el proyecto `torno` y da 404 hasta que haya un despliegue de producción; una regla de la zona quita las cabeceras `NEL` y `Report-To`, que `verify-pages` no comprueba) en Pages → `torno` → *Custom domains* → *Set up a custom domain* (ya con la versión en producción del paso 6). La zona está en la misma cuenta: el CNAME y el certificado salen solos; esperar a que diga *Active*.
8. [x] **Claude: comprobar producción** en el dominio (09-11): `verify-pages` 31 de 31 en `https://torno.ivanchesa.com` (sin `--build`; el run de producción lo hizo con él); `noindex` 0 en `/` y en `/sobre-el-proyecto`, 1 en `/404`; `torno.pages.dev` sigue con `x-robots-tag: noindex`; Lighthouse móvil, abajo en el diario.
   - `gh workflow run production.yml -f etiqueta=v1.0.0 -f en_seco=false` (vuelve a publicar el mismo build y ahora comprueba también `torno.ivanchesa.com`), o en local `node scripts/verify-pages.mjs https://torno.ivanchesa.com`;
   - Lighthouse móvil contra producción con la misma configuración (probado contra staging el 04-11: 98 · 100 · 100 en una pasada):
     ```bash
     npx lhci collect --url=https://torno.ivanchesa.com/ --url=https://torno.ivanchesa.com/sobre-el-proyecto --start-server-command="" && npx lhci assert
     ```
   - que solo la 404 lleva `noindex`: `curl -s https://torno.ivanchesa.com/ | grep -c noindex` da 0, y `curl -s https://torno.ivanchesa.com/404 | grep -c noindex`, 1 o más.
9. [x] **El repo apunta a producción** (revisión del bloque F, #1 y #2; todo hecho el 09-11):
   - [x] el README, con `https://torno.ivanchesa.com` como enlace principal (staging queda como vista previa) (09-11, `7db7fee`, CI en verde);
   - [x] la *release* «Torno 1.0.0» con la sección 1.0.0 del CHANGELOG, https://github.com/IvanChesa/torno/releases/tag/v1.0.0 (la creó Iván desde su terminal, porque el modo automático de la sesión de Torno la deniega): `gh release create v1.0.0 --verify-tag --title "Torno 1.0.0" --notes-file <la sección>`;
   - [x] el *About* del repo (Iván, con `gh repo edit`): *homepage* `https://torno.ivanchesa.com` y los temas `angular`, `threejs`, `web-audio`, `audioworklet` y `looper` sumados a los que había (`typescript`, `vitest`, `playwright`); la descripción no cambió.
   - [x] la imagen para redes del repo (`public/img/og.jpg`, 1200 × 630), subida en *Settings → Social preview* por la sesión de estrategia; `gh` confirma `usesCustomOpenGraphImage: true`.
10. [x] **La ficha del proyecto en ivanchesa.com** enlaza a `https://torno.ivanchesa.com` («Publicado», «Abrir la aplicación» y «Abrir» en la portada y en «Sobre mí»; fases 15 y 16 de ivanchesa.com, 09-11). Queda la difusión, de Iván.
- [x] **Qué textos quedan fuera de la MIT: la propuesta tal cual** (decisión de Iván, 05-11; revisión de la fase 9, #8, y del bloque F). Fuera, los textos de las páginas (`site.content.ts`, `app.content.ts`, `app.routes.content.ts`, `features/product/*.content.ts` y `pages/**/*.content.ts`); con la MIT, los de la interfaz del instrumento (controles, pantalla, avisos y diagnóstico), que son parte del código. Ya está así en el README y en `NOTICE`.

## Fase 10: tono claro «Yeso» y modelo «Torno» (rama `fase-10-tono-claro`, sin fusionar)
Lo hizo Claude Code el 03-12, por encargo de la sesión de estrategia (Iván: «cambia todo el tono visual a uno más claro» y «dile que haga un nuevo modelo»). Detalle y cifras en `docs/informes/fase-10.md`.
- [ ] TODO(ivan): **aprobar el tono «Yeso» y el modelo «Torno»** (capturas en `docs/informes/img/fase-10/`: `antes/`, `despues/`, `direcciones/` y `modelos/`) y la **versión 1.1.0** (la entrada del CHANGELOG está propuesta en el informe, §10). Fusionar en `main`, el push y la etiqueta `v1.1.0`, solo con su OK.
- [ ] TODO(ivan): revisar el **texto alternativo de la imagen para compartir**, nuevo (`src/app/core/site.content.ts`, `reviewed: false`).
- [ ] TODO(ivan): la **ficha técnica** cambia una cifra, medida otra vez: el peso de la primera visita pasa de «565 kB · 1,37 MB» a «579 kB · 1,39 MB» (los pósteres del modelo nuevo y su código), con el enlace al informe de la fase 10.
- [ ] TODO(ivan): **FPS del modelo nuevo en los móviles de `docs/PRUEBAS-MOVIL.md`** (la prueba 15 otra vez): el nivel bajo pasa de 25 454 a 54 564 triángulos y de 51 a 61 llamadas de dibujo. En el móvil emulado (CPU ×4, GPU del escritorio) no cambia nada, pero eso no mide una GPU de móvil.
- [x] **Primer CI** (el de la rama, 26-12): las nueve referencias visuales de Linux que cambian, escritas por él, miradas y subidas. Lighthouse móvil en el CI (mediana de tres): `/` 99 · 100 · 100 con LCP de 1,86 s y `/sobre-el-proyecto` 99 · 100 · 100 con LCP de 1,83 s.
- [ ] Tras fusionar: volver a subir `public/img/og.jpg` como imagen social del repo (*Settings → Social preview*), que ahora sale con el fondo claro y el modelo nuevo.
- [ ] Para la sesión de estrategia de ivanchesa.com: la **ficha de Torno en ivanchesa.com** (`tokens-torno.css` y su imagen) sigue con la paleta oscura. Desde aquí no se toca.
- [ ] **Lighthouse en local: el LCP de `/` pasa de 2,5 s, también en `main`** (2,61 s en `main` y 2,62 s en la rama, con Chrome 159; en la fase 8, con Chrome 156, 2,0 s). El póster llega en 66–71 ms: lo que pesa es el retraso hasta pintar, de unos 2,07 s en las dos. No es de la fase 10. Hay que mirar el job «Lighthouse (móvil)» del primer CI; si allí también falla, una tarea aparte (informe de la fase 10, §6).
- [ ] Ideas para el backlog (§9 del plan), que no bloquean: el modo de alto contraste (`forced-colors`) en los botones sin borde; etiquetas directas en los anillos del diagrama de las capas (el barro y el esmalte se confunden con protanopía, aunque el orden y la forma de onda los distinguen); el espejo de la pantalla, la masa más oscura del primer pantallazo del móvil, y el foco y la capa elegida, el mismo anillo crema en el plato HTML (ya era así antes de la fase 10).

## Fase 11: rediseño «Marfil» (publicada como v1.2.0 el 22-12)
Lo hizo Claude Code entre el 17-12 y el 22-12, por encargo de la sesión de estrategia (bloque G). Detalle y cifras en `docs/informes/fase-11.md`.
- [x] **«Marfil» y la versión 1.2.0:** el OK de Iván, el 22-12 («Publícalo»). Fusionada en `main` (`44081ae`) y publicada en torno.ivanchesa.com con la etiqueta `v1.2.0`.
- [x] **Las teclas** (revisión de estrategia del 17-12, punto 1): Iván las quiere **juntas en todos los tamaños** (22-12). Hecho: un bloque de 100 mm bajo la pantalla, también en el móvil y en el plato HTML; PLAN §4.7 cambia solo para ellas (informe, D-11.19).
- [ ] TODO(ivan): **los créditos** (revisión de la fase 11, #9). Decían que el diseño era todo nuestro, y desde «Marfil» no es exacto. Ahora, en «Sobre el proyecto» y en el README: «De él vienen la idea de un instrumento de bucles que se toca en la web, la familia de colores y letras y el tipo de aparato. El código, los sonidos, los textos y el modelo 3D de Torno son propios». En el pie: «Inspirado en TAPE, de Ethan. Código, sonidos y modelo 3D propios.» Van con `reviewed: false`: la frase la decides tú.
- [ ] Opcional, para el mismo OK: **el botón de reposo** (revisión, #2). Va en la trasera y desde delante no se ve. Desde la revisión, «Reproducir» despierta el aparato, así que nadie se queda atascado (informe, D-11.22). Si lo quieres a la vista, un icono pequeño impreso en la cubierta, que cambia lo que decidió la revisión de estrategia en su punto 4.
- [ ] TODO(ivan): revisar los **textos nuevos o adaptados** (`reviewed: false`): la portada (`src/app/features/product/*.content.ts` y `pages/home/home.content.ts`), «Sobre el proyecto», la 404, el armazón (`app.content.ts`), la leyenda del plato HTML, el texto alternativo de la imagen para compartir (`site.content.ts`) y el aviso del reposo (`src/app/state/session.content.ts`: «En reposo: pulsa «Reproducir» para volver.»; los demás avisos ya los revisaste).
- [ ] TODO(ivan): la **ficha técnica** cambia dos filas, medidas otra vez: el peso de la primera visita pasa de «579 kB · 1,39 MB» a «536 kB · 1,36 MB», y los 144 fps son ya los del aparato nuevo.
- [ ] TODO(ivan): **FPS del aparato nuevo en los móviles de `docs/PRUEBAS-MOVIL.md`** (la prueba 15): el nivel bajo baja a 28 433 triángulos y 58 llamadas de dibujo (54 564 y 61 en la v1.1). El móvil emulado no mide una GPU de móvil. Y las **teclas juntas** con el dedo de verdad (la prueba 17): la de reproducir, entre las otras dos, mide de 25 a 37 px de ancho según el móvil.
- [x] **Primer CI** (el de la rama): hecho el 22-12. El CI de la rama (run 51155400582) escribió las 14 referencias visuales de Linux; miradas una a una y subidas (`a7a6c5d`).
- [x] **El LCP de `/` en el CI:** 2,03 s (mediana de tres; 2,32 en la primera vuelta), con 2,5 de límite; en local, 2,47. Lo que pesa es el retraso hasta el primer pintado (informe, §6).
- [ ] Tras fusionar: volver a subir `src/images/og.jpg` como imagen social del repo (*Settings → Social preview*).
- [ ] Para la sesión de estrategia de ivanchesa.com: la **ficha de Torno en ivanchesa.com** sigue con la paleta y el aparato de antes. Desde aquí no se toca.
- [x] **Hechas en la fase 13** (rama `fase-13-mejoras`). Ideas para el backlog (§9 del plan), que no bloquean: la letra del estado en la pantalla del 3D (en reposo, «torno» ya se lee en grande; el estado, en la franja de debajo); un encuadre de cerca para `?captura=1`, sin foco, para las imágenes de detalle; el vinilo, más gris en el encuadre del móvil, y el reflejo del cristal sobre «torno» en «Controles», también en el móvil; las etiquetas de los botones de icono, que no se cierran con Escape (WCAG 1.4.13; desde la fase 8); y los bordes del 3D en pantallas a 1,5× o más (Windows al 150 %, por ejemplo): desde la fase 5 el suavizado se apaga a partir de esa densidad (`antialiasFor`, en `scene/quality.ts`) y se ven algo dentados, también en la v1.1. Encenderlo hasta 2× cuesta memoria de vídeo: hay que medirlo antes.

## Fase 12: canciones (rama `fase-12-canciones`; en la 1.3.0)
La hizo Claude Code del 22 al 24-12, por encargo de la sesión de estrategia (bloque H). Detalle y cifras en `docs/informes/fase-12.md`.
- [x] **Las seis canciones, en su versión nueva:** «Todas las nuevas» (Iván, 24-12, tras escuchar los WAV exportados el 23-12 a las 13:21, que son los de la rama). El «Se quedan todas» del 23-12 era para la primera versión (`aaf2c7b`), que después se rehízo en parte. La música queda cerrada: si algo cambia cómo suena una canción antes de fusionar, se para y se dice.
- [x] **El Preludio de Bach:** se queda entero, con sus 2:12 (Iván, 23-12).
- [x] **Cuándo sale:** junto con la fase 13, en una sola versión, la 1.3.0 (Iván, 23-12). **Ya están juntas** en la rama `fase-13-mejoras` (24-12).
- [ ] TODO(ivan): **probar la canción en un iPhone o un Mac con Safari y en un Android.** Aquí no se puede: el WebKit de Playwright en Windows no tiene Web Audio. En la vista previa, que va por HTTPS: poner una incluida; poner un MP3 y un M4A de unos cinco minutos; arrastrar el disco y mover el brazo; grabar encima con auriculares; guardar la sesión y volver a abrirla.
- [ ] TODO(ivan): revisar los **textos nuevos** (`reviewed: false`): «Poner una canción» y su lista (`src/app/features/instrument-common/song-picker.content.ts`), el menú CANCIÓN (`src/app/instrument/song.content.ts`), los avisos (`src/app/state/session.content.ts`), la tecla `0` y el selector de archivos (`src/app/features/instrument-common/instrument-common.content.ts`), la guía, las preguntas y la ficha técnica (`src/app/features/product/*.content.ts`) y los créditos (`src/app/pages/about/about.content.ts`).
- [x] **Los créditos de Candil, Ronda y Ribera: «de Torno», sin nombre de compositor.** «Déjalo como está» (Iván, 26-12). Son tres frases, y no cambian: en «Sobre el proyecto», en las preguntas y en el README.
- [x] **La licencia de Candil, Ronda, Ribera y los doce bucles: la MIT, como el código.** «Déjalos libres» (Iván, 24-12), sabiendo que cualquiera puede usarlos, también para vender. El README y `NOTICE` ya lo dicen.
- [ ] Para la sesión de estrategia: las siete propuestas del informe (§10). Entre ellas, que el autoguardado escriba por trozos (es el mayor pico de memoria de la web, y viene de antes), qué hacer con el sitio del núcleo, que ya casi llena sus 60 kB, si el final de las canciones necesita una versión recta para tocar encima, y tres fallos pequeños para el backlog.

## Fase 13: mejoras (rama `fase-13-mejoras`; en la 1.3.0)
La hizo Claude Code del 22 al 24-12, por encargo de la sesión de estrategia (bloque I). Detalle y cifras en `docs/informes/fase-13.md`.
- [x] **Cuándo sale:** junto con la fase 12, en una sola versión, la 1.3.0 (Iván, 23-12: «Con la 12»).
- [x] **El OK para fusionar y subir las dos a la vista previa:** «Sí, súbela a pruebas» (Iván, 26-12).
- [x] **El OK para publicar la 1.3.0:** «Bien, publícala» (Iván, 26-12), a la pregunta «¿Cómo ha ido la prueba en el iPhone?». Etiqueta `v1.3.0` en `36f43ed`, el commit de la vista previa, y publicada ese mismo día.
- [ ] TODO(ivan): revisar los **textos nuevos** (`reviewed: false`): la guía «Tu primer bucle» (`src/app/features/instrument-common/first-loop.content.ts`), el aviso de versión nueva (`update.content.ts`, en la misma carpeta) y dos preguntas de la portada: «¿Tengo que instalar algo?», ampliada, y «¿Funciona sin conexión?», nueva (`src/app/features/product/faq.content.ts`). Y una cifra de la **ficha técnica**, medida otra vez: el peso de la primera visita pasa de «536 kB · 1,36 MB» a «546 kB · 1,47 MB», con las dos fases.
- [x] **La prueba 30 en el iPhone,** que era la condición para la etiqueta: «Bien, publícala» (Iván, 26-12). Sin fps, modelo ni versión de iOS.
- [ ] TODO(ivan): en tus móviles, las **pruebas 27 a 29** de `docs/PRUEBAS-MOVIL.md` (la guía con el dedo, instalar Torno y abrirlo en modo avión), la 30 en un Android, los fps (la 15) y otra vez la 20 (el vinilo, negro). Hacen falta HTTPS y un móvil de verdad: valen la vista previa o la web publicada.
- [x] **Primer CI** (el de la rama, 26-12): las nueve referencias visuales de Linux que cambian, escritas por él, miradas y subidas. Lighthouse móvil en el CI (mediana de tres): `/` 99 · 100 · 100 con LCP de 1,86 s y `/sobre-el-proyecto` 99 · 100 · 100 con LCP de 1,83 s.
- [x] **A pantalla completa no se veían la chuleta de «Atajos» ni los avisos** (los errores del micrófono, por ejemplo), desde la fase 8. Arreglado el 27-12, con el OK de Iván del 26-12 («Sí, arréglalo»), en la rama `fix/avisos-pantalla-completa`. Detalle en `docs/informes/fase-13.md`, «Arreglo tras publicar».
- [x] **El OK para fusionar y publicar ese arreglo,** como 1.3.1: «Si pasan las pruebas, publica la 1.3.1» (Iván, 27-12).
- [ ] TODO(ivan): en un Android, la prueba 31 de `docs/PRUEBAS-MOVIL.md`.
- [x] **Los fallos conocidos que quedaban** (los tres del informe de la fase 12, §10, 7, y el foco en la página, del informe de la fase 13): arreglados en la 1.3.2, a petición de Iván (27-12: «arregla tu los fallos estos los subes y dejamos una version final acabada y estable»). Detalle en `docs/informes/DIARIO.md`.
