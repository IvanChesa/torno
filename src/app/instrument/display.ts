/**
 * Pantalla del instrumento (PLAN §4.5): un modelo de texto que pintan el instrumento HTML y, en la
 * fase 5, la textura de la pantalla 3D. Tiene tres modos (principal, menú y confirmación o texto),
 * los pilotos de las capas y un resumen en frases para la región `aria-live` (la interfaz lo emite
 * con antirrebote).
 */
import { SONG_TARGET, TAKE_BARS } from './constants';
import { INSTRUMENT_CONTENT } from './instrument.content';
import {
  asLongAsSong,
  discTarget,
  initialState,
  menuItem,
  settingValue,
  songOn,
  type InstrumentState,
  type InstrumentStatus,
} from './instrument';
import { listAt, type MenuItem } from './menu';
import { SONG_CONTENT } from './song.content';
import { clock, songLength, songTitle } from './songs';
import { soundLabel } from './sounds';

export interface DisplayRow {
  readonly label: string;
  readonly value: string;
  readonly selected: boolean;
  /** Se está ajustando su valor. */
  readonly editing: boolean;
}

export interface LayerPilot {
  readonly hasContent: boolean;
  readonly muted: boolean;
  readonly selected: boolean;
  readonly recording: boolean;
  readonly pending: boolean;
}

export interface DisplayModel {
  readonly mode: 'main' | 'menu' | 'confirm' | 'text';
  readonly title: string;
  /** Líneas de texto (pantalla principal, pregunta de una confirmación o texto de ayuda). */
  readonly lines: readonly string[];
  /** Filas del menú (o las dos opciones de una confirmación). */
  readonly rows: readonly DisplayRow[];
  /** Línea de estado de abajo: cola, toma, disco o un aviso. */
  readonly status: string;
  readonly pilots: readonly LayerPilot[];
  /** Hay una canción puesta, o preparándose. */
  readonly song: boolean;
  /** El estado en una frase, para leerlo en voz (sin mayúsculas de pantalla). */
  readonly summary: string;
}

/** Lo que la pantalla necesita además del modelo. */
export interface DisplayContext {
  readonly recordSeconds: number;
  readonly countInBeats: number;
  readonly mic: 'off' | 'requesting' | 'on';
  /** Latencia automática estimada, en ms. */
  readonly autoLatencyMs: number;
  /** Aviso del momento (ya en mayúsculas), o `''`. */
  readonly message: string;
  /** Lo que se está haciendo y aún tarda (también en mayúsculas), o `''`. */
  readonly task: string;
}

const d = INSTRUMENT_CONTENT.display;
const m = INSTRUMENT_CONTENT.menu;
const s = SONG_CONTENT.display;

const decimal = (value: number, digits = 0) =>
  value.toFixed(digits).replace('.', ',').replace('-', '−');

export function displayModel(
  state: InstrumentState,
  status: InstrumentStatus,
  context: DisplayContext,
): DisplayModel {
  const pilots = status.layers.map((layer, i) => ({
    hasContent: layer.hasContent,
    muted: state.controls.layers[i]?.muted ?? false,
    selected: i === state.selected,
    recording: status.recording !== 'idle' && status.recordLayer === i,
    pending: layer.pending,
  }));
  const statusLine = statusText(state, status, context);
  const spokenStatus = statusText(state, status, context, true);
  const menu = state.menu;
  const model = (
    mode: DisplayModel['mode'],
    title: string,
    lines: readonly string[],
    rows: readonly DisplayRow[],
  ): DisplayModel => ({
    mode,
    title,
    lines,
    rows,
    status: statusLine,
    pilots,
    song: songOn(status) !== null,
    summary: summary(title, lines, rows, spokenStatus),
  });
  if (menu.open && menu.confirm) {
    const question = confirmQuestion(menu.confirm.action);
    const rows = [m.cancel, question.action].map((label, i) => ({
      label,
      value: '',
      selected: (i === 1) === menu.confirm!.yes,
      editing: false,
    }));
    return model('confirm', '', [question.question], rows);
  }
  if (menu.open) {
    const list = listAt(menu.path);
    const item = menuItem(menu);
    if (menu.reading && item?.kind === 'text') {
      return model('text', item.label, item.lines, []);
    }
    const rows = list.items.map((entry, i) => ({
      label: entry.label,
      value:
        i === menu.cursor && menu.edit
          ? formatSetting(entry, menu.edit.value)
          : itemValue(entry, state, status, context),
      selected: i === menu.cursor,
      editing: i === menu.cursor && menu.edit !== null,
    }));
    return model('menu', list.label, [], rows);
  }
  return model('main', '', mainLines(state, status), []);
}

function summary(
  title: string,
  lines: readonly string[],
  rows: readonly DisplayRow[],
  status: string,
): string {
  const parts: string[] = [];
  if (title) parts.push(title);
  parts.push(...lines);
  const selected = rows.find((row) => row.selected);
  if (selected) {
    const value = spoken(selected.value);
    parts.push(value ? `${selected.label}: ${value}` : selected.label);
  }
  if (status) parts.push(status);
  return sentences(parts);
}

/**
 * Lo que se lee de un valor de la pantalla: sin la flecha de los submenús y con la marca de lo
 * elegido dicha con palabras (un lector de pantalla leería el símbolo).
 */
function spoken(value: string): string {
  const inUse = value.endsWith('•');
  const clean = value.replace('›', '').replace('•', '').trim();
  if (!inUse) return clean;
  return clean ? `${clean} · ${d.inUse}` : d.inUse;
}

function mainLines(state: InstrumentState, status: InstrumentStatus): string[] {
  const transport = status.standby
    ? d.standby
    : status.transport === 'playing'
      ? d.playing
      : d.paused;
  const tempo = `${d.bpm(decimal(state.controls.bpm))} · ${transport}`;
  const song = songOn(status);
  if (song && discTarget(state, status) === SONG_TARGET) {
    return [tempo, `${s.song} · ${songTitle(song.source, song.id).toLocaleUpperCase('es-ES')}`];
  }
  const layer = status.layers[state.selected];
  const controls = state.controls.layers[state.selected];
  let content: string = d.empty;
  if (layer?.source === 'recording') content = d.recording;
  else if (layer?.source === 'library') content = soundLabel(layer.soundId);
  const muted = controls?.muted ? ` · ${d.muted}` : '';
  return [tempo, `${d.layer(state.selected + 1)} · ${content}${muted}`];
}

/** `aloud`: para leerla en voz, sin las cifras que cambian solas mientras suena la canción. */
function statusText(
  state: InstrumentState,
  status: InstrumentStatus,
  context: DisplayContext,
  aloud = false,
): string {
  if (context.message) return context.message;
  if (context.mic === 'requesting') return d.micRequest;
  if (status.recording === 'count-in')
    return d.countIn(Math.max(1, Math.ceil(context.countInBeats)));
  if (status.recording === 'recording') return d.recordingNow(decimal(context.recordSeconds, 1));
  const { song, songLoading: loading } = status;
  const onSong = song !== null && discTarget(state, status) === SONG_TARGET;
  if (state.discHeld) return onSong && !aloud ? s.disc(clock(song.position)) : d.disc;
  if (context.task) return context.task;
  if (loading) {
    if (loading.progress === null) return s.reading;
    return aloud ? s.preparing : s.progress(Math.round(loading.progress * 100));
  }
  if (song?.pending) return s.queued;
  const queued = status.layers.findIndex((layer) => layer.pending);
  if (queued >= 0) return d.queued(queued + 1);
  if (onSong && song.ended) return s.ended;
  if (onSong) return aloud ? '' : s.time(clock(song.position), songLength(song.duration));
  return d.takeLengths[TAKE_BARS.indexOf(state.settings.takeBars)] ?? '';
}

function itemValue(
  item: MenuItem,
  state: InstrumentState,
  status: InstrumentStatus,
  context: DisplayContext,
): string {
  const latency = state.settings.latency;
  switch (item.kind) {
    case 'list':
      return '›';
    case 'choice':
    case 'number':
      if (asLongAsSong(item.setting, state, status)) return SONG_CONTENT.menu.asLong;
      return formatSetting(item, settingValue(state, item.setting));
    case 'sound': {
      const layer = status.layers[state.selected];
      const current = layer?.source === 'library' ? layer.soundId : layer?.hasContent ? '' : null;
      return item.sound === current ? '•' : '';
    }
    case 'song': {
      const current = songOn(status);
      return current?.source === 'library' && current.id === item.song ? '•' : '';
    }
    case 'action':
      if (item.action === 'latencyAuto') {
        return latency.mode === 'auto' ? `${decimal(context.autoLatencyMs)} MS •` : '';
      }
      if (item.action === 'calibrate') {
        return latency.mode === 'calibrated' ? `${decimal(latency.ms, 1)} MS •` : '';
      }
      if (item.action === 'tapTempo') {
        return status.song?.source === 'file' && status.song.bpm === 0
          ? s.noTempo
          : d.bpm(decimal(state.controls.bpm));
      }
      if (item.action === 'openSong') return songOn(status)?.source === 'file' ? '•' : '';
      return '';
    case 'text':
      return '';
  }
}

function formatSetting(item: MenuItem, value: number): string {
  if (item.kind === 'choice') return item.options[value] ?? '';
  if (item.kind !== 'number') return '';
  switch (item.setting) {
    case 'pan':
      return value === 0 ? 'C' : value < 0 ? `I ${-value}` : `D ${value}`;
    case 'inputGain':
    case 'songLevel':
      return `${value} %`;
    case 'latencyManual':
      return `${value} MS`;
    default:
      return String(value);
  }
}

function confirmQuestion(action: NonNullable<InstrumentState['menu']['confirm']>['action']): {
  question: string;
  action: string;
} {
  switch (action.type) {
    case 'clear-layer':
      return m.confirm.clearLayer(action.layer + 1);
    case 'new-session':
      return m.confirm.newSession;
    case 'clear-autosave':
      return m.confirm.clearAutosave;
    case 'replace':
      return m.confirm.replaceRecording(action.layer + 1);
  }
}

/**
 * La pantalla en reposo (fase 11; revisión de estrategia, punto 2): la principal tal como sale al
 * abrir el instrumento (el tempo de partida en pausa, la capa 1 vacía y la toma de partida), sin
 * canción, sin nada grabado, en cola ni grabando y sin avisos. La del aparato 3D enseña entonces
 * «torno» en grande, que se lea de lejos (la portada, los pósteres y la imagen para compartir); al
 * primer cambio, el estado. Debajo del aparato, la lectura (`InstrumentScreen`) lo dice siempre.
 */
export function restingDisplay(display: DisplayModel): boolean {
  const [tempo, layer] = RESTING.lines;
  return (
    display.mode === 'main' &&
    display.lines[0] === tempo &&
    display.lines[1] === layer &&
    display.status === RESTING.status &&
    !display.song &&
    display.pilots.every((pilot) => !pilot.hasContent && !pilot.pending && !pilot.recording)
  );
}

const RESTING = (() => {
  const start = initialState();
  return {
    lines: [
      `${d.bpm(decimal(start.controls.bpm))} · ${d.paused}`,
      `${d.layer(start.selected + 1)} · ${d.empty}`,
    ],
    status: d.takeLengths[TAKE_BARS.indexOf(start.settings.takeBars)] ?? '',
  } as const;
})();

/**
 * Las filas del menú que caben a la vez (`size`) alrededor de la elegida: la elegida, con la de
 * antes si caben más de dos, y las siguientes; al final de la lista, las últimas. La misma ventana
 * en la pantalla del 3D y en su lectura.
 */
export function menuWindow<T extends { readonly selected: boolean }>(
  rows: readonly T[],
  size: number,
): readonly T[] {
  if (rows.length <= size) return rows;
  const selected = Math.max(
    0,
    rows.findIndex((row) => row.selected),
  );
  const start = Math.min(Math.max(0, selected - Math.floor((size - 1) / 2)), rows.length - size);
  return rows.slice(start, start + size);
}

/** «CAPA 2 · VACÍA» → «Capa 2, vacía.»: las líneas de pantalla, en frases para leer en voz. */
export function sentences(parts: readonly string[]): string {
  return parts
    .map((part) => {
      const lower = part.toLocaleLowerCase('es-ES').replaceAll(' · ', ', ');
      return `${lower.charAt(0).toLocaleUpperCase('es-ES')}${lower.slice(1)}.`;
    })
    .join(' ');
}
