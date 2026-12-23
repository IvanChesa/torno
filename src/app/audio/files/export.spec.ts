// WAV de 24 bits, ZIP y exportación (PLAN §4.8): lo que se exporta es el render del mismo núcleo,
// con N vueltas, fundido final opcional y pistas por separado.
import { describe, expect, it } from 'vitest';
import { renderOffline } from '../core/offline';
import { EMPTY_LAYER, type SessionState } from '../core/session';
import { maxJump, peak, seededRandom, songData } from '../core/test-harness';
import { renderMixWav, renderStemWavs, sessionLoopFrames, type MixOptions } from './export';
import { encodeFloatWav, encodeWav, readWav, WavWriter } from './wav';
import { createZip, crc32, readZip } from './zip';

const RATE = 48_000;
const LSB = 1 / 8_388_607;

function session(): SessionState {
  const random = seededRandom(5);
  const tone = Float32Array.from(
    { length: 256_000 },
    (_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / 256_000),
  );
  const noise = Float32Array.from({ length: 128_000 }, () => (random() * 2 - 1) * 0.2);
  return {
    sampleRate: RATE,
    bpm: 120,
    layers: [
      {
        pcm: tone,
        lengthBeats: 8,
        offsetBeats: 0,
        source: { kind: 'recording' },
        level: 0.9,
        muted: false,
        pan: -0.5,
        reversed: false,
        filter: 0.3,
      },
      {
        pcm: noise,
        lengthBeats: 4,
        offsetBeats: 0,
        source: { kind: 'library', id: 'ruido' },
        level: 0.5,
        muted: true,
        pan: 0.7,
        reversed: true,
        filter: 0,
      },
      EMPTY_LAYER,
      EMPTY_LAYER,
    ],
  };
}

describe('WAV de 24 bits', () => {
  it('ida y vuelta con 1 LSB de error como mucho, recortando fuera de ±1 y los NaN', () => {
    const left = Float32Array.from([0, 0.5, -0.5, 1, -1, 1.5, -2, Number.NaN, 1e-7]);
    const right = left.map((x) => -x / 3);
    const bytes = encodeWav([left, right], 44_100);
    expect(bytes.length).toBe(44 + 9 * 2 * 3);
    const wav = readWav(bytes)!;
    expect(wav.sampleRate).toBe(44_100);
    expect(wav.bitsPerSample).toBe(24);
    const expected = [0, 0.5, -0.5, 1, -1, 1, -1, 0, 1e-7];
    expected.forEach((x, i) => expect(Math.abs(wav.channels[0]![i]! - x)).toBeLessThanOrEqual(LSB));
    expect(Math.abs(wav.channels[1]![1]! + 0.5 / 3)).toBeLessThanOrEqual(LSB);
  });

  it('se escribe por tramos y avisa si se pasa', () => {
    const writer = new WavWriter(1, RATE, 10);
    writer.write([new Float32Array(6).fill(0.25)], 6);
    expect(writer.complete).toBe(false);
    writer.write([new Float32Array(4).fill(0.25)], 4);
    expect(writer.complete).toBe(true);
    expect(() => writer.write([new Float32Array(1)], 1)).toThrow(RangeError);
    expect(() => new WavWriter(0, RATE, 1)).toThrow(RangeError);
    expect(readWav(new Uint8Array(10))).toBeNull();
  });
});

describe('lector de WAV', () => {
  /** Un WAV a mano: cabecera RIFF, `fmt ` con el formato y los bits dados, y los datos. */
  function handmade(format: number, bits: number, data: number[]): Uint8Array {
    const bytes = new Uint8Array(44 + data.length);
    const view = new DataView(bytes.buffer);
    const ascii = (at: number, text: string) =>
      [...text].forEach((char, i) => (bytes[at + i] = char.charCodeAt(0)));
    ascii(0, 'RIFF');
    view.setUint32(4, 36 + data.length, true);
    ascii(8, 'WAVEfmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, 8000, true);
    view.setUint16(34, bits, true);
    ascii(36, 'data');
    view.setUint32(40, data.length, true);
    bytes.set(data, 44);
    return bytes;
  }

  it('lee 16 bits y rechaza lo que no es PCM de 16 o 24 bits', () => {
    const wav = readWav(handmade(1, 16, [0xff, 0x7f, 0x01, 0x80]))!;
    expect(wav.bitsPerSample).toBe(16);
    expect([...wav.channels[0]!]).toEqual([1, -1]);
    expect(readWav(handmade(3, 32, [0, 0, 0, 0]))).toBeNull();
    expect(readWav(handmade(1, 8, [0, 0]))).toBeNull();
    const truncated = handmade(1, 16, [0, 0, 0, 0]);
    new DataView(truncated.buffer).setUint32(40, 400, true);
    expect(readWav(truncated)).toBeNull();
    expect(readWav(new TextEncoder().encode('RIFF....WAVEdata'))).toBeNull();
  });
});

describe('WAV en coma flotante (para remuestrear)', () => {
  it('lleva la cabecera de IEEE float de 32 bits y las muestras repetidas, tal cual', () => {
    const pcm = Float32Array.from([0.5, -1, 2.5, 1e-7]);
    const { buffer } = encodeFloatWav([pcm], 44_100, 3);
    const view = new DataView(buffer);
    const text = (at: number) => String.fromCharCode(...new Uint8Array(buffer, at, 4));
    expect([text(0), text(8), text(12), text(38), text(50)]).toEqual([
      'RIFF',
      'WAVE',
      'fmt ',
      'fact',
      'data',
    ]);
    expect(view.getUint32(4, true)).toBe(buffer.byteLength - 8);
    expect(view.getUint32(16, true)).toBe(18);
    expect(view.getUint16(20, true)).toBe(3);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(44_100);
    expect(view.getUint32(28, true)).toBe(44_100 * 4);
    expect(view.getUint16(32, true)).toBe(4);
    expect(view.getUint16(34, true)).toBe(32);
    expect(view.getUint32(46, true)).toBe(12);
    expect(view.getUint32(54, true)).toBe(48);
    expect(buffer.byteLength).toBe(58 + 48);
    const samples = Array.from({ length: 12 }, (_, i) => view.getFloat32(58 + 4 * i, true));
    expect(samples).toEqual([...pcm, ...pcm, ...pcm]);
    // No es PCM: el lector de 16 y 24 bits no lo toma.
    expect(readWav(buffer)).toBeNull();
  });
});

describe('ZIP', () => {
  it('un ZIP dañado no se lee', () => {
    const zip = createZip(
      [{ name: 'a.wav', bytes: new Uint8Array([1, 2, 3]) }],
      new Date(2026, 0, 1),
    );
    const crc = zip.slice();
    crc[30 + 'a.wav'.length] = 9; // el contenido ya no casa con su CRC
    expect(readZip(crc)).toBeNull();
    const directory = zip.slice();
    directory[zip.length - 22 - 46 - 'a.wav'.length] = 0; // firma del directorio central
    expect(readZip(directory)).toBeNull();
    expect(readZip(new Uint8Array(10))).toBeNull();
  });

  it('guarda los archivos tal cual, con su CRC, y se vuelve a leer', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array(1000).fill(7);
    const zip = createZip(
      [
        { name: 'capa-1.wav', bytes: a },
        { name: 'capa-3.wav', bytes: b },
      ],
      new Date(2026, 9, 24, 18, 30),
    );
    const files = readZip(zip)!;
    expect([...files.keys()]).toEqual(['capa-1.wav', 'capa-3.wav']);
    expect([...files.get('capa-3.wav')!]).toEqual([...b]);
    expect(() => createZip([{ name: 'ñ.wav', bytes: a }], new Date())).toThrow(RangeError);
  });
});

/** La mezcla con sus trozos juntos: el archivo que se descarga. */
function mixFile(state: SessionState, options: MixOptions): Uint8Array {
  const parts = [...renderMixWav(state, options)];
  const file = new Uint8Array(parts.reduce((bytes, part) => bytes + part.length, 0));
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

describe('exportar', () => {
  it('la vuelta del bucle es la de la capa más larga', () => {
    expect(sessionLoopFrames(session())).toBe(192_000); // 8 pulsos a 120 BPM
    expect(sessionLoopFrames({ ...session(), layers: [0, 1, 2, 3].map(() => EMPTY_LAYER) })).toBe(
      0,
    );
  });

  it('la mezcla es el render del núcleo, con N vueltas (24 bits, ±1 LSB)', () => {
    const state = session();
    const wav = readWav(mixFile(state, { repeats: 3, fadeOut: false }))!;
    const total = 3 * 192_000;
    expect(wav.channels).toHaveLength(2);
    expect(wav.channels[0]).toHaveLength(total);
    const reference = renderOffline(state, total);
    let worst = 0;
    for (let i = 0; i < total; i += 7) {
      worst = Math.max(
        worst,
        Math.abs(wav.channels[0]![i]! - reference.left[i]!),
        Math.abs(wav.channels[1]![i]! - reference.right[i]!),
      );
    }
    expect(worst).toBeLessThanOrEqual(LSB);
  });

  it('la mezcla sale en trozos de unos 6 MB como mucho, y juntos son el mismo render', () => {
    const state = session();
    const parts = [...renderMixWav(state, { repeats: 8, fadeOut: false })];
    // La cabecera, un trozo lleno y lo que queda (32 s, 9,2 MB).
    expect(parts.map((part) => part.length)).toEqual([44, 6_291_456, 2_924_544]);
    const [left, right] = readWav(mixFile(state, { repeats: 8, fadeOut: false }))!.channels;
    const total = 8 * 192_000;
    const reference = renderOffline(state, total);
    let worst = 0;
    // Todo por encima, y muestra a muestra alrededor de la junta.
    const joint = 6_291_456 / 6;
    for (let i = 0; i < total; i += i > joint - 1000 && i < joint + 1000 ? 1 : 11) {
      worst = Math.max(
        worst,
        Math.abs(left![i]! - reference.left[i]!),
        Math.abs(right![i]! - reference.right[i]!),
      );
    }
    expect(worst).toBeLessThanOrEqual(LSB);
  });

  it('el fundido final baja hasta casi el silencio en los últimos 2 s', () => {
    const state = session();
    const wav = readWav(mixFile(state, { repeats: 1, fadeOut: true }))!;
    const reference = renderOffline(state, 192_000);
    const fade = 2 * RATE;
    const left = wav.channels[0]!;
    // Antes del fundido, igual que sin él.
    expect(
      Math.abs(left[192_000 - fade - 10]! - reference.left[192_000 - fade - 10]!),
    ).toBeLessThanOrEqual(LSB);
    // A mitad del fundido, la mitad; al final, nada.
    const middle = 192_000 - fade / 2;
    expect(left[middle]! / reference.left[middle]!).toBeCloseTo(0.5, 2);
    expect(Math.abs(left[192_000 - 1]!)).toBeLessThan(1e-4);
  });

  it('rechaza vueltas fuera de 1–8 y una sesión vacía', () => {
    expect(() => mixFile(session(), { repeats: 0, fadeOut: false })).toThrow(RangeError);
    expect(() => mixFile(session(), { repeats: 9, fadeOut: false })).toThrow(RangeError);
    const empty = { ...session(), layers: [0, 1, 2, 3].map(() => EMPTY_LAYER) };
    expect(() => mixFile(empty, { repeats: 1, fadeOut: false })).toThrow(RangeError);
    expect(() => renderStemWavs(empty)).toThrow(RangeError);
  });

  it('con la canción: dura lo que ella al tempo de la sesión, con los bucles encima', () => {
    const state = session();
    const song = songData(5 * RATE, (i) => 0.3 * Math.sin(0.02 * i), { bpm: 100, startBeat: -1 });
    const wav = readWav(mixFile(state, { repeats: 8, fadeOut: false, song }))!;
    const left = wav.channels[0]!;
    // 5 s a 100 BPM, con el transporte a 120: 4,17 s.
    expect(left).toHaveLength((5 * RATE * 100) / 120);
    // Las vueltas no cuentan, y sus pistas siguen siendo solo los bucles.
    expect(renderStemWavs(state).map((stem) => stem.layer)).toEqual([0, 1]);
    // Los bucles entran con ella: sin la canción, en ese sitio, suena otra cosa.
    const without = readWav(mixFile(state, { repeats: 1, fadeOut: false }))!.channels[0]!;
    expect(Math.abs(left[60_000]! - without[60_000]!)).toBeGreaterThan(1e-3);
    // Ni al empezar ni al cortar los bucles a media vuelta hay un salto.
    const inside = maxJump(left, RATE, 3 * RATE);
    expect(maxJump(left, 0, RATE / 10)).toBeLessThanOrEqual(inside + 0.01);
    expect(Math.abs(left[0]!)).toBeLessThan(0.001);
    expect(Math.abs(left.at(-1)!)).toBeLessThan(0.001);
    expect(maxJump(left, left.length - RATE / 10)).toBeLessThanOrEqual(inside + 0.01);
  });

  it('con la canción y el fundido, se apaga en los últimos 2 s; y sin bucles, sale ella sola', () => {
    const state = { ...session(), layers: [0, 1, 2, 3].map(() => EMPTY_LAYER) };
    // Sin tempo propio, va a su velocidad.
    const song = songData(4 * RATE, (i) => 0.3 * Math.sin(0.02 * i));
    const wav = readWav(mixFile(state, { repeats: 1, fadeOut: true, song }))!;
    const left = wav.channels[0]!;
    expect(left).toHaveLength(4 * RATE);
    expect(Math.abs(left[RATE]! - 0.3 * Math.sin(0.02 * RATE))).toBeLessThan(1e-3);
    expect(peak(left, 3 * RATE - 500, 3 * RATE + 500)).toBeCloseTo(0.15, 2);
    expect(Math.abs(left.at(-1)!)).toBeLessThan(1e-4);
  });

  it('una canción tan lenta que pasaría de 8 minutos, no', () => {
    const song = { ...songData(1, () => 0), frames: 300 * RATE, bpm: 240 };
    const slow = { ...session(), bpm: 100 };
    expect(() => mixFile(slow, { repeats: 1, fadeOut: false, song })).toThrow('larga');
  });

  it('una pista mono por capa con sonido: la capa sola, sin panorama y aunque esté en silencio', () => {
    const state = session();
    const stems = renderStemWavs(state);
    expect(stems.map((stem) => stem.layer)).toEqual([0, 1]);
    for (const stem of stems) {
      const wav = readWav(stem.bytes)!;
      expect(wav.channels).toHaveLength(1);
      expect(wav.channels[0]).toHaveLength(192_000);
      // Igual que el canal izquierdo de la capa sola, a la izquierda del todo y sin silenciar.
      const alone: SessionState = {
        ...state,
        layers: state.layers.map((layer, j) =>
          j === stem.layer ? { ...layer, pan: -1, muted: false } : EMPTY_LAYER,
        ),
      };
      const reference = renderOffline(alone, 192_000).left;
      let worst = 0;
      let energy = 0;
      for (let i = 0; i < 192_000; i += 5) {
        worst = Math.max(worst, Math.abs(wav.channels[0]![i]! - reference[i]!));
        energy += reference[i]! * reference[i]!;
      }
      expect(worst).toBeLessThanOrEqual(LSB);
      expect(energy).toBeGreaterThan(1);
    }
  });
});
