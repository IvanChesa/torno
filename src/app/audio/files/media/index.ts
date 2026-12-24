/** Abre un archivo de audio y dice qué es: por su contenido, no por su extensión. */
import { Reader, text, type AudioFile, type AudioFileError, type ByteSource } from './audio-file';
import { openMp3 } from './mp3-file';
import { openMp4 } from './mp4-file';
import { openOgg } from './ogg-file';
import { openWav } from './wav-file';

export type { AudioFile, AudioFormat, AudioPart, AudioParts, ByteSource } from './audio-file';

/**
 * Reconoce MP3, WAV, M4A y OGG (Vorbis y Opus). Solo cuenta lo que el archivo dice de sí mismo: si
 * el navegador sabe leerlo, y si está bien, se ve al decodificarlo. Pasados `enoughSeconds`, no
 * importa cuánto dure.
 */
export async function openAudioFile(
  source: ByteSource,
  enoughSeconds: number,
): Promise<AudioFile | AudioFileError> {
  const reader = new Reader(source);
  const head = await reader.view(0, 12);
  if (!head) return 'damaged';
  const mark = text(head, 0);
  if (mark === 'RIFF' || mark === 'RF64' || mark === 'BW64') {
    return text(head, 8) === 'WAVE' ? openWav(reader) : 'format';
  }
  if (mark === 'OggS') return openOgg(reader, enoughSeconds);
  if (text(head, 4) === 'ftyp') return openMp4(reader, enoughSeconds);
  return openMp3(reader, enoughSeconds);
}
