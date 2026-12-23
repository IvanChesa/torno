/**
 * Lo que se oye alrededor: grillos, el crepitar de una llama y el agua de un río. Va muy por debajo
 * de la música: no se nota que está, pero sí cuando se quita.
 *
 * Son instrumentos como los demás: cada nota de la partitura dice cuándo se oye y cuánto; su altura
 * no cuenta.
 */
import { SynthFilter } from '../filter';
import { sine } from '../oscillators';
import { jitter, type Random } from '../random';
import { hiss } from './hiss';
import { startFrame, velocityGain, type Instrument } from './instrument';

/** Donde suena un ambiente. `add` suma una muestra con la entrada y la salida suaves ya puestas. */
interface Air {
  readonly frames: number;
  readonly sampleRate: number;
  readonly random: Random;
  add(frame: number, left: number, right: number): void;
}

/**
 * Convierte un ambiente en un instrumento. Escribe en el bus sin pasar por la nota en construcción:
 * un ambiente dura lo que la canción, y ese búfer ocuparía más que la propia canción.
 */
const ambience =
  (fill: (air: Air) => void, fade: number): Instrument =>
  (stage, notes) => {
    const { bus, sampleRate, random } = stage;
    for (const note of notes) {
      const start = startFrame(stage, note);
      const frames = Math.round(note.seconds * sampleRate);
      const edge = Math.round(Math.min(fade, note.seconds / 2) * sampleRate);
      const gain = velocityGain(note.velocity);
      const add = (frame: number, left: number, right: number) => {
        const at = start + frame;
        if (frame >= frames || at < 0 || at >= bus.left.length) return;
        const near = Math.min(frame, frames - 1 - frame);
        const g = near < edge ? gain * (0.5 - 0.5 * Math.cos((Math.PI * near) / edge)) : gain;
        bus.left[at] = bus.left[at]! + g * left;
        bus.right[at] = bus.right[at]! + g * right;
      };
      fill({ frames, sampleRate, random, add });
    }
  };

/** Suma un sonido corto (`wave(t)`, t en segundos) en su sitio del estéreo. */
function drop(
  air: Air,
  at: number,
  seconds: number,
  pan: number,
  wave: (t: number) => number,
): void {
  const start = Math.round(at * air.sampleRate);
  const end = Math.min(air.frames, start + Math.round(seconds * air.sampleRate));
  const left = Math.sqrt((1 - pan) / 2);
  const right = Math.sqrt((1 + pan) / 2);
  for (let i = Math.max(0, start); i < end; i++) {
    const x = wave((i - start) / air.sampleRate);
    air.add(i, left * x, right * x);
  }
}

/** Un grillo: [Hz del canto, segundos entre cantos, pulsos por canto, sitio, nivel]. */
const CRICKETS = [
  [4480, 0.52, 3, -0.7, 0.5],
  [4870, 0.83, 4, 0.6, 0.34],
  [4210, 1.37, 3, 0.15, 0.2],
] as const;

/** Noche de verano: tres grillos, cada uno a su ritmo, que callan de vez en cuando. */
export const crickets = (): Instrument =>
  ambience((air) => {
    const { frames, sampleRate, random } = air;
    const seconds = frames / sampleRate;
    for (const [hz, every, pulses, pan, level] of CRICKETS) {
      let at = every * random();
      while (at < seconds) {
        // Cada canto son pulsos de 19 ms, cada uno algo más fuerte que el anterior.
        for (let pulse = 0; pulse < pulses; pulse++) {
          const gain = level * (0.55 + (0.45 * pulse) / (pulses - 1)) * (0.85 + 0.3 * random());
          const pitch = hz * (1 + jitter(random, 0.004));
          drop(air, at + 0.034 * pulse, 0.019, pan, (t) => {
            const window = Math.sin((Math.PI * t) / 0.019) ** 2;
            return gain * window * sine((pitch * (1 - 0.6 * t) * t) % 1);
          });
        }
        at += every * (1 + jitter(random, 0.06)) + (random() < 0.05 ? 2 * every : 0);
      }
    }
  }, 2.5);

/** Una llama pequeña: chasquidos sueltos, casi todos flojos, sobre un soplo muy leve. */
export const embers = (): Instrument =>
  ambience((air) => {
    const { frames, sampleRate, random } = air;
    const seconds = frames / sampleRate;
    const white = hiss(random, sampleRate);
    const left = new SynthFilter(sampleRate);
    const right = new SynthFilter(sampleRate);
    for (let i = 0; i < frames; i++) {
      const x = 0.05 * left.step(white(), 480, 0.6, 'bandpass');
      const y = 0.05 * right.step(white(), 520, 0.6, 'bandpass');
      air.add(i, x, y);
    }
    let at = 0;
    while (at < seconds) {
      at += -Math.log(1 - 0.999 * random()) / 7;
      const force = random() ** 5;
      const hz = 1300 + 3600 * random();
      const decay = 0.0008 + 0.003 * random();
      const phase = random();
      drop(air, at, 9 * decay, jitter(random, 0.8), (t) => {
        const window = Math.exp(-t / decay) * Math.min(1, t / 0.0002);
        return (0.12 + 0.88 * force) * window * sine((hz * t + phase) % 1);
      });
    }
  }, 1.5);

/** Un río tranquilo: el rumor del agua, que nunca se está quieto, y las burbujas de la orilla. */
export const stream = (): Instrument =>
  ambience((air) => {
    const { frames, sampleRate, random } = air;
    const seconds = frames / sampleRate;
    const white = hiss(random, sampleRate);
    for (const [left, right] of [
      [1, 0],
      [0, 1],
    ] as const) {
      const low = new SynthFilter(sampleRate);
      const high = new SynthFilter(sampleRate);
      const [a, b, c] = [random(), random(), random()];
      for (let i = 0; i < frames; i++) {
        const t = i / sampleRate;
        const x = white();
        const swell = 0.7 + 0.2 * sine(0.11 * t + a) + 0.1 * sine(0.37 * t + b);
        const splash = 0.6 + 0.4 * sine(0.23 * t + c);
        const water =
          0.32 * swell * low.step(x, 520, 0.5, 'bandpass') +
          0.13 * splash * high.step(x, 2400, 0.6, 'bandpass');
        air.add(i, left * water, right * water);
      }
    }
    // Cada burbuja suena como un seno que sube y se apaga: más grave y más larga cuanto mayor es.
    let at = 0;
    while (at < seconds) {
      at += -Math.log(1 - 0.999 * random()) / 16;
      const hz = 420 * 2 ** (2.3 * random());
      const decay = 0.028 * (420 / hz) ** 0.6;
      const gain = 0.24 * random() ** 2.5;
      const rise = 1.5 + 4 * random();
      drop(air, at, 6 * decay, jitter(random, 0.85), (t) => {
        const window = Math.exp(-t / decay) * Math.min(1, t / 0.002);
        return gain * window * sine((hz * (1 + rise * t) * t) % 1);
      });
    }
  }, 3);
