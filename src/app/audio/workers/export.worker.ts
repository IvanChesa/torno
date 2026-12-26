/**
 * Worker de exportación (PLAN §4.3 y §4.8): renderiza la mezcla o las pistas con el mismo
 * `LoopCore` que suena en directo, fuera del hilo principal, y va entregando los WAV como
 * `Transferable`: la mezcla, en trozos; las pistas, una a una.
 */
import {
  PROTOCOL_VERSION,
  isCurrentMessage,
  type ExportWorkerRequest,
  type ExportWorkerResponse,
} from '../core/protocol';
import { renderMixWav, renderStemWavs } from '../files/export';

const scope = self as unknown as DedicatedWorkerGlobalScope;

function reply(response: ExportWorkerResponse, transfer: Transferable[] = []): void {
  scope.postMessage(response, transfer);
}

scope.onmessage = (event: MessageEvent<unknown>) => {
  if (!isCurrentMessage(event.data)) return;
  const request = event.data as ExportWorkerRequest;
  const { id } = request;
  const deliver = (layer: number, { buffer: bytes }: Uint8Array<ArrayBuffer>) =>
    reply({ v: PROTOCOL_VERSION, type: 'export-part', id, layer, bytes }, [bytes]);
  const start = performance.now();
  try {
    switch (request.type) {
      case 'export-mix':
        for (const part of renderMixWav(request.session, request)) deliver(-1, part);
        break;
      case 'export-stems':
        for (const { layer, bytes } of renderStemWavs(request.session)) deliver(layer, bytes);
        break;
      default:
        return;
    }
    reply({ v: PROTOCOL_VERSION, type: 'exported', id, renderMs: performance.now() - start });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    reply({ v: PROTOCOL_VERSION, type: 'error', id, message });
  }
};
