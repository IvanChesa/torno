import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  audioEntry,
  box,
  FTYP,
  id3,
  join,
  mdhd,
  mp3Frame,
  MP3_SECONDS,
  mp4Track,
  repeat,
  wavChunk,
  wavFile,
  wavFormat,
  zeros,
} from '../src/app/audio/files/media/test-files';
import { oggFile } from '../src/app/audio/files/media/test-ogg';
import { encodeFloatWav, encodeWav, readWav } from '../src/app/audio/files/wav';
import {
  audioCalls,
  downloadBytes,
  instrumentAudio,
  outputPeak,
  streamCount,
  workletCommands,
  type InstrumentOptions,
} from './support/audio';
import { InstrumentDriver, MENU } from './support/instrument';
import { opusFile } from './support/opus';
import { autosavedAt, autosavedSong, openFile, saveSession } from './support/torno';

// Las canciones (PLAN fase 12): con dos toques suena una; el disco, el brazo y el menú la mueven; un
// archivo propio entra sin una sola petición de red, y si no se puede, se dice por qué. Y con ella se
// guarda, se recupera y se exporta.

// Varios recorren una sesión entera: unos 15 s, y con el equipo ocupado, el doble.
test.describe.configure({ timeout: 60_000 });

/** El tiempo de la canción en la pantalla, en segundos. */
async function songTime(driver: InstrumentDriver): Promise<number> {
  const text = (await driver.screen.textContent()) ?? '';
  const [, minutes, seconds] = /(\d+):(\d\d)(?: \/|\D*$)/.exec(text) ?? [];
  return Number(minutes) * 60 + Number(seconds);
}

async function open(page: Page, options?: InstrumentOptions): Promise<InstrumentDriver> {
  await instrumentAudio(page, options);
  const driver = new InstrumentDriver(page);
  await driver.open();
  return driver;
}

/** Un tono de `seconds` segundos, en estéreo, como el WAV de una grabadora. */
function toneWav(seconds: number, rate = 44_100): Uint8Array {
  const tone = (frequency: number) =>
    Float32Array.from(
      { length: seconds * rate },
      (_, i) => 0.4 * Math.sin((2 * Math.PI * frequency * i) / rate),
    );
  return encodeWav([tone(220), tone(330)], rate);
}

test.describe('las canciones incluidas', () => {
  test('con dos toques desde la portada suena una canción, y antes no ha sonado nada', async ({
    page,
  }) => {
    const driver = await open(page);
    expect(await audioCalls(page)).toEqual([]);
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    // El primero: abrir la lista. Activa el audio, pero no suena nada ni se pide el micrófono.
    await driver.songButton.click();
    await expect(driver.songList).toBeVisible();
    expect(await outputPeak(page, 400)).toBe(0);
    // El segundo: la canción.
    await driver.songList.getByRole('button', { name: 'Candil' }).click();
    await expect.poll(() => outputPeak(page, 200), { timeout: 20_000 }).toBeGreaterThan(0.02);
    await driver.expectScreen('CANCIÓN · CANDIL');
    await driver.expectScreen('EN MARCHA');
    await driver.expectScreen('/ 1:54');
    // La lista se ha cerrado y el foco está en «Reproducir»: Espacio la pausa y la sigue.
    await expect(driver.songList).toBeHidden();
    await expect(driver.control('play')).toBeFocused();
    await page.keyboard.press(' ');
    await driver.expectScreen('PAUSA');
    await page.keyboard.press(' ');
    await driver.expectScreen('EN MARCHA');
    // Todo se hace aquí: ni un archivo de audio, ni otro dominio, ni el micrófono.
    const origin = new URL(page.url()).origin;
    expect(asked.filter((url) => !url.startsWith(origin) && !url.startsWith('blob:'))).toEqual([]);
    expect(asked.filter((url) => /\.(mp3|wav|m4a|ogg|opus|flac)\b/.test(url))).toEqual([]);
    expect(await streamCount(page)).toBe(0);
  });

  test('con el teclado: abrir, elegir, cerrar con Esc y quitar', async ({ page }) => {
    const driver = await open(page);
    const { keyboard } = page;
    await driver.songButton.focus();
    await keyboard.press('Enter');
    await expect(driver.songList).toBeVisible();
    // El tabulador entra en la lista, que en el HTML va detrás de su botón.
    await keyboard.press('Tab');
    await expect(driver.songList.getByRole('button', { name: 'Candil' })).toBeFocused();
    await keyboard.press('Escape');
    await expect(driver.songList).toBeHidden();
    await expect(driver.songButton).toBeFocused();
    expect(await workletCommands(page)).not.toContain('set-song');

    // Si el foco sale de la lista, se cierra: no tapa lo que hay detrás (WCAG 2.2, 2.4.11).
    await keyboard.press('Enter');
    await keyboard.press('Shift+Tab');
    await expect(driver.songList).toBeHidden();
    await expect(driver.songButton).not.toBeFocused();
    // También en el mismo instante, antes de que el navegador avise de que se ha abierto.
    await driver.songButton.evaluate((button: HTMLElement) => {
      button.focus();
      button.click();
      document.querySelector<HTMLElement>('header a')!.focus();
    });
    await expect(driver.songList).toBeHidden();

    await driver.songButton.press('Enter');
    for (let i = 0; i < 6; i++) await keyboard.press('Tab');
    // Con Intro mantenido: el foco pasa a «Reproducir», y las repeticiones no la pausan.
    for (let i = 0; i < 4; i++) await keyboard.down('Enter');
    await keyboard.up('Enter');
    await expect(driver.control('play')).toBeFocused();
    await expect(driver.screen).toContainText('/ 1:39', { timeout: 20_000 });
    await driver.expectScreen('CANCIÓN · GYMNOPÉDIE');
    await driver.expectScreen('EN MARCHA');
    // Y los atajos van: el 1 elige la capa 1, y el 0, la canción.
    await keyboard.press('1');
    await driver.expectScreen('CAPA 1');
    await keyboard.press('0');
    await driver.expectScreen('CANCIÓN · GYMNOPÉDIE');

    // Puesta, se marca en la lista y se puede quitar.
    await driver.songButton.press('Enter');
    await expect(driver.songList.locator('[aria-current="true"]')).toHaveAccessibleName(
      /^Gymnopédie/,
    );
    await driver.songList.getByRole('button', { name: 'Quitar la canción' }).press('Enter');
    await expect(driver.songButton).toBeFocused();
    await driver.expectScreen('CAPA 1');
    await driver.songButton.press('Enter');
    await expect(driver.songList.locator('[aria-current]')).toHaveCount(0);
  });

  test('el disco y el brazo mueven la canción; las teclas 1 a 4 y el 0 cambian de una a otra', async ({
    page,
  }) => {
    const driver = await open(page);
    await driver.putSong('Ronda');
    await expect(driver.screen).toContainText('/ 1:40', { timeout: 20_000 });
    const disc = driver.control('disc');
    const arm = driver.control('arm');
    await expect(disc).toHaveAttribute('aria-valuetext', 'Canción, 1:40');
    await arm.focus();
    await arm.press('PageUp');
    await expect(arm).toHaveAttribute('aria-valuetext', 'Filtro al 10 %');
    // La capa 1 tiene su filtro, sin tocar; y con el 0, otra vez el de la canción.
    await arm.press('1');
    await driver.expectScreen('CAPA 1');
    await expect(arm).toHaveAttribute('aria-valuetext', 'Sin filtro');
    await arm.press('0');
    await driver.expectScreen('CANCIÓN · RONDA');
    await expect(arm).toHaveAttribute('aria-valuetext', 'Filtro al 10 %');
    // Con el disco agarrado, la canción se para; y las flechas la llevan adelante.
    await disc.focus();
    await page.keyboard.down(' ');
    await expect(disc).toHaveAttribute('aria-valuetext', /^Congelada en/);
    const held = await disc.getAttribute('aria-valuetext');
    await page.waitForTimeout(1200);
    expect(await disc.getAttribute('aria-valuetext')).toBe(held);
    await page.keyboard.up(' ');
    await expect(disc).toHaveAttribute('aria-valuetext', 'Canción, 1:40');
    const before = await songTime(driver);
    await expect.poll(() => songTime(driver)).toBeGreaterThan(before + 1);
  });

  test('desde el menú del aparato: poner, volumen, repetir y quitar', async ({ page }) => {
    const driver = await open(page);
    await driver.menu(MENU.song);
    await driver.expectScreen('CANDIL');
    await driver.closeMenu();
    await driver.menu(MENU.song, MENU.songs.elise);
    await driver.closeMenu();
    await expect(driver.screen).toContainText('CANCIÓN · PARA ELISA', { timeout: 20_000 });
    await expect(driver.screen).toContainText('/ 1:44', { timeout: 20_000 });
    await driver.adjust([MENU.song, MENU.songItems.volume], -4);
    await driver.adjust([MENU.song, MENU.songItems.repeat], 1);
    await driver.menu(MENU.song);
    await expect(driver.screen).toContainText('PARA ELISA');
    await driver.closeMenu();
    const sent = await workletCommands(page);
    expect(sent).toContain('set-song-repeat');
    expect(sent.filter((type) => type === 'set-level').length).toBeGreaterThan(0);
    await driver.menu(MENU.song, MENU.songItems.remove);
    await driver.closeMenu();
    await driver.expectScreen('CAPA 1');
  });

  test('con las capas sonando, la canción entra encima y no las toca', async ({ page }) => {
    const driver = await open(page);
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    await expect.poll(() => outputPeak(page, 200), { timeout: 10_000 }).toBeGreaterThan(0.02);
    await driver.putSong('Candil');
    await expect(driver.screen).toContainText('/ 1:54', { timeout: 20_000 });
    await driver.key('main', '1');
    await driver.expectScreen('CAPA 1 · BATERÍA · ALFAR');
    await driver.expectScreen('EN MARCHA');
  });

  test('durante una toma no se cambia, y se avisa de los auriculares', async ({ page }) => {
    const driver = await open(page);
    await driver.adjust([MENU.loop, MENU.loopItems.countIn], -1);
    await driver.putSong('Ribera');
    await expect(driver.screen).toContainText('/ 1:52', { timeout: 20_000 });
    // Sin la región del aviso de versión nueva, que va aparte.
    const advice = page.locator('[role="status"]:not(.update [role="status"])');
    await expect(advice).toBeEmpty();
    await driver.control('record').click();
    await driver.expectScreen('GRABANDO');
    await driver.expectScreen('CAPA 1');
    await expect(advice).toContainText('Usa auriculares');
    await driver.putSong('Ronda');
    await driver.expectScreen('BLOQUEADO EN LA TOMA');
    await page.waitForTimeout(800);
    await driver.control('record').click();
    await driver.expectScreen('CAPA 1 · GRABACIÓN');
    await expect(advice).toBeEmpty();
    // La canción sigue siendo la de antes.
    await driver.key('main', '0');
    await driver.expectScreen('CANCIÓN · RIBERA');
  });
});

test.describe('un archivo propio', () => {
  test('suena sin una sola petición de red', async ({ page }) => {
    const driver = await open(page);
    // Con el audio ya en marcha, no queda nada por cargar.
    await driver.control('play').click();
    await expect.poll(() => outputPeak(page, 200), { timeout: 10_000 }).toBeGreaterThan(0.02);
    await driver.control('play').click();
    await driver.expectScreen('PAUSA');
    await driver.key('layer-0', 'End');
    await page.waitForLoadState('networkidle');
    const asked: string[] = [];
    page.on('request', (request) => asked.push(`${request.method()} ${request.url()}`));

    await driver.putFile('Mi maqueta.wav', toneWav(20));
    await expect(driver.screen).toContainText('/ 0:20', { timeout: 20_000 });
    await driver.expectScreen('CANCIÓN · MI MAQUETA');
    await expect.poll(() => outputPeak(page, 200), { timeout: 10_000 }).toBeGreaterThan(0.1);
    // Un MP3, con su decodificador: algo más de 30 s en silencio.
    const frames = Math.ceil(30 / MP3_SECONDS) + 4;
    await driver.putFile('silencio.mp3', repeat(mp3Frame(), frames));
    await expect(driver.screen).toContainText('/ 0:30', { timeout: 20_000 });
    await driver.expectScreen('CANCIÓN · SILENCIO');
    await page.waitForTimeout(500);
    expect(asked).toEqual([]);

    // El foco, en «Reproducir»; y en la lista, su fila lleva el nombre.
    await expect(driver.control('play')).toBeFocused();
    await driver.songButton.click();
    await expect(driver.songList.locator('[aria-current="true"]')).toHaveText(
      /Tu archivo silencio\.mp3/,
    );
  });

  test('un OGG de cuatro minutos entra, y solo se decodifican unos segundos a la vez', async ({
    page,
  }) => {
    const driver = await open(page);
    await driver.putFile('jota.ogg', await opusFile(page, 240));
    await expect(driver.screen).toContainText('/ 4:00', { timeout: 30_000 });
    await driver.expectScreen('CANCIÓN · JOTA');
    await expect.poll(() => outputPeak(page, 200), { timeout: 10_000 }).toBeGreaterThan(0.1);
    // Entero no cabría en la memoria que se deja (docs/AUDIO.md §9.6).
    const decoded = await page.evaluate(() => window.__torno!.decoded);
    expect(decoded.length).toBeGreaterThan(10);
    expect(Math.max(...decoded)).toBeLessThan(33);
  });

  test('lo que no se puede abrir se explica, y sigue sonando lo de antes', async ({ page }) => {
    const driver = await open(page);
    await driver.putSong('Candil');
    await expect(driver.screen).toContainText('/ 1:54', { timeout: 20_000 });
    const alert = page.getByRole('alert');
    const seconds = 391;
    // Lo que ocupa un segundo depende de la frecuencia del equipo.
    const rate = await page.evaluate(() => window.__torno!.contexts[0]!.sampleRate);
    const lossless = Math.round(9_960_000 / rate);
    // Dos seguidos nunca dicen lo mismo: así se sabe que el aviso es el de este, y no el de antes.
    const cases: readonly (readonly [name: string, bytes: Uint8Array, text: string])[] = [
      // Un texto con otro nombre.
      ['carta.mp3', new TextEncoder().encode('Hola: '.repeat(500)), 'no sabe leer ese archivo'],
      // Un WAV sin su música.
      ['cortado.wav', wavFile(wavChunk('fmt ', wavFormat(1))), 'está dañado o incompleto'],
      // Unos tres minutos y medio de ALAC, que Chrome no lee. Entero cabe, pero no con CANDIL: no se
      // quita por un archivo que no va a sonar.
      [
        'sin-perdida.m4a',
        join(FTYP, box('moov', mp4Track('soun', mdhd(lossless), { entry: audioEntry('alac') }))),
        'no sabe leer ese archivo',
      ],
      // Un MP3 que se quedó en su carátula: la descarga se cortó antes de la música.
      ['roto.mp3', join(id3(60_000), zeros(5000)), 'está dañado o incompleto'],
      // Seis minutos y medio, a 8 kHz y 8 bits: 3 MB.
      [
        'sinfonia.wav',
        wavFile(
          wavChunk('fmt ', wavFormat(1, { channels: 1, rate: 8000, align: 1 })),
          wavChunk('data', zeros(seconds * 8000)),
        ),
        'pasa de 6 minutos',
      ],
    ];
    for (const [name, bytes, text] of cases) {
      await driver.putFile(name, bytes);
      await expect(alert, name).toContainText(text);
      await driver.expectScreen('CANCIÓN · CANDIL');
    }
    await driver.expectScreen('EN MARCHA');
    expect(await outputPeak(page, 400)).toBeGreaterThan(0.01);
  });

  test('el que solo se puede abrir entero, si no cabe no se abre, tampoco recién llegado', async ({
    page,
  }) => {
    // El audio aún no ha arrancado cuando se elige: nadie ha dicho todavía cuánto hay ocupado.
    const driver = await open(page, { moduleDelayMs: 4000 });
    // Dos emisiones de dos minutos en un OGG: 276 MB si se decodifica de una vez.
    const packets = Array.from({ length: 120 * 50 }, () => 960);
    const show = (serial: number) => oggFile({ codec: 'opus', packets, serial }).bytes;
    await driver.putFile('radio.ogg', join(show(1), show(2)));
    await expect(page.getByRole('alert')).toContainText('ocupa demasiada memoria');
    expect(await page.evaluate(() => window.__torno!.decoded)).toEqual([]);
  });

  test('con el núcleo lleno, se va el deshacer; si no hay bastante, no se quita nada', async ({
    page,
  }) => {
    const driver = await open(page);
    await driver.chooseSound(MENU.categories.drums);
    await driver.putSong('Candil');
    await driver.expectScreen('EN MARCHA');
    const sent = async (type: string) =>
      (await workletCommands(page)).filter((command) => command === type).length;
    const songs = await sent('set-song');
    // En coma flotante, como los que saca un programa de música.
    const tone = Float32Array.from({ length: 20 * 48_000 }, (_, i) => 0.4 * Math.sin(i / 35));
    const file = encodeFloatWav([tone, tone], 48_000);
    // Lleno de capas: ni quitando la canción cabe.
    await page.evaluate(() => (window.__torno!.extraLayers = 235e6));
    await driver.putFile('mezcla.wav', file);
    await expect(page.getByRole('alert')).toContainText('No queda memoria', { timeout: 15_000 });
    await driver.expectScreen('CANCIÓN · CANDIL');
    expect([await sent('trim-history'), await sent('set-song')]).toEqual([0, songs]);
    // Lleno de deshacer: se suelta, se va la canción que sonaba y entra la nueva. El bucle sigue.
    await page.evaluate(() => {
      window.__torno!.extraLayers = 0;
      window.__torno!.extraHistory = 235e6;
    });
    await driver.putFile('mezcla.wav', file);
    await expect(driver.screen).toContainText('/ 0:20', { timeout: 20_000 });
    await driver.expectScreen('CANCIÓN · MEZCLA');
    await driver.expectScreen('EN MARCHA');
    expect([await sent('trim-history'), await sent('set-song')]).toEqual([1, songs + 2]);
  });

  test('si se acaba con un bucle sonando, él sigue, y la pantalla lo dice', async ({ page }) => {
    const driver = await open(page);
    await driver.chooseSound(MENU.categories.drums);
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    await driver.putFile('corta.wav', toneWav(3));
    await expect(driver.screen).toContainText('/ 0:03', { timeout: 20_000 });
    await expect(driver.screen).toContainText('FIN DE LA CANCIÓN', { timeout: 15_000 });
    await driver.expectScreen('EN MARCHA');
    expect(await outputPeak(page, 1000)).toBeGreaterThan(0.02);
  });

  test('su tempo se marca con pulsaciones, y su compás, con «Marcar el 1»', async ({ page }) => {
    const driver = await open(page);
    await driver.putFile('maqueta.wav', toneWav(30));
    await expect(driver.screen).toContainText('/ 0:30', { timeout: 20_000 });
    const main = driver.control('main');
    // La lista se abre por «TU ARCHIVO», que es lo que está puesto.
    await driver.menu(MENU.song);
    for (let i = MENU.songItems.ownFile; i < MENU.songItems.tapTempo; i++) {
      await main.press('ArrowDown');
    }
    // Cuatro pulsaciones cada 500 ms: 120 BPM, con lo que tarde cada una en llegar.
    for (let i = 0; i < 5; i++) {
      await main.press('Enter');
      await page.waitForTimeout(500);
    }
    await driver.closeMenu();
    await expect.poll(() => workletCommands(page)).toContain('set-song-tempo');
    await driver.menu(MENU.song, MENU.songItems.markBar);
    await driver.expectScreen('1 MARCADO');
    expect(await workletCommands(page)).toContain('mark-bar');
  });
});

test.describe('la canción en la sesión', () => {
  /** Otra página con el instrumento: otra persona, u otro día. */
  async function another(page: Page): Promise<InstrumentDriver> {
    return open(await page.context().newPage());
  }

  test('una incluida se guarda por su id y vuelve a su sitio, parada', async ({ page }) => {
    const driver = await open(page);
    await driver.putSong('Ronda');
    await expect(driver.screen).toContainText('/ 1:40', { timeout: 20_000 });
    await driver.adjust([MENU.song, MENU.songItems.volume], -4);
    await driver.key('arm', 'PageUp');
    const { bytes, file } = await saveSession(driver);
    expect(file.song).toMatchObject({ source: 'library', id: 'ronda', filter: 0.1, bpm: 120 });
    expect(file.song!.level).toBeCloseTo(0.6, 6);
    // Solo lo que la identifica: ni un segundo de audio.
    expect(bytes.length).toBeLessThan(2000);

    const other = await another(page);
    await openFile(other, 'sesion.torno', bytes);
    await expect(other.screen).toContainText('0:00 / 1:40', { timeout: 20_000 });
    await other.expectScreen('CANCIÓN · RONDA');
    await other.expectScreen('PAUSA');
    expect(await outputPeak(other.page, 400)).toBe(0);
    await expect(other.control('arm')).toHaveAttribute('aria-valuetext', 'Filtro al 10 %');
    const again = await saveSession(other);
    expect(Buffer.from(again.bytes).equals(Buffer.from(bytes))).toBe(true);
    await other.control('play').click();
    await expect.poll(() => outputPeak(other.page, 200), { timeout: 10_000 }).toBeGreaterThan(0.01);
  });

  test('un archivo propio no va dentro: al abrir la sesión se pide otra vez', async ({ page }) => {
    const wav = toneWav(20);
    const driver = await open(page);
    await driver.putFile('Mi maqueta.wav', wav);
    await expect(driver.screen).toContainText('/ 0:20', { timeout: 20_000 });
    await driver.adjust([MENU.song, MENU.songItems.volume], -4);
    const { bytes, file } = await saveSession(driver);
    expect(file.song).toMatchObject({ source: 'file', id: 'Mi maqueta.wav', bpm: 0 });
    expect(file.song!.seconds).toBeCloseTo(20, 2);
    expect(wav.length).toBeGreaterThan(5_000_000);
    expect(bytes.length).toBeLessThan(2000);

    const other = await another(page);
    await openFile(other, 'sesion.torno', bytes);
    await other.expectScreen('FALTA LA CANCIÓN');
    const panel = other.page.getByText('le falta su canción, «Mi maqueta.wav» (0:20)');
    await expect(panel).toBeVisible();
    // Se elige con el teclado, aunque ahora se llame de otra manera; entra en su sitio, sin sonar.
    const chooser = other.page.waitForEvent('filechooser');
    await other.page.getByRole('button', { name: 'Elegir el archivo' }).press('Enter');
    await (
      await chooser
    ).setFiles({ name: 'copia.wav', mimeType: 'audio/wav', buffer: Buffer.from(wav) });
    await expect(other.screen).toContainText('0:00 / 0:20', { timeout: 20_000 });
    await other.expectScreen('CANCIÓN · COPIA');
    await expect(panel).toBeHidden();
    await expect(other.control('play')).toBeFocused();
    expect(await outputPeak(other.page, 400)).toBe(0);
    const again = await saveSession(other);
    expect(again.file.song).toEqual({ ...file.song, id: 'copia.wav' });
  });

  test('con otro archivo se avisa, y se puede seguir sin ella', async ({ page }) => {
    const driver = await open(page);
    await driver.putFile('Mi maqueta.wav', toneWav(20));
    await expect(driver.screen).toContainText('/ 0:20', { timeout: 20_000 });
    const { bytes } = await saveSession(driver);
    await openFile(driver, 'sesion.torno', bytes);
    await driver.expectScreen('FALTA LA CANCIÓN');
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Elegir el archivo' }).click();
    await (
      await chooser
    ).setFiles({ name: 'otra.wav', mimeType: 'audio/wav', buffer: Buffer.from(toneWav(12)) });
    await expect(page.getByRole('alert')).toContainText('entra como una canción nueva');
    await driver.expectScreen('CANCIÓN · OTRA');

    await openFile(driver, 'sesion.torno', bytes);
    await driver.expectScreen('FALTA LA CANCIÓN');
    const skip = page.getByRole('button', { name: 'Seguir sin ella' });
    await skip.press('Enter');
    await expect(skip).toBeHidden();
    await expect(driver.control('play')).toBeFocused();
    expect((await saveSession(driver)).file.song).toBeNull();
  });

  test('el autoguardado se queda con el archivo: vuelve sin pedirlo, y se puede borrar', async ({
    page,
  }) => {
    const wav = toneWav(20);
    const driver = await open(page);
    await driver.putFile('Mi maqueta.wav', wav);
    await expect(driver.screen).toContainText('/ 0:20', { timeout: 20_000 });
    await expect(page.getByText('va una copia de tu canción')).toBeVisible();
    await expect
      .poll(() => autosavedSong(page), { timeout: 15_000 })
      .toEqual({
        name: 'Mi maqueta.wav',
        size: wav.length,
      });

    const asked: string[] = [];
    let choosers = 0;
    page.on('request', (request) => asked.push(`${request.method()} ${request.url()}`));
    page.on('filechooser', () => choosers++);
    await driver.open();
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).click();
    await expect(driver.screen).toContainText('0:00 / 0:20', { timeout: 20_000 });
    await driver.expectScreen('CANCIÓN · MI MAQUETA');
    expect(choosers).toBe(0);
    // El archivo sale de este navegador, no de la red: solo se piden los archivos de la web.
    const origin = new URL(page.url()).origin;
    expect(
      asked.filter((each) => !each.startsWith(`GET ${origin}/`) && !each.startsWith('GET blob:')),
    ).toEqual([]);
    expect(asked.filter((each) => /maqueta|\.wav/i.test(each))).toEqual([]);
    await driver.control('play').click();
    await expect.poll(() => outputPeak(page, 200), { timeout: 10_000 }).toBeGreaterThan(0.1);

    await page.getByRole('button', { name: 'Borrar autoguardado' }).click();
    await expect.poll(() => autosavedSong(page)).toBeNull();
    await driver.open();
    await expect(page.getByRole('button', { name: 'Recuperar la sesión anterior' })).toBeHidden();
  });

  test('si el archivo no cabe en el autoguardado, se dice, y la sesión se guarda sin él', async ({
    page,
  }) => {
    const driver = await open(page);
    // Un navegador con poco sitio: 2 MB, y el archivo ocupa 3,5. `estimate()` sigue diciendo 10 GB
    // (Chrome da una cifra fija, por privacidad): quien dice que no cabe es la propia escritura.
    // Cada vez que se intenta escribir el archivo, se apunta.
    let copies = 0;
    page.on('console', (message) => (copies += Number(message.text() === 'copia')));
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (this: IDBObjectStore, value: unknown, key) {
        if (typeof value === 'object' && value && 'data' in value) console.debug('copia');
        return put.call(this, value, key);
      };
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', {
      origin: new URL(page.url()).origin,
      quotaSize: 2_000_000,
    });
    await driver.putFile('Mi maqueta.wav', toneWav(20));
    await expect(driver.screen).toContainText('/ 0:20', { timeout: 20_000 });
    await expect(page.getByRole('alert')).toContainText('no cabe en el autoguardado', {
      timeout: 15_000,
    });
    expect(await autosavedAt(page)).not.toBeNull();
    expect(await autosavedSong(page)).toBeNull();
    // Se avisa una vez, y no se vuelve a escribir entero para nada: con el siguiente cambio, no.
    expect(copies).toBe(1);
    await expect(page.getByRole('alert')).toBeEmpty({ timeout: 15_000 });
    const before = await autosavedAt(page);
    await driver.key('arm', 'PageUp');
    await expect.poll(() => autosavedAt(page), { timeout: 10_000 }).not.toBe(before);
    await expect(page.getByRole('alert')).toBeEmpty();
    expect(copies).toBe(1);
    // Al volver, la sesión está y pide el archivo.
    await driver.open();
    await page.getByRole('button', { name: 'Recuperar la sesión anterior' }).click();
    await driver.expectScreen('FALTA LA CANCIÓN');
    await expect(page.getByRole('button', { name: 'Elegir el archivo' })).toBeVisible();
  });

  test('con sitio para un archivo y no para dos, el nuevo ocupa el del anterior', async ({
    page,
  }) => {
    const driver = await open(page);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Storage.overrideQuotaForOrigin', {
      origin: new URL(page.url()).origin,
      quotaSize: 6_000_000,
    });
    for (const [name, seconds] of [
      ['uno.wav', 20],
      ['dos.wav', 21],
    ] as const) {
      await driver.putFile(name, toneWav(seconds));
      await expect(driver.screen).toContainText(`/ 0:${seconds}`, { timeout: 20_000 });
      await expect
        .poll(async () => (await autosavedSong(page))?.name, { timeout: 15_000 })
        .toBe(name);
    }
    await expect(page.getByRole('alert')).toBeEmpty();
  });

  test('exportar: solo los bucles si no se pide; con la canción, entera y con ellos encima', async ({
    page,
  }) => {
    const exportMix = async () => {
      const download = page.waitForEvent('download');
      await driver.menu(MENU.session, MENU.sessionItems.exportMix, MENU.exportItems.export);
      const wav = readWav(await downloadBytes(await download))!;
      await driver.closeMenu();
      return wav;
    };
    /** Lo que hay de `frequency` en el canal izquierdo, de `from` a `from + 1` segundos. */
    const amplitude = ({ channels, sampleRate }: NonNullable<ReturnType<typeof readWav>>) => {
      const w = (2 * Math.PI * 220) / sampleRate;
      let re = 0;
      let im = 0;
      for (let i = 0; i < sampleRate; i++) {
        const x = channels[0]![6 * sampleRate + i]!;
        re += x * Math.cos(w * i);
        im -= x * Math.sin(w * i);
      }
      return (2 * Math.hypot(re, im)) / sampleRate;
    };
    const driver = await open(page);
    await driver.putFile('Mi maqueta.wav', toneWav(12));
    await expect(driver.screen).toContainText('/ 0:12', { timeout: 20_000 });
    // Sin bucles y sin pedir la canción no hay mezcla: dice cómo se pide.
    await driver.menu(MENU.session, MENU.sessionItems.exportMix, MENU.exportItems.export);
    await expect(page.getByRole('alert')).toContainText('pon CANCIÓN en ENTERA');
    await driver.key('main', '1');
    await driver.chooseSound(MENU.categories.drums);
    // La canción está sonando: el bucle entra en el compás siguiente.
    await driver.expectScreen('CAPA 1 · BATERÍA');
    const loops = await exportMix();
    // Cuatro vueltas de ocho pulsos a 90 BPM: 21,3 s, sin rastro del tono de la canción.
    expect(loops.channels[0]!.length / loops.sampleRate).toBeCloseTo(21.333, 2);
    expect(amplitude(loops)).toBeLessThan(0.02);

    await driver.adjust([MENU.session, MENU.sessionItems.exportMix, MENU.exportItems.song], 1);
    const whole = await exportMix();
    expect(whole.channels[0]!.length / whole.sampleRate).toBeCloseTo(12, 2);
    expect(amplitude(whole)).toBeGreaterThan(0.1);
  });
});

test.describe('la lista de canciones, accesible', () => {
  const axe = async (page: Page) => {
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
      .analyze();
    return results.violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
    );
  };

  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    // Ventanas bajas, de portátil: con el botón a media altura, a una columna no salía entera.
    [1536, 730],
    [1280, 593],
    [768, 600],
    [412, 839],
    [320, 640],
    [844, 390],
  ] as const) {
    test(`a ${width} × ${height}, abierta y con una canción: cabe, se toca y pasa axe`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      const driver = await open(page);
      await driver.putSong('Para Elisa');
      await expect(driver.screen).toContainText('/ 1:44', { timeout: 20_000 });
      await driver.openSongs();
      expect(await axe(page)).toEqual([]);
      const box = (await driver.songList.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // Entera, sin desplazarse por dentro.
      const hidden = await driver.songList.evaluate(
        (list) => list.scrollHeight - list.clientHeight,
      );
      expect(hidden).toBeLessThanOrEqual(0);
      if (width < 768) {
        // En un móvil, abajo del todo y a lo ancho.
        expect([box.x, box.width, box.y + box.height]).toEqual([0, width, height]);
      } else if (height > 400) {
        // Pegada a su botón, encima o debajo, si en uno de los dos lados cabe; si no, sobre él.
        const button = (await driver.songButton.boundingBox())!;
        const header = (await page.locator('header').first().boundingBox())!;
        const above = button.y - header.y - header.height;
        const below = height - button.y - button.height;
        const gap = Math.max(button.y - box.y - box.height, box.y - button.y - button.height);
        if (Math.max(above, below) >= box.height + 17) expect(Math.abs(gap - 8)).toBeLessThan(1);
        else expect(gap).toBeLessThan(0);
      }
      const buttons = await driver.songList.getByRole('button').all();
      expect(buttons).toHaveLength(8);
      for (const button of buttons) {
        const { height: tall } = (await button.boundingBox())!;
        expect(tall, (await button.textContent()) ?? '').toBeGreaterThanOrEqual(44);
        // Se puede tocar: nada la tapa, tampoco la cabecera, que es fija.
        await button.click({ trial: true });
      }
      // La página no se ensancha, y tocar fuera la cierra.
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0);
      await page.mouse.click(4, 4);
      await expect(driver.songList).toBeHidden();
    });
  }

  test('con un tema de contraste, la fila puesta se lee y su foco se ve', async ({ page }) => {
    await page.emulateMedia({ forcedColors: 'active' });
    const driver = await open(page);
    await driver.putSong('Candil');
    await driver.expectScreen('EN MARCHA');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ forcedColors: 'active', colorScheme });
      await driver.openSongs();
      // Con el tabulador: el primero de la lista es el que está puesto.
      await page.keyboard.press('Tab');
      const row = driver.songList.getByRole('button', { name: 'Candil' });
      await expect(row).toBeFocused();
      // Todo, con la pareja de colores del tema para lo elegido.
      const colors = await row.evaluate((element) => {
        const theme = document.createElement('p');
        theme.style.cssText = 'forced-color-adjust: none; color: SelectedItemText';
        theme.style.backgroundColor = 'SelectedItem';
        document.body.append(theme);
        const pair = ({ backgroundColor, color }: CSSStyleDeclaration) => [backgroundColor, color];
        const style = getComputedStyle(element);
        const result = {
          theme: pair(getComputedStyle(theme)),
          row: pair(style),
          note: pair(getComputedStyle(element.querySelector('.row__note')!)),
          focus: [style.backgroundColor, style.outlineColor],
          outline: style.outlineStyle,
        };
        theme.remove();
        return result;
      });
      const { theme } = colors;
      expect(colors).toEqual({ theme, row: theme, note: theme, focus: theme, outline: 'solid' });
      await page.keyboard.press('Escape');
    }
  });

  test('sin `popover` en el navegador, la lista se abre y se cierra igual', async ({ page }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(HTMLElement.prototype, 'popover');
    });
    const driver = await open(page);
    // Lo que haría un navegador que no lo conoce: ni esconde la lista ni la une al botón.
    await page.evaluate(() => {
      for (const name of ['popover', 'popovertarget']) {
        for (const element of document.querySelectorAll(`[${name}]`)) element.removeAttribute(name);
      }
    });
    await expect(driver.songList).toBeHidden();
    await driver.putSong('Candil');
    await expect(driver.songList).toBeHidden();
    await expect(driver.control('play')).toBeFocused();
    await expect(driver.screen).toContainText('/ 1:54', { timeout: 20_000 });
    await driver.songButton.click();
    await expect(driver.songList).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(driver.songList).toBeHidden();
  });
});
