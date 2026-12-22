/**
 * Los pósteres del escenario 3D: capturas del propio motor en `?captura=1`, de la misma proporción
 * que el lienzo, para que el fundido no mueva nada. En el escritorio, 5:4; en el móvil, 1:1 (su
 * encuadre, desde más arriba). Los genera `node scripts/render-poster.mjs`.
 *
 * Va aparte del componente: la portada lo usa en el marcador del `@defer` sin cargar el escenario.
 *
 * El `?v=` es la versión en la que cambió el dibujo: `/img/*` no lleva hash y se guarda un día, en
 * el navegador y en la caché de Cloudflare del dominio. Sin él, la web nueva saldría a ratos con el
 * póster del aparato anterior. Al volver a renderizarlos, súbelo (y el de `site.config.ts`).
 */
export const STAGE_POSTER = {
  src: '/img/escenario.webp?v=1.2',
  width: 1200,
  height: 960,
  /** El del móvil, donde la caja es cuadrada: hasta 47,99 rem de ancho y sin la barra al lado. */
  mobile: { src: '/img/escenario-movil.webp?v=1.2', width: 800, height: 800 },
  mobileMedia:
    '(max-width: 47.99rem) and (not ((orientation: landscape) and (max-height: 32rem) and (min-width: 40rem)))',
} as const;
