import { describe, expect, it } from 'vitest';
import { encodeFloatWav, encodeWav } from '../wav';
import { openAudioFile, type AudioFile, type ByteSource } from './index';
import {
  ascii,
  audioEntry,
  be16,
  be32,
  be64,
  box,
  FTYP,
  id3,
  join,
  le16,
  le32,
  le64,
  mdhd,
  mdhdLong,
  MemoryFile,
  MP3_SECONDS,
  mp3Frame,
  mp4Track,
  oggPage,
  repeat,
  wavChunk,
  wavFile,
  wavFormat,
  zeros,
} from './test-files';
import { isMark, oggFile } from './test-ogg';

const ENOUGH = 360;

const info = (bytes: Uint8Array) => openAudioFile(new MemoryFile(bytes), ENOUGH);

async function known(bytes: Uint8Array): Promise<AudioFile> {
  const result = await info(bytes);
  if (typeof result === 'string') throw new Error(result);
  return result;
}

describe('openAudioFile: WAV', () => {
  const tone = Float32Array.from({ length: 48_000 }, (_, i) => Math.sin(i / 20) * 0.5);

  it('lee los que escribe Torno: enteros de 24 bits y coma flotante', async () => {
    expect(await known(encodeWav([tone, tone], 48_000))).toMatchObject({
      format: 'wav',
      mime: 'audio/wav',
      seconds: 1,
      sampleRate: 48_000,
      channels: 2,
    });
    const float = await known(encodeFloatWav([tone], 24_000));
    expect(float.seconds).toBe(2);
    expect(float.mime).toBe('audio/wav');
  });

  const second = zeros(4 * 44_100);

  it('se salta los trozos que no conoce, también los de tamaño impar', async () => {
    const list = wavChunk('LIST', ascii('INFOabc'));
    expect(
      (await known(wavFile(list, wavChunk('fmt ', wavFormat(1)), list, wavChunk('data', second))))
        .seconds,
    ).toBe(1);
  });

  it.each([
    ['0', 0],
    ['el máximo', 0xffff_ffff],
    ['más de lo que hay', 999_999_999],
  ])('una grabación cortada que dice que mide %s dura lo que quede de archivo', async (_, size) => {
    const file = wavFile(wavChunk('fmt ', wavFormat(1)), wavChunk('data', second, size));
    expect((await known(file)).seconds).toBe(1);
  });

  it('en los de más de 4 GB, el tamaño está en `ds64`', async () => {
    const bytes = 6 * 2 ** 30;
    const head = join(
      'RF64',
      le32(0xffff_ffff),
      'WAVE',
      wavChunk('ds64', join(le64(bytes + 100), le64(bytes), le64(0), le32(0))),
      wavChunk('fmt ', wavFormat(1)),
      'data',
      le32(0xffff_ffff),
    );
    const file = new MemoryFile(head, head.length + bytes);
    const result = await openAudioFile(file, ENOUGH);
    expect(result).toMatchObject({ format: 'wav', seconds: bytes / 4 / 44_100 });
    expect(file.readBytes).toBeLessThan(1000);
  });

  it('en los extensibles, el tipo de verdad va al final', async () => {
    const extended = join(wavFormat(0xfffe), le16(22), le16(16), le32(3), le16(3), zeros(14));
    expect(
      await known(wavFile(wavChunk('fmt ', extended), wavChunk('data', second))),
    ).toMatchObject({
      mime: 'audio/wav',
      seconds: 1,
    });
  });

  it('en los comprimidos, dura lo que dicen sus bytes por segundo', async () => {
    const adpcm = wavFormat(17, { align: 2048, perSecond: 44_100 });
    expect(await known(wavFile(wavChunk('fmt ', adpcm), wavChunk('data', second)))).toMatchObject({
      mime: 'audio/wav; codecs="17"',
      seconds: 4,
    });
  });

  it('distingue lo dañado de lo que no es audio', async () => {
    expect(await info(wavFile(wavChunk('fmt ', wavFormat(1))))).toBe('damaged');
    expect(await info(wavFile(wavChunk('data', second)))).toBe('damaged');
    expect(await info(wavFile(wavChunk('fmt ', wavFormat(1)), wavChunk('data', zeros(0))))).toBe(
      'damaged',
    );
    expect(
      await info(wavFile(wavChunk('fmt ', wavFormat(1, { rate: 0 })), wavChunk('data', second))),
    ).toBe('damaged');
    expect(await info(join('RIFF', le32(4), 'AVI ', zeros(100)))).toBe('format');
    // Muchos trozos vacíos: no se queda dando vueltas.
    expect(await info(join('RIFF', le32(0), 'WAVE', zeros(500_000)))).toBe('damaged');
  });
});

describe('openAudioFile: MP3', () => {
  it('sin cuenta de cuadros, los recorre', async () => {
    const result = await known(repeat(mp3Frame(), 100));
    expect(result).toMatchObject({
      format: 'mp3',
      mime: 'audio/mpeg',
      sampleRate: 44_100,
      channels: 2,
    });
    expect(result.seconds).toBeCloseTo(100 * MP3_SECONDS, 9);
  });

  it('con velocidad variable, cada cuadro mide lo suyo', async () => {
    const kinds = [0xfffb_9000, 0xfffb_e200, 0xfffb_1000, 0xfffb_5000];
    const frames = Array.from({ length: 80 }, (_, i) => mp3Frame(kinds[i % 4]));
    expect((await known(join(...frames))).seconds).toBeCloseTo(80 * MP3_SECONDS, 9);
  });

  it.each(['Xing', 'Info'])(
    'usa la cuenta de la etiqueta %s, sin recorrer el archivo',
    async (mark) => {
      // Un cuadro de 32 kbit/s cada uno: el tamaño cuadra con la cuenta.
      const count = 9000;
      const frames = repeat(mp3Frame(0xfffb_1000), count);
      const tag = join(mark, be32(3), be32(count), be32(frames.length + 417));
      const bytes = join(id3(300_000), mp3Frame(0xfffb_9000, tag), frames);
      const file = new MemoryFile(bytes);
      const result = await openAudioFile(file, ENOUGH);
      expect(result).toMatchObject({ seconds: (count * 1152) / 44_100 });
      expect(file.readBytes).toBeLessThan(500_000);
    },
  );

  it('y la de VBRI', async () => {
    const vbri = join('VBRI', zeros(6), be32(101 * 417), be32(100));
    const file = new MemoryFile(
      join(mp3Frame(0xfffb_9000, vbri), repeat(mp3Frame(), 100), zeros(500)),
    );
    const result = (await openAudioFile(file, ENOUGH)) as AudioFile;
    expect(result.seconds).toBeCloseTo(100 * MP3_SECONDS, 9);
  });

  it('no se cree una cuenta que no cuadra con el tamaño', async () => {
    const real = 499;
    const bytes = (real + 1) * 417;
    for (const [has, count, told] of [
      // No dice lo que mide.
      [1, real, bytes],
      // Dice menos (hay otro archivo pegado) o más (se cortó al bajarlo).
      [3, 300, 301 * 417],
      [3, 900, 901 * 417],
      // Tan pocos cuadros no pueden ocupar eso.
      [3, 10, bytes],
      [3, 0, bytes],
    ] as const) {
      for (const tag of [
        join('Xing', be32(has), be32(count), be32(told)),
        ...(has === 3 ? [join('VBRI', zeros(6), be32(told), be32(count))] : []),
      ]) {
        const file = join(mp3Frame(0xfffb_9000, tag), repeat(mp3Frame(), real));
        expect((await known(file)).seconds).toBeCloseTo(real * MP3_SECONDS, 9);
      }
    }
  });

  it('se salta las etiquetas del principio, aunque haya varias o lleven pie', async () => {
    const bytes = join(id3(5000), id3(200, 16), zeros(10), zeros(700), repeat(mp3Frame(), 20));
    expect((await known(bytes)).seconds).toBeCloseTo(20 * MP3_SECONDS, 9);
  });

  it('y las del final, y un tramo roto por el medio', async () => {
    const tags = join('APETAGEX', zeros(5000), 'TAG', zeros(125));
    const bytes = join(
      repeat(mp3Frame(), 10),
      Uint8Array.of(255, 1, 255, 2),
      repeat(mp3Frame(), 10),
      tags,
    );
    expect((await known(bytes)).seconds).toBeCloseTo(20 * MP3_SECONDS, 9);
  });

  it('entiende MPEG 2 y el mono', async () => {
    const result = await known(repeat(mp3Frame(0xfff3_80c0), 50));
    expect(result).toMatchObject({ sampleRate: 22_050, channels: 1 });
    expect(result.seconds).toBeCloseTo((50 * 576) / 22_050, 9);
  });

  it('al pasar de lo que cabe, deja de contar', async () => {
    const minute = repeat(mp3Frame(0xfffb_1000), Math.ceil(60 / MP3_SECONDS));
    const file = new MemoryFile(repeat(minute, 20));
    const result = await openAudioFile(file, 120);
    expect(result).toMatchObject({ format: 'mp3' });
    expect((result as AudioFile).seconds).toBeGreaterThan(120);
    expect((result as AudioFile).seconds).toBeLessThan(121);
    expect(file.readBytes).toBeLessThan(file.size / 8);
  });

  it('distingue lo dañado de lo que no es un MP3', async () => {
    expect(await info(id3(100))).toBe('damaged');
    expect(await info(join(id3(100), zeros(5000)))).toBe('damaged');
    expect(await info(id3(5000).slice(0, 2000))).toBe('damaged');
    expect(await info(zeros(5000))).toBe('format');
    expect(await info(ascii('Esto es un texto, no una canción.'.repeat(100)))).toBe('format');
    // Dos bytes que parecen una cabecera, sin otras detrás.
    expect(await info(join(mp3Frame().slice(0, 4), new Uint8Array(5000).fill(7)))).toBe('format');
    // Capa II y AAC suelto: no son MP3.
    expect(await info(repeat(join(be32(0xfffd_9000), zeros(413)), 20))).toBe('format');
    expect(await info(repeat(join(be32(0xfff1_5080), zeros(200)), 20))).toBe('format');
    expect(await info(zeros(0))).toBe('damaged');
    expect(await info(zeros(5))).toBe('damaged');
  });
});

describe('openAudioFile: M4A', () => {
  const audio = box('mdat', zeros(200_000));

  it('lee la duración de la pista de audio, con el índice delante o al final', async () => {
    const movie = box('moov', box('mvhd', zeros(100)), mp4Track('soun', mdhd(200)));
    const expected = {
      format: 'm4a',
      mime: 'audio/mp4; codecs="mp4a.40.2"',
      seconds: 200,
      sampleRate: 44_100,
      channels: 2,
    };
    expect(await info(join(FTYP, movie, audio))).toMatchObject(expected);
    const last = new MemoryFile(join(FTYP, audio, movie));
    expect(await openAudioFile(last, ENOUGH)).toMatchObject(expected);
    expect(await info(join(FTYP, box('moov', mp4Track('soun', mdhdLong(200)))))).toMatchObject(
      expected,
    );
  });

  it('no se lee la música para saber cuánto dura', async () => {
    const head = join(FTYP, be32(1), 'mdat', be64(50_000_016));
    const movie = box('moov', mp4Track('soun', mdhd(200)));
    const bytes = join(head, zeros(1000), movie);
    const at = head.length + 50_000_000;
    let read = 0;
    const file: ByteSource = {
      size: at + movie.length,
      read: (offset, length) => {
        read += length;
        const from = offset >= at ? offset - at + head.length + 1000 : offset;
        return Promise.resolve(bytes.slice(from, from + length));
      },
    };
    expect(await openAudioFile(file, ENOUGH)).toMatchObject({ seconds: 200 });
    expect(read).toBeLessThan(200_000);
  });

  it('en un vídeo, busca la pista de sonido', async () => {
    const movie = box('moov', mp4Track('vide', mdhd(999, 600)), mp4Track('soun', mdhd(30)));
    expect(await info(join(FTYP, movie))).toMatchObject({ seconds: 30 });
    expect(await info(join(FTYP, box('moov', mp4Track('vide', mdhd(9, 600)))))).toBe('format');
  });

  it('en los que van en trozos, la duración está en `mehd` o en `sidx`', async () => {
    const mvhd = box('mvhd', zeros(12), be32(1000), be32(0), zeros(80));
    const mehd = box('mvex', box('mehd', be32(0), be32(95_000)));
    expect(
      await info(join(FTYP, box('moov', mvhd, mp4Track('soun', mdhd(0)), mehd))),
    ).toMatchObject({
      seconds: 95,
    });
    const reference = (seconds: number) => join(be32(1000), be32(seconds * 44_100), be32(0));
    const sidx = box(
      'sidx',
      join(be32(0), be32(1), be32(44_100), be32(0), be32(0), be16(0), be16(3)),
      reference(10),
      reference(10),
      reference(5.5),
    );
    const movie = box('moov', mvhd, mp4Track('soun', mdhd(0)));
    expect(await info(join(FTYP, movie, sidx))).toMatchObject({ seconds: 25.5 });
    // Sin ninguna de las dos, no se sabe cuánto dura.
    expect(await info(join(FTYP, movie))).toBe('damaged');
  });

  it('el nombre de su códec es el que entiende el navegador', async () => {
    const alac = join(FTYP, box('moov', mp4Track('soun', mdhd(30), { entry: audioEntry('alac') })));
    expect(await info(alac)).toMatchObject({ mime: 'audio/mp4; codecs="alac"' });
    // Las compradas con protección no las puede leer nadie.
    const locked = join(
      FTYP,
      box('moov', mp4Track('soun', mdhd(30), { entry: audioEntry('drms') })),
    );
    expect(await info(locked)).toBe('format');
  });

  it('sin el índice, la descarga se cortó', async () => {
    expect(await info(join(FTYP, audio))).toBe('damaged');
    expect(await info(join(FTYP, audio).slice(0, 5000))).toBe('damaged');
    expect(await info(join(FTYP, zeros(5000)))).toBe('damaged');
  });
});

const vorbis = (rate: number) =>
  join('\u0001vorbis', le32(0), Uint8Array.of(2), le32(rate), zeros(13), Uint8Array.of(1));
const opus = (skip: number) =>
  join('OpusHead', Uint8Array.of(1, 2), le16(skip), le32(44_100), zeros(3));

describe('openAudioFile: OGG', () => {
  const page = (serial: number, granule: number | null) => oggPage(serial, granule, zeros(400));
  /** Páginas de un paquete, hasta que la cuenta de muestras llega a `granule`. */
  const music = (serial: number, granule: number, from = 0) => {
    const count = Math.ceil((granule - from) / 5000);
    const pages = Array.from({ length: count }, (_, i) =>
      page(serial, Math.min(granule, from + 5000 * (i + 1))),
    );
    return join(...pages);
  };

  it('cuenta las muestras hasta la última página: Vorbis y Opus', async () => {
    const vorbisFile = join(
      oggPage(7, 0, vorbis(44_100), 2),
      page(7, 0),
      page(7, 0),
      music(7, 441_000),
      page(7, null),
    );
    expect(await info(vorbisFile)).toMatchObject({
      format: 'ogg',
      mime: 'audio/ogg; codecs="vorbis"',
      seconds: 10,
      sampleRate: 44_100,
      channels: 2,
    });
    const opusFile = join(oggPage(9, 0, opus(312), 2), page(9, 0), music(9, 480_312));
    expect(await info(opusFile)).toMatchObject({
      mime: 'audio/ogg; codecs="opus"',
      seconds: 10,
      sampleRate: 48_000,
    });
  });

  it('en un vídeo, sigue la pista del sonido aunque la última página no sea suya', async () => {
    const file = join(
      oggPage(1, 0, join('\u0080theora', zeros(35)), 2),
      oggPage(2, 0, vorbis(48_000), 2),
      page(1, 0),
      page(2, 0),
      page(2, 0),
      page(1, 100),
      music(2, 96_000),
      ...Array.from({ length: 40 }, (_, i) => oggPage(1, 101 + i, zeros(4000))),
    );
    expect(await info(file)).toMatchObject({ seconds: 2 });
  });

  it.each([
    ['de otra pista', 8],
    ['de una pista con el mismo número', 7],
  ])('con otra música pegada detrás, %s, cuenta las dos', async (_, serial) => {
    const one = (id: number, seconds: number, rate: number) =>
      join(oggPage(id, 0, vorbis(rate), 2), page(id, 0), page(id, 0), music(id, seconds * rate));
    const file = await known(join(one(7, 20, 44_100), one(serial, 5, 48_000), one(9, 7, 48_000)));
    expect(file).toMatchObject({ seconds: 32, sampleRate: 44_100, parts: null });
  });

  it('si se empezó a grabar a media emisión, cuenta desde donde empieza', async () => {
    const hour = 3600 * 48_000;
    const file = await known(
      join(oggPage(9, 0, opus(312), 2), page(9, 0), music(9, hour + 480_000, hour)),
    );
    // El decodificador se come siempre las primeras.
    expect(file.seconds).toBeCloseTo(10 - 312 / 48_000, 9);
    expect(file.parts).toBeNull();
    // Con una sola página no se sabe cuánto dura: como mucho, 120 ms por paquete.
    const short = await known(join(oggPage(9, 0, opus(0), 2), page(9, 0), page(9, hour)));
    expect(short.seconds).toBeCloseTo(0.12, 9);
    // Lo corriente son muchos paquetes en cada página: aquí, 50 de 20 ms.
    const packets = Array.from({ length: 3000 }, () => 960);
    const { bytes } = oggFile({ codec: 'opus', packets, packetBytes: 80, pageBytes: 4000 });
    const marks = [...bytes.keys()].filter((i) => isMark(bytes, i));
    // Las dos de cabecera, y desde el segundo 20.
    const later = join(bytes.slice(0, marks[2]), bytes.slice(marks[22]));
    expect((await known(later)).seconds).toBeCloseTo(40, 1);
  });

  it('con más páginas de las que caben en seis minutos, no sigue leyendo', async () => {
    const start = join(oggPage(9, 0, opus(0), 2), page(9, 0));
    const empty = oggPage(9, 0, zeros(0));
    const pages = new Uint8Array(150_001 * empty.length);
    for (let at = 0; at < pages.length; at += empty.length) pages.set(empty, at);
    expect(await info(join(start, pages, music(9, 480_000)))).toBe('damaged');
  });

  it('con marcas de página sueltas por todas partes, no lo relee en cada una', async () => {
    const start = join(oggPage(9, 0, opus(0), 2), page(9, 0), music(9, 240_000));
    const file = new MemoryFile(join(start, repeat(join('OggS', zeros(26)), 10_000)));
    expect(await openAudioFile(file, ENOUGH)).toMatchObject({ seconds: 5, parts: null });
    expect(file.readBytes).toBeLessThan(2 * file.size);
  });

  it('roto por el medio, cuenta también lo de detrás; cortado al final, hasta donde llega', async () => {
    const start = join(oggPage(9, 0, opus(0), 2), page(9, 0), music(9, 240_000));
    const rest = music(9, 480_000, 240_000);
    const broken = await known(join(start, new Uint8Array(100_000).fill(0x4f), rest));
    expect(broken).toMatchObject({ seconds: 10, parts: null });
    // Se busca de 4 KiB en 4 KiB: la página puede empezar justo entre dos.
    for (let gap = 4090; gap < 4100; gap++) {
      const last = await known(join(start, zeros(gap), page(9, 480_000)));
      expect(last.seconds, String(gap)).toBe(10);
    }
    const cut = await known(join(start, rest.slice(0, -10)));
    expect(cut.seconds).toBeCloseTo(475_000 / 48_000, 9);
    expect(cut.parts).not.toBeNull();
  });

  it('al pasar de lo que cabe, deja de contar', async () => {
    const file = new MemoryFile(
      join(oggPage(9, 0, opus(0), 2), page(9, 0), music(9, 4 * 60 * 48_000)),
    );
    const result = await openAudioFile(file, 60);
    expect((result as AudioFile).seconds).toBeGreaterThan(60);
    expect(file.readBytes).toBeLessThan(file.size / 2);
  });

  it('distingue lo dañado de lo que no conoce', async () => {
    const speex = join(oggPage(3, 0, join('Speex   ', zeros(72)), 2), page(3, 8000));
    expect(await info(speex)).toBe('format');
    expect(await info(oggPage(7, 0, vorbis(44_100), 2))).toBe('damaged');
    expect(await info(oggPage(7, 0, vorbis(44_100), 2).slice(0, 40))).toBe('damaged');
    expect(await info(join(oggPage(7, 0, vorbis(0), 2), page(7, 100)))).toBe('damaged');
  });
});
