/**
 * Modelo del instrumento (PLAN §4.5, D11): qué hace cada gesto sobre cada control, el menú y los
 * ajustes. Es una función pura: (estado, entrada, estado del audio) → (estado nuevo, intenciones).
 * Las **intenciones** («reproducir», «nivel de la capa 2 al 70 %», «guardar»…) no conocen el
 * protocolo del audio: `SessionStore` las traduce a llamadas del motor.
 *
 * Los valores que se mueven en directo (niveles, panoramas, filtros, volumen y tempo) viven aquí
 * (`controls`): la interfaz responde al momento y el estado del audio, que llega 30 veces por
 * segundo como mucho, los confirma.
 */
import { controlLayer, type ControlId } from './catalog';
import {
  DEFAULT_BPM,
  DISC_TURNS_PER_STEP,
  LAYER_COUNT,
  MAX_BPM,
  MIN_BPM,
  SONG_TARGET,
  TAKE_BARS,
  type TakeBars,
} from './constants';
import { listAt, SONG_LIST, type ActionId, type MenuItem, type SettingId } from './menu';
import { FIRST_PLAY_SOUND } from './sounds';

/** Tempo por pulsaciones: tras este tiempo sin pulsar, se empieza a contar de nuevo. */
export const TAP_RESET_MS = 2000;
/** Se promedian como mucho los últimos 4 intervalos. */
const TAP_INTERVALS = 4;

// --- Estado ------------------------------------------------------------------------------------

export interface LayerControls {
  /** 0–1. */
  readonly level: number;
  readonly muted: boolean;
  /** −1 (izquierda) a 1 (derecha). */
  readonly pan: number;
  readonly reversed: boolean;
  /** Brazo: 0 = sin filtro, 1 = el más cerrado. */
  readonly filter: number;
}

/** La canción: el nivel y la repetición se quedan de una a otra; el filtro, hasta que se quita. */
export interface SongControls {
  /** 0–1. */
  readonly level: number;
  /** Brazo, como en las capas. */
  readonly filter: number;
  readonly repeat: boolean;
}

export interface InstrumentControls {
  readonly layers: readonly LayerControls[];
  readonly song: SongControls;
  /** 0–1. */
  readonly volume: number;
  readonly bpm: number;
}

export type LatencyMode = 'auto' | 'calibrated' | 'manual';

export interface InstrumentSettings {
  readonly takeBars: TakeBars;
  readonly countIn: boolean;
  readonly metronome: boolean;
  readonly fitTempo: boolean;
  /** 0–2. */
  readonly inputGain: number;
  readonly latency: { readonly mode: LatencyMode; readonly ms: number };
  /** Exportar la mezcla: vueltas (1–8), fundido final y si va la canción. */
  readonly repeats: number;
  readonly fadeOut: boolean;
  readonly exportSong: boolean;
}

/** Lo que pide confirmación (con «Cancelar» seleccionado primero). */
export type ConfirmAction =
  | { readonly type: 'clear-layer'; readonly layer: number }
  | { readonly type: 'new-session' }
  | { readonly type: 'clear-autosave' }
  | { readonly type: 'replace'; readonly layer: number; readonly sound: string | null };

export interface MenuState {
  readonly open: boolean;
  /** Índices desde la raíz hasta la lista actual. */
  readonly path: readonly number[];
  readonly cursor: number;
  /** Ajustando un valor: el que se está probando y el que había (para volver con Esc). */
  readonly edit: { readonly value: number; readonly original: number } | null;
  /** Confirmación en pantalla: `yes` = la acción está seleccionada (empieza en «Cancelar»). */
  readonly confirm: { readonly action: ConfirmAction; readonly yes: boolean } | null;
  /** Leyendo un texto de ayuda. */
  readonly reading: boolean;
}

export interface InstrumentState {
  /** Capa elegida (0–3): la que se graba y a la que se le ponen los sonidos. */
  readonly selected: number;
  /** El disco y el brazo mueven la canción, si hay una, y no la capa elegida (`discTarget`). */
  readonly onSong: boolean;
  readonly controls: InstrumentControls;
  readonly settings: InstrumentSettings;
  readonly menu: MenuState;
  /** Vueltas del disco desde que se agarró. */
  readonly discTurns: number;
  readonly discHeld: boolean;
  /** Chuleta de atajos abierta. */
  readonly help: boolean;
  /**
   * Aún no se ha tocado con los bucles: la primera vez que se reproduce con la sesión vacía, la capa
   * 1 arranca con la batería y queda elegida la capa 2 (PLAN §0.1). Una canción no cuenta: al
   * quitarla, reproducir no se queda mudo.
   */
  readonly firstPlay: boolean;
  /** Cuándo se pulsó «MARCAR TEMPO» (ms, del reloj de la interfaz), los últimos 5. */
  readonly taps: readonly number[];
}

export const CLOSED_MENU: MenuState = {
  open: false,
  path: [],
  cursor: 0,
  edit: null,
  confirm: null,
  reading: false,
};

export const DEFAULT_LAYER: LayerControls = {
  level: 1,
  muted: false,
  pan: 0,
  reversed: false,
  filter: 0,
};

export const DEFAULT_SONG: SongControls = { level: 0.8, filter: 0, repeat: false };

export const DEFAULT_SETTINGS: InstrumentSettings = {
  takeBars: 0,
  countIn: true,
  metronome: false,
  fitTempo: true,
  inputGain: 1,
  latency: { mode: 'auto', ms: 0 },
  repeats: 4,
  fadeOut: true,
  exportSong: false,
};

export function initialState(): InstrumentState {
  return {
    selected: 0,
    onSong: false,
    controls: {
      layers: Array.from({ length: LAYER_COUNT }, () => DEFAULT_LAYER),
      song: DEFAULT_SONG,
      volume: 1,
      bpm: DEFAULT_BPM,
    },
    settings: DEFAULT_SETTINGS,
    menu: CLOSED_MENU,
    discTurns: 0,
    discHeld: false,
    help: false,
    firstPlay: true,
    taps: [],
  };
}

// --- Estado del audio (lo que el modelo necesita saber) ----------------------------------------

export interface InstrumentLayerStatus {
  readonly hasContent: boolean;
  readonly source: 'empty' | 'library' | 'recording';
  readonly soundId: string;
  readonly pending: boolean;
  readonly undo: number;
  readonly redo: number;
  readonly lengthBeats: number;
  readonly positionBeats: number;
}

/** De dónde sale una canción: una de las incluidas o un archivo de quien toca. */
export type SongSource = 'library' | 'file';

export interface InstrumentSongStatus {
  readonly source: SongSource;
  /** El id de la canción incluida o el nombre del archivo. */
  readonly id: string;
  /** Su tempo; 0 si no se sabe (un archivo al que no se le ha marcado). */
  readonly bpm: number;
  /** Por dónde va y lo que dura, en segundos de la canción a su velocidad. */
  readonly position: number;
  readonly duration: number;
  /** Con bucles sonando, espera al compás en el que entra. */
  readonly pending: boolean;
  /** Ha llegado al final, y los bucles siguen. */
  readonly ended: boolean;
}

/** La canción que se está preparando (la anterior sigue sonando hasta que entra). */
export interface InstrumentSongLoading {
  readonly source: SongSource;
  readonly id: string;
  /** De 0 a 1, o `null` si no se puede saber. */
  readonly progress: number | null;
}

export interface InstrumentStatus {
  readonly transport: 'stopped' | 'playing' | 'pausing';
  readonly recording: 'idle' | 'count-in' | 'recording';
  readonly recordLayer: number;
  readonly standby: boolean;
  readonly layers: readonly InstrumentLayerStatus[];
  readonly song: InstrumentSongStatus | null;
  readonly songLoading: InstrumentSongLoading | null;
}

/** La canción que hay o, si se está preparando otra, esa: la última que se ha pedido. */
export function songOn(
  status: InstrumentStatus,
): InstrumentSongStatus | InstrumentSongLoading | null {
  return status.songLoading ?? status.song;
}

/** ¿Va la canción en la mezcla que se exporta? Si no hay ninguna puesta, no. */
export function exportsSong({ settings }: InstrumentState, status: InstrumentStatus): boolean {
  return settings.exportSong && songOn(status) !== null;
}

/** Las vueltas, si la mezcla lleva la canción: dura lo que ella, y no se pueden cambiar. */
export function asLongAsSong(
  setting: SettingId,
  state: InstrumentState,
  status: InstrumentStatus,
): boolean {
  return setting === 'repeats' && exportsSong(state, status);
}

/** Lo que mueven el disco y el brazo: la canción (`SONG_TARGET`) o la capa elegida. */
export function discTarget(state: InstrumentState, status: InstrumentStatus): number {
  return state.onSong && songOn(status) ? SONG_TARGET : state.selected;
}

/** Cómo está el brazo: el filtro de lo que mueve. */
export function armFilter(state: InstrumentState, status: InstrumentStatus): number {
  const { layers, song } = state.controls;
  return (layers[discTarget(state, status)] ?? song).filter;
}

// --- Entradas e intenciones -----------------------------------------------------------------------

export type InstrumentInput =
  /** `at`: cuándo (ms, reloj de la interfaz), para el tempo por pulsaciones. */
  | { readonly type: 'press'; readonly control: ControlId; readonly at?: number }
  | { readonly type: 'hold'; readonly control: ControlId }
  /** Pasos de un dial, del brazo o de la rueda (negativo = hacia atrás). */
  | { readonly type: 'turn'; readonly control: ControlId; readonly steps: number }
  /** Valor absoluto, en las unidades del control (%, o BPM en el dial principal). */
  | { readonly type: 'set'; readonly control: ControlId; readonly value: number }
  | { readonly type: 'grab' }
  /** Vueltas del disco desde que se agarró. */
  | { readonly type: 'drag'; readonly turns: number }
  | { readonly type: 'drop' }
  | { readonly type: 'escape' }
  | { readonly type: 'select'; readonly layer: number }
  /** El disco y el brazo, a la canción. */
  | { readonly type: 'select-song' }
  /** Poner una canción incluida desde la lista de «Poner una canción». */
  | { readonly type: 'choose-song'; readonly song: string }
  /** Elegir un archivo del equipo para ponerlo como canción… */
  | { readonly type: 'open-song' }
  /** … y ya se ha elegido. */
  | { readonly type: 'choose-song-file' }
  | { readonly type: 'remove-song' }
  | { readonly type: 'toggle-help' };

export type InstrumentIntent =
  | { readonly type: 'play' }
  | { readonly type: 'pause' }
  | { readonly type: 'stop' }
  | {
      readonly type: 'record';
      readonly layer: number;
      readonly bars: TakeBars;
      readonly countIn: boolean;
      readonly fitTempo: boolean;
    }
  | { readonly type: 'cancel-recording' }
  | { readonly type: 'undo'; readonly layer: number }
  | { readonly type: 'redo'; readonly layer: number }
  /** El nivel, el filtro y el disco son de una capa o de la canción (`SONG_TARGET`). */
  | { readonly type: 'set-level'; readonly layer: number; readonly level: number }
  | { readonly type: 'set-mute'; readonly layer: number; readonly muted: boolean }
  | { readonly type: 'set-pan'; readonly layer: number; readonly pan: number }
  | { readonly type: 'set-reverse'; readonly layer: number; readonly reversed: boolean }
  | { readonly type: 'set-filter'; readonly layer: number; readonly amount: number }
  | { readonly type: 'set-tempo'; readonly bpm: number }
  | { readonly type: 'set-volume'; readonly volume: number }
  | { readonly type: 'set-sound'; readonly layer: number; readonly sound: string | null }
  /** Primera reproducción: poner el sonido en la capa y, cuando esté, reproducir. */
  | { readonly type: 'start-with-sound'; readonly layer: number; readonly sound: string }
  | { readonly type: 'disc-hold'; readonly layer: number }
  | { readonly type: 'disc-move'; readonly turns: number }
  | { readonly type: 'disc-release' }
  | { readonly type: 'set-metronome'; readonly enabled: boolean }
  | { readonly type: 'set-input-gain'; readonly gain: number }
  | { readonly type: 'set-latency'; readonly mode: LatencyMode; readonly ms: number }
  | { readonly type: 'calibrate' }
  | { readonly type: 'save' }
  | { readonly type: 'open' }
  | {
      readonly type: 'export-mix';
      readonly repeats: number;
      readonly fadeOut: boolean;
      /** La canción entera, con los bucles encima, y no unas vueltas de los bucles. */
      readonly withSong: boolean;
    }
  | { readonly type: 'export-stems' }
  | { readonly type: 'clear-layer'; readonly layer: number }
  | { readonly type: 'reset' }
  | { readonly type: 'clear-autosave' }
  | { readonly type: 'standby' }
  | { readonly type: 'wake' }
  /** Poner una canción incluida: suena en cuanto está. Si es la que hay, otra vez desde el principio. */
  | { readonly type: 'set-song'; readonly song: string }
  /** Abrir el selector para poner un archivo del equipo… */
  | { readonly type: 'open-song' }
  /** … y poner el que se ha elegido. */
  | { readonly type: 'set-song-file' }
  | { readonly type: 'remove-song' }
  | { readonly type: 'set-song-repeat'; readonly repeat: boolean }
  /** El tempo marcado sobre un archivo propio: lo toman él y el transporte. */
  | { readonly type: 'set-song-tempo'; readonly bpm: number }
  /** «Marcar el 1»: lo que sonaba en `at` (ms, reloj de la interfaz) es principio de compás. */
  | { readonly type: 'mark-bar'; readonly at: number }
  /** Algo no se puede hacer ahora (durante una toma). */
  | { readonly type: 'locked' }
  /** Hace falta una canción, y no hay ninguna. */
  | { readonly type: 'no-song' };

export interface Reduction {
  readonly state: InstrumentState;
  readonly intents: readonly InstrumentIntent[];
}

// --- Reductor --------------------------------------------------------------------------------------

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Redondeo a centésimas (los porcentajes) sin errores de coma flotante acumulados. */
const hundredths = (value: number) => Math.round(value * 100) / 100;

const done = (state: InstrumentState, ...intents: InstrumentIntent[]): Reduction => ({
  state,
  intents,
});

/** Un paso del instrumento. */
export function reduce(
  state: InstrumentState,
  input: InstrumentInput,
  status: InstrumentStatus,
): Reduction {
  const result = reduceInput(state, input, status);
  // Poner un sonido o grabar también cuenta como empezar: la primera reproducción ya no pone la
  // batería (aunque el estado del audio, que llega con retraso, aún diga que todo está vacío).
  const started = result.intents.some(({ type }) => type === 'set-sound' || type === 'record');
  return started && result.state.firstPlay
    ? { state: { ...result.state, firstPlay: false }, intents: result.intents }
    : result;
}

function reduceInput(
  state: InstrumentState,
  input: InstrumentInput,
  status: InstrumentStatus,
): Reduction {
  const taking = status.recording !== 'idle';
  switch (input.type) {
    case 'toggle-help':
      return done({ ...state, help: !state.help });
    case 'select':
      return select(state, input.layer, taking);
    case 'select-song':
      return songOn(status) ? done({ ...state, onSong: true }) : done(state, { type: 'no-song' });
    case 'choose-song':
      return chooseSong(state, input.song, status);
    case 'open-song':
      return done(state, { type: taking ? 'locked' : 'open-song' });
    case 'choose-song-file':
      return taking
        ? done(state, { type: 'locked' })
        : done({ ...state, onSong: true }, { type: 'set-song-file' });
    case 'remove-song':
      return removeSong(state, status);
    case 'escape':
      if (state.help) return done({ ...state, help: false });
      return menuBack(state);
    case 'grab': {
      if (taking) return done(state, { type: 'locked' });
      const layer = discTarget(state, status);
      // La canción no se puede agarrar hasta que entra.
      if (layer === SONG_TARGET && (status.song?.pending ?? true)) return done(state);
      return done({ ...state, discHeld: true, discTurns: 0 }, { type: 'disc-hold', layer });
    }
    case 'drag':
      if (!state.discHeld) return done(state);
      return done({ ...state, discTurns: input.turns }, { type: 'disc-move', turns: input.turns });
    case 'drop':
      if (!state.discHeld) return done(state);
      return done({ ...state, discHeld: false, discTurns: 0 }, { type: 'disc-release' });
    case 'press':
      return press(state, input.control, status, input.at);
    case 'hold':
      return hold(state, input.control, status);
    case 'turn':
      return turn(state, input.control, input.steps, status);
    case 'set':
      return set(state, input.control, input.value, status);
  }
}

function select(state: InstrumentState, layer: number, taking: boolean): Reduction {
  if (!Number.isInteger(layer) || layer < 0 || layer >= LAYER_COUNT) return done(state);
  if (layer === state.selected) return done(state.onSong ? { ...state, onSong: false } : state);
  if (taking) return done(state, { type: 'locked' });
  return done({ ...state, selected: layer, onSong: false });
}

/** Poner una canción. La que ya está puesta vuelve a empezar; la que se está preparando, sigue. */
function chooseSong(state: InstrumentState, song: string, status: InstrumentStatus): Reduction {
  if (status.recording !== 'idle') return done(state, { type: 'locked' });
  const next = { ...state, onSong: true };
  const loading = status.songLoading;
  if (loading?.source === 'library' && loading.id === song) return done(next);
  return done(next, { type: 'set-song', song });
}

function removeSong(state: InstrumentState, status: InstrumentStatus): Reduction {
  if (!songOn(status)) return done(state, { type: 'no-song' });
  if (status.recording !== 'idle') return done(state, { type: 'locked' });
  return done(withSong({ ...state, onSong: false }, { filter: 0 }), { type: 'remove-song' });
}

function press(
  state: InstrumentState,
  control: ControlId,
  status: InstrumentStatus,
  at = NaN,
): Reduction {
  const layer = controlLayer(control);
  if (layer >= 0) return select(state, layer, status.recording !== 'idle');
  const { settings } = state;
  switch (control) {
    case 'play': {
      if (status.transport === 'playing') return done(state, { type: 'pause' });
      const empty = status.layers.every((layer) => !layer.hasContent);
      // Solo hay una canción, puesta o preparándose: suena ella.
      if (empty && songOn(status)) return done(state, { type: 'play' });
      const started = state.firstPlay ? { ...state, firstPlay: false } : state;
      if (state.firstPlay && empty && status.recording === 'idle') {
        return done(
          { ...started, selected: 1 },
          { type: 'start-with-sound', layer: 0, sound: FIRST_PLAY_SOUND },
        );
      }
      return done(started, { type: 'play' });
    }
    case 'record': {
      const taking = status.recording !== 'idle';
      // Se graba en una capa: al empezar, la pantalla dice en cuál, y el disco y el brazo van con ella.
      const next = taking || !state.onSong ? state : { ...state, onSong: false };
      return done(next, {
        type: 'record',
        // Con una toma en marcha, grabar la cierra (en su capa).
        layer: taking ? status.recordLayer : state.selected,
        bars: settings.takeBars,
        countIn: settings.countIn,
        fitTempo: settings.fitTempo,
      });
    }
    case 'undo':
      if (status.recording !== 'idle') return done(state, { type: 'locked' });
      return done(state, { type: 'undo', layer: state.selected });
    case 'standby':
      return done(state, { type: status.standby ? 'wake' : 'standby' });
    case 'main':
      return menuPress(state, status, at);
    default:
      return done(state);
  }
}

function hold(state: InstrumentState, control: ControlId, status: InstrumentStatus): Reduction {
  const layer = controlLayer(control);
  if (layer >= 0) {
    const muted = !state.controls.layers[layer]!.muted;
    return done(withLayer(state, layer, { muted }), { type: 'set-mute', layer, muted });
  }
  switch (control) {
    case 'play':
      return done(state, { type: 'stop' });
    case 'record':
      return done(state, { type: 'cancel-recording' });
    case 'undo':
      if (status.recording !== 'idle') return done(state, { type: 'locked' });
      return done(state, { type: 'redo', layer: state.selected });
    case 'main':
      return menuBack(state);
    default:
      return done(state);
  }
}

function turn(
  state: InstrumentState,
  control: ControlId,
  steps: number,
  status: InstrumentStatus,
): Reduction {
  if (!Number.isFinite(steps) || steps === 0) return done(state);
  const layer = controlLayer(control);
  const { controls } = state;
  if (layer >= 0) return set(state, control, controls.layers[layer]!.level * 100 + steps, status);
  switch (control) {
    case 'main':
      if (state.menu.open) return menuTurn(state, steps, status);
      return set(state, 'main', controls.bpm + steps, status);
    case 'arm':
      return set(state, 'arm', armFilter(state, status) * 100 + steps, status);
    case 'volume':
      return set(state, 'volume', controls.volume * 100 + steps, status);
    case 'disc':
      // Con el teclado: cada paso, 1/16 de vuelta (el paso grande, 10/16).
      if (!state.discHeld) return done(state);
      return reduce(
        state,
        { type: 'drag', turns: state.discTurns + steps * DISC_TURNS_PER_STEP },
        status,
      );
    default:
      return done(state);
  }
}

function set(
  state: InstrumentState,
  control: ControlId,
  value: number,
  status: InstrumentStatus,
): Reduction {
  if (!Number.isFinite(value)) return done(state);
  const layer = controlLayer(control);
  if (layer >= 0) {
    const level = hundredths(clamp(value, 0, 100) / 100);
    if (level === state.controls.layers[layer]!.level) return done(state);
    return done(withLayer(state, layer, { level }), { type: 'set-level', layer, level });
  }
  switch (control) {
    case 'main': {
      if (state.menu.open) return done(state);
      if (status.recording !== 'idle') return done(state, { type: 'locked' });
      const bpm = clamp(Math.round(value), MIN_BPM, MAX_BPM);
      if (bpm === state.controls.bpm) return done(state);
      return done({ ...state, controls: { ...state.controls, bpm } }, { type: 'set-tempo', bpm });
    }
    case 'arm': {
      const amount = hundredths(clamp(value, 0, 100) / 100);
      if (amount === armFilter(state, status)) return done(state);
      const layer = discTarget(state, status);
      const change = { filter: amount };
      return done(
        layer === SONG_TARGET ? withSong(state, change) : withLayer(state, layer, change),
        { type: 'set-filter', layer, amount },
      );
    }
    case 'volume': {
      const volume = hundredths(clamp(value, 0, 100) / 100);
      if (volume === state.controls.volume) return done(state);
      return done(
        { ...state, controls: { ...state.controls, volume } },
        { type: 'set-volume', volume },
      );
    }
    default:
      return done(state);
  }
}

function withLayer(
  state: InstrumentState,
  layer: number,
  change: Partial<LayerControls>,
): InstrumentState {
  const layers = state.controls.layers.map((controls, i) =>
    i === layer ? { ...controls, ...change } : controls,
  );
  return { ...state, controls: { ...state.controls, layers } };
}

function withSong(state: InstrumentState, change: Partial<SongControls>): InstrumentState {
  const { controls } = state;
  return { ...state, controls: { ...controls, song: { ...controls.song, ...change } } };
}

// --- Menú ----------------------------------------------------------------------------------------

/** El elemento bajo el cursor. */
export function menuItem(menu: MenuState): MenuItem | undefined {
  return listAt(menu.path).items[menu.cursor];
}

function menuPress(state: InstrumentState, status: InstrumentStatus, at: number): Reduction {
  const menu = state.menu;
  if (!menu.open) return done({ ...state, menu: { ...CLOSED_MENU, open: true } });
  if (menu.confirm) {
    const closed = { ...state, menu: { ...menu, confirm: null } };
    return menu.confirm.yes ? confirmed(closed, menu.confirm.action, status) : done(closed);
  }
  if (menu.reading) return done({ ...state, menu: { ...menu, reading: false } });
  if (menu.edit) {
    // Pulsar deja el valor que se estaba probando (ya aplicado al girar).
    return done({ ...state, menu: { ...menu, edit: null } });
  }
  const item = menuItem(menu);
  if (!item) return done(state);
  switch (item.kind) {
    case 'list': {
      const songs = item === SONG_LIST;
      return done({
        ...state,
        // Con una canción puesta, entrar en CANCIÓN también le lleva el disco y el brazo.
        onSong: state.onSong || (songs && songOn(status) !== null),
        menu: {
          ...menu,
          path: [...menu.path, menu.cursor],
          cursor: songs ? songRow(status) : 0,
        },
      });
    }
    case 'text':
      return done({ ...state, menu: { ...menu, reading: true } });
    case 'choice':
    case 'number': {
      if (asLongAsSong(item.setting, state, status)) return done(state);
      const value = settingValue(state, item.setting);
      return done({ ...state, menu: { ...menu, edit: { value, original: value } } });
    }
    case 'sound':
      return chooseSound(state, item.sound, status);
    case 'song':
      return chooseSong(state, item.song, status);
    case 'action':
      return menuAction(state, item.action, status, at);
  }
}

/** La fila de CANCIÓN en la que está la canción puesta (o la primera): la lista se abre por ella. */
function songRow(status: InstrumentStatus): number {
  const current = songOn(status);
  if (!current) return 0;
  const row = SONG_LIST.items.findIndex((item) =>
    current.source === 'file'
      ? item.kind === 'action' && item.action === 'openSong'
      : item.kind === 'song' && item.song === current.id,
  );
  return Math.max(0, row);
}

/**
 * Tempo por pulsaciones (PLAN fase 3, tarea 6): cada pulsación del dial sobre «MARCAR TEMPO» marca
 * un pulso; con dos o más, el tempo es la media de los últimos intervalos (hasta 4). Tras 2 s sin
 * pulsar, se empieza de nuevo. Con un archivo propio puesto, se marca el suyo: los bucles pasan a ir
 * con él.
 */
function tapTempo(state: InstrumentState, status: InstrumentStatus, at: number): Reduction {
  if (!Number.isFinite(at)) return done(state);
  if (status.recording !== 'idle') return done(state, { type: 'locked' });
  const last = state.taps[state.taps.length - 1];
  const fresh = last === undefined || at - last > TAP_RESET_MS || at <= last;
  const taps = fresh ? [at] : [...state.taps, at].slice(-(TAP_INTERVALS + 1));
  const tapped = { ...state, taps };
  if (taps.length < 2) return done(tapped);
  const interval = (taps[taps.length - 1]! - taps[0]!) / (taps.length - 1);
  const bpm = clamp(Math.round(60_000 / interval), MIN_BPM, MAX_BPM);
  const song = status.song?.source === 'file' ? status.song : null;
  // Un archivo sin tempo lo recibe aunque sea el que ya llevaba el transporte.
  if (bpm === state.controls.bpm && song?.bpm !== 0) return done(tapped);
  return done(
    { ...tapped, controls: { ...tapped.controls, bpm } },
    { type: song ? 'set-song-tempo' : 'set-tempo', bpm },
  );
}

function menuBack(state: InstrumentState): Reduction {
  const menu = state.menu;
  if (!menu.open) return done(state);
  if (menu.confirm) return done({ ...state, menu: { ...menu, confirm: null } });
  if (menu.reading) return done({ ...state, menu: { ...menu, reading: false } });
  if (menu.edit) {
    // Volver deshace lo que se estaba probando.
    const item = menuItem(menu);
    const reverted = { ...state, menu: { ...menu, edit: null } };
    return item && (item.kind === 'choice' || item.kind === 'number')
      ? applySetting(reverted, item.setting, menu.edit.original)
      : done(reverted);
  }
  if (menu.path.length === 0) return done({ ...state, menu: CLOSED_MENU });
  return done({
    ...state,
    menu: { ...menu, path: menu.path.slice(0, -1), cursor: menu.path[menu.path.length - 1]! },
  });
}

function menuTurn(state: InstrumentState, steps: number, status: InstrumentStatus): Reduction {
  const menu = state.menu;
  if (menu.confirm) {
    // Dos opciones: girar a la derecha elige la acción; a la izquierda, «Cancelar».
    return done({ ...state, menu: { ...menu, confirm: { ...menu.confirm, yes: steps > 0 } } });
  }
  if (menu.reading) return done(state);
  if (menu.edit) {
    const item = menuItem(menu);
    if (!item || (item.kind !== 'choice' && item.kind !== 'number')) return done(state);
    const value =
      item.kind === 'choice'
        ? clamp(menu.edit.value + steps, 0, item.options.length - 1)
        : clamp(menu.edit.value + steps * item.step, item.min, item.max);
    if (value === menu.edit.value) return done(state);
    if (item.setting === 'reverse' && status.recording !== 'idle')
      return done(state, { type: 'locked' });
    const editing = { ...state, menu: { ...menu, edit: { ...menu.edit, value } } };
    return applySetting(editing, item.setting, value);
  }
  // Recorrer: solo mueve el cursor (nunca cambia el audio).
  const count = listAt(menu.path).items.length;
  const cursor = clamp(
    menu.cursor + Math.sign(steps) * Math.min(Math.abs(steps), count),
    0,
    count - 1,
  );
  return done({ ...state, menu: { ...menu, cursor } });
}

/** Valor de un ajuste en las unidades del menú (índice de la opción o el número que se ve). */
export function settingValue(state: InstrumentState, setting: SettingId): number {
  const { settings, controls, selected } = state;
  switch (setting) {
    case 'takeBars':
      return TAKE_BARS.indexOf(settings.takeBars);
    case 'countIn':
      return Number(settings.countIn);
    case 'metronome':
      return Number(settings.metronome);
    case 'fitTempo':
      return Number(settings.fitTempo);
    case 'fadeOut':
      return Number(settings.fadeOut);
    case 'exportSong':
      return Number(settings.exportSong);
    case 'reverse':
      return Number(controls.layers[selected]!.reversed);
    case 'pan':
      return Math.round(controls.layers[selected]!.pan * 100);
    case 'inputGain':
      return Math.round(settings.inputGain * 100);
    case 'latencyManual':
      return Math.round(settings.latency.ms);
    case 'repeats':
      return settings.repeats;
    case 'songLevel':
      return Math.round(controls.song.level * 100);
    case 'songRepeat':
      return Number(controls.song.repeat);
  }
}

function applySetting(state: InstrumentState, setting: SettingId, value: number): Reduction {
  const settings = state.settings;
  const withSettings = (change: Partial<InstrumentSettings>) => ({
    ...state,
    settings: { ...settings, ...change },
  });
  const layer = state.selected;
  switch (setting) {
    case 'takeBars':
      return done(withSettings({ takeBars: TAKE_BARS[value] ?? 0 }));
    case 'countIn':
      return done(withSettings({ countIn: value === 1 }));
    case 'fitTempo':
      return done(withSettings({ fitTempo: value === 1 }));
    case 'fadeOut':
      return done(withSettings({ fadeOut: value === 1 }));
    case 'exportSong':
      return done(withSettings({ exportSong: value === 1 }));
    case 'repeats':
      return done(withSettings({ repeats: value }));
    case 'metronome':
      return done(withSettings({ metronome: value === 1 }), {
        type: 'set-metronome',
        enabled: value === 1,
      });
    case 'inputGain':
      return done(withSettings({ inputGain: value / 100 }), {
        type: 'set-input-gain',
        gain: value / 100,
      });
    case 'latencyManual':
      return done(withSettings({ latency: { mode: 'manual', ms: value } }), {
        type: 'set-latency',
        mode: 'manual',
        ms: value,
      });
    case 'reverse':
      return done(withLayer(state, layer, { reversed: value === 1 }), {
        type: 'set-reverse',
        layer,
        reversed: value === 1,
      });
    case 'pan':
      return done(withLayer(state, layer, { pan: value / 100 }), {
        type: 'set-pan',
        layer,
        pan: value / 100,
      });
    case 'songLevel':
      return done(withSong(state, { level: value / 100 }), {
        type: 'set-level',
        layer: SONG_TARGET,
        level: value / 100,
      });
    case 'songRepeat':
      return done(withSong(state, { repeat: value === 1 }), {
        type: 'set-song-repeat',
        repeat: value === 1,
      });
  }
}

function chooseSound(
  state: InstrumentState,
  sound: string | null,
  status: InstrumentStatus,
): Reduction {
  if (status.recording !== 'idle') return done(state, { type: 'locked' });
  const layer = state.selected;
  if (status.layers[layer]?.source === 'recording') {
    // Sustituir una grabación pide confirmación, con «Cancelar» seleccionado.
    return done({
      ...state,
      menu: { ...state.menu, confirm: { action: { type: 'replace', layer, sound }, yes: false } },
    });
  }
  return done(state, { type: 'set-sound', layer, sound });
}

/** `at`: cuándo se ha pulsado (ms), para las que marcan el ritmo. */
function menuAction(
  state: InstrumentState,
  action: ActionId,
  status: InstrumentStatus,
  at: number,
): Reduction {
  const taking = status.recording !== 'idle';
  const ask = (confirm: ConfirmAction) =>
    done({ ...state, menu: { ...state.menu, confirm: { action: confirm, yes: false } } });
  switch (action) {
    case 'tapTempo':
      return tapTempo(state, status, at);
    case 'latencyAuto':
      return done(
        { ...state, settings: { ...state.settings, latency: { mode: 'auto', ms: 0 } } },
        { type: 'set-latency', mode: 'auto', ms: 0 },
      );
    case 'calibrate':
      return taking ? done(state, { type: 'locked' }) : done(state, { type: 'calibrate' });
    case 'save':
      return taking ? done(state, { type: 'locked' }) : done(state, { type: 'save' });
    case 'open':
      return taking ? done(state, { type: 'locked' }) : done(state, { type: 'open' });
    case 'exportMix':
      return taking
        ? done(state, { type: 'locked' })
        : done(state, {
            type: 'export-mix',
            repeats: state.settings.repeats,
            fadeOut: state.settings.fadeOut,
            withSong: exportsSong(state, status),
          });
    case 'exportStems':
      return taking ? done(state, { type: 'locked' }) : done(state, { type: 'export-stems' });
    case 'clearLayer':
      return taking
        ? done(state, { type: 'locked' })
        : ask({ type: 'clear-layer', layer: state.selected });
    case 'newSession':
      return taking ? done(state, { type: 'locked' }) : ask({ type: 'new-session' });
    case 'clearAutosave':
      return ask({ type: 'clear-autosave' });
    case 'openSong':
      return reduceInput(state, { type: 'open-song' }, status);
    case 'markBar':
      if (!status.song) return done(state, { type: 'no-song' });
      return done(state, taking ? { type: 'locked' } : { type: 'mark-bar', at });
    case 'removeSong':
      return removeSong(state, status);
  }
}

function confirmed(
  state: InstrumentState,
  action: ConfirmAction,
  status: InstrumentStatus,
): Reduction {
  if (status.recording !== 'idle' && action.type !== 'clear-autosave') {
    return done(state, { type: 'locked' });
  }
  switch (action.type) {
    case 'clear-layer':
      return done(state, { type: 'clear-layer', layer: action.layer });
    case 'new-session':
      return done(
        {
          ...state,
          selected: 0,
          onSong: false,
          controls: { ...initialState().controls, volume: state.controls.volume },
        },
        { type: 'reset' },
      );
    case 'clear-autosave':
      return done(state, { type: 'clear-autosave' });
    case 'replace':
      return done(state, { type: 'set-sound', layer: action.layer, sound: action.sound });
  }
}
