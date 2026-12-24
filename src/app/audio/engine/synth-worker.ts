/**
 * Un worker de síntesis. Los sonidos usan siempre el mismo; cada canción, uno para ella sola: así no
 * hacen cola detrás de ella, y para cancelarla (o al acabar) basta con terminarlo.
 */
export function createSynthWorker(name: string): Worker {
  return new Worker(new URL('../workers/synth.worker', import.meta.url), { type: 'module', name });
}
