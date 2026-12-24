// La interpretación: de pulsos a segundos (con el rubato y el final estirado) y lo que cada estilo
// le hace a las notas. Salvo en el final, nada puede alejarse de la rejilla: encima se tocan los
// bucles.
import { describe, expect, it } from 'vitest';
import { pedalEvery, perform, secondsAt, type PlayStyle, type Timing } from './performance';
import { read } from './score';

const TIMING: Timing = { bpm: 120, beatsPerBar: 4, lead: 1 };
/** Sin nada al azar: lo que queda es el estilo. */
const EXACT: PlayStyle = { loose: 0, uneven: 0 };
const SCALE = read('C4:4 D4 E4 F4 | G4 A4 B4 C5 |', { unit: 0.25, bar: 4, velocity: 0.5 });

describe('de pulsos a segundos', () => {
  it('sigue el tempo desde el silencio inicial, también antes del primer pulso', () => {
    expect([-1, 0, 1, 8].map((beat) => secondsAt(beat, TIMING))).toEqual([0.5, 1, 1.5, 5]);
  });

  it('el rubato vuelve a la rejilla al acabar cada frase y no se aparta más de lo escrito', () => {
    const timing: Timing = { ...TIMING, rubato: [8, 0.028] };
    for (const beat of [0, 8, 16, 80]) {
      expect(secondsAt(beat, timing)).toBeCloseTo(secondsAt(beat, TIMING), 9);
    }
    let worst = 0;
    for (let beat = 0; beat < 32; beat += 0.25) {
      worst = Math.max(worst, Math.abs(secondsAt(beat, timing) - secondsAt(beat, TIMING)));
      expect(secondsAt(beat + 0.25, timing)).toBeGreaterThan(secondsAt(beat, timing));
    }
    expect(worst).toBeCloseTo(0.028, 6);
  });

  it('el final se estira poco a poco, y solo el final', () => {
    const timing: Timing = { ...TIMING, ending: [8, 16, 2] };
    expect(secondsAt(8, timing)).toBe(secondsAt(8, TIMING));
    expect(secondsAt(12, timing)).toBeCloseTo(secondsAt(12, TIMING) + 0.5);
    expect(secondsAt(16, timing)).toBeCloseTo(secondsAt(16, TIMING) + 2);
    // Cada pulso, más largo que el anterior.
    const lengths = [8, 9, 10, 11, 12, 13, 14, 15].map(
      (beat) => secondsAt(beat + 1, timing) - secondsAt(beat, timing),
    );
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });
});

describe('tocar una voz', () => {
  it('sin estilo, cada nota cae en su sitio y dura lo escrito', () => {
    const played = perform(SCALE, EXACT, TIMING, 1);
    played.forEach((note, index) => {
      expect(note.time).toBeCloseTo(1 + index / 2);
      expect(note.seconds).toBeCloseTo(0.5);
      expect(note.velocity).toBeCloseTo(0.5);
    });
  });

  it('con azar, siempre el mismo para la misma semilla y dentro de sus límites', () => {
    const style: PlayStyle = { loose: 0.01, uneven: 0.05 };
    const played = perform(SCALE, style, TIMING, 7);
    expect(perform(SCALE, style, TIMING, 7)).toEqual(played);
    expect(perform(SCALE, style, TIMING, 8)).not.toEqual(played);
    played.forEach((note, index) => {
      expect(Math.abs(note.time - (1 + index / 2))).toBeLessThanOrEqual(0.01);
      expect(Math.abs(note.velocity - 0.5)).toBeLessThanOrEqual(0.05);
      // Aunque entre tarde, se suelta cuando toca.
      expect(note.time + note.seconds).toBeCloseTo(1 + (index + 1) / 2);
    });
  });

  it('abre los acordes de grave a aguda, y cada uno por su cuenta', () => {
    const chords = read('[C4 E4 G4]:4 [D4 F4]', { unit: 0.25, bar: 4 });
    const played = perform(chords, { ...EXACT, spread: 0.02 }, TIMING, 1);
    expect(played.map((note) => note.midi)).toEqual([60, 64, 67, 62, 65]);
    [1, 1.02, 1.04, 1.5, 1.52].forEach((time, index) =>
      expect(played[index]!.time).toBeCloseTo(time),
    );
  });

  it('el swing retrasa las partes débiles y deja las fuertes donde están', () => {
    const notes = read('C4 C4 C4 C4', { unit: 0.25, bar: 4 });
    const played = perform(notes, { ...EXACT, swing: { unit: 0.25, amount: 0.2 } }, TIMING, 1);
    [1, 1.15, 1.25, 1.4].forEach((time, index) => expect(played[index]!.time).toBeCloseTo(time));
  });

  it('lo ligado sigue ligado con swing y con la pista detrás del pulso', () => {
    const notes = read('C4:3 D4:1 E4:2 F4:1 G4:1 A4:3 B4:1 C5:4', { unit: 0.25, bar: 4 });
    const style: PlayStyle = { ...EXACT, swing: { unit: 0.25, amount: 0.3 }, late: 0.03 };
    const played = perform(notes, style, TIMING, 1);
    played.slice(1).forEach((note, index) => {
      const before = played[index]!;
      expect(before.time + before.seconds, `nota ${index + 1}`).toBeCloseTo(note.time);
    });
  });

  it('el compás pesa, la melodía canta al subir y la pista puede ir detrás', () => {
    const meter = perform(SCALE, { ...EXACT, meter: [0.1, 0, 0.05, 0] }, TIMING, 1);
    [0.6, 0.5, 0.55, 0.5, 0.6, 0.5, 0.55, 0.5].forEach((velocity, index) =>
      expect(meter[index]!.velocity).toBeCloseTo(velocity),
    );
    const sung = perform(SCALE, { ...EXACT, sing: 0.12 }, TIMING, 1);
    expect(sung.at(-1)!.velocity - sung[0]!.velocity).toBeCloseTo(0.12);
    const behind = perform(SCALE, { ...EXACT, late: 0.015 }, TIMING, 1);
    expect(behind[0]!.time).toBeCloseTo(1.015);
    // La anacrusa también tiene su sitio en el compás.
    const pickup = read('C4:4', { unit: 0.25, bar: 4, from: -1, velocity: 0.5 });
    expect(
      perform(pickup, { ...EXACT, meter: [0, 0, 0, 0.2] }, TIMING, 1)[0]!.velocity,
    ).toBeCloseTo(0.7);
  });

  it('el pedal alarga las notas hasta que se levanta, sin acortar ninguna', () => {
    const pedal = pedalEvery(4, 0, 8);
    expect(pedal).toEqual([4, 8]);
    const played = perform(SCALE, { ...EXACT, pedal }, TIMING, 1);
    // Las cuatro del primer compás callan a la vez, 20 ms antes del siguiente.
    for (const note of played.slice(0, 4)) expect(note.time + note.seconds).toBeCloseTo(2.98);
    const long = read('C4:32', { unit: 0.25, bar: 8 });
    expect(perform(long, { ...EXACT, pedal }, TIMING, 1)[0]!.seconds).toBeCloseTo(3.98);
    // Con el último pedal ya levantado, dura lo escrito.
    const after = read('C4:4', { unit: 0.25, bar: 4, from: 8 });
    expect(perform(after, { ...EXACT, pedal }, TIMING, 1)[0]!.seconds).toBeCloseTo(0.5);
  });

  it('se puede tocar picado o ligado, y ninguna nota dura menos de 30 ms', () => {
    const [short] = perform(SCALE, { ...EXACT, length: 0.5 }, TIMING, 1);
    expect(short!.seconds).toBeCloseTo(0.25);
    const [tiny] = perform(SCALE, { ...EXACT, length: 0.01 }, TIMING, 1);
    expect(tiny!.seconds).toBe(0.03);
    // Y nada suena antes de que empiece la canción.
    const early = read('C4', { unit: 0.25, bar: 4, from: -8 });
    expect(perform(early, EXACT, TIMING, 1)[0]!.time).toBe(0);
  });
});
