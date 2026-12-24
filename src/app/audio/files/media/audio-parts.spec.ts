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
    const size = be32((count + 1) * mp3Frame().length);
    // Con los cuatro campos que puede haber antes: cuadros, bytes, índice y calidad.
    const full = join('Xing', be32(15), be32(count), size, zeros(100), be32(0));
    const frames = numbered(count);
    const parts = await partsOf(
      join(mp3Frame(0xfffb_9000, join(full, lame('LAME3.100', 576, 1000))), ...frames),
    );
    expect(parts.skip).toBe(576 + 529);
    expect(parts.frames).toBe(count * MP3_SAMPLES - 1576);
    // El cuadro de la etiqueta no lleva música: no cuenta.
    expect((await parts.read(0, 2)).bytes).toEqual(join(...frames.slice(0, 2)));

    const short = join('Info', be32(3), be32(count), size, lame('Lavc60.3', 1105, 47));
    const other = await partsOf(join(mp3Frame(0xfffb_9000, short), ...frames));
    expect(other).toMatchObject({ skip: 1634, frames: count * MP3_SAMPLES - 1152 });
    // Sin decirlo, o con otra etiqueta, se queda como está.
    const unknown = join('Info', be32(3), be32(count), size, lame('Otro', 1105, 47));
    const plain = await partsOf(join(mp3Frame(0xfffb_9000, unknown), ...frames));
    expect(plain).toMatchObject({ skip: 0, frames: Infinity });
  });

  it('y en los de Apple, si lo dice su etiqueta del principio', async () => {
    const count = 300;
    const frames = numbered(count);
    // Como en un MP3 de Logic Pro: ID3v2.2, con un comentario por etiqueta y sitio de sobra.
    const comment = (name: string, value: string) => {
      const body = join('\0eng', name, '\0', value, '\0');
      return join('COM', be32(body.length).slice(1), body);
    };
    const hex = (value: number, digits: number) =>
      value.toString(16).toUpperCase().padStart(digits, '0');
    const tags = (music: number, at = 0) => {
      const gaps = ` 00000000 ${hex(528, 8)} ${hex(2712, 8)} ${hex(music, 16)} 00000000 0001A342`;
      const list = join(
        zeros(at),
        comment('iTunNORM', ' 00000689 000005E4'),
        comment('iTunSMPB', gaps),
      );
      const tag = id3(at + 2000);
      tag.set(list, 10);
      return tag;
    };
    const music = count * MP3_SAMPLES - 528 - 2712;
    const apple = await open(join(tags(music), ...frames));
    expect(apple.parts).toMatchObject({ skip: 528 + 529, frames: music });
    expect(apple.seconds).toBeCloseTo(count * (MP3_SAMPLES / 44_100), 9);
    // Si le han quitado o puesto cuadros, ya no es verdad. Y muy atrás, no se busca.
    const plain = { skip: 0, frames: Infinity };
    expect(await partsOf(join(tags(music), ...frames.slice(1)))).toMatchObject(plain);
    expect(await partsOf(join(tags(music, 300_000), ...frames))).toMatchObject(plain);
    // La de LAME manda: es de quien lo codificó.
    const size = be32((count + 1) * mp3Frame().length);
    const lame = join('Info', be32(3), be32(count), size, 'LAME3.100', zeros(12), be32(576 << 20));
    const both = await partsOf(join(tags(music), mp3Frame(0xfffb_9000, lame), ...frames));
    expect(both).toMatchObject({ skip: 576 + 529, frames: count * MP3_SAMPLES - 576 });
  });

  it('con otro archivo pegado detrás, da la música de los dos, tenga la carátula que tenga', async () => {
    const one = (count: number) => {
      const size = be32((count + 1) * mp3Frame().length);
      const gaps = join('LAME3.100', zeros(12), be32((576 << 20) | (1000 << 8)));
      const tag = join('Info', be32(15), be32(count), size, zeros(100), be32(0), gaps);
      return { first: mp3Frame(0xfffb_9000, tag), frames: numbered(count) };
    };
    const [a, b] = [one(300), one(200)];
    // Una carátula grande, con bytes que parecen principios de cuadro.
    const cover = Uint8Array.from({ length: 600_000 }, (_, i) => [255, 251, 144, i % 251][i % 4]!);
    cover.set(id3(cover.length - 10).slice(0, 10));
    const bytes = join(id3(5000), a.first, ...a.frames, 'TAG', zeros(125), cover, b.first);
    const file = await open(join(bytes, ...b.frames, 'TAG', zeros(125)));
    // El cuadro de la etiqueta del segundo no lleva música, pero nadie más lo sabe: suena en silencio.
    expect(file.seconds).toBeCloseTo((501 * MP3_SAMPLES) / 44_100, 9);
    expect(file.parts).toMatchObject({ skip: 576 + 529, frames: Infinity });
    const { bytes: heard, units } = await file.parts!.read(290, 520);
    expect(units).toBe(211);
    expect(heard).toEqual(join(...a.frames.slice(290), b.first, ...b.frames));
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

  const emptyGroups = (count: number) => {
    const groups = new Uint32Array(3 * count).map((_, i) => (i % 3 === 0 ? 1 : 0));
    const view = new DataView(groups.buffer);
    groups.slice().forEach((value, i) => view.setUint32(4 * i, value));
    return box('stsc', be32(0), be32(count), new Uint8Array(groups.buffer));
  };

  /**
   * Un M4A con sus paquetes en grupos de 10 (y uno de 5 al final), con basura entre grupos. `places`:
   * sitios de más que dice tener.
   */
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
    places: extra = 0,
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
    const count = be32(places.length + extra);
    const table = long
      ? box('co64', be32(0), count, ...places.map(be64), zeros(8 * extra))
      : box('stco', be32(0), count, ...places.map(be32), zeros(4 * extra));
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
  });

  it('recortado sin recodificar, solo suena lo que dice el montaje', async () => {
    /** Los tramos: lo que dura cada uno, en milésimas, y la muestra en la que empieza. */
    const list = (...edits: [number, number][]) =>
      box(
        'edts',
        box(
          'elst',
          be32(0),
          be32(edits.length),
          ...edits.map(([ms, start]) => join(be32(ms), be32(start), be32(65_536))),
        ),
      );
    const cut = await open(m4a({ edit: list([800, 44_100]) }));
    expect(cut.seconds).toBeCloseTo(0.8, 9);
    expect(cut.parts).toMatchObject({ skip: 44_100, frames: 0.8 * 44_100 });
    // Sin duración, o con más de lo que hay, va hasta el final.
    for (const ms of [0, 9000]) {
      const rest = await open(m4a({ edit: list([ms, 44_100]) }));
      expect(rest.seconds).toBeCloseTo(seconds - 1, 4);
      expect(rest.parts).toMatchObject({ skip: 44_100, frames: Math.round(rest.seconds * 44_100) });
    }
    // Un tramo vacío delante no es música.
    const late = await open(m4a({ edit: list([5000, 0xffff_ffff], [800, 44_100]) }));
    expect(late.seconds).toBeCloseTo(0.8, 9);
    expect(late.parts).toMatchObject({ skip: 44_100 });
    // Varios tramos: solo se puede entero, y dura lo que suman.
    const two = await open(m4a({ edit: list([300, 0], [500, 66_150]) }));
    expect(two.seconds).toBeCloseTo(0.8, 9);
    expect(two.parts).toBeNull();
    // Dice que son dos, pero solo está uno.
    const short = box('edts', box('elst', be32(0), be32(2), be32(800), be32(1024), be32(65_536)));
    expect(await partsOf(m4a({ edit: short }))).toMatchObject({ skip: 1024 });
  });

  it('de una grabación más larga que el límite, recortada, cuenta lo que suena', async () => {
    const edit = box('edts', box('elst', be32(0), be32(1), be32(500), be32(44_100), be32(65_536)));
    const file = await open(m4a({ edit }), 1);
    expect(file.seconds).toBeCloseTo(0.5, 9);
    expect(file.parts).toBeNull();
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
    [
      'un paquete que no cabe en su cabecera',
      { sizes: box('stsz', be32(0), be32(9000), be32(100)) },
    ],
    // Los que siguen, hechos a mala idea: si se les cree, no hay memoria o tiempo que baste.
    ['miles de millones de paquetes', { sizes: box('stsz', be32(0), be32(1), be32(0xffff_ffff)) }],
    ['muchísimos grupos vacíos', { groups: emptyGroups(200_000), places: 200_000 }],
  ])('solo se puede entero con %s', async (_, options) => {
    expect((await open(m4a(options))).parts).toBeNull();
  });

  it('todos los paquetes pueden medir lo mismo', async () => {
    const sizes = box('stsz', be32(0), be32(150), be32(PACKETS));
    const parts = await partsOf(m4a({ sizes }));
    expect(unwrap((await parts.read(0, 3)).bytes).map((packet) => packet.length)).toEqual([
      150, 150, 150,
    ]);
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

  it('roto por el medio, o con otra pista o con otra música detrás, solo se puede entero', async () => {
    const { bytes, frames } = oggFile({ codec: 'opus', packets: opus });
    const broken = bytes.slice();
    const middle = broken.findIndex((_, i) => i > 20_000 && isMark(broken, i));
    broken[middle] = 0;
    const other = join(bytes.slice(0, middle), oggPage(5, 100, zeros(10)), bytes.slice(middle));
    for (const file of [broken, other]) {
      const { parts, seconds } = await open(file);
      expect(parts).toBeNull();
      expect(seconds).toBeCloseTo(frames / 48_000, 9);
    }
    for (const serial of [77, 78]) {
      const radio = await open(
        join(bytes, oggFile({ codec: 'opus', packets: opus, serial }).bytes),
      );
      expect(radio.parts).toBeNull();
      expect(radio.seconds).toBeCloseTo((2 * frames) / 48_000, 9);
    }
  });

  it('con la cuenta empezada, también; y si se cortó al bajarlo, da lo que hay', async () => {
    const origin = 3600 * 48_000;
    expect((await open(oggFile({ codec: 'opus', packets: opus, origin }).bytes)).parts).toBeNull();
    const music = oggFile({ codec: 'vorbis', packets: vorbis });
    const parts = await partsOf(music.bytes.slice(0, -100));
    expect(parts.frames).toBeLessThan(music.frames);
    expect(parts.frames).toBeGreaterThan(0.9 * music.frames);
    const { bytes, units, early } = await parts.read(300_000, 1e9);
    expect(units).toBe(parts.frames - 300_000);
    const heard = decodeOgg(bytes).subarray(early, early + units);
    expect(heard.findIndex((frame, i) => frame !== 300_000 + i)).toBe(-1);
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
