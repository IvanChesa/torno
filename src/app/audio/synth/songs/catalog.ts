/**
 * Las seis canciones incluidas (PLAN fase 12): tres originales y tres clásicos de dominio público
 * con arreglo propio. Cada una es una partitura con su mesa de mezclas; `renderSong` la convierte en
 * estéreo a la frecuencia que se pida.
 *
 * El tempo y el tono van por parejas. Los bucles de la colección están en Re menor a 90 BPM y, como
 * en un disco, al cambiar el tempo cambia el tono: a 120 BPM suenan en Sol menor; a 101, en Mi
 * menor; a 75,7, en Si menor, y a 67,5, en La menor. Cada canción está en ese tono o en su relativo
 * mayor, así que ningún bucle suena desafinado encima. En las originales coinciden casi siempre los
 * acordes; en los clásicos, que van por su cuenta, encajan mejor la batería y las texturas.
 */
import { CANDIL } from './candil';
import { ELISE } from './elise';
import { GYMNOPEDIE } from './gymnopedie';
import { PRELUDE } from './prelude';
import type { Song } from './render';
import { RIBERA } from './ribera';
import { RONDA } from './ronda';

export const SONGS: readonly Song[] = [CANDIL, RONDA, RIBERA, PRELUDE, ELISE, GYMNOPEDIE];

export const SONG_IDS: readonly string[] = SONGS.map((song) => song.id);

export function findSong(id: string): Song {
  const song = SONGS.find((candidate) => candidate.id === id);
  if (!song) throw new RangeError(`No existe la canción «${id}»`);
  return song;
}
