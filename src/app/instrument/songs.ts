/**
 * Las canciones incluidas (PLAN fase 12), para el menú y para «Poner una canción». La música está en
 * `audio/synth/songs`, en su propio trozo: aquí solo va lo que se enseña antes de cargarla, y
 * `scripts/instrument-sync.spec.ts` comprueba que coincide.
 */

export interface SongEntry {
  readonly id: string;
  readonly title: string;
  /** Quien la compuso, o `null` si es de Torno. */
  readonly composer: string | null;
  /** Lo que dura a su tempo, en segundos. */
  readonly seconds: number;
  readonly bpm: number;
}

export const SONGS: readonly SongEntry[] = [
  { id: 'candil', title: 'Candil', composer: null, seconds: 113.6, bpm: 90 },
  { id: 'ronda', title: 'Ronda', composer: null, seconds: 100.3, bpm: 120 },
  { id: 'ribera', title: 'Ribera', composer: null, seconds: 112.2, bpm: 101 },
  {
    id: 'prelude',
    title: 'Preludio en do mayor',
    composer: 'Johann Sebastian Bach',
    seconds: 131.8,
    bpm: 67.5,
  },
  {
    id: 'elise',
    title: 'Para Elisa',
    composer: 'Ludwig van Beethoven',
    seconds: 104.5,
    bpm: 67.5,
  },
  { id: 'gymnopedie', title: 'Gymnopédie n.º 1', composer: 'Erik Satie', seconds: 99, bpm: 75.7 },
];

export function songById(id: string): SongEntry | undefined {
  return SONGS.find((song) => song.id === id);
}

/** Lo que cabe en la pantalla del nombre de un archivo sin que la letra se quede pequeña. */
const MAX_NAME = 28;

/** El título de una canción incluida o, de un archivo, su nombre sin la extensión. */
export function songTitle(source: 'library' | 'file', id: string): string {
  if (source === 'library') return songById(id)?.title ?? id;
  const name = id.replace(/\.[^.\s]{1,5}$/, '').trim() || id;
  const letters = [...name];
  return letters.length > MAX_NAME ? `${letters.slice(0, MAX_NAME - 1).join('')}…` : name;
}

/** Segundos como se leen en un reproductor: «1:54». */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
