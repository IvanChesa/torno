/**
 * Lo que se oye alrededor: grillos, el crepitar de una llama y el agua de un río. Va muy por debajo
 * de la música: no se nota que está, pero sí cuando se quita.
 *
 * Son instrumentos como los demás: cada nota de la partitura dice cuándo se oye y cuánto; su altura
 * no cuenta. Pero una sola nota dura casi toda la canción, así que se escribe a trozos.
 */
import { SynthFilter } from '../filter';
import { sine } from '../oscillators';
import { createRandom, jitter, type Random } from '../random';
import { hiss } from './hiss';
import { startFrame, velocityGain, type Instrument } from './instrument';

/** Muestras que se escriben de una vez. */
const PIECE = 4096;

/** Un sonido corto y suelto: un chasquido, una burbuja. `wave(t)`, con `t` en segundos. */
interface Drop {
  readonly from: number;
  readonly to: number;
  readonly left: number;
  readonly right: number;
  readonly wave: (t: number) => number;
}

/** Lo que suena en una nota de ambiente. */
interface Scene {
  /** Lo que no para: escribe las `count` muestras que siguen. Debajo de lo suelto. */
  readonly bed?: (left: Float64Array, right: Float64Array, count: number) => void;
  readonly drops: readonly Drop[];
}

/** Con lo que se compone: el azar y dónde poner los sonidos sueltos. */
interface Air {
  readonly frames: number;
  readonly sampleRate: number;
  readonly random: Random;
  /** Aparta los `count` números al azar siguientes: los irá gastando el ruido, trozo a trozo. */
  aside(count: number): Random;
  /** Un sonido suelto en el segundo `at`, en su sitio del estéreo. */
  drop(at: number, seconds: number, pan: number, wave: (t: number) => number): Drop;
}

/** Convierte un ambiente en un instrumento, con su entrada y su salida suaves. */
const ambience = (compose: (air: Air) => Scene, fade: number): Instrument =>
  function* (stage, notes) {
    const { bus, sampleRate, seed } = stage;
    const bedLeft = new Float64Array(PIECE);
    const bedRight = new Float64Array(PIECE);
    let used = 0;
    let next = createRandom(seed);
    const random = () => {
      used++;
      return next();
    };
    const aside = (count: number) => {
      const apart = createRandom(seed, used);
      used += count;
      next = createRandom(seed, used);
      return apart;
    };
    for (const note of notes) {
      const start = startFrame(stage, note);
      const frames = Math.round(note.seconds * sampleRate);
      const edge = Math.round(Math.min(fade, note.seconds / 2) * sampleRate);
      const gain = velocityGain(note.velocity);
      const drop: Air['drop'] = (at, seconds, pan, wave) => {
        const from = Math.round(at * sampleRate);
        return {
          from,
          to: Math.min(frames, from + Math.round(seconds * sampleRate)),
          left: Math.sqrt((1 - pan) / 2),
          right: Math.sqrt((1 + pan) / 2),
          wave,
        };
      };
      const { bed, drops } = compose({ frames, sampleRate, random, aside, drop });
      for (let piece = 0; piece < frames; piece += PIECE) {
        yield (start + piece) / sampleRate;
        const end = Math.min(frames, piece + PIECE);
        bed?.(bedLeft, bedRight, end - piece);
        // De la canción no se sale nada, ni por delante ni por detrás.
        const first = Math.max(piece, -start);
        const last = Math.min(end, bus.frames - start);
        if (last <= first) continue;
        const shift = start - bus.reserve(start + first, start + last);
        const { left, right } = bus;
        const add = (frame: number, x: number, y: number) => {
          const near = Math.min(frame, frames - 1 - frame);
          const g = near < edge ? gain * (0.5 - 0.5 * Math.cos((Math.PI * near) / edge)) : gain;
          left[shift + frame] = left[shift + frame]! + g * x;
          right[shift + frame] = right[shift + frame]! + g * y;
        };
        if (bed) {
          for (let i = first; i < last; i++) add(i, bedLeft[i - piece]!, bedRight[i - piece]!);
        }
        for (const { from, to, left: gainLeft, right: gainRight, wave } of drops) {
          const until = Math.min(to, last);
          for (let i = Math.max(from, first); i < until; i++) {
            const x = wave((i - from) / sampleRate);
            add(i, gainLeft * x, gainRight * x);
          }
        }
      }
    }
  };

/** Un grillo: [Hz del canto, segundos entre cantos, pulsos por canto, sitio, nivel]. */
const CRICKETS = [
  [4480, 0.52, 3, -0.7, 0.5],
  [4870, 0.83, 4, 0.6, 0.34],
  [4210, 1.37, 3, 0.15, 0.2],
] as const;

/** Noche de verano: tres grillos, cada uno a su ritmo, que callan de vez en cuando. */
export const crickets = (): Instrument =>
  ambience(({ frames, sampleRate, random, drop }) => {
    const seconds = frames / sampleRate;
    const drops: Drop[] = [];
    for (const [hz, every, pulses, pan, level] of CRICKETS) {
      let at = every * random();
      while (at < seconds) {
        // Cada canto son pulsos de 19 ms, cada uno algo más fuerte que el anterior.
        for (let pulse = 0; pulse < pulses; pulse++) {
          const gain = level * (0.55 + (0.45 * pulse) / (pulses - 1)) * (0.85 + 0.3 * random());
          const pitch = hz * (1 + jitter(random, 0.004));
          drops.push(
            drop(at + 0.034 * pulse, 0.019, pan, (t) => {
              const window = Math.sin((Math.PI * t) / 0.019) ** 2;
              return gain * window * sine((pitch * (1 - 0.6 * t) * t) % 1);
            }),
          );
        }
        at += every * (1 + jitter(random, 0.06)) + (random() < 0.05 ? 2 * every : 0);
      }
    }
    return { drops };
  }, 2.5);

/** Una llama pequeña: chasquidos sueltos, casi todos flojos, sobre un soplo muy leve. */
export const embers = (): Instrument =>
  ambience(({ frames, sampleRate, random, aside, drop }) => {
    const seconds = frames / sampleRate;
    const white = hiss(aside(2 * frames), sampleRate);
    const low = new SynthFilter(sampleRate);
    const high = new SynthFilter(sampleRate);
    const drops: Drop[] = [];
    let at = 0;
    while (at < seconds) {
      at += -Math.log(1 - 0.999 * random()) / 7;
      const force = random() ** 5;
      const hz = 1300 + 3600 * random();
      const decay = 0.0008 + 0.003 * random();
      const phase = random();
      drops.push(
        drop(at, 9 * decay, jitter(random, 0.8), (t) => {
          const window = Math.exp(-t / decay) * Math.min(1, t / 0.0002);
          return (0.12 + 0.88 * force) * window * sine((hz * t + phase) % 1);
        }),
      );
    }
    return {
      bed: (left, right, count) => {
        for (let i = 0; i < count; i++) {
          left[i] = 0.05 * low.step(white(), 480, 0.6, 'bandpass');
          right[i] = 0.05 * high.step(white(), 520, 0.6, 'bandpass');
        }
      },
      drops,
    };
  }, 1.5);

/** Un río tranquilo: el rumor del agua, que nunca se está quieto, y las burbujas de la orilla. */
export const stream = (): Instrument =>
  ambience(({ frames, sampleRate, random, aside, drop }) => {
    const seconds = frames / sampleRate;
    /** El agua de un lado. */
    const water = () => {
      const low = new SynthFilter(sampleRate);
      const high = new SynthFilter(sampleRate);
      const [a, b, c] = [random(), random(), random()];
      const white = hiss(aside(frames), sampleRate);
      let done = 0;
      return (out: Float64Array, count: number) => {
        for (let i = 0; i < count; i++) {
          const t = (done + i) / sampleRate;
          const x = white();
          const swell = 0.7 + 0.2 * sine(0.11 * t + a) + 0.1 * sine(0.37 * t + b);
          const splash = 0.6 + 0.4 * sine(0.23 * t + c);
          out[i] =
            0.32 * swell * low.step(x, 520, 0.5, 'bandpass') +
            0.13 * splash * high.step(x, 2400, 0.6, 'bandpass');
        }
        done += count;
      };
    };
    const [waterLeft, waterRight] = [water(), water()];
    // Cada burbuja suena como un seno que sube y se apaga: más grave y más larga cuanto mayor es.
    const drops: Drop[] = [];
    let at = 0;
    while (at < seconds) {
      at += -Math.log(1 - 0.999 * random()) / 16;
      const hz = 420 * 2 ** (2.3 * random());
      const decay = 0.028 * (420 / hz) ** 0.6;
      const gain = 0.24 * random() ** 2.5;
      const rise = 1.5 + 4 * random();
      drops.push(
        drop(at, 6 * decay, jitter(random, 0.85), (t) => {
          const window = Math.exp(-t / decay) * Math.min(1, t / 0.002);
          return gain * window * sine((hz * (1 + rise * t) * t) % 1);
        }),
      );
    }
    return {
      bed: (left, right, count) => {
        waterLeft(left, count);
        waterRight(right, count);
      },
      drops,
    };
  }, 3);
