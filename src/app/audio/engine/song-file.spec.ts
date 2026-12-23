// Del archivo a la canción, con un navegador de mentira que solo entiende WAV y los OGG de los tests:
// por partes, entero cuando no se puede, y qué dice cuando no vale. Con los decodificadores de verdad
// se prueba en el e2e.
import { encodeWav } from '../files/wav';
import { join, le16, le32, zeros } from '../files/media/test-files';
import { decodeOgg, oggFile } from '../files/media/test-ogg';
import { SongError } from './song-deck';
import { readSongFile, type SongFileHost } from './song-file';

const RATE = 48_000;

/** Lo que ha decodificado el navegador: segundos de cada trozo. */
let decoded: number[] = [];
/** Cambia lo que contesta: `null`, no lo entiende. */
let answer: (seconds: Float32Array[]) => Float32Array[] | null;
let playable = '';

class FakeOfflineAudioContext {
  readonly sampleRate: number;
  constructor(_channels: number, _length: number, sampleRate: number) {
    this.sampleRate = sampleRate;
  }

  /** Un OGG de los tests, o un WAV de 24 bits y dos canales, a la frecuencia del contexto. */
  decodeAudioData(bytes: ArrayBuffer): Promise<AudioBuffer> {
    const view = new DataView(bytes);
    const mark = view.getUint32(0);
    const heard = mark === 0x4f67_6753 ? decodeOgg(new Uint8Array(bytes)).map(toneAt) : null;
    const length = heard?.length ?? (mark === 0x5249_4646 ? (bytes.byteLength - 44) / 6 : 0);
    const read = (i: number, channel: number) =>
      (view.getInt16(44 + 6 * i + 3 * channel + 1, true) * 256) / 8_388_608;
    const channels = [0, 1].map(
      (c) => heard ?? Float32Array.from({ length }, (_, i) => read(i, c)),
    );
    decoded.push(length / this.sampleRate);
    const out = answer(channels);
    if (!out) return Promise.reject(new DOMException('no', 'EncodingError'));
    return Promise.resolve({
      numberOfChannels: out.length,
      getChannelData: (channel: number) => out[channel]!,
    } as unknown as AudioBuffer);
  }
}

const toneAt = (frame: number) => 0.5 * Math.sin(frame / 30);
const tone = (seconds: number) =>
  Float32Array.from({ length: seconds * RATE }, (_, i) => toneAt(i));
const wav = (seconds: number) => {
  const data = tone(seconds);
  return new Blob([encodeWav([data, data], RATE)]);
};

/** Un OGG con algo de más en la página de las cabeceras: solo se puede entero. */
function ogg(seconds: number): Blob {
  const headers = [zeros(20), zeros(20), zeros(20)];
  const { bytes } = oggFile({ codec: 'vorbis', packets: [0, seconds * RATE], headers });
  return new Blob([Uint8Array.from(bytes)]);
}

/** Lee un archivo y devuelve la canción o el código del error. */
async function read(file: Blob, host: Partial<SongFileHost> = {}) {
  const reserved: number[] = [];
  try {
    const song = await readSongFile(file, RATE, {
      alive: () => true,
      reserve: (bytes) => reserved.push(bytes),
      ...host,
    });
    return { song, reserved, code: null };
  } catch (error) {
    if (!(error instanceof SongError)) throw error;
    return { song: null, reserved, code: error.code };
  }
}

describe('un archivo del equipo', () => {
  beforeEach(() => {
    decoded = [];
    answer = (channels) => channels;
    playable = '';
    vi.stubGlobal('OfflineAudioContext', FakeOfflineAudioContext);
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockImplementation(
      () => playable as CanPlayTypeResult,
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('se decodifica por partes: nunca hay más que unos segundos a la vez', async () => {
    const { song, reserved } = await read(wav(40));
    expect(song).toMatchObject({ frames: 40 * RATE, bpm: 0, barFrame: 0 });
    expect(song!.pages.reduce((sum, page) => sum + page.length, 0)).toBe(2 * 40 * RATE);
    expect(decoded).toHaveLength(3);
    expect(Math.max(...decoded)).toBeLessThan(17);
    // La canción en 16 bits y tres copias de una parte: 8 MB y 18 MB.
    expect(reserved).toEqual([40 * RATE * 4 + 3 * 16 * RATE * 8]);
  });

  it('un OGG también, aunque haya que recortar cada parte', async () => {
    // Paquetes de 20 ms: 40 s justos, con el relleno que quita el decodificador a cada lado.
    const packets = Array.from({ length: 2001 }, () => 960);
    const { bytes, frames } = oggFile({ codec: 'opus', packets, extra: 648 });
    expect(frames).toBe(40 * RATE);
    const { song, reserved } = await read(new Blob([Uint8Array.from(bytes)]));
    expect(song?.frames).toBe(frames);
    const page = song!.pages[1]!;
    const first = song!.pages[0]!.length / 2;
    const loud = page[0]! / toneAt(first);
    expect(page.findIndex((x, i) => Math.abs(x - loud * toneAt(first + (i >> 1))) > 40)).toBe(-1);
    expect(decoded).toHaveLength(3);
    expect(Math.max(...decoded)).toBeLessThan(20);
    // Puede llevar otro tanto de más y se decodifica dos veces: se cuenta el doble.
    expect(reserved).toEqual([40 * RATE * 4 + 2 * 3 * 16 * RATE * 8]);
  });

  it('si las partes no casan, o una no se entiende sola, se decodifica entero', async () => {
    for (const broken of [null, 'otro volumen'] as const) {
      decoded = [];
      answer = (channels) =>
        decoded.length !== 2 ? channels : broken && channels.map((data) => data.map((x) => x / 2));
      playable = 'maybe';
      const { song, reserved } = await read(wav(40));
      expect(song?.frames).toBe(40 * RATE);
      expect(decoded.at(-1)).toBe(40);
      expect(reserved).toHaveLength(2);
      expect(reserved[1]).toBeGreaterThan(3 * 40 * RATE * 8);
    }
  });

  it('dice qué pasa si dura demasiado, sin decodificar nada', async () => {
    // 8 bits, mono, a 8 kHz: un archivo pequeño que dura siete minutos.
    const format = join(le16(1), le16(1), le32(8000), le32(8000), le16(1), le16(8));
    const data = 420 * 8000;
    const head = join('RIFF', le32(0), 'WAVEfmt ', le32(16), format, 'data', le32(data));
    const long = new Blob([Uint8Array.from(head), new Uint8Array(data)]);
    expect((await read(long)).code).toBe('song-too-long');
    expect((await read(ogg(361))).code).toBe('song-too-long');
    expect(decoded).toEqual([]);
  });

  it('y si no es un archivo de audio, si está dañado o si el navegador no lo lee', async () => {
    expect((await read(new Blob(['Esto es un texto, no una canción.']))).code).toBe('song-format');
    expect((await read(new Blob([]))).code).toBe('song-damaged');
    expect((await read(wav(1).slice(0, 44))).code).toBe('song-damaged');
    expect(decoded).toEqual([]);
    answer = () => null;
    expect((await read(wav(20))).code).toBe('song-format');
    playable = 'probably';
    expect((await read(wav(20))).code).toBe('song-damaged');
  });

  it('el que solo se puede entero, también vale, si cabe', async () => {
    answer = () => [tone(30), tone(30)];
    const { song, reserved } = await read(ogg(30));
    expect(song?.frames).toBe(30 * RATE);
    expect(reserved).toHaveLength(1);
    expect(reserved[0]).toBeGreaterThan(3 * 30 * RATE * 8);
    const full = {
      reserve: () => {
        throw new SongError('song-memory');
      },
    };
    decoded = [];
    expect((await read(ogg(30), full)).code).toBe('song-memory');
    expect((await read(wav(30), full)).code).toBe('song-memory');
    expect(decoded).toEqual([]);
    // Las cabeceras decían treinta segundos, pero no era verdad.
    answer = () => [new Float32Array(361 * RATE)];
    expect((await read(ogg(30))).code).toBe('song-too-long');
    answer = () => [new Float32Array(0)];
    expect((await read(ogg(30))).code).toBe('song-damaged');
  });

  it('si deja de hacer falta, no sigue', async () => {
    let asked = 0;
    const { code } = await read(wav(60), { alive: () => ++asked < 3 });
    expect(code).toBe('song-failed');
    expect(decoded).toHaveLength(1);
  });

  it('un fallo al leer el archivo se nota', async () => {
    const file = wav(1);
    vi.spyOn(Blob.prototype, 'slice').mockImplementation(() => {
      throw new DOMException('El archivo ya no está', 'NotReadableError');
    });
    await expect(read(file)).rejects.toThrow('ya no está');
  });
});
