/** Textos de «Poner una canción» (PLAN fase 12): el botón, la lista y tu archivo. */
export const SONG_PICKER_CONTENT = {
  reviewed: false,
  open: 'Poner una canción',
  /** El nombre de la lista, para los lectores de pantalla. */
  list: 'Canciones',
  intro: 'Suena con tus capas. El disco y el brazo pasan a moverla.',
  /** A qué suenan las tres que son de Torno (en los clásicos va quien los compuso). */
  notes: {
    candil: 'Jazz de madrugada',
    ronda: 'Electrónica de noche',
    ribera: 'Guitarra y ocarina',
  } as Readonly<Record<string, string>>,
  file: {
    title: 'Tu archivo',
    hint: 'MP3, WAV, M4A u OGG, de hasta 6\u00a0minutos. No sale de tu dispositivo.',
  },
  remove: 'Quitar la canción',
} as const;
