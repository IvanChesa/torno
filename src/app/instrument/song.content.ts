/**
 * Textos de la canción (PLAN fase 12): el menú CANCIÓN, la pantalla, los valores en voz y las pistas
 * del disco y del brazo, que ahora también la mueven a ella. La pantalla va en mayúsculas.
 */
export const SONG_CONTENT = {
  reviewed: false,

  controls: {
    disc: {
      name: 'Disco',
      hint: 'Mantén para congelar la canción o la capa elegida y arrastra (o usa las flechas) para mover su tiempo.',
    },
    arm: {
      name: 'Brazo de expresión',
      hint: 'Filtra la canción o la capa elegida: hacia dentro, más oscura.',
    },
  },

  values: {
    disc: (duration: string) => `Canción, ${duration}`,
    discLoading: 'Canción, preparándose',
    discHeld: (at: string, duration: string) => `Congelada en ${at} de ${duration}`,
  },

  menu: {
    song: 'CANCIÓN',
    ownFile: 'TU ARCHIVO',
    volume: 'VOLUMEN',
    repeat: 'REPETIR',
    markBar: 'MARCAR EL 1',
    remove: 'QUITAR',
    /** Al exportar la mezcla: la canción entera, con los bucles encima. */
    whole: 'ENTERA',
    /** Y entonces, las vueltas. */
    asLong: 'LAS QUE DURE',
  },

  display: {
    song: 'CANCIÓN',
    time: (at: string, duration: string) => `${at} / ${duration}`,
    disc: (at: string) => `DISCO · ${at}`,
    queued: 'EN COLA · CANCIÓN',
    ended: 'FIN DE LA CANCIÓN',
    preparing: 'PREPARANDO',
    progress: (percent: number) => `PREPARANDO ${percent} %`,
    reading: 'ABRIENDO',
    noTempo: 'SIN MARCAR',
  },
} as const;
