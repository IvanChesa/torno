// El modelo del instrumento (src/app/instrument) no puede importar el núcleo de audio (PLAN §4.2):
// repite unos pocos límites. Este test, fuera de las capas, comprueba que no se separan, que los
// sonidos y las canciones del menú son los que sabe renderizar el worker de síntesis y que los
// scripts que tocan el aparato con el teclado (capturas y GIF) saben dónde está cada cosa.
import { describe, expect, it } from 'vitest';
import * as core from '../src/app/audio/core/constants';
import { MAX_REPEATS as EXPORT_MAX_REPEATS } from '../src/app/audio/files/export';
import { MAX_MANUAL_LATENCY_MS as ENGINE_MAX_LATENCY } from '../src/app/audio/engine/latency';
import { LIBRARY_IDS, libraryCategory } from '../src/app/audio/synth/library';
import { SONGS as SYNTH_SONGS, songSeconds } from '../src/app/audio/synth/songs';
import * as instrument from '../src/app/instrument/constants';
import { DEFAULT_SONG } from '../src/app/instrument/instrument';
import { MENU, type MenuList } from '../src/app/instrument/menu';
import { SONGS } from '../src/app/instrument/songs';
import { SOUNDS } from '../src/app/instrument/sounds';
import * as scripts from './instrument-menu.mjs';

describe('el instrumento y el audio usan los mismos límites', () => {
  it('capas, tempo, duraciones de toma, ganancia, vueltas, latencia y disco', () => {
    expect(instrument.LAYER_COUNT).toBe(core.LAYER_COUNT);
    expect(instrument.MIN_BPM).toBe(core.MIN_BPM);
    expect(instrument.MAX_BPM).toBe(core.MAX_BPM);
    expect(instrument.DEFAULT_BPM).toBe(core.DEFAULT_BPM);
    expect([...instrument.TAKE_BARS]).toEqual([...core.TAKE_BARS]);
    expect(instrument.MAX_INPUT_GAIN).toBe(core.MAX_INPUT_GAIN);
    expect(instrument.MAX_REPEATS).toBe(EXPORT_MAX_REPEATS);
    expect(instrument.MAX_MANUAL_LATENCY_MS).toBe(ENGINE_MAX_LATENCY);
    expect(instrument.BEATS_PER_TURN).toBe(core.DISC_BEATS_PER_TURN);
  });

  it('la canción: dónde se le mandan el disco y el brazo, y su volumen de partida', () => {
    expect(instrument.SONG_TARGET).toBe(core.SONG_TRACK);
    expect(DEFAULT_SONG.level).toBe(core.DEFAULT_SONG_LEVEL);
  });

  it('los sonidos del menú son los de la colección, en el mismo orden y con su categoría', () => {
    expect(SOUNDS.map((sound) => sound.id)).toEqual([...LIBRARY_IDS]);
    for (const sound of SOUNDS) expect(libraryCategory(sound.id)).toBe(sound.category);
  });

  it('las canciones del menú son las que se renderizan, con su título, su autor y su tempo', () => {
    expect(SONGS.map((song) => song.id)).toEqual(SYNTH_SONGS.map((song) => song.id));
    for (const [i, song] of SYNTH_SONGS.entries()) {
      const { title, composer, bpm, seconds } = SONGS[i]!;
      // Los de las originales van allí en mayúsculas, como los sonidos.
      expect(title.toUpperCase()).toBe(song.title.toUpperCase());
      expect(composer).toBe(song.composer ?? null);
      expect(bpm).toBe(song.bpm);
      expect(seconds).toBeCloseTo(songSeconds(song), 1);
      // En la lista y en la pantalla, el mismo tiempo.
      expect(Math.round(seconds)).toBe(Math.round(songSeconds(song)));
    }
  });
});

describe('el menú que recorren los scripts', () => {
  const at = (list: MenuList, index: number) => list.items[index] as MenuList;

  it('las listas están donde dicen', () => {
    const labels = (indexes: Record<string, number>, list: MenuList) =>
      Object.fromEntries(Object.entries(indexes).map(([key, i]) => [key, list.items[i]?.label]));
    expect(labels(scripts.MENU, MENU)).toEqual({
      songs: 'CANCIÓN',
      sound: 'SONIDO',
      loop: 'BUCLE',
      session: 'SESIÓN',
    });
    expect(labels(scripts.SOUND, at(MENU, scripts.MENU.sound))).toEqual({
      drums: 'BATERÍA',
      bass: 'BAJO',
    });
    expect(labels(scripts.LOOP, at(MENU, scripts.MENU.loop))).toEqual({ tapTempo: 'MARCAR TEMPO' });
    expect(labels(scripts.SESSION, at(MENU, scripts.MENU.session))).toEqual({
      save: 'GUARDAR',
      open: 'CARGAR',
    });
  });
});
