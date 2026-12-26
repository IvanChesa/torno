// La canción en el modelo del instrumento (PLAN fase 12): el menú CANCIÓN, a quién mueven el disco y
// el brazo, el tempo y el compás de un archivo propio, los bloqueos y lo que dice la pantalla.
import { describe, expect, it } from 'vitest';
import type { ControlId } from './catalog';
import { SONG_TARGET } from './constants';
import { controlValue } from './control-value';
import { displayModel, restingDisplay, type DisplayContext } from './display';
import {
  initialState,
  reduce,
  type InstrumentInput,
  type InstrumentIntent,
  type InstrumentLayerStatus,
  type InstrumentSongStatus,
  type InstrumentState,
  type InstrumentStatus,
} from './instrument';
import { shortcutFor } from './keyboard';
import { MENU, SONG_LIST } from './menu';
import { instrumentPose } from './pose';
import { clock, songLength, SONGS, songTitle } from './songs';

const EMPTY: InstrumentLayerStatus = {
  hasContent: false,
  source: 'empty',
  soundId: '',
  pending: false,
  undo: 0,
  redo: 0,
  lengthBeats: 0,
  positionBeats: 0,
};
const CANDIL: InstrumentSongStatus = {
  source: 'library',
  id: 'candil',
  bpm: 90,
  position: 32.4,
  duration: 113.6,
  pending: false,
  ended: false,
};
const FILE: InstrumentSongStatus = { ...CANDIL, source: 'file', id: 'Mi tema.mp3', bpm: 0 };

function status(change: Partial<InstrumentStatus> = {}): InstrumentStatus {
  return {
    transport: 'stopped',
    recording: 'idle',
    recordLayer: -1,
    standby: false,
    layers: [EMPTY, EMPTY, EMPTY, EMPTY],
    song: null,
    songLoading: null,
    ...change,
  };
}

const WITH_SONG = status({ song: CANDIL, transport: 'playing' });
const WITH_FILE = status({ song: FILE, transport: 'playing' });
const PREPARING = status({ songLoading: { source: 'library', id: 'candil', progress: 0.37 } });
const taking = (song: InstrumentSongStatus | null = CANDIL) =>
  status({ song, transport: 'playing', recording: 'recording', recordLayer: 0 });

const CONTEXT: DisplayContext = {
  recordSeconds: 0,
  countInBeats: 0,
  mic: 'off',
  autoLatencyMs: 0,
  message: '',
  task: '',
};

function play(
  inputs: InstrumentInput[],
  audio = status(),
  start: InstrumentState = initialState(),
): { state: InstrumentState; intents: InstrumentIntent[] } {
  let state = start;
  const intents: InstrumentIntent[] = [];
  for (const input of inputs) {
    const next = reduce(state, input, audio);
    state = next.state;
    intents.push(...next.intents);
  }
  return { state, intents };
}

const press = (control: ControlId): InstrumentInput => ({ type: 'press', control });
const turn = (control: ControlId, steps: number): InstrumentInput => ({
  type: 'turn',
  control,
  steps,
});
/** La fila del menú CANCIÓN con ese rótulo. */
const row = (label: string) => SONG_LIST.items.findIndex((item) => item.label === label);
/** Abre CANCIÓN sin nada puesto (el cursor, en la primera) y pulsa la fila. */
const inSongs = (label: string): InstrumentInput[] => [
  press('main'),
  press('main'),
  turn('main', row(label)),
  press('main'),
];
/** Con una canción puesta, el menú se abre por ella: hay que contar desde ahí. */
const inSongsFrom = (from: string, label: string): InstrumentInput[] => [
  press('main'),
  press('main'),
  turn('main', row(label) - row(from)),
  press('main'),
];
/** La canción, con el disco y el brazo ya en ella. */
const onSong = (state = initialState()): InstrumentState => ({ ...state, onSong: true });

describe('el menú CANCIÓN', () => {
  it('es el primero, con las seis, el archivo propio y sus ajustes', () => {
    expect(MENU.items[0]).toBe(SONG_LIST);
    expect(SONG_LIST.items.map((item) => item.label)).toEqual([
      'CANDIL',
      'RONDA',
      'RIBERA',
      'PRELUDIO EN DO MAYOR',
      'PARA ELISA',
      'GYMNOPÉDIE N.º 1',
      'TU ARCHIVO',
      'VOLUMEN',
      'REPETIR',
      'MARCAR TEMPO',
      'MARCAR EL 1',
      'QUITAR',
    ]);
  });

  it('elegir una la pone, y el disco y el brazo pasan a ella', () => {
    const { state, intents } = play(inSongs('RONDA'));
    expect(intents).toEqual([{ type: 'set-song', song: 'ronda' }]);
    expect(state.onSong).toBe(true);
    expect(state.selected).toBe(0);
  });

  it('se abre por la que está puesta y le lleva el disco y el brazo, sin tocar el audio', () => {
    const elise = status({ song: { ...CANDIL, id: 'elise' } });
    const { state, intents } = play([press('main'), press('main')], elise);
    expect(state.menu.cursor).toBe(row('PARA ELISA'));
    expect(state.onSong).toBe(true);
    expect(intents).toEqual([]);
    expect(play([press('main'), press('main')], WITH_FILE).state.menu.cursor).toBe(
      row('TU ARCHIVO'),
    );
    // Sin canción, abrir la lista no cambia nada; y abrir otra, tampoco.
    expect(play([press('main'), press('main')]).state.onSong).toBe(false);
    const other = play([press('main'), turn('main', 1), press('main')], elise).state;
    expect(other.menu.path).toEqual([1]);
    expect(other.onSong).toBe(false);
  });

  it('la que ya está puesta vuelve a empezar; la que se está preparando no se pide dos veces', () => {
    expect(play([{ type: 'choose-song', song: 'candil' }], WITH_SONG).intents).toEqual([
      { type: 'set-song', song: 'candil' },
    ]);
    expect(play([{ type: 'choose-song', song: 'candil' }], PREPARING).intents).toEqual([]);
    expect(play([{ type: 'choose-song', song: 'ronda' }], PREPARING).intents).toEqual([
      { type: 'set-song', song: 'ronda' },
    ]);
    // Un archivo que se llame como una de ellas no es ella.
    const named = status({ songLoading: { source: 'file', id: 'candil', progress: null } });
    expect(play([{ type: 'choose-song', song: 'candil' }], named).intents).toEqual([
      { type: 'set-song', song: 'candil' },
    ]);
  });

  it('un archivo propio: el menú abre el selector y, al elegirlo, el disco pasa a la canción', () => {
    const opened = play(inSongs('TU ARCHIVO'));
    expect(opened.intents).toEqual([{ type: 'open-song' }]);
    // Hasta que no se elige, no cambia nada.
    expect(opened.state.onSong).toBe(false);
    const { state, intents } = play([{ type: 'choose-song-file' }]);
    expect(intents).toEqual([{ type: 'set-song-file' }]);
    expect(state.onSong).toBe(true);
  });

  it('volumen y repetir: se prueban al girar y se quedan de una canción a otra', () => {
    const { state, intents } = play([
      ...inSongs('VOLUMEN'),
      turn('main', -4),
      press('main'),
      turn('main', 1),
      press('main'),
      turn('main', 1),
      press('main'),
    ]);
    expect(intents).toEqual([
      { type: 'set-level', layer: SONG_TARGET, level: 0.6 },
      { type: 'set-song-repeat', repeat: true },
    ]);
    expect(state.controls.song).toEqual({ level: 0.6, filter: 0, repeat: true });
    const removed = play([{ type: 'remove-song' }], WITH_SONG, state).state;
    expect(removed.controls.song).toEqual({ level: 0.6, filter: 0, repeat: true });
  });

  it('quitar: sin preguntar; el brazo se abre y el disco vuelve a la capa elegida', () => {
    const filtered = play([turn('arm', 40)], WITH_SONG, onSong()).state;
    const { state, intents } = play(inSongsFrom('CANDIL', 'QUITAR'), WITH_SONG, filtered);
    expect(intents).toEqual([{ type: 'remove-song' }]);
    expect(state.onSong).toBe(false);
    expect(state.controls.song.filter).toBe(0);
    // También la que aún se está preparando; sin ninguna, se dice.
    expect(play([{ type: 'remove-song' }], PREPARING).intents).toEqual([{ type: 'remove-song' }]);
    expect(play([{ type: 'remove-song' }]).intents).toEqual([{ type: 'no-song' }]);
  });

  it('una sesión nueva la quita y la deja como al principio', () => {
    const quieter = play([...inSongs('VOLUMEN'), turn('main', -4)]).state;
    const confirming: InstrumentState = {
      ...onSong(quieter),
      menu: {
        ...quieter.menu,
        edit: null,
        confirm: { action: { type: 'new-session' }, yes: true },
      },
    };
    const { state, intents } = play([press('main')], WITH_SONG, confirming);
    expect(intents).toEqual([{ type: 'reset' }]);
    expect(state.onSong).toBe(false);
    expect(state.controls.song).toEqual(initialState().controls.song);
  });
});

describe('a quién mueven el disco y el brazo', () => {
  it('con la canción elegida, a ella; el filtro de la capa se queda como estaba', () => {
    const { state, intents } = play(
      [{ type: 'grab' }, { type: 'drag', turns: 0.5 }, { type: 'drop' }, turn('arm', 25)],
      WITH_SONG,
      onSong(),
    );
    expect(intents).toEqual([
      { type: 'disc-hold', layer: SONG_TARGET },
      { type: 'disc-move', turns: 0.5 },
      { type: 'disc-release' },
      { type: 'set-filter', layer: SONG_TARGET, amount: 0.25 },
    ]);
    expect(state.controls.song.filter).toBe(0.25);
    expect(state.controls.layers[0]!.filter).toBe(0);
  });

  it('las teclas 1–4 y los diales vuelven a su capa, también a la que ya estaba elegida', () => {
    for (const input of [press('layer-0'), { type: 'select', layer: 0 }] as const) {
      const { state } = play([input], WITH_SONG, onSong());
      expect(state.onSong).toBe(false);
      expect(play([turn('arm', 10)], WITH_SONG, state).intents).toEqual([
        { type: 'set-filter', layer: 0, amount: 0.1 },
      ]);
    }
    expect(play([press('layer-2')], WITH_SONG, onSong()).state).toMatchObject({
      selected: 2,
      onSong: false,
    });
    // Girar el dial de una capa solo cambia su nivel.
    expect(play([turn('layer-2', -10)], WITH_SONG, onSong()).state.onSong).toBe(true);
  });

  it('la tecla 0 los lleva a la canción; sin ninguna, se dice y no cambia nada', () => {
    const key = (value: string) => ({
      key: value,
      shiftKey: false,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      repeat: false,
    });
    expect(shortcutFor(key('0'), null)).toEqual({ type: 'select-song' });
    expect(play([{ type: 'select-song' }], WITH_SONG).state.onSong).toBe(true);
    const none = play([{ type: 'select-song' }]);
    expect(none.intents).toEqual([{ type: 'no-song' }]);
    expect(none.state.onSong).toBe(false);
  });

  it('si la canción falla o se va, mueven la capa elegida aunque nadie lo haya tocado', () => {
    expect(play([{ type: 'grab' }], status(), onSong()).intents).toEqual([
      { type: 'disc-hold', layer: 0 },
    ]);
  });

  it('la que se prepara o espera su compás no se puede agarrar, pero el brazo ya es suyo', () => {
    const queued = status({ song: { ...CANDIL, pending: true }, transport: 'playing' });
    for (const audio of [PREPARING, queued]) {
      const held = play([{ type: 'grab' }], audio, onSong());
      expect(held.intents).toEqual([]);
      expect(held.state.discHeld).toBe(false);
      expect(play([turn('arm', 5)], audio, onSong()).intents).toEqual([
        { type: 'set-filter', layer: SONG_TARGET, amount: 0.05 },
      ]);
    }
  });

  it('grabar, deshacer y poner sonidos siguen siendo de la capa elegida', () => {
    const { intents } = play([press('undo'), press('record')], WITH_SONG, {
      ...onSong(),
      selected: 2,
    });
    expect(intents).toEqual([
      { type: 'undo', layer: 2 },
      { type: 'record', layer: 2, bars: 0, countIn: true, fitTempo: true },
    ]);
  });

  it('al grabar, el disco, el brazo y la pantalla pasan a la capa; durante la toma, el 0 vuelve', () => {
    const { state } = play([press('record')], WITH_SONG, onSong());
    expect(state.onSong).toBe(false);
    expect(displayModel(state, taking(), { ...CONTEXT, recordSeconds: 2 })).toMatchObject({
      lines: ['90 BPM · EN MARCHA', 'CAPA 1 · VACÍA'],
      status: 'GRABANDO 2,0 S',
    });
    const back = play([{ type: 'select-song' }, press('record')], taking(), state);
    // Cerrar la toma no cambia a quién mueven.
    expect(back.state.onSong).toBe(true);
    expect(back.intents).toEqual([
      { type: 'record', layer: 0, bars: 0, countIn: true, fitTempo: true },
    ]);
  });
});

describe('exportar la mezcla', () => {
  const session = MENU.items.findIndex((item) => item.label === 'SESIÓN');
  /** SESIÓN → EXPORTAR MEZCLA, con «CANCIÓN: ENTERA» si `whole`; el cursor se queda en EXPORTAR. */
  const exporting = (whole: boolean): InstrumentInput[] => [
    press('main'),
    turn('main', session),
    press('main'),
    turn('main', 2),
    press('main'),
    turn('main', 2),
    ...(whole ? [press('main'), turn('main', 1), press('main')] : []),
    turn('main', 1),
  ];
  /** Lo mismo, con el cursor en VUELTAS, tres filas antes. */
  const repeats = (whole: boolean): InstrumentInput[] => [...exporting(whole), turn('main', -3)];
  const exported = (inputs: InstrumentInput[], audio: InstrumentStatus) =>
    play([...inputs, press('main')], audio).intents.at(-1);
  const rows = (inputs: InstrumentInput[], audio: InstrumentStatus) =>
    displayModel(play(inputs, audio).state, audio, CONTEXT).rows.map(({ label, value }) => [
      label,
      value,
    ]);

  it('de fábrica, solo los bucles, aunque haya una canción puesta', () => {
    expect(exported(exporting(false), WITH_SONG)).toEqual({
      type: 'export-mix',
      repeats: 4,
      fadeOut: true,
      withSong: false,
    });
    expect(rows(exporting(false), WITH_SONG)).toEqual([
      ['VUELTAS', '4'],
      ['FUNDIDO', 'SÍ'],
      ['CANCIÓN', 'NO'],
      ['EXPORTAR', ''],
    ]);
  });

  it('con la canción entera, la mezcla dura lo que ella y las vueltas no cuentan', () => {
    for (const audio of [WITH_SONG, WITH_FILE, PREPARING]) {
      expect(exported(exporting(true), audio)).toMatchObject({ withSong: true });
      expect(rows(exporting(true), audio)).toContainEqual(['VUELTAS', 'LAS QUE DURE']);
    }
    // Sin ninguna puesta, las vueltas de siempre: la opción se queda elegida para cuando la haya.
    expect(exported(exporting(true), status())).toMatchObject({ repeats: 4, withSong: false });
    expect(rows(exporting(true), status())).toContainEqual(['VUELTAS', '4']);
    expect(rows(exporting(true), status())).toContainEqual(['CANCIÓN', 'ENTERA']);
  });

  it('entonces las vueltas no se pueden cambiar, y en voz se dice lo que pone la pantalla', () => {
    const editing = (whole: boolean, audio: InstrumentStatus) =>
      play([...repeats(whole), press('main'), turn('main', 1)], audio).state;
    const spoken = (whole: boolean, audio: InstrumentStatus) =>
      controlValue('main', play(repeats(whole), audio).state, audio)?.text;
    expect(spoken(true, WITH_SONG)).toBe('Menú: vueltas: las que dure');
    const tried = editing(true, WITH_SONG);
    expect(tried.menu.edit).toBeNull();
    expect(tried.settings.repeats).toBe(4);
    // Sin la canción, o sin ninguna puesta, como siempre.
    for (const [whole, audio] of [
      [false, WITH_SONG],
      [true, status()],
    ] as const) {
      expect(spoken(whole, audio)).toBe('Menú: vueltas: 4');
      expect(editing(whole, audio).settings.repeats).toBe(5);
    }
  });
});

describe('reproducir', () => {
  it('con una canción puesta o preparándose, no pone la batería de la primera vez', () => {
    expect(play([press('play')], status({ song: CANDIL })).intents).toEqual([{ type: 'play' }]);
    expect(play([press('play')], PREPARING).intents).toEqual([{ type: 'play' }]);
  });

  it('si se quita, o si no se ha podido abrir, la pone: el aparato está como al principio', () => {
    const drums = [{ type: 'start-with-sound', layer: 0, sound: 'alfar' }];
    const heard = play([...inSongs('RONDA'), press('main')]).state;
    // Suena, se pausa y se vuelve a reproducir…
    const paused = status({ song: CANDIL });
    const replayed = play([press('play'), press('play')], paused, heard).state;
    // … y se quita.
    const removed = play([{ type: 'remove-song' }], paused, replayed).state;
    expect(play([press('play')], status(), removed).intents).toEqual(drums);
    // El archivo que no se ha podido abrir no deja nada puesto.
    const failed = play([{ type: 'choose-song-file' }]).state;
    expect(play([press('play')], status(), failed).intents).toEqual(drums);
    // Con algo en las capas, no: se oye lo que hay.
    const withLayer = status({ layers: [EMPTY, { ...EMPTY, hasContent: true }, EMPTY, EMPTY] });
    expect(play([press('play')], withLayer, removed).intents).toEqual([{ type: 'play' }]);
  });
});

describe('el tempo y el compás de un archivo', () => {
  const at = (ms: number): InstrumentInput => ({ type: 'press', control: 'main', at: ms });
  /** Abre CANCIÓN y deja el cursor en la fila, sin pulsarla. */
  const toRow = (from: string, label: string) => inSongsFrom(from, label).slice(0, -1);

  it('las pulsaciones le ponen tempo a él, y no solo al transporte', () => {
    const tap = toRow('TU ARCHIVO', 'MARCAR TEMPO');
    const { state, intents } = play([...tap, at(1000), at(1500)], WITH_FILE);
    expect(intents).toEqual([{ type: 'set-song-tempo', bpm: 120 }]);
    expect(state.controls.bpm).toBe(120);
    // A 90, lo que ya llevaba el transporte: también cuenta, porque él aún no tenía tempo.
    expect(play([...tap, at(0), at(667)], WITH_FILE).intents).toEqual([
      { type: 'set-song-tempo', bpm: 90 },
    ]);
    const tempo = status({ song: { ...FILE, bpm: 90 } });
    expect(play([...tap, at(0), at(667)], tempo).intents).toEqual([]);
  });

  it('con una incluida, que ya trae el suyo, cambian el del transporte', () => {
    const tap = toRow('CANDIL', 'MARCAR TEMPO');
    expect(play([...tap, at(1000), at(1500)], WITH_SONG).intents).toEqual([
      { type: 'set-tempo', bpm: 120 },
    ]);
  });

  it('marcar el 1 lleva el momento de la pulsación; sin canción, se dice', () => {
    const mark = toRow('TU ARCHIVO', 'MARCAR EL 1');
    expect(play([...mark, at(1234.5)], WITH_FILE).intents).toEqual([
      { type: 'mark-bar', at: 1234.5 },
    ]);
    expect(play(inSongs('MARCAR EL 1')).intents).toEqual([{ type: 'no-song' }]);
    expect(play(inSongsFrom('CANDIL', 'MARCAR EL 1'), PREPARING).intents).toEqual([
      { type: 'no-song' },
    ]);
  });
});

describe('durante una toma', () => {
  it('la canción no se cambia, ni su tempo ni su compás', () => {
    const inputs: InstrumentInput[][] = [
      [{ type: 'choose-song', song: 'ronda' }],
      [{ type: 'open-song' }],
      [{ type: 'choose-song-file' }],
      [{ type: 'remove-song' }],
      [{ type: 'grab' }],
      inSongsFrom('CANDIL', 'TU ARCHIVO'),
      [
        ...inSongsFrom('CANDIL', 'MARCAR TEMPO').slice(0, -1),
        { type: 'press', control: 'main', at: 0 },
      ],
      inSongsFrom('CANDIL', 'MARCAR EL 1'),
      inSongsFrom('CANDIL', 'QUITAR'),
    ];
    for (const input of inputs) {
      expect(play(input, taking(), onSong()).intents).toEqual([{ type: 'locked' }]);
    }
    expect(play([{ type: 'choose-song-file' }], taking(null)).state.onSong).toBe(false);
  });

  it('su volumen, su filtro y repetir siguen libres, y las teclas 0 y 1 cambian el brazo', () => {
    expect(
      play(
        [
          ...inSongsFrom('CANDIL', 'VOLUMEN'),
          turn('main', 2),
          press('main'),
          turn('main', 1),
          press('main'),
          turn('main', 1),
          press('main'),
          turn('arm', 50),
        ],
        taking(),
      ).intents,
    ).toEqual([
      { type: 'set-level', layer: SONG_TARGET, level: 0.9 },
      { type: 'set-song-repeat', repeat: true },
      { type: 'set-filter', layer: SONG_TARGET, amount: 0.5 },
    ]);
    const { state } = play([{ type: 'select', layer: 0 }], taking(), onSong());
    expect(state.onSong).toBe(false);
    expect(play([{ type: 'select-song' }], taking(), state).state.onSong).toBe(true);
  });
});

describe('la pantalla', () => {
  const show = (audio: InstrumentStatus, state = onSong()) => displayModel(state, audio, CONTEXT);

  it('con la canción elegida: su título y el tiempo', () => {
    const view = show(WITH_SONG);
    expect(view.lines).toEqual(['90 BPM · EN MARCHA', 'CANCIÓN · CANDIL']);
    expect(view.status).toBe('0:32 / 1:54');
    expect(view.song).toBe(true);
    // En voz, sin el tiempo, que cambia solo.
    expect(view.summary).toBe('90 bpm, en marcha. Canción, candil.');
    // La capa que se graba sigue a la vista en los pilotos.
    expect(view.pilots.map((pilot) => pilot.selected)).toEqual([true, false, false, false]);
  });

  it('con una capa elegida: la capa, aunque suene una canción', () => {
    const view = show(WITH_SONG, initialState());
    expect(view.lines[1]).toBe('CAPA 1 · VACÍA');
    expect(view.status).toBe('TOMA LIBRE');
    expect(view.song).toBe(true);
  });

  it('mientras se prepara, se abre o espera su compás', () => {
    const preparing = show(PREPARING);
    expect(preparing.lines[1]).toBe('CANCIÓN · CANDIL');
    expect(preparing.status).toBe('PREPARANDO 37 %');
    expect(preparing.summary).toBe('90 bpm, pausa. Canción, candil. Preparando.');
    const opening = status({ songLoading: { source: 'file', id: 'Mi tema.mp3', progress: null } });
    expect(show(opening).lines[1]).toBe('CANCIÓN · MI TEMA');
    expect(show(opening).status).toBe('ABRIENDO');
    // La de antes sigue sonando: manda la que se ha pedido.
    const changing = { ...WITH_SONG, songLoading: PREPARING.songLoading };
    expect(show({ ...changing, song: { ...CANDIL, id: 'elise' } }).lines[1]).toBe(
      'CANCIÓN · CANDIL',
    );
    const queued = status({ song: { ...CANDIL, pending: true }, transport: 'playing' });
    expect(show(queued).status).toBe('EN COLA · CANCIÓN');
  });

  it('al acabar con bucles que siguen, lo dice, también en voz; con una capa elegida, no', () => {
    const layers = [{ ...EMPTY, hasContent: true }, EMPTY, EMPTY, EMPTY];
    const ended = status({
      transport: 'playing',
      layers,
      song: { ...CANDIL, position: 113.6, ended: true },
    });
    expect(show(ended).status).toBe('FIN DE LA CANCIÓN');
    expect(show(ended).summary).toBe('90 bpm, en marcha. Canción, candil. Fin de la canción.');
    expect(show(ended, initialState()).status).toBe('TOMA LIBRE');
    // Un cambio de sonido en cola y la siguiente canción cuentan más.
    const queued = [layers[0]!, { ...EMPTY, pending: true }, EMPTY, EMPTY];
    expect(show({ ...ended, layers: queued }).status).toBe('EN COLA · CAPA 2');
    expect(show({ ...ended, songLoading: PREPARING.songLoading }).status).toBe('PREPARANDO 37 %');
  });

  it('una tarea que tarda se dice hasta que acaba, por detrás de lo que se está tocando', () => {
    const exporting = { ...CONTEXT, task: 'EXPORTANDO' };
    const line = (audio: InstrumentStatus, state = onSong(), context = exporting) =>
      displayModel(state, audio, context).status;
    expect(line(WITH_SONG)).toBe('EXPORTANDO');
    expect(line(PREPARING)).toBe('EXPORTANDO');
    expect(line(taking(), onSong(), { ...exporting, recordSeconds: 2 })).toBe('GRABANDO 2,0 S');
    expect(line(WITH_SONG, { ...onSong(), discHeld: true })).toBe('DISCO · 0:32');
    expect(line(WITH_SONG, onSong(), { ...exporting, message: 'GUARDADO' })).toBe('GUARDADO');
  });

  it('con el disco agarrado, por dónde va; lo de siempre sigue mandando', () => {
    const held: InstrumentState = { ...onSong(), discHeld: true };
    expect(show(WITH_SONG, held).status).toBe('DISCO · 0:32');
    expect(show(WITH_SONG, held).summary).toContain('Disco.');
    expect(displayModel(onSong(), WITH_SONG, { ...CONTEXT, message: 'GUARDADO' }).status).toBe(
      'GUARDADO',
    );
    expect(displayModel(onSong(), taking(), { ...CONTEXT, recordSeconds: 2 }).status).toBe(
      'GRABANDO 2,0 S',
    );
  });

  it('en el menú, la marca en la que está y el valor de cada ajuste', () => {
    const { state } = play([press('main'), press('main')], WITH_SONG);
    const values = (audio: InstrumentStatus) =>
      Object.fromEntries(show(audio, state).rows.map(({ label, value }) => [label, value]));
    expect(show(WITH_SONG, state).title).toBe('CANCIÓN');
    expect(values(WITH_SONG)).toMatchObject({
      CANDIL: '•',
      RONDA: '',
      'TU ARCHIVO': '',
      VOLUMEN: '80 %',
      REPETIR: 'NO',
      'MARCAR TEMPO': '90 BPM',
      'MARCAR EL 1': '',
      QUITAR: '',
    });
    expect(values(PREPARING)['CANDIL']).toBe('•');
    // Un archivo sin tempo lo dice; con él, el suyo es el del transporte.
    expect(values(WITH_FILE)).toMatchObject({
      CANDIL: '',
      'TU ARCHIVO': '•',
      'MARCAR TEMPO': 'SIN MARCAR',
    });
    expect(values(status({ song: { ...FILE, bpm: 90 } }))['MARCAR TEMPO']).toBe('90 BPM');
  });

  it('con una canción, el aparato ya no está en reposo aunque la capa 1 siga vacía', () => {
    expect(restingDisplay(show(status(), initialState()))).toBe(true);
    expect(restingDisplay(show(status({ song: CANDIL }), initialState()))).toBe(false);
    expect(restingDisplay(show(PREPARING, initialState()))).toBe(false);
  });
});

describe('los valores para los lectores de pantalla y la pose', () => {
  it('el disco: lo que dura; agarrado, por dónde va', () => {
    expect(controlValue('disc', onSong(), WITH_SONG)).toEqual({
      now: 0,
      min: 0,
      max: 114,
      text: 'Canción, 1:54',
    });
    expect(controlValue('disc', { ...onSong(), discHeld: true }, WITH_SONG)).toEqual({
      now: 32,
      min: 0,
      max: 114,
      text: 'Congelada en 0:32 de 1:54',
    });
    expect(controlValue('disc', onSong(), PREPARING)?.text).toBe('Canción, preparándose');
    expect(controlValue('disc', initialState(), WITH_SONG)?.text).toBe('Sin capa');
  });

  it('el brazo: el filtro de lo que mueve, en el valor y en el aparato', () => {
    const { state } = play([turn('arm', 40)], WITH_SONG, onSong());
    const armAt = (from: InstrumentState) =>
      instrumentPose(from, WITH_SONG, displayModel(from, WITH_SONG, CONTEXT)).arm;
    expect(controlValue('arm', state, WITH_SONG)?.text).toBe('Filtro al 40 %');
    expect(armAt(state)).toBe(0.4);
    const layer = { ...state, onSong: false };
    expect(controlValue('arm', layer, WITH_SONG)?.text).toBe('Sin filtro');
    expect(armAt(layer)).toBe(0);
  });

  it('la pose dice si hay canción: cambia la etiqueta del disco', () => {
    const song = (audio: InstrumentStatus) =>
      instrumentPose(initialState(), audio, displayModel(initialState(), audio, CONTEXT)).song;
    expect(song(status())).toBe(false);
    expect(song(PREPARING)).toBe(true);
    expect(song(WITH_SONG)).toBe(true);
  });
});

describe('títulos y tiempos', () => {
  it('las incluidas, por su título; un archivo, por su nombre sin la extensión y sin pasarse', () => {
    expect(SONGS.map((song) => songTitle('library', song.id))).toEqual(
      SONGS.map((song) => song.title),
    );
    expect(songTitle('library', 'otra')).toBe('otra');
    expect(songTitle('file', 'Mi tema.mp3')).toBe('Mi tema');
    expect(songTitle('file', 'Vol. 2')).toBe('Vol. 2');
    expect(songTitle('file', '.mp3')).toBe('.mp3');
    const long = songTitle('file', '01 - Una canción con un nombre muy largo (directo).flac');
    expect(long).toBe('01 - Una canción con un nom…');
    expect([...long]).toHaveLength(28);
  });

  it('lo que dura, al segundo más cercano', () => {
    expect(SONGS.map((song) => songLength(song.seconds))).toEqual([
      '1:54',
      '1:40',
      '1:52',
      '2:12',
      '1:44',
      '1:39',
    ]);
    expect([0.4, 59.5, 359.7].map(songLength)).toEqual(['0:00', '1:00', '6:00']);
  });

  it('por dónde va: minutos y segundos cumplidos, sin redondear hacia arriba', () => {
    expect([0, 9.99, 60, 113.6, 360, -1].map(clock)).toEqual([
      '0:00',
      '0:09',
      '1:00',
      '1:53',
      '6:00',
      '0:00',
    ]);
  });
});
