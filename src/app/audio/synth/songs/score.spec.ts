// La partitura (PLAN fase 12, entrega 12.a): la notación, los compases que tienen que cuadrar, los
// libros de compases y las curvas de matices.
import { describe, expect, it } from 'vitest';
import { curveAt } from './curve';
import {
  arrange,
  DYNAMICS,
  louder,
  pitch,
  read,
  reader,
  shape,
  steps,
  tie,
  type ScoreNote,
} from './score';

const SIXTEENTHS = { unit: 0.25, bar: 1 };
/** Pulso, pulsos y nota de cada una, para comparar de un vistazo. */
const written = (notes: readonly ScoreNote[]) =>
  notes.map(({ beat, beats, midi }) => [beat, beats, midi]);

describe('las notas', () => {
  it('lee la altura, con sostenidos, bemoles y octava (el Do central es C4)', () => {
    expect(['C4', 'F#4', 'Bb3', 'A4', 'E1', 'Cb4', 'C-1'].map(pitch)).toEqual([
      60, 66, 58, 69, 28, 59, 0,
    ]);
    for (const wrong of ['H4', 'c4', 'C', 'C#', 'Do4', '']) {
      expect(() => pitch(wrong), wrong).toThrow(RangeError);
    }
  });

  it('la duración se queda puesta hasta la siguiente', () => {
    expect(written(read('C4 D4:2 E4 F4:0.5', SIXTEENTHS))).toEqual([
      [0, 0.25, 60],
      [0.25, 0.5, 62],
      [0.75, 0.5, 64],
      [1.25, 0.125, 65],
    ]);
  });

  it('entiende acordes, silencios y notas que siguen sonando', () => {
    expect(written(read('[C4 E4]:2 .:1 G4 | -:4 |', SIXTEENTHS))).toEqual([
      [0, 0.5, 60],
      [0, 0.5, 64],
      [0.75, 1.25, 67],
    ]);
    // Un acorde se alarga entero.
    expect(written(read('[C4 E4]:4 | - |', SIXTEENTHS))).toEqual([
      [0, 2, 60],
      [0, 2, 64],
    ]);
  });

  it('empieza en el pulso que se le diga, también en una anacrusa, y se transporta', () => {
    const notes = read('E5:1 D#5 | E5:4 |', { ...SIXTEENTHS, from: -0.5, transpose: 12 });
    expect(written(notes)).toEqual([
      [-0.5, 0.25, 88],
      [-0.25, 0.25, 87],
      [0, 1, 88],
    ]);
  });

  it('una coma acorta la nota para respirar, y nunca más de 0,16 pulsos', () => {
    const [short, long] = read('C4:1, D4:3 | E4:4,', SIXTEENTHS).filter((n) => n.midi !== 62);
    expect(short!.beats).toBeCloseTo(0.2);
    expect(long!.beats).toBeCloseTo(0.84);
    // La siguiente entra en su sitio.
    expect(read('C4:1, D4', SIXTEENTHS)[1]!.beat).toBe(0.25);
  });

  it('la fuerza: de partida, con indicaciones, acentos y notas flojas', () => {
    const velocities = read('C4 C4! C4? f C4 pp C4', { ...SIXTEENTHS, velocity: 0.5 }).map(
      (note) => note.velocity,
    );
    expect(velocities[0]).toBe(0.5);
    expect(velocities[1]).toBeGreaterThan(0.5);
    expect(velocities[2]).toBeLessThan(0.5);
    expect(velocities[3]).toBe(DYNAMICS['f']);
    expect(velocities[4]).toBe(DYNAMICS['pp']);
    const order = ['pp', 'p', 'mp', 'mf', 'f', 'ff'].map((name) => DYNAMICS[name]!);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

describe('los compases', () => {
  it('avisa del compás que no cuadra y del texto que no se entiende', () => {
    expect(() => read('C4:4 | C4:3 | C4:4 |', SIXTEENTHS)).toThrow('El compás 2 no cuadra');
    expect(() => read('C4:4 | C4:x', SIXTEENTHS)).toThrow('No se entiende «C4:x» (compás 2)');
    expect(() => read('[C4 X4]:4', SIXTEENTHS)).toThrow('Nota no válida: «X4»');
  });

  it('junta compases por su nombre y los lee desde el suyo', () => {
    const book = { a: 'C4:2 D4', b: '[E4 G4]:4' };
    expect(arrange(book, ' a  b a ')).toBe('C4:2 D4 | [E4 G4]:4 | C4:2 D4 |');
    expect(() => arrange(book, 'a c')).toThrow('No existe el compás «c»');
    const play = reader(1);
    const notes = play(book, 'b a', 3, 0.4);
    expect(written(notes)).toEqual([
      [3, 1, 64],
      [3, 1, 67],
      [4, 0.5, 60],
      [4.5, 0.5, 62],
    ]);
    expect(notes.every((note) => note.velocity === 0.4)).toBe(true);
    // En corcheas y transportado: el compás escrito dura el doble.
    expect(written(reader(2)(book, 'a', 1, 0.4, { unit: 0.5, transpose: -12 }))).toEqual([
      [2, 1, 48],
      [3, 1, 50],
    ]);
    expect(() => play({ a: 'C4:3' }, 'a', 0, 0.4)).toThrow('El compás 1 no cuadra');
  });

  it('lee los pasos de la percusión, cada carácter con su fuerza', () => {
    const notes = steps('X.x. | o.-.', 7, 4);
    expect(written(notes)).toEqual([
      [4, 0.25, 7],
      [4.5, 0.25, 7],
      [5, 0.25, 7],
      [5.5, 0.25, 7],
    ]);
    const strengths = notes.map((note) => note.velocity);
    expect(strengths).toEqual([...strengths].sort((a, b) => b - a));
    expect(() => steps('x.y', 0, 0)).toThrow('Paso no válido: «y»');
  });
});

describe('los matices y las ligaduras', () => {
  it('una curva se une con rectas y fuera de ella se queda en los extremos', () => {
    const curve = [
      [2, 10],
      [4, 20],
      [4, 0],
      [8, 4],
    ] as const;
    expect([0, 2, 3, 4, 6, 8, 99].map((x) => curveAt(curve, x))).toEqual([10, 10, 15, 0, 2, 4, 4]);
  });

  it('sube y baja la fuerza sin salirse de su sitio', () => {
    const notes = read('C4 D4 E4 F4', { ...SIXTEENTHS, velocity: 0.5 });
    expect(louder(notes, 0.2).map((note) => note.velocity)).toEqual([0.7, 0.7, 0.7, 0.7]);
    expect(louder(notes, 2)[0]!.velocity).toBe(1);
    expect(louder(notes, -2)[0]!.velocity).toBe(0.05);
    const swell = shape(notes, [
      [0, 0],
      [0.75, 0.3],
    ]);
    swell.forEach((note, index) => expect(note.velocity).toBeCloseTo(0.5 + 0.1 * index));
    expect(written(swell)).toEqual(written(notes));
  });

  it('une lo que no cambia de un acorde al siguiente, y nada más', () => {
    const notes = read('[C4 E4]:4 | [C4 F4] | [D4 F4]:2 .:1 F4 |', SIXTEENTHS);
    expect(written(tie(notes))).toEqual([
      [0, 2, 60],
      [0, 1, 64],
      [1, 1.5, 65],
      [2, 0.5, 62],
      [2.75, 0.25, 65],
    ]);
  });
});
