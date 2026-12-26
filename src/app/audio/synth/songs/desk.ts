/**
 * La mesa: el canal de una pista, con sus efectos, su volumen, su sitio y sus envíos a la sala. Va
 * de trozo en trozo, y cada efecto se acuerda de por dónde iba.
 */
import { dbToGain } from '../effects';
import { curveAt, type Curve } from './curve';
import { compressor, equalizer, warm, type Band, type CompressorOptions } from './mastering';
import { secondsAt, type Timing } from './performance';
import { chorus, echo, tremolo } from './space';
import { panGains, type Effect, type Stereo } from './stereo';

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

/** Los golpes con los que se agachan las pistas que llevan `duck`, y lo que tardan en volver. */
export interface Pump {
  readonly beats: readonly number[];
  readonly seconds: number;
}

/**
 * Abre el canal de una pista. Cada vez recibe el trozo que toca (que gasta) y lo suma en el de la
 * mezcla y en el de la sala. Los trozos miden un múltiplo de 64 muestras, salvo el último.
 */
export function openChannel(
  channel: Channel,
  pump: Pump | undefined,
  timing: Timing,
  sampleRate: number,
): (dry: Stereo, mix: Stereo, hall: Stereo) => void {
  const { drive } = channel;
  const effects: Effect[] = [];
  if (channel.eq) effects.push(equalizer(sampleRate, channel.eq));
  if (channel.compressor) effects.push(compressor(sampleRate, channel.compressor));
  if (drive) effects.push((chunk) => warm(chunk, drive));
  if (channel.tremolo) effects.push(tremolo(sampleRate, ...channel.tremolo));
  if (channel.chorus) effects.push(chorus(sampleRate, channel.chorus));
  if (channel.fader) effects.push(fader(channel.fader, timing, sampleRate));
  if (channel.duck && pump) effects.push(ducker(channel.duck, pump, timing, sampleRate));
  const [left, right] = panGains(channel.pan ?? 0);
  const gain = dbToGain(channel.db);
  const gainLeft = gain * left;
  const gainRight = gain * right;
  const send = channel.room === undefined ? 0 : dbToGain(channel.room);
  const repeat = channel.echo && openEcho(channel.echo, gain, timing, sampleRate);
  return (dry, mix, hall) => {
    for (const effect of effects) effect(dry);
    for (let i = 0; i < dry.left.length; i++) {
      const x = gainLeft * dry.left[i]!;
      const y = gainRight * dry.right[i]!;
      mix.left[i] = mix.left[i]! + x;
      mix.right[i] = mix.right[i]! + y;
      hall.left[i] = hall.left[i]! + send * x;
      hall.right[i] = hall.right[i]! + send * y;
    }
    repeat?.(dry, mix, hall);
  };
}

function openEcho(
  { db, beats, feedback, highCut = 3200 }: NonNullable<Channel['echo']>,
  gain: number,
  timing: Timing,
  sampleRate: number,
): ReturnType<typeof echo> {
  const options = { seconds: (beats * 60) / timing.bpm, feedback, lowCut: 260, highCut };
  return echo(sampleRate, options, gain * dbToGain(db), 0.5 * gain * dbToGain(db));
}

/** Muestras en las que el volumen va en recta de un punto de la curva al siguiente. */
const FADER_BLOCK = 64;

/** Mueve el volumen según la curva (en dB), al tempo que lleve la canción. */
function fader(curve: Curve, timing: Timing, sampleRate: number): Effect {
  const inSeconds: Curve = curve.map(([beat, db]) => [secondsAt(beat, timing), db]);
  let gain = dbToGain(curveAt(inSeconds, 0));
  let done = 0;
  return ({ left, right }) => {
    for (let start = 0; start < left.length; start += FADER_BLOCK) {
      const target = dbToGain(curveAt(inSeconds, (done + start) / sampleRate));
      const end = Math.min(left.length, start + FADER_BLOCK);
      const slope = (target - gain) / (end - start);
      for (let i = start; i < end; i++) {
        gain += slope;
        left[i] = left[i]! * gain;
        right[i] = right[i]! * gain;
      }
    }
    done += left.length;
  };
}

/** Agacha la pista en cada golpe (4 ms de bajada) y la deja volver en curva. */
function ducker(db: number, pump: Pump, timing: Timing, sampleRate: number): Effect {
  const down = Math.max(1, Math.round(0.004 * sampleRate));
  const back = Math.round(pump.seconds * sampleRate);
  const floor = dbToGain(-Math.abs(db));
  const hits = pump.beats.map((beat) => Math.round(secondsAt(beat, timing) * sampleRate));
  let done = 0;
  return ({ left, right }) => {
    for (const hit of hits) {
      const at = hit - done;
      const end = Math.min(left.length, at + back);
      for (let i = Math.max(0, at - down); i < end; i++) {
        const progress = i < at ? 0 : (i - at) / back;
        const deep = i < at ? 1 - (at - i) / down : 1 - progress * progress * (3 - 2 * progress);
        const gain = 1 - (1 - floor) * deep;
        left[i] = left[i]! * gain;
        right[i] = right[i]! * gain;
      }
    }
    done += left.length;
  };
}
