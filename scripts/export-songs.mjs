// Exporta las canciones (PLAN fase 12, entrega 12.a) a WAV de 24 bits para escucharlas, con el mismo
// código que el navegador, y escribe al lado un LEEME.md que dice cuál es cuál. Cada canción va en su
// hilo. Imprime lo que mide de cada una: duración, sonoridad (LUFS, BS.1770), pico real, correlación
// entre canales, tiempo de render, sonoridad de cada parte y el SHA-256 del archivo (si no cambia,
// suena exactamente igual). A 48 kHz, avisa si a alguna le toca otro `mixLufs`.
//
// Uso: npm run export:songs [-- --rate 44100] [-- --out ../otra-carpeta]
// Por defecto, a 48 kHz y en ../torno-canciones, fuera del repo: pesan unos 190 MB entre las seis.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Lo que Iván lee de cada canción; lo demás (duración, partes y tono) sale de la partitura. */
const NOTES = {
  candil:
    'Original. Jazz tranquilo de madrugada: piano eléctrico, vibráfono, contrabajo y escobillas, con una ocarina que primero contesta y al final canta el tema. De fondo, grillos y el crepitar de una llama.',
  ronda:
    'Original. Electrónica de noche, la más movida: un arpegio que se abre, un gancho que se repite, una calma a mitad de camino y un estribillo final con todo.',
  ribera:
    'Original. Canción de camino junto a un río, que se oye al empezar y al acabar: guitarra, ocarina y percusión de cántaro, con una danza de marimba y kalimba en medio.',
  prelude:
    'Clásico. Empieza el piano solo y la orquesta va llegando por debajo. Está entero, sin quitar una nota, y por eso pasa de los dos minutos: si lo quieres más corto, dilo.',
  elise:
    'Clásico. De una caja de música a un piano con cuerda, contrabajo y escobillas, y de vuelta a la caja de música, que se va parando.',
  gymnopedie: 'Clásico. Como un trío de madrugada: piano, ocarina, contrabajo y escobillas.',
};

if (isMainThread) await main();
else await renderOne(workerData);

async function main() {
  const argument = (name) => {
    const at = process.argv.indexOf(`--${name}`);
    return at > 0 ? process.argv[at + 1] : undefined;
  };
  const rate = Number(argument('rate') ?? 48_000);
  const out = path.resolve(root, argument('out') ?? '../torno-canciones');
  await mkdir(out, { recursive: true });

  // El TS del proyecto, empaquetado en un módulo temporal para Node.
  const bundle = path.join(tmpdir(), `torno-export-songs-${process.pid}.mjs`);
  await build({
    stdin: {
      contents: `
        export * from './src/app/audio/synth/songs';
        export { measureSong } from './src/app/audio/synth/songs/measure';
        export { encodeWav } from './src/app/audio/files/wav';
      `,
      resolveDir: root,
      loader: 'ts',
    },
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: bundle,
    logLevel: 'error',
  });

  try {
    const { SONGS } = await import(pathToFileURL(bundle).href);
    const songs = SONGS.map((song, index) => ({
      song,
      file: `${String(index + 1).padStart(2, '0')}-${slug(song.title)}.wav`,
    }));
    console.log(`Canciones a ${rate} Hz, estéreo de 24 bits, en ${out}:`);
    // Un hilo por canción, dejando dos libres para el resto del equipo.
    const queue = [...songs];
    const lanes = Math.max(1, Math.min(queue.length, availableParallelism() - 2));
    await Promise.all(
      Array.from({ length: lanes }, async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const { song, file } = job;
          job.report = await inWorker({ id: song.id, file: path.join(out, file), bundle, rate });
          print(job);
        }
      }),
    );
    await writeFile(path.join(out, 'LEEME.md'), readme(songs, rate));
  } finally {
    await rm(bundle, { force: true });
  }
}

/** Renderiza una canción en su hilo, la guarda y devuelve lo medido. */
async function renderOne({ id, file, bundle, rate }) {
  const { encodeWav, findSong, measureSong, renderSong } = await import(pathToFileURL(bundle).href);
  const song = findSong(id);
  const start = performance.now();
  const audio = renderSong(song, rate);
  const ms = performance.now() - start;
  if (rate === 48_000 && audio.mixLufs !== song.master.mixLufs) {
    console.warn(`  Ojo: en «${song.title}», ahora toca \`mixLufs: ${audio.mixLufs}\``);
  }
  const wav = encodeWav([audio.left, audio.right], rate);
  await writeFile(file, wav);
  const sha = createHash('sha256').update(wav).digest('hex');
  parentPort.postMessage({ ...measureSong(song, audio, rate), ms, sha });
}

function inWorker(data) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: data });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`El hilo de «${data.id}» ha acabado con el código ${code}`));
    });
  });
}

function print({ file, report }) {
  const { seconds, lufs, peakDb, correlation, sections, ms, sha } = report;
  console.log(
    `  ${file}\n    ${seconds.toFixed(1)} s · ${lufs.toFixed(1)} LUFS · pico ${peakDb.toFixed(1)} dBTP · ` +
      `correlación ${correlation.toFixed(2)} · render ${(ms / 1000).toFixed(1)} s · ` +
      `sha256 ${sha.slice(0, 16)}\n    ` +
      sections.map(({ name, lufs: level }) => `${name} ${level.toFixed(1)}`).join(' · '),
  );
}

function slug(title) {
  return title
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/** 113.6 → «1:54». */
function clock(seconds) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function readme(songs, rate) {
  const number = (value) => String(value).replace('.', ',');
  const blocks = songs.map(({ song, file, report }) =>
    [
      `## ${song.title}${song.composer ? `, de ${song.composer}` : ''}`,
      `\`${file}\` · ${clock(report.seconds)} · ${number(song.bpm)} BPM · ${song.key}`,
      NOTES[song.id],
      `Partes: ${report.sections.map(({ name, at }) => `${clock(at)} ${name}`).join(' · ')}.`,
    ].join('\n\n'),
  );
  return `# Las seis canciones de Torno, para escuchar

Se abren con cualquier reproductor. Mejor con auriculares o con altavoces que con los del portátil, que se comen los graves.

Lo que hace falta es saber **cuáles se quedan**. Si algo no te convence, vale con el nombre y el minuto: «RONDA, 0:50, la ocarina sobra».

${blocks.join('\n\n')}

## Con los bucles encima

Todavía no se puede probar, pero cuenta para elegir. CANDIL, RONDA y RIBERA están pensadas para eso y admiten cualquier bucle, salvo donde cambian de acordes (la parte central de CANDIL, la calma de RONDA y el estribillo de RIBERA). Los clásicos, menos: tienen sus propios acordes, y «Para Elisa» y la Gymnopédie van a tres tiempos, no a cuatro como los bucles. Encima les van bien las texturas y, en el Preludio, también la batería.

Los tres clásicos van muy a tempo, sin las libertades que se tomaría un pianista. Es a propósito, para que los bucles puedan cuadrar.

---

Todo está sintetizado con el código de Torno: no hay muestras, grabaciones ni audio hecho con IA. Los tres clásicos son de dominio público y el arreglo es propio (las ediciones consultadas, en \`docs/FUENTES.md\`). Son WAV de 24 bits a ${number(rate / 1000)} kHz y se vuelven a generar con \`npm run export:songs\`.
`;
}
