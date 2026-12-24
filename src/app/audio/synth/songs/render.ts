/**
 * De la canción escrita al estéreo final: todas las pistas avanzan a la vez, cada una por su canal,
 * y se suman a la mezcla y a la sala; al final, el acabado, que deja todas las canciones a su
 * sonoridad y con el pico real bajo control.
 *
 * Es determinista: la misma canción a la misma frecuencia de muestreo da siempre los mismos bytes,
 * de una vez (`renderSong`) o por trozos (`streamSong`).
 */
import { integratedLoudness, weightedBlocks } from '../../core/loudness';
import { dbToGain } from '../effects';
import { createRandom } from '../random';
import { openChannel, type Channel, type Pump } from './desk';
import type { Instrument, Stage } from './instrument';
import { compressor, equalizer, limit, warm, type Band, type CompressorOptions } from './mastering';
import { perform, secondsAt, type PlayStyle, type Timing } from './performance';
import type { ScoreNote } from './score';
import { room, roomStep, type RoomOptions } from './space';
import { Bus, createStereo, gather, NoteBuffer, slice, type Stereo } from './stereo';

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
  readonly pump?: Pump;
  readonly master: {
    /** Sonoridad final, en LUFS. */
    readonly lufs: number;
    /**
     * Sonoridad de la mezcla antes de darle su volumen, en LUFS, medida a 48 kHz. Con ella, la
     * canción empieza a sonar sin haberla renderizado entera; `npm run test:songs` la comprueba.
     */
    readonly mixLufs: number;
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

/** Los instrumentos van estos segundos por delante de la mesa: las notas no entran en orden exacto. */
const LOOKAHEAD = 0.5;

/** Muestras de cada trozo: lo que piden los bloques del canal (64) y los de la sala. */
function chunkFrames(sampleRate: number): number {
  const unit = 64 * roomStep(sampleRate);
  return unit * Math.max(1, Math.round(4096 / unit));
}

function songFrames(song: Song, sampleRate: number): number {
  if (!(sampleRate >= 8000 && sampleRate <= 192_000)) {
    throw new RangeError(`Frecuencia de muestreo no válida: ${sampleRate}`);
  }
  return Math.round(songSeconds(song) * sampleRate);
}

/** Lo que mide la canción, en muestras, y en cuál empieza su primer compás. */
export function songLayout(song: Song, sampleRate: number): { frames: number; barFrame: number } {
  return {
    frames: songFrames(song, sampleRate),
    barFrame: secondsAt(0, songTiming(song)) * sampleRate,
  };
}

/** Una canción entera, y lo que sonaba su mezcla antes del acabado (lo que va en `mixLufs`). */
export interface RenderedSong extends Stereo {
  readonly mixLufs: number;
}

/** Renderiza una canción de una vez, midiendo su mezcla: para los tests y para exportarla. */
export function renderSong(song: Song, sampleRate: number): RenderedSong {
  const frames = songFrames(song, sampleRate);
  const mix = gather(glue(mixdown(song, sampleRate), song, sampleRate), frames);
  const mixLufs = integratedLoudness(weightedBlocks(mix.left, mix.right, sampleRate));
  return { ...gather(finish([mix], song, sampleRate, mixLufs), frames), mixLufs };
}

/**
 * Renderiza una canción por orden y la va entregando, para que suene mientras se calcula lo demás.
 * `sampleRate`, la del contexto de audio. Cada trozo vale hasta que se pide el siguiente.
 */
export function streamSong(song: Song, sampleRate: number): Generator<Stereo> {
  const mix = glue(mixdown(song, sampleRate), song, sampleRate);
  return finish(mix, song, sampleRate, song.master.mixLufs);
}

/** Una pista sola, con su canal y su sala y sin el acabado: para medir la mezcla. */
export function renderStem(song: Song, index: number, sampleRate: number): Stereo {
  return gather(mixdown(song, sampleRate, [index]), songFrames(song, sampleRate));
}

/** La mezcla de las pistas (todas, o solo las de `tracks`), con su sala, de trozo en trozo. */
function* mixdown(
  song: Song,
  sampleRate: number,
  tracks: Iterable<number> = song.tracks.keys(),
): Generator<Stereo> {
  const frames = songFrames(song, sampleRate);
  const timing = songTiming(song);
  const note = new NoteBuffer();
  const channels = Array.from(tracks, (index) => {
    const track = song.tracks[index]!;
    return {
      play: openTrack(track, index, note, timing, frames, sampleRate),
      pour: openChannel(track.channel, song.pump, timing, sampleRate),
    };
  });
  const reverb = room(sampleRate, song.room, dbToGain(song.room.db));
  const size = chunkFrames(sampleRate);
  const [mix, hall, dry] = [createStereo(size), createStereo(size), createStereo(size)];
  for (let at = 0; at < frames; at += size) {
    const count = Math.min(size, frames - at);
    const chunk = slice(mix, 0, count);
    const toHall = slice(hall, 0, count);
    for (const buffer of [chunk, toHall]) {
      buffer.left.fill(0);
      buffer.right.fill(0);
    }
    for (const { play, pour } of channels) {
      const bus = slice(dry, 0, count);
      play(bus);
      pour(bus, chunk, toHall);
    }
    reverb(toHall, chunk);
    yield chunk;
  }
}

/** Un músico con su partitura: cada vez toca lo que hace falta para llenar el trozo que se le pide. */
function openTrack(
  track: Track,
  index: number,
  note: NoteBuffer,
  timing: Timing,
  frames: number,
  sampleRate: number,
): (out: Stereo) => void {
  const bus = new Bus(frames);
  const played = perform(track.notes, track.style ?? {}, timing, 0x7047 + index * 101);
  const seed = 0x50f7 + index * 211;
  const stage: Stage = { sampleRate, bus, note, random: createRandom(seed), seed };
  const cues = track.instrument(stage, played);
  let cue = cues.next();
  let done = 0;
  return (out) => {
    done += out.left.length;
    while (!cue.done && cue.value < done / sampleRate + LOOKAHEAD) cue = cues.next();
    bus.take(out);
  };
}

/** La primera mitad del acabado: sin graves inaudibles, ecualización y compresión. */
function* glue(chunks: Iterable<Stereo>, song: Song, sampleRate: number): Generator<Stereo> {
  const { eq = [], compressor: options } = song.master;
  const equalize = equalizer(sampleRate, [['highpass', 28], ...eq]);
  const compress = options && compressor(sampleRate, options);
  for (const chunk of chunks) {
    equalize(chunk);
    compress?.(chunk);
    yield chunk;
  }
}

/** La segunda: su sonoridad, saturación, techo de pico y los bordes. `mixLufs`: lo que suena ahora. */
function* finish(
  chunks: Iterable<Stereo>,
  song: Song,
  sampleRate: number,
  mixLufs: number,
): Generator<Stereo> {
  const { lufs, drive } = song.master;
  const gain = dbToGain(lufs - mixLufs);
  function* louder(): Generator<Stereo> {
    for (const chunk of chunks) {
      for (const channel of [chunk.left, chunk.right]) {
        for (let i = 0; i < channel.length; i++) channel[i] = channel[i]! * gain;
      }
      if (drive) warm(chunk, drive);
      yield chunk;
    }
  }
  const frames = songFrames(song, sampleRate);
  let at = 0;
  for (const chunk of limit(louder(), sampleRate, dbToGain(CEILING_DB))) {
    fadeEdges(chunk, at, frames, sampleRate);
    at += chunk.left.length;
    yield chunk;
  }
}

/**
 * Entra en 2 ms y sale en 1,5 s: ni el principio ni la cola acaban con un salto. `from`, la muestra
 * de la canción en la que empieza el trozo.
 */
function fadeEdges(chunk: Stereo, from: number, frames: number, sampleRate: number): void {
  const fadeIn = Math.min(frames, Math.round(0.002 * sampleRate));
  const fadeOut = Math.min(frames, Math.round(1.5 * sampleRate));
  const to = from + chunk.left.length;
  for (const channel of [chunk.left, chunk.right]) {
    for (let i = from; i < Math.min(fadeIn, to); i++) {
      channel[i - from] = (channel[i - from]! * i) / fadeIn;
    }
    for (let i = Math.max(from, frames - fadeOut); i < to; i++) {
      const left = frames - 1 - i;
      channel[i - from] = channel[i - from]! * (0.5 - 0.5 * Math.cos((Math.PI * left) / fadeOut));
    }
  }
}
