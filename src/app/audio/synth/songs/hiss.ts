import { noise, type Random } from '../random';

/**
 * Ruido blanco que suena igual a cualquier frecuencia de muestreo. Con un valor al azar por muestra,
 * al doblar la frecuencia el ruido se reparte en el doble de banda, y lo que se oye (una escobilla,
 * el aire de la ocarina) bajaría 3 dB. Aquí pesa siempre lo mismo que a 48 kHz.
 */
export function hiss(random: Random, sampleRate: number): () => number {
  const level = Math.sqrt(sampleRate / 48_000);
  return () => level * noise(random);
}
