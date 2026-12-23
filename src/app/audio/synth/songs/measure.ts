/**
 * Lo que se mide de una canción ya renderizada: que dura lo que debe, que suena a su nivel sin
 * recortar, que se abre en estéreo y que unas partes suenan más fuerte que otras. Lo usan los tests
 * y el script que exporta los WAV; no entra en ningún bundle del navegador.
 */
import { integratedLoudness, weightedBlocks } from '../../core/loudness';
import { gainToDb } from '../effects';
import { truePeak } from './mastering';
import { secondsAt } from './performance';
import { songTiming, type Song } from './render';
import type { Stereo } from './stereo';

export interface SectionReport {
  readonly name: string;
  /** Segundo en el que empieza. */
  readonly at: number;
  /** Sonoridad de la parte, en LUFS. */
  readonly lufs: number;
}

export interface SongReport {
  readonly seconds: number;
  /** Sonoridad integrada, en LUFS (BS.1770-4). */
  readonly lufs: number;
  /** Pico real, en dBTP. */
  readonly peakDb: number;
  /** Correlación entre los canales: 1 es mono; con menos de 0, algo se perdería en un solo altavoz. */
  readonly correlation: number;
  readonly sections: readonly SectionReport[];
}

export function measureSong(song: Song, audio: Stereo, sampleRate: number): SongReport {
  const seconds = audio.left.length / sampleRate;
  const blocks = weightedBlocks(audio.left, audio.right, sampleRate);
  const timing = songTiming(song);
  // La primera parte cuenta desde el principio, con su anacrusa.
  const starts = song.sections.map(({ bar }) =>
    bar === 0 ? 0 : secondsAt(bar * song.beatsPerBar, timing),
  );
  return {
    seconds,
    lufs: integratedLoudness(blocks),
    peakDb: gainToDb(truePeak(audio)),
    correlation: correlation(audio),
    sections: song.sections.map(({ name }, index) => {
      const at = starts[index]!;
      const until = starts[index + 1] ?? seconds;
      const part = blocks.slice(Math.round(10 * at), Math.round(10 * until));
      return { name, at, lufs: integratedLoudness(part) };
    }),
  };
}

function correlation({ left, right }: Stereo): number {
  let both = 0;
  let powerLeft = 0;
  let powerRight = 0;
  for (let i = 0; i < left.length; i++) {
    both += left[i]! * right[i]!;
    powerLeft += left[i]! * left[i]!;
    powerRight += right[i]! * right[i]!;
  }
  return both / Math.sqrt(powerLeft * powerRight + 1e-30);
}
