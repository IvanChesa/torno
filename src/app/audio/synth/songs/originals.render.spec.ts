// CANDIL, RONDA y RIBERA, renderizadas enteras. Tarda, y con la cobertura
// instrumentada, seis veces más: por eso va aparte, con `npm run test:songs`.
import { expect, it } from 'vitest';
import { CANDIL } from './candil';
import { RIBERA } from './ribera';
import { RONDA } from './ronda';
import { auditSong } from './test-harness';

/**
 * Huella de cada canción (ver `fingerprint`). Si cambia un instrumento, la mezcla o una nota, cambia
 * la huella: se actualiza aquí a propósito, e Iván vuelve a escuchar esa canción.
 */
const APPROVED: Readonly<Record<string, string>> = {
  candil: 'b2af3971',
  ronda: '70447130',
  ribera: 'd1688fba',
};

it.each([CANDIL, RONDA, RIBERA])(
  '$title suena a su nivel, sin huecos ni saltos, y siempre igual',
  (song) => {
    const { summary, problems, fingerprint } = auditSong(song);
    console.warn(summary);
    expect(problems).toEqual([]);
    expect(fingerprint).toBe(APPROVED[song.id]);
  },
);
