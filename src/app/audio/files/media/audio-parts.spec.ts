import { describe, expect, it } from 'vitest';
import { encodeWav } from '../wav';
import { openAudioFile, type AudioParts } from './index';
import {
  audioEntry,
  be16,
  be32,
  be64,
  box,
  FTYP,
  id3,
  join,
  mdhd,
  mdhdLong,
  MemoryFile,
  MP3_SAMPLES,
  mp3Frame,
  mp4Track,
  repeat,
  wavChunk,
  wavFile,
  wavFormat,
  oggPage,
  zeros,
} from './test-files';
import { decodeOgg, oggFile, type OggMusic } from './test-ogg';

async function open(bytes: Uint8Array, enoughSeconds = 360) {
  const file = await openAudioFile(new MemoryFile(bytes), enoughSeconds);
  if (typeof file === 'string') throw new Error(file);
  return file;
}

async function partsOf(bytes: Uint8Array): Promise<AudioParts> {
  const { parts } = await open(bytes);
  if (!parts) throw new Error('solo se puede entero');
  return parts;
}

describe('un WAV por partes', () => {
  const ramp = Float32Array.from({ length: 1000 }, (_, i) => i / 1000);

  it('cada parte es un WAV con su tramo de muestras', async () => {
    const bytes = encodeWav([ramp, ramp], 48_000);
    const parts = await partsOf(bytes);
    expect(parts).toMatchObject({ unit: 1, skip: 0, frames: 1000 });
    const { bytes: part, units } = await parts.read(100, 400);
    expect(units).toBe(300);
    const file = await open(part);
    expect(file).toMatchObject({ format: 'wav', sampleRate: 48_000, channels: 2 });
    expect(file.seconds).toBeCloseTo(300 / 48_000, 12);
    // 24 bits y dos canales: 6 bytes por muestra, detrás de 44 de cabecera.
    expect(part.slice(-1800)).toEqual(bytes.slice(44 + 600, 44 + 2400));
  });

  it('al final, da lo que quede', async () => {
    const parts = await partsOf(encodeWav([ramp], 48_000));
    expect((await parts.read(900, 5000)).units).toBe(100);
    expect((await parts.read(1000, 2000)).units).toBe(0);
    expect((await parts.read(3000, 4000)).units).toBe(0);
  });

  it('repite el formato entero de los extensibles, y los comprimidos solo valen enteros', async () => {
    const extended = join(
      wavFormat(0xfffe),
      Uint8Array.of(22, 0, 16, 0, 3, 0, 0, 0, 1, 0),
      zeros(14),
    );
    const samples = Uint8Array.from({ length: 400 }, (_, i) => i);
    const parts = await partsOf(wavFile(wavChunk('fmt ', extended), wavChunk('data', samples)));
    const { bytes } = await parts.read(10, 20);
    expect(bytes.slice(20, 60)).toEqual(extended);
    expect(bytes.slice(-40)).toEqual(samples.slice(40, 80));
    const adpcm = wavChunk('fmt ', wavFormat(17, { align: 2048, perSecond: 44_100 }));
    expect((await open(wavFile(adpcm, wavChunk('data', samples)))).parts).toBeNull();
  });
});

describe('un MP3 por partes', () => {
  /** Cuadros que se distinguen: cada uno lleva su número dentro. */
  const numbered = (count: number, header = 0xfffb_9000) =>
    Array.from({ length: count }, (_, i) => mp3Frame(header, be32(i)));

  it('cada parte son unos cuadros seguidos, y se pueden pedir otra vez los de antes', async () => {
    const frames = numbered(50);
    const parts = await partsOf(join(id3(3000), ...frames));
    expect(parts).toMatchObject({ unit: MP3_SAMPLES, skip: 0, frames: Infinity });
    const first = await parts.read(0, 20);
    expect(first.units).toBe(20);
    expect(first.bytes).toEqual(join(...frames.slice(0, 20)));
    expect((await parts.read(15, 40)).bytes).toEqual(join(...frames.slice(15, 40)));
    const last = await parts.read(35, 60);
    expect(last.units).toBe(15);
    expect(last.bytes).toEqual(join(...frames.slice(35)));
    expect((await parts.read(50, 60)).units).toBe(0);
  });

  it('se deja lo que está roto por el medio, y el cuadro que se quedó a medias', async () => {
    const frames = numbered(20);
    const garbage = Uint8Array.of(255, 1, 255, 2, 255, 251);
    const cut = mp3Frame().slice(0, 100);
    const parts = await partsOf(join(...frames.slice(0, 9), garbage, ...frames.slice(9), cut));
    const { bytes, units } = await parts.read(0, 100);
    expect(units).toBe(20);
    expect(bytes).toEqual(join(...frames));
  });

  it('se acaba donde empieza otra música, con otra frecuencia', async () => {
    const other = repeat(mp3Frame(0xfffb_9400), 2000);
    const parts = await partsOf(join(...numbered(10), other));
    expect((await parts.read(0, 100)).units).toBe(10);
  });

  it('quita lo que mete el codificador delante y detrás, si lo dice', async () => {
    const count = 300;
    const lame = (name: string, delay: number, padding: number) =>
      join(name, zeros(21 - name.length), be32((delay << 20) | (padding << 8)));
    // Con los cuatro campos que puede haber antes: cuadros, bytes, índice y calidad.
    const full = join('Xing', be32(15), be32(count), be32(0), zeros(100), be32(0));
    const frames = numbered(count);
    const parts = await partsOf(
      join(mp3Frame(0xfffb_9000, join(full, lame('LAME3.100', 576, 1000))), ...frames),
    );
    expect(parts.skip).toBe(576 + 529);
    expect(parts.frames).toBe(count * MP3_SAMPLES - 1576);
    // El cuadro de la etiqueta no lleva música: no cuenta.
    expect((await parts.read(0, 2)).bytes).toEqual(join(...frames.slice(0, 2)));

    const short = join('Info', be32(1), be32(count), lame('Lavc60.3', 1105, 47));
    const other = await partsOf(join(mp3Frame(0xfffb_9000, short), ...frames));
    expect(other).toMatchObject({ skip: 1634, frames: count * MP3_SAMPLES - 1152 });
    // Sin decirlo, o con otra etiqueta, se queda como está.
    const unknown = join('Info', be32(1), be32(count), lame('Otro', 1105, 47));
    const plain = await partsOf(join(mp3Frame(0xfffb_9000, unknown), ...frames));
    expect(plain).toMatchObject({ skip: 0, frames: Infinity });
  });
});

describe('un M4A por partes', () => {
  /** `esds`: tres descripciones, una dentro de otra, y dentro los dos bytes que dicen cómo va. */
  const esds = (config: number, long = false) => {
    const tag = (id: number, length: number) =>
      long ? Uint8Array.of(id, 0x80, 0x80, 0x80, length) : Uint8Array.of(id, length);
    return box(
      'esds',
      be32(0),
      tag(3, 25),
      zeros(3),
      tag(4, 17),
      zeros(13),
      tag(5, 2),
      be16(config),
    );
  };
  const LC = 2 << 11;
  const STEREO_44 = LC | (4 << 7) | (2 << 3);
  const PACKETS = 100;
  const packets = Array.from({ length: PACKETS }, (_, i) =>
    new Uint8Array(200 + (i % 7)).fill(i + 1),
  );
  const seconds = (PACKETS * 1024) / 44_100;

  /** Un M4A con sus paquetes en grupos de 10 (y uno de 5 al final), con basura entre grupos. */
  function m4a({
    config = STEREO_44,
    long = false,
    header = mdhd(seconds),
    edit = box('free'),
    tags = box('free'),
    sizes = box('stsz', be32(0), be32(0), be32(PACKETS), ...packets.map((p) => be32(p.length))),
    groups = box(
      'stsc',
      be32(0),
      be32(3),
      join(be32(1), be32(10), be32(1)),
      join(be32(4), be32(13), be32(1)),
      join(be32(9), be32(5), be32(1)),
    ),
  } = {}): Uint8Array {
    const counts = [10, 10, 10, 13, 13, 13, 13, 13, 5];
    const start = FTYP.length + 8;
    const places: number[] = [];
    const body: Uint8Array[] = [];
    let at = start;
    let next = 0;
    for (const count of counts) {
      body.push(zeros(33));
      at += 33;
      places.push(at);
      for (const packet of packets.slice(next, next + count)) {
        body.push(packet);
        at += packet.length;
      }
      next += count;
    }
    const table = long
      ? box('co64', be32(0), be32(places.length), ...places.map(be64))
      : box('stco', be32(0), be32(places.length), ...places.map(be32));
    const entry = audioEntry('mp4a', esds(config, long));
    const track = mp4Track('soun', header, { entry, tables: [sizes, groups, table], edit });
    const movie = box('moov', box('mvhd', zeros(12), be32(1000), zeros(84)), track, tags);
    return join(FTYP, box('mdat', ...body), movie);
  }

  /** Los paquetes de una parte, quitándoles las cabeceras. */
  function unwrap(bytes: Uint8Array): Uint8Array[] {
    const out: Uint8Array[] = [];
    for (let at = 0; at < bytes.length;) {
      expect([bytes[at], bytes[at + 1]]).toEqual([0xff, 0xf1]);
      const size = ((bytes[at + 3]! & 3) << 11) | (bytes[at + 4]! << 3) | (bytes[at + 5]! >> 5);
      out.push(bytes.slice(at + 7, at + size));
      at += size;
    }
    return out;
  }

  it.each([
    ['el índice corto', false],
    ['el largo, de los archivos de más de 4 GB', true],
  ])('saca los paquetes en orden y les pone su cabecera: con %s', async (_, long) => {
    const parts = await partsOf(m4a({ long, header: long ? mdhdLong(seconds) : mdhd(seconds) }));
    expect(parts).toMatchObject({ unit: 1024, skip: 0, frames: Infinity });
    const part = await parts.read(5, 60);
    expect(part.units).toBe(55);
    expect(unwrap(part.bytes)).toEqual(packets.slice(5, 60));
    // Perfil LC, 44,1 kHz (la 4 de la tabla) y dos canales.
    expect(part.bytes[2]! >> 6).toBe(1);
    expect((part.bytes[2]! >> 2) & 15).toBe(4);
    expect(((part.bytes[2]! & 1) << 2) | (part.bytes[3]! >> 6)).toBe(2);
    const last = await parts.read(95, 200);
    expect(unwrap(last.bytes)).toEqual(packets.slice(95));
    expect((await parts.read(PACKETS, 200)).units).toBe(0);
  });

  it('quita lo que mete el codificador, si lo dice el montaje', async () => {
    const edit = box('edts', box('elst', be32(0), be32(1), be32(2000), be32(2112), be32(65_536)));
    expect(await partsOf(m4a({ edit }))).toMatchObject({ skip: 2112, frames: 2 * 44_100 });
    const long = join(be32(1 << 24), be32(1), be64(2000), be64(1024), be32(65_536));
    expect(await partsOf(m4a({ edit: box('edts', box('elst', long)) }))).toMatchObject({
      skip: 1024,
      frames: 88_200,
    });
    // Un montaje de otra cosa (un trozo de una grabación, o varios) no se toca.
    const far = box('edts', box('elst', be32(0), be32(1), be32(2000), be32(99_999), be32(65_536)));
    expect(await partsOf(m4a({ edit: far }))).toMatchObject({ skip: 0, frames: Infinity });
    const two = box('edts', box('elst', be32(0), be32(2), zeros(24)));
    expect(await partsOf(m4a({ edit: two }))).toMatchObject({ skip: 0, frames: Infinity });
  });

  it('y en los de Apple, si lo dice su etiqueta', async () => {
    const tag = (name: string, value: string) =>
      box(
        '----',
        box('mean', be32(0), 'com.apple.iTunes'),
        box('name', be32(0), name),
        box('data', be32(1), be32(0), value),
      );
    const gaps = ` 00000000 00000840 000001B0 ${(88_200).toString(16).toUpperCase().padStart(16, '0')} 00000000`;
    const list = (...tags: Uint8Array[]) =>
      box('udta', box('meta', be32(0), box('hdlr', zeros(26)), box('ilst', ...tags)));
    const cover = box('covr', box('data', zeros(90_000)));
    const tags = list(cover, tag('iTunNORM', ' 000000F7'), tag('iTunSMPB', gaps));
    expect(await partsOf(m4a({ tags }))).toMatchObject({ skip: 2112, frames: 88_200 });
    for (const other of [list(cover), list(tag('iTunSMPB', ' 00000000 0840'))]) {
      expect(await partsOf(m4a({ tags: other }))).toMatchObject({ skip: 0, frames: Infinity });
    }
  });

  it.each([
    ['AAC de los que se estiran (HE)', { config: (5 << 11) | (7 << 7) | (2 << 3) }],
    ['una frecuencia fuera de la tabla', { config: LC | (15 << 7) | (2 << 3) }],
    ['unos canales puestos a mano', { config: LC | (4 << 7) }],
    ['paquetes de 960 muestras', { config: STEREO_44 | 4 }],
    ['una duración que no casa con sus paquetes', { header: mdhd(2 * seconds) }],
    ['los tamaños cortados', { sizes: box('stsz', be32(0), be32(0), be32(PACKETS), zeros(8)) }],
    [
      'menos grupos que paquetes',
      { groups: box('stsc', be32(0), be32(1), be32(1), be32(1), be32(1)) },
    ],
    ['los grupos cortados', { groups: box('stsc', be32(0), be32(9), zeros(12)) }],
  ])('solo se puede entero con %s', async (_, options) => {
    expect((await open(m4a(options))).parts).toBeNull();
  });

  it('todos los paquetes pueden medir lo mismo, y uno enorme no cabe en su cabecera', async () => {
    const sizes = (size: number) => box('stsz', be32(0), be32(size), be32(PACKETS));
    const parts = await partsOf(m4a({ sizes: sizes(150) }));
    expect(unwrap((await parts.read(0, 3)).bytes).map((packet) => packet.length)).toEqual([
      150, 150, 150,
    ]);
    const huge = await partsOf(m4a({ sizes: sizes(9000) }));
    expect((await huge.read(0, 3)).units).toBe(0);
  });

  it('si ya se sabe que no cabe, no se lee su índice', async () => {
    const file = await open(m4a(), 1);
    expect(file.seconds).toBeCloseTo(seconds, 3);
    expect(file.parts).toBeNull();
    // Y con otros códecs, entero.
    const alac = mp4Track('soun', mdhd(30), { entry: audioEntry('alac') });
    expect((await open(join(FTYP, box('moov', alac)))).parts).toBeNull();
  });
});

describe('un OGG por partes', () => {
  /** Vorbis mezcla paquetes largos con otros cortos; los de Opus son todos iguales. */
  const vorbis = Array.from({ length: 900 }, (_, i) =>
    i === 0 ? 0 : [1024, 576, 128, 576][i % 4]!,
  );
  const opus = Array.from({ length: 600 }, () => 960);

  it.each<[string, OggMusic]>([
    ['Vorbis', { codec: 'vorbis', packets: vorbis, extra: 77 }],
    ['Vorbis, con una página por paquete', { codec: 'vorbis', packets: vorbis, pageBytes: 1 }],
    [
      'Vorbis, con páginas que parten paquetes',
      { codec: 'vorbis', packets: vorbis, packetBytes: 700, pageBytes: 4000 },
    ],
    [
      'Vorbis, con las páginas llenas',
      { codec: 'vorbis', packets: vorbis, packetBytes: 700, pageBytes: Infinity },
    ],
    ['Opus', { codec: 'opus', packets: opus, extra: 500 }],
    ['Opus, con páginas que parten paquetes', { codec: 'opus', packets: opus, packetBytes: 300 }],
  ])('cada parte suena donde toca: %s', async (_, music) => {
    const { bytes: file, frames } = oggFile(music);
    const parts = await partsOf(file);
    expect(parts).toMatchObject({ unit: 1, skip: 0, frames, exact: false });
    const ranges = [0, 0.13, 0.41, 0.8].map((start) => Math.floor(start * frames));
    for (const from of ranges) {
      const to = from + Math.floor(0.3 * frames);
      const { bytes, units, early } = await parts.read(from, to);
      expect(units).toBe(Math.min(to, frames) - from);
      const heard = decodeOgg(bytes).subarray(early, early + units);
      expect(heard).toHaveLength(units);
      expect(heard.findIndex((frame, i) => frame !== from + i)).toBe(-1);
    }
    expect((await parts.read(frames, 2 * frames)).units).toBe(0);
  });

  it('si para empezar hay que irse demasiado atrás, renuncia', async () => {
    // Ningún paquete cabe entero en una página.
    const file = oggFile({ codec: 'vorbis', packets: vorbis, packetBytes: 700, pageBytes: 510 });
    const parts = await partsOf(file.bytes);
    expect((await parts.read(0, 50_000)).units).toBe(50_000);
    expect((await parts.read(200_000, 250_000)).units).toBe(0);
  });

  it('se para donde se rompe, o donde se mete otra pista', async () => {
    const { bytes } = oggFile({ codec: 'opus', packets: opus });
    const broken = bytes.slice();
    const middle = broken.findIndex((_, i) => i > 20_000 && isMark(broken, i));
    broken[middle] = 0;
    const other = join(bytes.slice(0, middle), oggPage(5, 100, zeros(10)), bytes.slice(middle));
    for (const file of [broken, other]) {
      const parts = await partsOf(file);
      expect((await parts.read(0, 90_000)).units).toBe(90_000);
      expect((await parts.read(150_000, 400_000)).units).toBe(0);
    }
  });

  it.each<[string, readonly Uint8Array[]]>([
    ['la música empieza en la página de las cabeceras', [zeros(20), zeros(30), zeros(40)]],
    ['faltan cabeceras', []],
  ])('solo se puede entero si %s', async (_, headers) => {
    const file = oggFile({ codec: 'vorbis', packets: [1024], headers });
    expect((await open(file.bytes)).parts).toBeNull();
  });

  it('en un vídeo, donde van dos pistas mezcladas, también', async () => {
    const { bytes } = oggFile({ codec: 'opus', packets: opus });
    const first = bytes.findIndex((_, i) => i > 0 && isMark(bytes, i));
    const video = oggPage(1, 0, join('\u0080theora', zeros(35)), 2);
    expect((await open(join(video, bytes))).parts).toBeNull();
    expect((await open(join(bytes.slice(0, first), video, bytes.slice(first)))).parts).toBeNull();
  });
});

const isMark = (bytes: Uint8Array, at: number) =>
  String.fromCharCode(...bytes.subarray(at, at + 4)) === 'OggS';
