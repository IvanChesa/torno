/**
 * Worker de síntesis (PLAN §4.3): renderiza fuera del hilo principal, a la frecuencia del contexto,
 * y devuelve el PCM como `Transferable` (sin copia).
 *
 * - Los 12 bucles de la colección (`audio/synth/library.ts`). El motor guarda lo renderizado en su
 *   caché: cada sonido se renderiza una vez por frecuencia de muestreo.
 * - Las canciones (`audio/synth/songs`), que van en su propio chunk: solo se descargan al poner una.
 *   Salen por páginas, en orden. No hay cómo cancelarlas: el motor las pide en una copia de este
 *   worker solo para ellas, y para cancelar la termina.
 */
import {
  PROTOCOL_VERSION,
  isCurrentMessage,
  type RenderSongRequest,
  type RenderSoundRequest,
  type SynthWorkerRequest,
  type SynthWorkerResponse,
} from '../core/protocol';
import { SongPacker } from '../core/song-pages';
import { LIBRARY_LOOP_BEATS, renderLibraryLoop } from '../synth/library';

const scope = self as unknown as DedicatedWorkerGlobalScope;

function reply(response: SynthWorkerResponse, transfer: Transferable[] = []): void {
  scope.postMessage(response, transfer);
}

scope.onmessage = (event: MessageEvent<unknown>) => {
  if (!isCurrentMessage(event.data)) return;
  const request = event.data as SynthWorkerRequest;
  void render(request).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    reply({ v: PROTOCOL_VERSION, type: 'error', id: request.id, message });
  });
};

async function render(request: SynthWorkerRequest): Promise<void> {
  switch (request.type) {
    case 'render-sound':
      return renderSound(request);
    case 'render-song':
      return renderSong(request);
  }
}

function renderSound({ id, sound, sampleRate }: RenderSoundRequest): void {
  const start = performance.now();
  const pcm = renderLibraryLoop(sound, sampleRate);
  const renderMs = performance.now() - start;
  const lengthBeats = LIBRARY_LOOP_BEATS;
  reply({ v: PROTOCOL_VERSION, type: 'sound', id, sound, pcm, lengthBeats, renderMs }, [
    pcm.buffer,
  ]);
}

async function renderSong({ id, song: name, sampleRate }: RenderSongRequest): Promise<void> {
  const { findSong, songLayout, streamSong } = await import('../synth/songs');
  const song = findSong(name);
  const { frames, barFrame } = songLayout(song, sampleRate);
  reply({ v: PROTOCOL_VERSION, type: 'song', id, frames, bpm: song.bpm, barFrame });
  const start = performance.now();
  const packer = new SongPacker(frames);
  for (const { left, right } of streamSong(song, sampleRate)) {
    for (const page of packer.pack(left, right)) {
      const renderMs = performance.now() - start;
      reply({ v: PROTOCOL_VERSION, type: 'song-page', id, page, renderMs }, [page.buffer]);
    }
  }
}
