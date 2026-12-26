/**
 * «Tu primer bucle» (PLAN fase 13.a): la guía de la primera visita, en cinco pasos. Aquí está lo que
 * mira y lo que indica: en qué paso va, si el gesto ya está hecho y qué control señala. Solo lee el
 * instrumento y el estado del audio: nunca los cambia. Los textos y el componente están en
 * `features/instrument-common/` (`first-loop*.ts`).
 *
 * Un paso se cumple con el gesto, se haga como se haga (ratón, dedo o teclado) y donde se haga: vale
 * cualquier capa. Lo que ya estaba así al empezar el paso no cuenta (`from`).
 */
import { layerControl, type ControlId } from './catalog';
import { DISC_TURNS_PER_STEP, SONG_TARGET } from './constants';
import {
  discTarget,
  songOn,
  type InstrumentLayerStatus,
  type InstrumentState,
  type InstrumentStatus,
} from './instrument';
import { INSTRUMENT_CONTENT } from './instrument.content';
import { listAt } from './menu';
import { FIRST_PLAY_SOUND } from './sounds';

export type FirstLoopStep = 'play' | 'sound' | 'level' | 'shape' | 'record';

/** Los pasos, en orden. El último es opcional (pide el micrófono): se dice en su texto. */
export const FIRST_LOOP_STEPS: readonly FirstLoopStep[] = [
  'play',
  'sound',
  'level',
  'shape',
  'record',
];

/** Lo que hay que mover el nivel de una capa, y el brazo, para que cuente (0–1). */
const LEVEL_CHANGE = 0.1;
const FILTER_CHANGE = 0.05;
/** Diez pasos del 1 % no suman 0,1 exacto. */
const moved = (now: number, before: number, change: number) =>
  Math.abs(now - before) > change - 1e-6;
/** Dónde está SONIDO en el menú (por su nombre: el menú puede crecer por delante). */
const SOUND_ITEM = listAt([]).items.findIndex(
  (item) => item.label === INSTRUMENT_CONTENT.menu.sound,
);

/** Cómo estaba una capa al empezar el paso. */
interface LayerBefore {
  /** Qué sonido tiene: cambia con cada sonido y con cada toma. */
  readonly content: string;
  readonly level: number;
  readonly filter: number;
}

export interface FirstLoop {
  /** El paso, desde 0; `FIRST_LOOP_STEPS.length` es el final. */
  readonly index: number;
  /** El gesto del paso ya está hecho: se enseña la marca y, después, el siguiente. */
  readonly done: boolean;
  /** Al empezar el paso no había nada y nunca se había reproducido. */
  readonly first: boolean;
  /** La capa a la que se le ha puesto un sonido, de la que habla el paso del nivel (0–3). */
  readonly layer: number;
  readonly from: readonly LayerBefore[];
  /** El filtro de la canción al empezar el paso: con ella puesta, es lo que mueve el brazo. */
  readonly songFilter: number;
  /** El disco se ha movido con la mano y aún no se ha soltado. */
  readonly scrubbing: boolean;
}

/** Cada cosa que puede decir la guía (los textos, en `first-loop.content.ts`). */
export type FirstLoopCueId =
  // 1 · Reproducir: la primera vez (la capa 1 arranca con la batería) o con algo ya puesto.
  | 'play-first'
  | 'play'
  // 2 · Un sonido para otra capa: elegirla, abrir el menú y entrar en SONIDO, su familia y él.
  | 'pick-empty'
  | 'open-menu'
  | 'open-menu-change'
  | 'root'
  | 'root-turn'
  | 'other-menu'
  | 'families'
  | 'family'
  | 'sounds'
  | 'question'
  | 'queued'
  // 3 · Su nivel (con el menú abierto, también cómo se sale de él).
  | 'level'
  | 'level-menu'
  // 4 · El brazo o el disco.
  | 'pick-sounding'
  | 'shape'
  | 'shape-song'
  // 5 · Grabar, opcional.
  | 'record-pick'
  | 'record'
  | 'count-in'
  | 'recording'
  // El final: con un bucle hecho, o sin nada (todo saltado).
  | 'end'
  | 'end-empty';

export interface FirstLoopCue {
  readonly id: FirstLoopCueId;
  /** El control que se señala, o `null` (el final). */
  readonly control: ControlId | null;
  /** La capa de la que habla (1–4). */
  readonly layer: number;
}

/** La guía desde el principio. Si ya suena algo, reproducir no hace falta: empieza por el sonido. */
export function startFirstLoop(state: InstrumentState, status: InstrumentStatus): FirstLoop {
  return at(status.transport === 'playing' ? 1 : 0, state.selected, state, status);
}

/** Lo que cambia en la guía con el instrumento y el audio de ahora: si el paso se ha cumplido. */
export function watchFirstLoop(
  loop: FirstLoop,
  state: InstrumentState,
  status: InstrumentStatus,
): FirstLoop {
  if (loop.done) return loop;
  const done = (change: Partial<FirstLoop> = {}): FirstLoop => ({ ...loop, ...change, done: true });
  const { layers } = state.controls;
  switch (FIRST_LOOP_STEPS[loop.index]) {
    case 'play':
      return status.transport === 'playing' ? done() : loop;
    case 'sound': {
      const layer = changedLayer(loop, state, status, (now) => now.hasContent);
      return layer < 0 ? loop : done({ layer });
    }
    case 'level':
      return layers.some((now, i) => moved(now.level, loop.from[i]!.level, LEVEL_CHANGE))
        ? done()
        : loop;
    case 'shape': {
      if (layers.some((now, i) => moved(now.filter, loop.from[i]!.filter, FILTER_CHANGE))) {
        return done();
      }
      if (
        discTarget(state, status) === SONG_TARGET &&
        moved(state.controls.song.filter, loop.songFilter, FILTER_CHANGE)
      ) {
        return done();
      }
      // El disco cuenta al soltarlo, si se ha movido: el paso no cambia con él en la mano.
      if (loop.scrubbing) return state.discHeld ? loop : done();
      return state.discHeld && Math.abs(state.discTurns) >= DISC_TURNS_PER_STEP
        ? { ...loop, scrubbing: true }
        : loop;
    }
    case 'record':
      return status.recording === 'idle' &&
        changedLayer(loop, state, status, (now) => now.source === 'recording') >= 0
        ? done()
        : loop;
    default:
      return loop;
  }
}

/** El paso siguiente (con este hecho, o saltado); tras el último, el final. */
export function nextFirstLoop(
  loop: FirstLoop,
  state: InstrumentState,
  status: InstrumentStatus,
): FirstLoop {
  const index = Math.min(loop.index + 1, FIRST_LOOP_STEPS.length);
  // Si se ha saltado el sonido, el paso del nivel habla de una capa que suene, si la hay.
  const sounding = (i: number) => status.layers[i]?.hasContent ?? false;
  const layer = [loop.layer, state.selected, ...indexes(status)].find(sounding) ?? state.selected;
  return at(index, layer, state, status);
}

/** Lo que dice la guía ahora y el control que señala. */
export function firstLoopCue(
  loop: FirstLoop,
  state: InstrumentState,
  status: InstrumentStatus,
): FirstLoopCue {
  const cue = (
    id: FirstLoopCueId,
    control: ControlId | null,
    layer = state.selected,
  ): FirstLoopCue => ({ id, control, layer: layer + 1 });
  const has = (i: number) => status.layers[i]?.hasContent ?? false;
  const all = indexes(status);
  switch (FIRST_LOOP_STEPS[loop.index]) {
    case 'play': {
      // La primera vez, la capa 1 arranca con la batería: lo dice también entre pulsar y que suene,
      // con ella ya puesta. Con una sesión recuperada, no; y con una canción, suena ella.
      const drums = status.layers.every(
        (now, i) => !now.hasContent || (i === 0 && now.soundId === FIRST_PLAY_SOUND),
      );
      return cue(loop.first && drums && !songOn(status) ? 'play-first' : 'play', 'play', 0);
    }
    case 'sound':
      return soundCue(state, status, cue);
    case 'level': {
      const control = layerControl(loop.layer);
      return cue(state.menu.open ? 'level-menu' : 'level', control, loop.layer);
    }
    case 'shape': {
      if (discTarget(state, status) === SONG_TARGET) return cue('shape-song', 'arm');
      // El brazo filtra la capa elegida: si está vacía, no se oye nada.
      const sounding = all.find(has);
      if (has(state.selected) || sounding === undefined) return cue('shape', 'arm');
      return cue('pick-sounding', layerControl(sounding), sounding);
    }
    case 'record': {
      if (status.recording === 'recording') return cue('recording', 'record', status.recordLayer);
      if (status.recording === 'count-in') return cue('count-in', 'record', status.recordLayer);
      const empty = all.find((i) => !has(i));
      if (!has(state.selected) || empty === undefined) return cue('record', 'record');
      return cue('record-pick', layerControl(empty), empty);
    }
    default:
      return cue(all.some(has) ? 'end' : 'end-empty', null);
  }
}

// --- Por dentro -----------------------------------------------------------------------------------

const indexes = (status: InstrumentStatus): readonly number[] => status.layers.map((_, i) => i);

function at(
  index: number,
  layer: number,
  state: InstrumentState,
  status: InstrumentStatus,
): FirstLoop {
  const from = state.controls.layers.map((controls, i) => ({
    content: contentOf(status.layers[i]),
    level: controls.level,
    filter: controls.filter,
  }));
  const first = state.firstPlay && !status.layers.some((now) => now.hasContent);
  const songFilter = state.controls.song.filter;
  return { index, done: false, first, layer, from, songFilter, scrubbing: false };
}

/** Lo que identifica el sonido de una capa: el mismo sonido puesto otra vez también es un cambio. */
function contentOf(layer: InstrumentLayerStatus | undefined): string {
  return layer ? `${layer.source} ${layer.soundId} ${layer.undo}` : '';
}

/** La capa cuyo sonido ha cambiado desde el principio del paso (antes la elegida), o −1. */
function changedLayer(
  loop: FirstLoop,
  state: InstrumentState,
  status: InstrumentStatus,
  counts: (layer: InstrumentLayerStatus) => boolean,
): number {
  const changed = (i: number) => {
    const now = status.layers[i];
    return now !== undefined && counts(now) && contentOf(now) !== loop.from[i]?.content;
  };
  return [state.selected, ...indexes(status)].find(changed) ?? -1;
}

/**
 * El segundo paso va con el menú: dice lo que toca según dónde esté abierto. La capa, la elegida si
 * está vacía; si no, la primera vacía (la primera vez, reproducir ya deja elegida la 2).
 */
function soundCue(
  state: InstrumentState,
  status: InstrumentStatus,
  cue: (id: FirstLoopCueId, control: ControlId, layer?: number) => FirstLoopCue,
): FirstLoopCue {
  const { menu, selected } = state;
  const queued = status.layers.findIndex((layer) => layer.pending);
  if (queued >= 0) return cue('queued', layerControl(queued), queued);
  if (menu.confirm) return cue('question', 'main');
  const has = (i: number) => status.layers[i]?.hasContent ?? false;
  if (!menu.open) {
    if (!has(selected)) return cue('open-menu', 'main');
    const empty = indexes(status).find((i) => !has(i));
    return empty === undefined
      ? cue('open-menu-change', 'main')
      : cue('pick-empty', layerControl(empty), empty);
  }
  // En la raíz, SONIDO; dentro, las familias y, en cada una, sus sonidos.
  const [branch] = menu.path;
  if (branch === undefined) {
    return cue(menu.cursor === SOUND_ITEM ? 'root' : 'root-turn', 'main');
  }
  if (branch !== SOUND_ITEM) return cue('other-menu', 'main');
  if (menu.path.length > 1) return cue('sounds', 'main');
  return cue(menu.cursor === 0 ? 'families' : 'family', 'main');
}
