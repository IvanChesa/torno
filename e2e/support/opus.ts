import type { Page } from '@playwright/test';
import { join, le16, le32, zeros } from '../../src/app/audio/files/media/test-files';
import { packOgg } from '../../src/app/audio/files/media/test-ogg';

/** Opus va siempre a 48 kHz, y sus paquetes son de 20 ms si no se dice otra cosa. */
const RATE = 48_000;
const PACKET_FRAMES = 960;

/** Un Ogg Opus de verdad, en estéreo: lo codifica el navegador, y aquí se mete en sus páginas. */
export async function opusFile(page: Page, seconds: number): Promise<Uint8Array> {
  const { sizes, data } = await page.evaluate(
    async ({ seconds, rate }) => {
      const chunks: Uint8Array<ArrayBuffer>[] = [];
      let failure: DOMException | null = null;
      const encoder = new AudioEncoder({
        output: (chunk) => {
          const bytes = new Uint8Array(chunk.byteLength);
          chunk.copyTo(bytes);
          chunks.push(bytes);
        },
        error: (error) => (failure = error),
      });
      encoder.configure({ codec: 'opus', sampleRate: rate, numberOfChannels: 2, bitrate: 64_000 });
      const tone = (frequency: number) =>
        Float32Array.from(
          { length: rate },
          (_, i) => 0.4 * Math.sin((2 * Math.PI * frequency * i) / rate),
        );
      const second = new Float32Array(2 * rate);
      second.set(tone(220));
      second.set(tone(330), rate);
      for (let i = 0; i < seconds; i++) {
        const about = { format: 'f32-planar', sampleRate: rate, numberOfChannels: 2 } as const;
        const timestamp = i * 1_000_000;
        encoder.encode(new AudioData({ ...about, numberOfFrames: rate, timestamp, data: second }));
      }
      await encoder.flush();
      if (failure) throw failure;
      const reader = new FileReader();
      const url = new Promise((resolve) => (reader.onload = () => resolve(reader.result)));
      reader.readAsDataURL(new Blob(chunks));
      return { sizes: chunks.map(({ length }) => length), data: String(await url).split(',')[1]! };
    },
    { seconds, rate: RATE },
  );
  // Lo que mete el codificador delante de la música: lo dice la cabecera, y la última cuenta lo suma.
  const skip = 312;
  const head = join('OpusHead', Uint8Array.of(1, 2), le16(skip), le32(RATE), zeros(3));
  const tags = join('OpusTags', le32(5), 'Torno', le32(0));
  const bytes = new Uint8Array(Buffer.from(data, 'base64'));
  let at = 0;
  const packets = sizes.map((size, i) => ({
    bytes: bytes.subarray(at, (at += size)),
    granule: Math.min((i + 1) * PACKET_FRAMES, seconds * RATE + skip),
  }));
  return packOgg([head, tags], packets);
}
