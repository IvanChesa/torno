# Informe: Fase 10 (tono claro)

- **Rama:** `fase-10-tono-claro`
- **Fecha:** 2026-12-03
- **Estado:** en curso

## 0. Plan de la fase

**Encargo** (sesión de estrategia, de parte de Iván, 03-12): «cambia todo el tono visual a uno más claro, ahora parece caca». Sin nadie al otro lado: se decide con criterio y se deja escrito por qué. Nada funcional cambia (ni el audio, ni los controles, ni los atajos, ni las URL). **Sin fusionar en `main`, sin push y sin etiqueta:** la rama queda lista y aquí se propone la versión y su entrada del CHANGELOG.

**Límites:** ni la paleta de TAPE (un fondo que se lea como marfil con acentos cobalto) ni sus tipografías; las reglas permanentes del `CLAUDE.md` (AA medido, `prefers-reduced-motion`, presupuestos, español de España); sin dependencias nuevas ni fuentes descargadas (nada de `impeccable font-fetch`).

**Entregas en la rama:**
1. **10.a · El antes.** `scripts/capture-tone.mjs`: capturas con el foco puesto con el tabulador, a 1440, 375 y 320, de la portada, el instrumento 3D, el plato HTML, «Sobre el proyecto», los créditos y la 404, más las dos páginas enteras. Salen del build estático servido como en Cloudflare Pages (`scripts/serve-pages.mjs`) y en `?captura=1`. En `docs/informes/img/fase-10/antes/`.
2. **10.b · Lo que no depende de la dirección.** El tono de la web y el del aparato dejan de compartir tokens: las agujas, los iconos de las teclas y los rótulos del plato tienen hoy el color del fondo de la página (`--color-bg`), y con un fondo claro se volverían claros sobre el latón. Tokens nuevos del instrumento (`--instrument-ink`, `--instrument-led-pending`, `--instrument-focus`) y un foco propio sobre el barro del plato. `palette.ts` y su test, los pares de `scripts/contrast.mjs` y `color-scheme: light`.
3. **10.c · Tres direcciones claras**, como prototipo en tokens y escena, con capturas a 1440 y 375 de la portada con el instrumento y de «Sobre el proyecto» (`docs/informes/img/fase-10/direcciones/`):
   - **A «Hoja de olivo»:** el olivar de día. Fondo verde gris muy claro, tinta oliva casi negra y la acción en barro. Es la que más se parece a la «Barro» de ahora.
   - **B «Yeso»:** la placa de escayola del alfarero, donde se deja el barro. Fondo de piedra clara casi neutro, tinta de barro casi negra y la acción en el oliva del esmalte del disco. El aparato es lo único cálido de la página.
   - **C «Cierzo»:** el cielo limpio después del cierzo. Fondo gris frío y claro, tinta casi negra y la acción en barro. Es la que más separa la figura del fondo.

   Se elige una y se justifica con cuatro criterios: el contraste (AA medido en todos los textos y controles), que el aparato 3D se lea bien sobre el fondo nuevo, la identidad «barro y latón» (el aparato de terracota y latón, con más luz) y que no sea genérica (con `taste-skill`).
4. **10.d · La dirección elegida, en todas partes:**
   - los tokens de `src/styles/tokens.css` y todas las páginas y componentes;
   - la escena 3D: luces, sombra de contacto, exposición y, si hace falta, materiales, para que el barro y el latón luzcan sobre el fondo claro;
   - el instrumento HTML (fases 2 y 5.b) y los estados de foco, error y aviso;
   - los pósteres del escenario, la imagen para redes (y su texto alternativo), `theme-color` y el favicon (no hay manifiesto);
   - la hoja de contactos de `scripts/capture.mjs` y el contexto de `scripts/render-poster.mjs`, que hoy fijan el oscuro;
   - las capturas y el GIF del README;
   - las referencias visuales de Linux de `e2e/visual.spec.ts`, que cambian todas: se borran y las regenera el CI, como dice su procedimiento.
5. **10.e · El después:** las mismas capturas que en 10.a (`docs/informes/img/fase-10/despues/`), la tabla de contraste medida y `docs/DISENO.md` con la dirección nueva, su tabla y por qué se deja la «Barro» oscura.
6. **10.f · Cierre:** `npm run check`, `npm run e2e` y Lighthouse contra `main`, revisión independiente (`docs/revisiones/fase-10.md`), sus correcciones, la línea del `DIARIO.md` y la propuesta de versión y de CHANGELOG. Sin fusión, sin push y sin etiqueta.

**Riesgos:**
- **Los pósteres y la imagen para redes llevan el fondo dentro:** el lienzo 3D es transparente y los pósteres son capturas suyas, con el fondo de la página detrás. Hay que volver a generarlos, o el escenario parpadearía del póster viejo al 3D.
- **El foco sobre el barro:** un anillo oscuro, bueno sobre el fondo claro, no se ve sobre el plato de terracota del instrumento HTML. Hace falta un foco propio del plato que pase 3:1 sobre los dos.
- **La regresión visual cambia entera:** las 14 referencias de Linux solo las regenera el CI, y la rama no se sube. Quedan borradas, con la instrucción para el primer CI.
- **La ficha de Torno en ivanchesa.com** (`../ivan-chesa.es`, `tokens-torno.css`) usa la paleta oscura. No se toca (regla permanente): queda como pendiente para la sesión de estrategia.

**Skills:** se apuntan en «Skills usadas» con su versión y con lo que cambió gracias a cada una: `taste-skill`, `impeccable`, `web-design-guidelines`, `threejs-lighting`, `threejs-materials`, `threejs-performance`, `60fps-animation`, `accessible-animation`, `webapp-testing`, `frontend-design`, `modern-web-guidance`, `design:design-critique`, `design:accessibility-review`, `dataviz` (el diagrama de las capas codifica las cuatro capas con color) y `ui-ux-pro-max` (leída y ejecutada desde `../ivan-chesa.es/.claude/skills/`, sin copiarla).
