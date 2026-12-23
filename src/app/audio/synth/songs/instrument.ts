/**
 * Lo que comparten los instrumentos de las canciones: la nota ya interpretada (en segundos, no en
 * pulsos), el sitio donde suena y la escala de fuerzas.
 */
import { dbToGain } from '../effects';
import type { Random } from '../random';
import type { Bus, NoteBuffer } from './stereo';

/** Una nota lista para sonar. */
export interface PlayedNote {
  /** Segundos desde el principio de la canción. */
  readonly time: number;
  /** Segundos que se mantiene (con el pedal ya contado). */
  readonly seconds: number;
  /** Nota MIDI (con decimales si está desafinada). */
  readonly midi: number;
  /** Fuerza, de 0 a 1. */
  readonly velocity: number;
}

/** Donde suena una pista: su bus, la nota en construcción y su azar con semilla. */
export interface Stage {
  readonly sampleRate: number;
  readonly bus: Bus;
  readonly note: NoteBuffer;
  readonly random: Random;
  /** La semilla de `random`, para quien tiene que adelantarse en la serie (los ambientes). */
  readonly seed: number;
}

/**
 * Un instrumento toca su pista entera (así puede ligar notas o reutilizar golpes), pero por partes:
 * antes de cada nota dice en qué segundo entra y espera a que le den paso. Con todas las pistas
 * avanzando a la vez, la canción empieza a sonar mucho antes de estar terminada.
 */
export type Instrument = (stage: Stage, notes: readonly PlayedNote[]) => Generator<number, void>;

/** Un instrumento que toca cada nota por separado. */
export const noteByNote = (play: (stage: Stage, note: PlayedNote) => void): Instrument =>
  function* (stage, notes) {
    for (const note of notes) {
      yield note.time;
      play(stage, note);
    }
  };

/** Decibelios entre la nota más floja y la más fuerte. */
const DYNAMIC_RANGE_DB = 30;

/** Ganancia de una fuerza: 1 → 0 dB; 0,5 → −15 dB; 0 → −30 dB. */
export const velocityGain = (velocity: number) => dbToGain(DYNAMIC_RANGE_DB * (velocity - 1));

/** Muestra en la que empieza una nota. */
export const startFrame = (stage: Stage, note: PlayedNote) =>
  Math.round(note.time * stage.sampleRate);
