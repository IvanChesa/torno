// El Preludio, Para Elisa y la Gymnopédie, renderizadas enteras. Tarda, y con la cobertura
// instrumentada, seis veces más: por eso va aparte, con `npm run test:songs`.
import { expect, it } from 'vitest';
import { ELISE } from './elise';
import { GYMNOPEDIE } from './gymnopedie';
import { PRELUDE } from './prelude';
import { auditSong } from './test-harness';

/**
 * Huella de cada canción (ver `fingerprint`). Si cambia un instrumento, la mezcla o una nota, cambia
 * la huella: se actualiza aquí a propósito, e Iván vuelve a escuchar esa canción.
 */
const APPROVED: Readonly<Record<string, string>> = {
  prelude: '89cd2045',
  elise: 'a2ae36ca',
  gymnopedie: 'a9101386',
};

it.each([PRELUDE, ELISE, GYMNOPEDIE])(
  '$title suena a su nivel, sin huecos ni saltos, y siempre igual',
  (song) => {
    const { summary, problems, fingerprint } = auditSong(song);
    console.warn(summary);
    expect(problems).toEqual([]);
    expect(fingerprint).toBe(APPROVED[song.id]);
  },
);
