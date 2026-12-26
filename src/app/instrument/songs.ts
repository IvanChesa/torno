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
    seconds: 104.46,
    bpm: 67.5,
  },
  { id: 'gymnopedie', title: 'Gymnopédie n.º 1', composer: 'Erik Satie', seconds: 99, bpm: 75.7 },
];

export function songById(id: string): SongEntry | undefined {
  return SONGS.find((song) => song.id === id);
}

/** El nombre de una canción: el título de una incluida o el de un archivo, entero. */
export function songName(source: 'library' | 'file', id: string): string {
  return source === 'library' ? (songById(id)?.title ?? id) : id;
}

/** Lo que cabe en la pantalla del aparato sin que la letra se quede pequeña. */
const MAX_TITLE = 28;

/** Su nombre en la pantalla del aparato: el de un archivo, sin la extensión y sin lo que no cabe. */
export function songTitle(source: 'library' | 'file', id: string): string {
  const name = songName(source, id);
  if (source === 'library') return name;
  const title = name.replace(/\.[^.\s]{1,5}$/, '').trim() || name;
  const letters = [...title];
  return letters.length > MAX_TITLE ? `${letters.slice(0, MAX_TITLE - 1).join('')}…` : title;
}

/** Por dónde va, como en un reproductor: «1:53» hasta que se cumple el segundo 114. */
export function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Lo que dura, al segundo más cercano: 113,6 s son «1:54». */
export function songLength(seconds: number): string {
  return clock(Math.round(seconds));
}
