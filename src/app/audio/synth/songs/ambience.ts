/**
 * Lo que se oye alrededor: grillos, el crepitar de una llama y el agua de un río. Va muy por debajo
 * de la música: no se nota que está, pero sí cuando se quita.
 *
 * Son instrumentos como los demás: cada nota de la partitura dice cuándo se oye y cuánto; su altura
 * no cuenta.
 */
import { SynthFilter } from '../filter';
import { sine } from '../oscillators';
import { jitter, noise, type Random } from '../random';
import { velocityGain, type Instrument, type PlayedNote, type Stage } from './instrument';
import { fadeIn, fadeOut } from './modal';
import type { NoteBuffer } from './stereo';

/** Convierte un ambiente que llena un búfer en un instrumento, con entrada y salida suaves. */
const ambience =
  (fill: (out: NoteBuffer, sampleRate: number, random: Random) => void, fade: number): Instrument =>
  (stage: Stage, notes: readonly PlayedNote[]) => {
    for (const note of notes) {
      stage.note.reset(Math.round(note.seconds * stage.sampleRate));
      fill(stage.note, stage.sampleRate, stage.random);
      const edge = Math.round(Math.min(fade, note.seconds / 2) * stage.sampleRate);
      fadeIn(stage.note, edge);
      fadeOut(stage.note, edge);
      const gain = velocityGain(note.velocity);
      stage.note.mixInto(stage.bus, Math.round(note.time * stage.sampleRate), gain, gain);
    }
  };

/** Suma un sonido corto (`wave(t)`, t en segundos) en su sitio del estéreo. */
function drop(
  out: NoteBuffer,
  sampleRate: number,
  at: number,
  seconds: number,
  pan: number,
  wave: (t: number) => number,
): void {
  const start = Math.round(at * sampleRate);
  const end = Math.min(out.length, start + Math.round(seconds * sampleRate));
  const left = Math.sqrt((1 - pan) / 2);
  const right = Math.sqrt((1 + pan) / 2);
  for (let i = Math.max(0, start); i < end; i++) {
    const x = wave((i - start) / sampleRate);
    out.left[i] = out.left[i]! + left * x;
    out.right[i] = out.right[i]! + right * x;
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
  ambience((out, sampleRate, random) => {
    const seconds = out.length / sampleRate;
    for (const [hz, every, pulses, pan, level] of CRICKETS) {
      let at = every * random();
      while (at < seconds) {
        // Cada canto son pulsos de 17 ms, cada uno algo más fuerte que el anterior.
        for (let pulse = 0; pulse < pulses; pulse++) {
          const gain = level * (0.55 + (0.45 * pulse) / (pulses - 1)) * (0.85 + 0.3 * random());
          const pitch = hz * (1 + jitter(random, 0.004));
          drop(out, sampleRate, at + 0.034 * pulse, 0.019, pan, (t) => {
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
  ambience((out, sampleRate, random) => {
    const seconds = out.length / sampleRate;
    const left = new SynthFilter(sampleRate);
    const right = new SynthFilter(sampleRate);
    for (let i = 0; i < out.length; i++) {
      out.left[i] = 0.05 * left.step(noise(random), 480, 0.6, 'bandpass');
      out.right[i] = 0.05 * right.step(noise(random), 520, 0.6, 'bandpass');
    }
    let at = 0;
    while (at < seconds) {
      at += -Math.log(1 - 0.999 * random()) / 7;
      const force = random() ** 5;
      const hz = 1300 + 3600 * random();
      const decay = 0.0008 + 0.003 * random();
      const phase = random();
      drop(out, sampleRate, at, 9 * decay, jitter(random, 0.8), (t) => {
        const window = Math.exp(-t / decay) * Math.min(1, t / 0.0002);
        return (0.12 + 0.88 * force) * window * sine((hz * t + phase) % 1);
      });
    }
  }, 1.5);

/** Un río tranquilo: el rumor del agua, que nunca se está quieto, y las burbujas de la orilla. */
export const stream = (): Instrument =>
  ambience((out, sampleRate, random) => {
    const seconds = out.length / sampleRate;
    for (const channel of [out.left, out.right]) {
      const low = new SynthFilter(sampleRate);
      const high = new SynthFilter(sampleRate);
      const [a, b, c] = [random(), random(), random()];
      for (let i = 0; i < out.length; i++) {
        const t = i / sampleRate;
        const x = noise(random);
        const swell = 0.7 + 0.2 * sine(0.11 * t + a) + 0.1 * sine(0.37 * t + b);
        const splash = 0.6 + 0.4 * sine(0.23 * t + c);
        channel[i] =
          0.32 * swell * low.step(x, 520, 0.5, 'bandpass') +
          0.13 * splash * high.step(x, 2400, 0.6, 'bandpass');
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
      drop(out, sampleRate, at, 6 * decay, jitter(random, 0.85), (t) => {
        const window = Math.exp(-t / decay) * Math.min(1, t / 0.002);
        return gain * window * sine((hz * (1 + rise * t) * t) % 1);
      });
    }
  }, 3);
