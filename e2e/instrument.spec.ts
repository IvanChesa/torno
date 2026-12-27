import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  audioCalls,
  contextStates,
  instrumentAudio,
  loadedModules,
  outputPeak,
  workletCommands,
} from './support/audio';
import { InstrumentDriver, MENU } from './support/instrument';
import { hideTab } from './support/torno';

// El instrumento HTML con el motor de audio de verdad (PLAN fase 2): antes del gesto solo se prepara
// en silencio, el contexto se crea y se reanuda dentro de él, suena lo que se toca y todo funciona
// con teclado.

const WORKLET = /\/audio\/processor\.[A-Z0-9]+\.js$/;
/** Lo que se oye en el gesto (Playwright hace un clic con puntero: `pointerup` o `click`). */
const GESTURE = /^(new|resume):(pointerup|click|keydown)$/;

test.describe('instrumento HTML', () => {
  test('«Pausar movimiento» también en el plato: el disco no gira, los medidores no se mueven y se recuerda', async ({
    page,
  }) => {
    const driver = new InstrumentDriver(page);
    await driver.open();
    const pause = page.getByRole('button', { name: 'Pausar movimiento' });
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await driver.key('play', 'Enter');
    await expect(driver.control('play')).toHaveAttribute('aria-pressed', 'true', {
      timeout: 15_000,
    });
    await page.waitForTimeout(800);
    const painted = () =>
      page.evaluate(() => ({
        turn: document
          .querySelector<HTMLElement>('[data-control="disc"]')!
          .style.getPropertyValue('--turn'),
        levels: [...document.querySelectorAll<HTMLElement>('.meter__fill')].map((meter) =>
          Number(meter.style.getPropertyValue('--level') || 0),
        ),
      }));
    const before = await painted();
    await page.waitForTimeout(1500);
    expect(await painted()).toEqual(before);
    expect(before.levels.every((level) => level === 0)).toBe(true);
    // Es una preferencia: al volver, sigue puesta.
    await driver.open();
    await expect(page.getByRole('button', { name: 'Pausar movimiento' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('antes del gesto, ni contexto ni sonido: solo se prepara en silencio', async ({ page }) => {
    const workers: string[] = [];
    page.on('worker', (worker) => workers.push(worker.url()));
    const fetched: string[] = [];
    page.on('request', (request) => {
      if (WORKLET.test(new URL(request.url()).pathname)) fetched.push(request.url());
    });
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    // Con el instrumento a la vista, la primera reproducción se prepara (PLAN §5, «Síntesis»): el
    // worker de síntesis renderiza ALFAR y el módulo del worklet se descarga a la caché.
    await expect.poll(() => workers.length).toBe(1);
    await expect.poll(() => fetched.length).toBe(1);
    await page.waitForTimeout(500);
    expect(workers).toHaveLength(1);
    // Pero el módulo no se carga en ningún contexto, y no se crea ninguno: nada puede sonar.
    expect(await contextStates(page)).toEqual([]);
    expect(await audioCalls(page)).toEqual([]);
    expect(await loadedModules(page)).toEqual([]);
  });

  test('la instrumentación distingue un contexto creado fuera del gesto', async ({ page }) => {
    await instrumentAudio(page);
    await new InstrumentDriver(page).open();
    // Control negativo: tras un await de verdad (una tarea nueva), ya no hay evento en curso.
    await page.evaluate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
      await new AudioContext().close();
    });
    expect(await audioCalls(page)).toEqual(['new:ninguno']);
  });

  test('el módulo del worklet se sirve con hash y como JavaScript', async ({ request }) => {
    const generated = await readFile('src/app/audio/engine/worklet-url.generated.ts', 'utf8');
    const workletPath = /WORKLET_PATH = '([^']+)'/.exec(generated)?.[1] ?? '';
    expect(`/${workletPath}`).toMatch(WORKLET);
    const response = await request.get(`/${workletPath}`);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toMatch(/javascript/);
    expect(await response.text()).toContain('registerProcessor');
  });

  test('elegir un sonido y reproducir: la salida no es silencio; pausar la apaga', async ({
    page,
  }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await driver.chooseSound(MENU.categories.chords);
    await driver.expectScreen('CAPA 1 · ACORDES · OLIVO');
    // Antes de reproducir, nada suena.
    expect(await outputPeak(page, 300)).toBe(0);
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    await expect(driver.control('play')).toHaveAttribute('aria-pressed', 'true');
    // OLIVO tiene su pico a unos −7 dBFS; centrado, sale a unos −10 dBFS.
    const peak = await outputPeak(page, 1500);
    console.info(`Pico de la salida: ${(20 * Math.log10(peak)).toFixed(1)} dBFS`);
    expect(20 * Math.log10(peak)).toBeGreaterThan(-12);
    expect(20 * Math.log10(peak)).toBeLessThan(-0.3);
    // El contexto se creó y se reanudó dentro del gesto (el primer toque del instrumento).
    const calls = await audioCalls(page);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const call of calls) expect(call).toMatch(GESTURE);
    expect(await contextStates(page)).toEqual(['running']);
    expect((await loadedModules(page)).map((url) => new URL(url).pathname)).toEqual([
      expect.stringMatching(WORKLET),
    ]);
    // Pausar: 10 ms de fundido y silencio.
    await page.keyboard.press('Space');
    await driver.expectScreen('PAUSA');
    await page.waitForTimeout(200);
    expect(await outputPeak(page, 300)).toBe(0);
  });

  test('con el motor cargado, el primer sonido llega antes de 100 ms tras pulsar (PLAN §5)', async ({
    page,
  }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await driver.chooseSound(MENU.categories.drums);
    await driver.expectScreen('CAPA 1 · BATERÍA · ALFAR');
    // En la página: se mide desde el `pointerdown` de la tecla hasta la primera muestra que suena
    // en el analizador de la salida (5 ms de resolución). Cinco veces, parando entre medias.
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const elapsed = page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const analyser = window.__torno!.analysers[0]!;
            const data = new Float32Array(analyser.fftSize);
            const play = document.querySelector('[data-control="play"]')!;
            play.addEventListener(
              'pointerdown',
              (event) => {
                const start = event.timeStamp;
                const poll = () => {
                  analyser.getFloatTimeDomainData(data);
                  if (data.some((x) => Math.abs(x) > 0.001)) resolve(performance.now() - start);
                  else setTimeout(poll, 5);
                };
                poll();
              },
              { once: true },
            );
          }),
      );
      await driver.control('play').click();
      times.push(await elapsed);
      await driver.control('play').click({ delay: 700 });
      await driver.expectScreen('PAUSA');
      await page.waitForTimeout(150);
    }
    console.info(`Primer sonido tras pulsar: ${times.map((t) => t.toFixed(0)).join(', ')} ms`);
    // PLAN §5: ≤ 100 ms. Los runners del CI son lentos e irregulares: allí, margen ×3.
    expect(Math.max(...times)).toBeLessThanOrEqual(process.env['CI'] ? 300 : 100);
  });

  test('con el módulo retrasado 1,5 s, el contexto ya está en marcha desde el gesto y suena al cargar', async ({
    page,
  }) => {
    await instrumentAudio(page, { moduleDelayMs: 1500 });
    const driver = new InstrumentDriver(page);
    await driver.open();
    const clickedAt = Date.now();
    // El primer gesto: pulsar el dial principal (abre el menú).
    await driver.control('main').click();
    await expect.poll(() => contextStates(page), { timeout: 1000 }).toEqual(['running']);
    expect(Date.now() - clickedAt).toBeLessThan(1500);
    const calls = await audioCalls(page);
    expect(calls[0]).toMatch(/^new:(pointerup|click)$/);
    for (const call of calls) expect(call).toMatch(GESTURE);
    // Mientras carga el módulo, se elige el sonido y se pulsa reproducir: esperan en la cola.
    await driver.closeMenu();
    await driver.chooseSound(MENU.categories.bass);
    await driver.control('play').click();
    await expect.poll(() => outputPeak(page, 200), { timeout: 10_000 }).toBeGreaterThan(0.05);
    expect(Date.now() - clickedAt).toBeGreaterThanOrEqual(1500);
  });

  test('todo con teclado: cada control es enfocable, con nombre, valor y atajos', async ({
    page,
  }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    // Los 12 controles, en el orden del tabulador.
    const order: string[] = [];
    await driver.control('main').focus();
    for (let i = 0; i < 12; i++) {
      order.push(
        (await page.evaluate(() => document.activeElement?.getAttribute('data-control'))) ?? '',
      );
      await page.keyboard.press('Tab');
    }
    expect(order).toEqual([
      'main',
      'layer-0',
      'layer-1',
      'layer-2',
      'layer-3',
      'record',
      'play',
      'undo',
      'disc',
      'arm',
      'volume',
      'standby',
    ]);
    // Un dial: flechas, Mayús ×10, Inicio y Fin; su valor en voz.
    const layer = driver.control('layer-1');
    await layer.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+ArrowDown');
    await expect(layer).toHaveAttribute('aria-valuenow', '89');
    await expect(layer).toHaveAttribute('aria-valuetext', '89 %');
    await page.keyboard.press('Home');
    await expect(layer).toHaveAttribute('aria-valuenow', '0');
    // Mantener (Mayús+Intro) silencia; pulsar (Intro) elige la capa.
    await page.keyboard.press('Shift+Enter');
    await expect(layer).toHaveAttribute('aria-valuetext', '0 %, en silencio');
    await page.keyboard.press('Enter');
    await driver.expectScreen('CAPA 2');
    // Atajos con el foco dentro: 3 elige la capa 3; ? abre la chuleta; Esc la cierra.
    await page.keyboard.press('3');
    await driver.expectScreen('CAPA 3');
    await page.keyboard.press('?');
    await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeHidden();
    // Espacio sobre un botón de los avisos lo pulsa (no es el atajo de reproducir).
    await page.keyboard.press('?');
    await page.getByRole('button', { name: 'Cerrar' }).focus();
    await page.keyboard.press('Space');
    await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeHidden();
    // El foco no se pierde con el botón: pasa a «Reproducir», a la vista y sin que suene.
    await expect(driver.control('play')).toBeFocused();
    await expect(driver.control('play')).toBeInViewport();
    await expect(driver.control('play')).toHaveAttribute('aria-pressed', 'false');
    // Con el ratón también, pero si el aparato ya no se veía, sin llevar la página hasta allí.
    await page.keyboard.press('?');
    const close = page.getByRole('button', { name: 'Cerrar' });
    await close.evaluate((button) =>
      button.scrollIntoView({ block: 'start', behavior: 'instant' }),
    );
    await expect(driver.control('play')).not.toBeInViewport();
    await close.click();
    await expect(driver.control('play')).toBeFocused();
    await expect(driver.control('play')).not.toBeInViewport();
    // El tempo con el dial principal (menú cerrado).
    const main = driver.control('main');
    await main.focus();
    await page.keyboard.press('Shift+ArrowUp');
    await expect(main).toHaveAttribute('aria-valuetext', '100 pulsos por minuto');
    await driver.expectScreen('100 BPM');
    // Los botones tienen nombre y descripción; los diales, rol de slider.
    await expect(driver.control('record')).toHaveAccessibleName('Grabar');
    await expect(driver.control('record')).toHaveAccessibleDescription(/mantén para cancelar/);
    await expect(page.getByRole('slider', { name: 'Disco' })).toBeVisible();
  });

  test('con el puntero: arrastrar un dial, mantener una tecla y girar el disco', async ({
    page,
  }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await driver.chooseSound(MENU.categories.bass);
    // Arrastrar hacia abajo un dial baja su nivel (4 px por paso). Despacio (5 px cada 20 ms): por
    // encima de 0,35 px/ms, la aceleración de la fase 6 movería más (su test va en Node). El primer
    // tramo cruza ya el umbral del giro: en dos, con la máquina cargada, pasaba antes medio segundo,
    // que es mantener, y la capa se silenciaba.
    const layer = driver.control('layer-0');
    await layer.scrollIntoViewIfNeeded();
    const box = (await layer.boundingBox())!;
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    for (let y = 10; y <= 40; y += 5) {
      await page.waitForTimeout(y === 10 ? 40 : 20);
      await page.mouse.move(center.x, center.y + y);
    }
    await page.mouse.up();
    await expect(layer).toHaveAttribute('aria-valuenow', '90');
    // Una tecla se pulsa aunque el puntero se mueva unos píxeles (con el dedo, pasa). De un salto:
    // con la máquina cargada, en varios pasos la pulsación pasaba de medio segundo, que es mantener.
    const play = driver.control('play');
    await play.scrollIntoViewIfNeeded();
    const playBox = (await play.boundingBox())!;
    await page.mouse.move(playBox.x + playBox.width / 2, playBox.y + playBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(playBox.x + playBox.width / 2 + 10, playBox.y + playBox.height / 2 + 6);
    await page.mouse.up();
    await driver.expectScreen('EN MARCHA');
    await play.click();
    await driver.expectScreen('PAUSA');
    // Tocar sin mover es pulsar (elige la capa); mantener medio segundo, silenciar.
    await driver.control('layer-2').click();
    await driver.expectScreen('CAPA 3');
    await driver.control('layer-0').click({ delay: 700 });
    await expect(layer).toHaveAttribute('aria-valuetext', '90 %, en silencio');
    // Mantener reproducir para (vuelve al principio); pulsarlo reproduce.
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    await driver.control('play').click({ delay: 700 });
    await driver.expectScreen('PAUSA');
    // El disco: con el teclado, Espacio lo mantiene y las flechas lo mueven 1/16 de vuelta.
    await driver.key('layer-0', 'Enter');
    const disc = driver.control('disc');
    await disc.focus();
    await page.keyboard.down('Space');
    await driver.expectScreen('DISCO');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(disc).toHaveAttribute('aria-valuetext', /^Congelado en el pulso 1,5 de 8$/);
    await page.keyboard.up('Space');
    await expect(disc).toHaveAttribute('aria-valuetext', 'Capa 1, 8 pulsos');
    // Agarrado con el teclado, se suelta si el foco se va (Tab) o si la ventana lo pierde.
    await page.keyboard.down('Space');
    await driver.expectScreen('DISCO');
    await page.keyboard.press('Tab');
    await expect(disc).toHaveAttribute('aria-valuetext', 'Capa 1, 8 pulsos');
    await expect(driver.screen).not.toContainText('DISCO');
    await page.keyboard.up('Space');
    await disc.focus();
    await page.keyboard.down('Space');
    await expect(disc).toHaveAttribute('aria-valuetext', /^Congelado/);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(disc).toHaveAttribute('aria-valuetext', 'Capa 1, 8 pulsos');
    await page.keyboard.up('Space');
  });

  test('con movimiento reducido, el disco no gira solo; sin él, gira', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await driver.chooseSound(MENU.categories.drums);
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    const disc = driver.control('disc');
    const turn = () => disc.evaluate((element) => element.style.getPropertyValue('--turn'));
    const first = await turn();
    await page.waitForTimeout(1000);
    expect(await turn()).toBe(first);
    // La preferencia cambia sin recargar: el disco vuelve a girar.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(turn).not.toBe(first);
  });

  test('al ocultar la pestaña, el núcleo suelta el disco', async ({ page }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await driver.chooseSound(MENU.categories.drums);
    await driver.control('disc').focus();
    await page.keyboard.down('Space');
    await driver.expectScreen('DISCO');
    await expect.poll(() => workletCommands(page)).toContain('disc-hold');
    await hideTab(page);
    await expect.poll(() => workletCommands(page)).toContain('disc-release');
    const commands = await workletCommands(page);
    expect(commands.lastIndexOf('disc-release')).toBeGreaterThan(commands.lastIndexOf('disc-hold'));
    await page.keyboard.up('Space');
  });

  test('con el foco en el disco y el transporte en marcha, su valor en voz no cambia solo', async ({
    page,
  }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await driver.chooseSound(MENU.categories.drums);
    await driver.control('play').click();
    await driver.expectScreen('EN MARCHA');
    const disc = driver.control('disc');
    await disc.focus();
    // El transporte puede arrancar antes de que el sonido elegido llegue a la capa: a partir de aquí.
    await expect(disc).toHaveAttribute('aria-valuetext', 'Capa 1, 8 pulsos');
    const values = new Set<string | null>();
    for (let i = 0; i < 20; i++) {
      values.add(await disc.getAttribute('aria-valuetext'));
      await page.waitForTimeout(100);
    }
    expect([...values]).toEqual(['Capa 1, 8 pulsos']);
  });

  test('en el plato, ni los medidores ni el anillo de la capa elegida pisan los pilotos', async ({
    page,
  }) => {
    const driver = new InstrumentDriver(page);
    /** El anillo de la capa elegida: 7 px alrededor del dial (`box-shadow` de 2 + 1 + 3 + 1 px). */
    const RING = 7;
    for (const viewport of [
      { width: 320, height: 800 },
      { width: 375, height: 812 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await driver.open();
      const disc = (await page.locator('.spot--disc').boundingBox())!;
      const discRadius = disc.width / 2;
      const discCenter = { x: disc.x + discRadius, y: disc.y + disc.height / 2 };
      for (let layer = 0; layer < 4; layer++) {
        const where = `capa ${layer + 1} a ${viewport.width} px`;
        // La caja del dial es la de su pozo (el dial gira y su propia caja crece).
        const knob = (await page.locator('.layer .well').nth(layer).boundingBox())!;
        const pilot = (await page.locator('.pilot').nth(layer).boundingBox())!;
        const meter = (await page.locator('.layer .meter').nth(layer).boundingBox())!;
        const center = (box: { x: number; y: number; width: number; height: number }) => ({
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
        });
        const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
          Math.hypot(a.x - b.x, a.y - b.y);
        const pilotRadius = pilot.width / 2;
        // Círculos: el piloto, fuera del dial con su anillo y fuera del disco.
        expect(distance(center(pilot), center(knob)), where).toBeGreaterThan(
          knob.width / 2 + RING + pilotRadius,
        );
        expect(distance(center(pilot), discCenter), where).toBeGreaterThan(
          discRadius + pilotRadius,
        );
        // Cajas: el medidor no toca el piloto.
        const apart =
          meter.x + meter.width <= pilot.x ||
          pilot.x + pilot.width <= meter.x ||
          meter.y + meter.height <= pilot.y ||
          pilot.y + pilot.height <= meter.y;
        expect(apart, where).toBe(true);
      }
    }
  });

  test('en el plato, cada zona de 44 px cabe dentro y no pisa otra ni el disco (salvo el brazo)', async ({
    page,
  }) => {
    const driver = new InstrumentDriver(page);
    interface Box {
      x: number;
      y: number;
      width: number;
      height: number;
    }
    /** La zona de toque: su caja, crecida hasta 44 px alrededor de su centro. */
    const zone = (box: Box): Box => {
      const width = Math.max(44, box.width);
      const height = Math.max(44, box.height);
      return {
        x: box.x + box.width / 2 - width / 2,
        y: box.y + box.height / 2 - height / 2,
        width,
        height,
      };
    };
    const overlap = (a: Box, b: Box) =>
      a.x < b.x + b.width - 0.5 &&
      b.x < a.x + a.width - 0.5 &&
      a.y < b.y + b.height - 0.5 &&
      b.y < a.y + a.height - 0.5;
    for (const viewport of [
      { width: 320, height: 800 },
      { width: 375, height: 812 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await driver.open();
      const plate = (await page.locator('.plate').boundingBox())!;
      const disc = (await page.locator('.disc').boundingBox())!;
      const radius = disc.width / 2;
      const discCenter = { x: disc.x + radius, y: disc.y + radius };
      // Los diales giran: su zona es la de su pozo. El brazo y la rueda, la de su mando.
      const selectors: Record<string, string> = {
        standby: '[data-control="standby"]',
        volume: '[data-control="volume"] .handle',
        arm: '[data-control="arm"] .handle',
        main: '.spot--main',
        record: '[data-control="record"]',
        play: '[data-control="play"]',
        undo: '[data-control="undo"]',
      };
      for (let layer = 0; layer < 4; layer++) {
        selectors[`layer-${layer}`] = `.layer >> nth=${layer} >> .well`;
      }
      const zones = new Map<string, Box>();
      for (const [id, selector] of Object.entries(selectors)) {
        zones.set(id, zone((await page.locator(selector).first().boundingBox())!));
      }
      const ids = [...zones.keys()];
      for (const [i, id] of ids.entries()) {
        const where = `${id} a ${viewport.width} px`;
        const box = zones.get(id)!;
        expect(box.x, where).toBeGreaterThanOrEqual(plate.x - 0.5);
        expect(box.y, where).toBeGreaterThanOrEqual(plate.y - 0.5);
        expect(box.x + box.width, where).toBeLessThanOrEqual(plate.x + plate.width + 0.5);
        expect(box.y + box.height, where).toBeLessThanOrEqual(plate.y + plate.height + 0.5);
        for (const other of ids.slice(i + 1)) {
          expect(overlap(box, zones.get(other)!), `${id} y ${other} a ${viewport.width} px`).toBe(
            false,
          );
        }
        if (id === 'arm') continue;
        // El punto de la caja más cerca del centro del disco, fuera de él.
        const nearest = {
          x: Math.max(box.x, Math.min(discCenter.x, box.x + box.width)),
          y: Math.max(box.y, Math.min(discCenter.y, box.y + box.height)),
        };
        expect(
          Math.hypot(nearest.x - discCenter.x, nearest.y - discCenter.y),
          `${id} y el disco a ${viewport.width} px`,
        ).toBeGreaterThan(radius);
      }
    }
  });

  test('cada control se toca en una zona de al menos 44 × 44 px, en el móvil y en el escritorio', async ({
    page,
  }) => {
    const driver = new InstrumentDriver(page);
    for (const viewport of [
      { width: 412, height: 915 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(viewport);
      await driver.open();
      const controls = page.locator('[data-control]');
      const count = await controls.count();
      expect(count).toBeGreaterThan(10);
      for (let i = 0; i < count; i++) {
        const control = controls.nth(i);
        const box = (await control.boundingBox())!;
        const name = await control.getAttribute('data-control');
        expect(
          Math.min(box.width, box.height),
          `${name} a ${viewport.width} px`,
        ).toBeGreaterThanOrEqual(44);
        // Y con el dedo se arrastra entero: si la página pudiera desplazarse, a los 20 px le quitaba
        // el gesto (pasaba en los diales de las capas hasta la fase 13).
        await expect(control, name!).toHaveCSS('touch-action', 'none');
      }
    }
  });

  test('pasa axe sin violaciones, también con el menú abierto', async ({ page }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    // Vacías, las regiones vivas de los avisos siguen en el árbol de accesibilidad: la de los errores,
    // la del estado del audio y la de la versión nueva.
    await expect(page.getByRole('alert')).toHaveText(['']);
    await expect(page.getByRole('status')).toHaveText(['', '']);
    const check = async () => {
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
        .analyze();
      return results.violations.map(
        (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      );
    };
    expect(await check()).toEqual([]);
    await driver.menu(MENU.loop);
    expect(await check()).toEqual([]);
  });
});
