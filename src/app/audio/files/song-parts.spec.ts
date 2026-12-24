import { describe, expect, it } from 'vitest';
import { maxJump, seededRandom } from '../core/test-harness';
import type { AudioParts } from './media';
import { decodeInParts, LEAD_SECONDS, PART_SECONDS, type Channels } from './song-parts';

/** Música que no se repite: así, una junta mal puesta se nota. */
const music = (t: number) =>
  0.3 * Math.sin(2 * Math.PI * 220 * t) * Math.sin(0.7 * t) + 0.2 * Math.sin(1500 * t + 5 * t * t);

interface Options {
  readonly fileRate: number;
  readonly sampleRate: number;
  readonly unit: number;
  /** Unidades que tiene el archivo. */
  readonly units: number;
  readonly skip?: number;
  readonly frames?: number;
  /** Unidades estropeadas, por orden: el decodificador se las salta. */
  readonly broken?: readonly number[];
  /** Cambia lo que sale del decodificador en la parte número `index`. */
  readonly spoil?: (channels: Float32Array[], index: number) => Float32Array[];
  readonly at?: (t: number) => number;
}

/** De qué instante del archivo es la muestra `i` de lo que empieza en `from`, si faltan `broken`. */
function instant({ fileRate, sampleRate, unit, broken = [] }: Options, from: number, i: number) {
  let at = from + (i * fileRate) / (sampleRate * unit);
  for (const skipped of broken) if (skipped >= from && at >= skipped) at++;
  return (at * unit) / fileRate;
}

/**
 * Un archivo y un decodificador de mentira: los bytes dicen desde qué unidad va cada parte, y al
 * decodificarla salen las muestras de esos instantes. Como los de verdad, al principio de cada parte
 * va perdido un par de unidades.
 */
async function run(options: Options) {
  const { fileRate, sampleRate, unit, units, skip = 0, frames = Infinity } = options;
  const { spoil = (channels) => channels, at = music, broken = [] } = options;
  const parts: AudioParts = {
    unit,
    skip,
    frames,
    exact: true,
    read: (from, to) => {
      const count = Math.max(0, Math.min(to, units) - from);
      const bytes = new Uint8Array(Float64Array.of(from, count).buffer);
      return Promise.resolve({ bytes, units: count, early: 0 });
    },
  };
  const reads: [number, number][] = [];
  const pieces: Float32Array[] = [];
  let longest = 0;
  const done = await decodeInParts({
    parts,
    fileRate,
    sampleRate,
    decode: (bytes) => {
      const [from = 0, count = 0] = new Float64Array(bytes.buffer);
      reads.push([from, count]);
      const kept = count - broken.filter((unit) => unit >= from && unit < from + count).length;
      const length = Math.floor((kept * unit * sampleRate) / fileRate);
      longest = Math.max(longest, length);
      const lost = from > 0 && unit > 1 ? (2 * unit * sampleRate) / fileRate : 0;
      const data = Float32Array.from({ length }, (_, i) =>
        i < lost ? 0 : at(instant(options, from, i)),
      );
      const other = data.map((x) => -0.5 * x);
      return Promise.resolve(spoil([data, other], reads.length - 1));
    },
    push: (channels: Channels, from, to) => {
      if (to > from) pieces.push(channels[0]!.slice(from, to));
      return Promise.resolve();
    },
  });
  const song = new Float32Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let next = 0;
  for (const piece of pieces) {
    song.set(piece, next);
    next += piece.length;
  }
  return { done, song, reads, longest };
}

/** Lo más que se aparta la canción de la música de verdad, que empieza en `from` segundos. */
function worstError(song: Float32Array, sampleRate: number, from = 0): number {
  let worst = 0;
  song.forEach((x, i) => (worst = Math.max(worst, Math.abs(x - music(from + i / sampleRate)))));
  return worst;
}

const MP3 = { fileRate: 44_100, sampleRate: 48_000, unit: 1152 };

describe('decodeInParts', () => {
  it.each([
    ['un MP3 de 44,1 kHz en un equipo a 48', MP3, 3000],
    ['uno de 48 en un equipo a 44,1', { fileRate: 48_000, sampleRate: 44_100, unit: 1152 }, 3000],
    ['uno sin nada que remuestrear', { fileRate: 48_000, sampleRate: 48_000, unit: 1152 }, 3000],
    ['un M4A', { fileRate: 44_100, sampleRate: 48_000, unit: 1024 }, 3400],
    ['un WAV de 96 kHz', { fileRate: 96_000, sampleRate: 48_000, unit: 1 }, 6_000_001],
    ['un MP3 de voz, a 22,05 kHz', { fileRate: 22_050, sampleRate: 48_000, unit: 576 }, 3000],
  ])('%s da lo mismo por partes que entero', async (_, kind, units) => {
    const { done, song, reads, longest } = await run({ ...kind, units });
    expect(done).toBe(true);
    expect(reads.length).toBeGreaterThan(4);
    const seconds = (units * kind.unit) / kind.fileRate;
    expect(Math.abs(song.length - seconds * kind.sampleRate)).toBeLessThanOrEqual(1);
    expect(worstError(song, kind.sampleRate)).toBeLessThan(1e-6);
    // Y sin tener nunca más que unos segundos en coma flotante.
    expect(longest / kind.sampleRate).toBeLessThan(PART_SECONDS + LEAD_SECONDS + 5);
  });

  it('acabe donde acabe el archivo, llega hasta el final y no se repite nada', async () => {
    const rate = { fileRate: 48_000, sampleRate: 48_000, unit: 1152 };
    const { reads } = await run({ ...rate, units: 5000 });
    const body = reads[2]![0] - reads[1]![0];
    for (const extra of [-1, 0, 1, 2, 3, 4, 5, 60]) {
      for (const units of [body + extra, 2 * body + extra]) {
        const { done, song } = await run({ ...rate, units });
        expect(done).toBe(true);
        expect(song.length).toBe(units * 1152);
        expect(worstError(song, 48_000)).toBeLessThan(1e-6);
      }
    }
    expect((await run({ ...rate, units: 1 })).song).toHaveLength(1152);
  });

  it('quita lo que mete el codificador, por delante y por detrás', async () => {
    const frames = 2_000_000;
    const { done, song } = await run({ ...MP3, units: 1800, skip: 1105, frames });
    expect(done).toBe(true);
    expect(song).toHaveLength(Math.round((frames * 48_000) / 44_100));
    // Media muestra de margen al redondear el principio.
    const start = Math.round((1105 * 48_000) / 44_100) / 48_000;
    expect(worstError(song, 48_000, start)).toBeLessThan(1e-6);
    // Aunque lo que sobre por detrás ocupe parte de la última junta.
    const short = await run({ ...MP3, units: 1800, skip: 1105, frames: 44_100 * PART_SECONDS });
    expect(short.done).toBe(true);
    expect(short.song).toHaveLength(48_000 * PART_SECONDS);
  });

  it('un decodificador que se come siempre lo mismo del principio no deja saltos', async () => {
    const eaten = (channels: Float32Array[]) => channels.map((data) => data.slice(529));
    const { done, song } = await run({ ...MP3, units: 3000, spoil: eaten });
    expect(done).toBe(true);
    expect(worstError(song, 48_000, 529 / 48_000)).toBeLessThan(1e-6);
  });

  it('un cuadro que el navegador se salta no deja un salto en la junta', async () => {
    const units = 1300;
    const healthy = await run({ ...MP3, units });
    const body = healthy.reads[2]![0] - healthy.reads[1]![0];
    const cases: number[][] = [
      // En medio de una parte, y en lo que llevan las dos: antes de cada junta, en ella y después.
      [body - 200, 2 * body - 1],
      [body - 20, 2 * body],
      [body, 2 * body + 1],
      [body + 2, 2 * body + 3],
      // Varios a cada lado, diez seguidos y más de los que lleva cada parte de más.
      [body - 2, body - 1, body + 1, body + 2, ...Array.from({ length: 10 }, (_, i) => 1171 + i)],
      [100, 200, 300, 400, body - 1, body + 4, 2 * body - 30, units - 2],
    ];
    for (const broken of cases) {
      const options = { ...MP3, units, broken };
      const { done, song } = await run(options);
      expect(done).toBe(true);
      // Queda como entero: lo que hay, seguido, sin los que faltan y sin repetir nada.
      const whole = Float32Array.from({ length: song.length }, (_, i) =>
        music(instant(options, 0, i)),
      );
      const seconds = ((units - broken.length) * MP3.unit) / MP3.fileRate;
      expect(Math.abs(song.length - seconds * MP3.sampleRate)).toBeLessThan(4);
      // En cada junta se puede correr media muestra.
      const near = [-3, -2, -1, 0, 1, 2, 3];
      const wrong = song.findIndex((x, i) =>
        near.every((d) => Math.abs(x - (whole[i + d] ?? x)) > 0.01),
      );
      expect(wrong, String(broken)).toBe(-1);
    }
  });

  it('si casa en varios sitios, la junta va donde mejor casa', async () => {
    // Un tono con las vueltas justas en un cuadro y un vaivén lento: un cuadro más allá, casi casa.
    const rate = { fileRate: 48_000, sampleRate: 48_000, unit: 1152, units: 1300 };
    const at = (t: number) => (0.3 + 0.1 * Math.sin(t)) * Math.sin(2 * Math.PI * 250 * t);
    const options = { ...rate, at, broken: [100] };
    const { done, song } = await run(options);
    expect(done).toBe(true);
    expect(song).toHaveLength(1299 * 1152);
    expect(song.findIndex((x, i) => Math.abs(x - at(instant(options, 0, i))) > 1e-6)).toBe(-1);
  });

  it('el ruido que inventa el decodificador en los agudos no es un salto ni un daño', async () => {
    // De 4 a 5 kHz, con otra fase en cada parte y más fuerte que la música, como en una «s».
    const hiss = (rate: number) => (channels: Float32Array[], index: number) => {
      const random = seededRandom(20 + index);
      const waves = [4000, 4330, 4660, 4990].map((hz) => [(2 * Math.PI * hz) / rate, 6 * random()]);
      return channels.map((data) =>
        data.map((x, i) =>
          waves.reduce((sum, [w, phase]) => sum + 0.25 * Math.sin(w! * i + phase!), x),
        ),
      );
    };
    for (const kind of [MP3, { fileRate: 44_100, sampleRate: 96_000, unit: 1024 }]) {
      const spoil = hiss(kind.sampleRate);
      const { done, song, reads } = await run({ ...kind, units: 2500, spoil });
      expect(done).toBe(true);
      expect(reads.length).toBeGreaterThan(3);
      const seconds = (2500 * kind.unit) / kind.fileRate;
      expect(Math.abs(song.length - seconds * kind.sampleRate)).toBeLessThanOrEqual(1);
      // De un siseo a otro se pasa con un fundido: ni un salto mayor que los suyos.
      expect(maxJump(song)).toBeLessThan((2 * Math.PI * 5200) / kind.sampleRate);
      // Y con él, un desfase se sigue viendo.
      const late = (channels: Float32Array[], index: number) =>
        spoil(channels, index).map((data) => (index === 2 ? data.slice(16) : data));
      expect((await run({ ...kind, units: 2500, spoil: late })).done).toBe(false);
    }
  });

  it('si las partes no casan, renuncia', async () => {
    const spoilers: ((channels: Float32Array[], index: number) => Float32Array[])[] = [
      // Se come unas muestras del principio, otro volumen, otros canales, menos música de la que toca.
      (channels, index) => (index === 1 ? channels.map((data) => data.slice(4)) : channels),
      (channels, index) => (index === 1 ? channels.map((d) => d.map((x) => 0.9 * x)) : channels),
      (channels, index) => (index === 1 ? channels.slice(0, 1) : channels),
      (channels) => channels.map((data) => data.slice(0, 200_000)),
      // Aunque las primeras fueran bien: si no falta nada, no es que esté dañado.
      (channels, index) => (index === 2 ? channels.map((data) => data.slice(40)) : channels),
    ];
    for (const spoil of spoilers) {
      expect((await run({ ...MP3, units: 3000, spoil })).done).toBe(false);
    }
  });

  it('si las primeras iban bien, es que el archivo está dañado, y no lee más', async () => {
    type Spoil = (channels: Float32Array[], index: number) => Float32Array[];
    const spoilers: [last: number, spoil: Spoil][] = [
      [2, (channels, index) => (index === 2 ? channels.map((data) => data.slice(0, 0)) : channels)],
      // Chrome, con un M4A, se para en lo que no entiende y no dice nada.
      [1, (channels, i) => (i === 1 ? channels.map((data) => data.slice(0, 300_000)) : channels)],
      // Faltan unos cuadros, y lo que viene detrás no es lo que toca: ni en su sitio ni más allá,
      // aunque un silencio se parezca más que otra música.
      [
        2,
        (channels, index) => {
          if (index === 1) return channels.map((data) => data.slice(0, -4000));
          if (index !== 2) return channels;
          return channels.map((data) => data.map((x, i) => (i < 60_000 ? -x : 0)));
        },
      ],
    ];
    for (const [last, spoiler] of spoilers) {
      let asked = 0;
      const spoil: Spoil = (channels, index) => spoiler(channels, (asked = index));
      await expect(run({ ...MP3, units: 3000, spoil })).rejects.toThrow('dañado');
      expect(asked).toBe(last);
    }
  });

  it('a un OGG le faltan páginas, no cuadros: no prueba muestra a muestra', async () => {
    // Sin una décima de segundo en medio de la segunda parte. Se mide en muestras: hay 4801 sitios.
    const ogg = { fileRate: 48_000, sampleRate: 48_000, unit: 1, units: 50 * 48_000 };
    const spoil = (channels: Float32Array[], index: number) =>
      channels.map((data) =>
        index === 1 ? data.filter((_, i) => i < 400_000 || i >= 404_800) : data,
      );
    await expect(run({ ...ogg, spoil })).rejects.toThrow('dañado');
  });

  it('unas muestras que se redondean de otra forma no son un salto', async () => {
    const rounded = (channels: Float32Array[], index: number) =>
      channels.map((data) => data.map((x) => Math.round(x * 32_767 + 0.3 * (index % 2)) / 32_767));
    const { done, song } = await run({ ...MP3, units: 3000, spoil: rounded });
    expect(done).toBe(true);
    expect(worstError(song, 48_000)).toBeLessThan(1.5 / 32_767);
  });

  it.each([
    ['de 44,1 kHz en un equipo a 48', 44_100, 48_000],
    ['a la misma frecuencia', 48_000, 48_000],
  ])(
    'las partes que empiezan antes de lo pedido se recortan: %s',
    async (_, fileRate, sampleRate) => {
      const units = 50 * fileRate;
      const step = fileRate / sampleRate;
      const asked: number[] = [];
      // Cada muestra lleva su número en el archivo.
      const song: number[] = [];
      const done = await decodeInParts({
        parts: {
          unit: 1,
          skip: 0,
          frames: units,
          exact: false,
          read: (from, to) => {
            const early = Math.min(from, 1234);
            const bytes = new Uint8Array(Float64Array.of(from - early).buffer);
            return Promise.resolve({
              bytes,
              units: Math.max(0, Math.min(to, units) - from),
              early,
            });
          },
        },
        fileRate,
        sampleRate,
        decode: (bytes, rate) => {
          asked.push(rate);
          const view = new DataView(bytes.buffer);
          const isWav = view.getUint32(0) === 0x5249_4646;
          // Del OGG salen unos segundos de más; del WAV, lo que lleva dentro.
          const start = isWav ? view.getFloat32(58, true) : new Float64Array(bytes.buffer)[0]!;
          const seconds = isWav ? (bytes.length - 58) / 4 / fileRate : 20;
          const length = Math.floor(seconds * rate);
          const data = Float32Array.from({ length }, (_, i) => start + (i * fileRate) / rate);
          return Promise.resolve([data]);
        },
        push: (channels, from, to) => {
          for (let i = from; i < to; i++) song.push(channels[0]![i]!);
          return Promise.resolve();
        },
      });
      expect(done).toBe(true);
      // Primero, a la frecuencia del archivo; si el equipo va a otra, lo recortado se remuestrea.
      expect(asked.slice(0, 2)).toEqual([fileRate, sampleRate]);
      expect(asked).toHaveLength(fileRate === sampleRate ? 4 : 8);
      expect(song).toHaveLength(50 * sampleRate);
      // Con números de siete cifras, la coma flotante redondea a un cuarto.
      expect(song.findIndex((x, i) => Math.abs(x - i * step) > 0.2)).toBe(-1);
    },
  );

  it('en silencio, todo casa', async () => {
    const { done, song } = await run({ ...MP3, units: 3000, at: () => 0 });
    expect(done).toBe(true);
    expect(song.every((x) => x === 0)).toBe(true);
  });

  it('con unas frecuencias que no casan nunca, ni lo intenta', async () => {
    const { done, reads } = await run({ ...MP3, sampleRate: 48_001, units: 3000 });
    expect(done).toBe(false);
    expect(reads).toEqual([]);
    expect((await run({ ...MP3, units: 0 })).done).toBe(false);
  });
});
