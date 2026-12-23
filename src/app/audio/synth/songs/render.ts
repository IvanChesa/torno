/**
 * De la canción escrita al estéreo final: cada pista suena en su bus, pasa por su canal (ecualizador,
 * movimiento, volumen) y se suma a la mezcla y a la sala; al final, el acabado, que deja todas las
 * canciones a su sonoridad y con el pico real bajo control.
 *
 * Es determinista: la misma canción a la misma frecuencia de muestreo da siempre los mismos bytes.
 */
import { dbToGain } from '../effects';
import { createRandom } from '../random';
import { curveAt, type Curve } from './curve';
import type { Instrument } from './instrument';
import {
  compress,
  equalize,
  integratedLoudness,
  limit,
  warm,
  weightedBlocks,
  type Band,
  type CompressorOptions,
} from './mastering';
import { perform, secondsAt, type PlayStyle, type Timing } from './performance';
import type { ScoreNote } from './score';
import { addEcho, addRoom, chorus, tremolo, type EchoOptions, type RoomOptions } from './space';
import { createStereo, NoteBuffer, panGains, type Stereo } from './stereo';

/** El canal de una pista en la mesa. */
export interface Channel {
  /** Volumen, en dB. */
  readonly db: number;
  /** De −1 (izquierda) a 1. */
  readonly pan?: number;
  /** Envío a la sala, en dB respecto a la pista (sin él, suena seca). */
  readonly room?: number;
  readonly eq?: readonly Band[];
  /** Saturación suave (0–2): armónicos y cuerpo, como al pasar por un previo de válvulas. */
  readonly drive?: number;
  readonly chorus?: number;
  readonly tremolo?: readonly [hz: number, depth: number];
  /** Eco: nivel en dB, segundos en pulsos y cuánto se repite. */
  readonly echo?: {
    readonly db: number;
    readonly beats: number;
    readonly feedback: number;
    readonly highCut?: number;
  };
  readonly compressor?: CompressorOptions;
  /** dB que se agacha con cada golpe de `Song.pump`. */
  readonly duck?: number;
  /** Volumen a lo largo de la canción: pares [pulso, dB], unidos por rectas. */
  readonly fader?: Curve;
}

export interface Track {
  readonly name: string;
  readonly instrument: Instrument;
  readonly notes: readonly ScoreNote[];
  readonly style?: PlayStyle;
  readonly channel: Channel;
}

/** Una parte de la canción, para saber dónde se está y para comprobar que hay forma. */
export interface Section {
  readonly name: string;
  /** Compás en el que empieza (el primero es el 0). */
  readonly bar: number;
}

export interface Song {
  readonly id: string;
  readonly title: string;
  /** Quien la compuso, si no es propia. */
  readonly composer?: string;
  readonly bpm: number;
  readonly beatsPerBar: number;
  /** Tono, en español («Re menor»). */
  readonly key: string;
  readonly bars: number;
  readonly sections: readonly Section[];
  /** Silencio antes del compás 0, en segundos (con la anacrusa dentro). */
  readonly lead: number;
  /** *Ritardando* final: compás en el que empieza y segundos que suma. */
  readonly ending?: readonly [bar: number, seconds: number];
  /** *Rubato*: compases de cada frase y segundos que se aparta como mucho de la rejilla. */
  readonly rubato?: readonly [bars: number, seconds: number];
  /** Segundos que se deja sonar después del último compás. */
  readonly tail: number;
  readonly room: RoomOptions & { readonly db: number };
  /** Los golpes con los que se agachan las pistas que llevan `duck`, y lo que tardan en volver. */
  readonly pump?: { readonly beats: readonly number[]; readonly seconds: number };
  readonly master: {
    /** Sonoridad final, en LUFS. */
    readonly lufs: number;
    readonly eq?: readonly Band[];
    readonly compressor?: CompressorOptions;
    readonly drive?: number;
  };
  readonly tracks: readonly Track[];
}

/** Pico real máximo de una canción acabada (−1,2 dBTP: queda sitio para el redondeo a 24 bits). */
export const CEILING_DB = -1.2;

export function songTiming(song: Song): Timing {
  const { bpm, beatsPerBar, lead, ending, rubato } = song;
  return {
    bpm,
    beatsPerBar,
    lead,
    ...(ending && {
      ending: [ending[0] * beatsPerBar, song.bars * beatsPerBar, ending[1]] as const,
    }),
    ...(rubato && { rubato: [rubato[0] * beatsPerBar, rubato[1]] as const }),
  };
}

/** Segundos que dura la canción, con su cola. */
export function songSeconds(song: Song): number {
  return secondsAt(song.bars * song.beatsPerBar, songTiming(song)) + song.tail;
}

/** Los búferes de una canción: la mezcla, lo que va a la sala y el bus de la pista que suena. */
interface Desk {
  readonly mix: Stereo;
  readonly hall: Stereo;
  readonly bus: Stereo;
  readonly note: NoteBuffer;
}

function openDesk(song: Song, sampleRate: number): Desk {
  if (!(sampleRate >= 8000 && sampleRate <= 192_000)) {
    throw new RangeError(`Frecuencia de muestreo no válida: ${sampleRate}`);
  }
  const frames = Math.round(songSeconds(song) * sampleRate);
  return {
    mix: createStereo(frames),
    hall: createStereo(frames),
    bus: createStereo(frames),
    note: new NoteBuffer(),
  };
}

/** Renderiza una canción. `sampleRate`, la del contexto de audio. */
export function renderSong(song: Song, sampleRate: number): Stereo {
  const desk = openDesk(song, sampleRate);
  song.tracks.forEach((_, index) => playTrack(desk, song, index, sampleRate));
  addRoom(desk.hall, desk.mix, sampleRate, song.room, dbToGain(song.room.db));
  finish(desk.mix, song, sampleRate);
  return desk.mix;
}

/** Una pista sola, con su canal y su sala y sin el acabado: para medir la mezcla. */
export function renderStem(song: Song, index: number, sampleRate: number): Stereo {
  const desk = openDesk(song, sampleRate);
  playTrack(desk, song, index, sampleRate);
  addRoom(desk.hall, desk.mix, sampleRate, song.room, dbToGain(song.room.db));
  return desk.mix;
}

function playTrack(desk: Desk, song: Song, index: number, sampleRate: number): void {
  const { mix, hall, bus, note } = desk;
  const track = song.tracks[index]!;
  const timing = songTiming(song);
  bus.left.fill(0);
  bus.right.fill(0);
  const played = perform(track.notes, track.style ?? {}, timing, 0x7047 + index * 101);
  const random = createRandom(0x50f7 + index * 211);
  track.instrument({ sampleRate, bus, note, random }, played);
  playChannel(track.channel, bus, mix, hall, song, timing, sampleRate);
}

/** El canal: efectos, volumen, sitio y envíos. */
function playChannel(
  channel: Channel,
  bus: Stereo,
  mix: Stereo,
  hall: Stereo,
  song: Song,
  timing: Timing,
  sampleRate: number,
): void {
  if (channel.eq) equalize(bus, sampleRate, channel.eq);
  if (channel.compressor) compress(bus, sampleRate, channel.compressor);
  if (channel.drive) warm(bus, channel.drive);
  if (channel.tremolo) tremolo(bus, sampleRate, ...channel.tremolo);
  if (channel.chorus) chorus(bus, sampleRate, channel.chorus);
  if (channel.fader) ride(bus, channel.fader, timing, sampleRate);
  if (channel.duck && song.pump) duck(bus, channel.duck, song.pump, timing, sampleRate);
  const [left, right] = panGains(channel.pan ?? 0);
  const gain = dbToGain(channel.db);
  const gainLeft = gain * left;
  const gainRight = gain * right;
  const send = channel.room === undefined ? 0 : dbToGain(channel.room);
  for (let i = 0; i < bus.left.length; i++) {
    const x = gainLeft * bus.left[i]!;
    const y = gainRight * bus.right[i]!;
    mix.left[i] = mix.left[i]! + x;
    mix.right[i] = mix.right[i]! + y;
    hall.left[i] = hall.left[i]! + send * x;
    hall.right[i] = hall.right[i]! + send * y;
  }
  if (channel.echo) {
    const { db, beats, feedback, highCut = 3200 } = channel.echo;
    const options: EchoOptions = {
      seconds: (beats * 60) / song.bpm,
      feedback,
      lowCut: 260,
      highCut,
    };
    addEcho(bus, mix, sampleRate, options, gain * dbToGain(db), hall, 0.5 * gain * dbToGain(db));
  }
}

/** Mueve el volumen según la curva (en dB, cada 64 muestras), al tempo que lleve la canción. */
function ride(bus: Stereo, curve: Curve, timing: Timing, sampleRate: number): void {
  const inSeconds: Curve = curve.map(([beat, db]) => [secondsAt(beat, timing), db]);
  const block = 64;
  let gain = dbToGain(curveAt(inSeconds, 0));
  for (let start = 0; start < bus.left.length; start += block) {
    const target = dbToGain(curveAt(inSeconds, start / sampleRate));
    const end = Math.min(bus.left.length, start + block);
    const slope = (target - gain) / (end - start);
    for (let i = start; i < end; i++) {
      gain += slope;
      bus.left[i] = bus.left[i]! * gain;
      bus.right[i] = bus.right[i]! * gain;
    }
  }
}

/** Agacha la pista en cada golpe (4 ms de bajada) y la deja volver en curva. */
function duck(
  bus: Stereo,
  db: number,
  pump: NonNullable<Song['pump']>,
  timing: Timing,
  sampleRate: number,
): void {
  const down = Math.max(1, Math.round(0.004 * sampleRate));
  const back = Math.round(pump.seconds * sampleRate);
  const floor = dbToGain(-Math.abs(db));
  for (const beat of pump.beats) {
    const at = Math.round(secondsAt(beat, timing) * sampleRate);
    const end = Math.min(bus.left.length, at + back);
    for (let i = Math.max(0, at - down); i < end; i++) {
      const progress = i < at ? 0 : (i - at) / back;
      const deep = i < at ? 1 - (at - i) / down : 1 - progress * progress * (3 - 2 * progress);
      const gain = 1 - (1 - floor) * deep;
      bus.left[i] = bus.left[i]! * gain;
      bus.right[i] = bus.right[i]! * gain;
    }
  }
}

/** El acabado: sin graves inaudibles, ecualización, compresión, sonoridad y techo de pico. */
function finish(mix: Stereo, song: Song, sampleRate: number): void {
  const { eq = [], compressor, drive, lufs } = song.master;
  equalize(mix, sampleRate, [['highpass', 28], ...eq]);
  if (compressor) compress(mix, sampleRate, compressor);
  const level = (target: number) => {
    const gain = dbToGain(target - integratedLoudness(weightedBlocks(mix, sampleRate)));
    for (const channel of [mix.left, mix.right]) {
      for (let i = 0; i < channel.length; i++) channel[i] = channel[i]! * gain;
    }
  };
  level(lufs);
  if (drive) warm(mix, drive);
  limit(mix, sampleRate, dbToGain(CEILING_DB));
  fadeEdges(mix, sampleRate);
}

/** Entra en 2 ms y sale en 1,5 s: ni el principio ni la cola acaban con un salto. */
function fadeEdges(mix: Stereo, sampleRate: number): void {
  const frames = mix.left.length;
  const fadeIn = Math.min(frames, Math.round(0.002 * sampleRate));
  const fadeOut = Math.min(frames, Math.round(1.5 * sampleRate));
  for (const channel of [mix.left, mix.right]) {
    for (let i = 0; i < fadeIn; i++) channel[i] = (channel[i]! * i) / fadeIn;
    for (let i = 0; i < fadeOut; i++) {
      const at = frames - 1 - i;
      channel[at] = channel[at]! * (0.5 - 0.5 * Math.cos((Math.PI * i) / fadeOut));
    }
  }
}
