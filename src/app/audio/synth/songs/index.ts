/**
 * audio/synth/songs: las canciones enteras (PLAN fase 12), también en TS puro y deterministas.
 *
 * - La partitura: `score` (la notación), `performance` (cómo se toca) y un archivo por canción.
 * - Los instrumentos: `piano`, `plucked`, `bars`, `ensemble`, `winds`, `electric`, `percussion` y
 *   `ambience`, casi todos sobre la síntesis modal de `modal`.
 * - La mezcla: `desk` (el canal de cada pista), `space` (sala, eco, coro y trémolo), `mastering` (el
 *   acabado) y `render`, que lo lleva todo a la vez y por orden: la canción suena mientras se calcula.
 *
 * Va aparte de `audio/synth/index.ts`: pesa más que toda la colección y solo hace falta al elegir
 * una canción.
 */
export * from './catalog';
export {
  renderSong,
  songLayout,
  songSeconds,
  streamSong,
  type RenderedSong,
  type Section,
  type Song,
} from './render';
