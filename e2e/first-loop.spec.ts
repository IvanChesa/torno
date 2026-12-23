import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  FIRST_LOOP_CONTENT,
  FIRST_LOOP_CUES,
} from '../src/app/features/instrument-common/first-loop.content';
import type { FirstLoopCueId } from '../src/app/instrument/first-loop';
import { PLATE } from '../src/app/instrument/plate';
import { audioCalls, instrumentAudio, outputPeak, streamCount } from './support/audio';
import { InstrumentDriver, MENU } from './support/instrument';
import { settleReveal } from './support/reveal';
import { FIRST_VISIT } from './support/torno';

// «Tu primer bucle» (PLAN fase 13.a): la guía de la primera visita, en el plato HTML. Se completa con
// el ratón, con el dedo y con el teclado; se salta, se cierra y no vuelve; y nada suena ni se pide el
// micrófono por su cuenta. En el 3D (el sitio que le reserva el marcador, el anillo de luz y la
// pantalla completa), en stage.spec.ts.

test.use({ storageState: FIRST_VISIT });

class Guide {
  constructor(readonly page: Page) {}

  get panel() {
    return this.page.getByRole('region', { name: FIRST_LOOP_CONTENT.title });
  }
  get skip() {
    return this.panel.getByRole('button', { name: FIRST_LOOP_CONTENT.skip });
  }
  get close() {
    return this.panel.getByRole('button', { name: FIRST_LOOP_CONTENT.closeLabel });
  }

  /** Lo que dice y el control que señala (ninguno, con `null`). */
  async says(id: FirstLoopCueId, control: string | null, layer = 1): Promise<void> {
    // Un sonido entra en el compás siguiente y la cuenta previa dura otro: hasta unos 3 s.
    await expect(this.panel.locator('.cue p').last()).toHaveText(
      FIRST_LOOP_CUES[id](layer).join(''),
      { timeout: 10_000 },
    );
    const pointed = this.page.locator('[data-guiado]');
    if (control === null) await expect(pointed).toHaveCount(0);
    else await expect(pointed).toHaveAttribute('data-control', control);
  }
}

/** Lo que se arrastra el dial, despacio, para un solo paso: más del umbral (6 px) y menos de dos (8). */
const ONE_ITEM_PX = 7;

/** Las manos: cómo se pulsa y cómo se gira cada cosa. */
interface Hands {
  press(control: string): Promise<void>;
  /** El dial principal, hacia el elemento siguiente del menú. */
  nextItem(): Promise<void>;
  /** Baja el dial de la capa 2 (más de un 10 %). */
  lower(): Promise<void>;
  /** El brazo, hacia el centro del disco. */
  slideArm(): Promise<void>;
  /** Cierra el menú: mantener el dial principal en la raíz, o Esc. */
  leaveMenu(): Promise<void>;
}

/** Los cinco pasos, con las manos que toquen. */
async function walk(page: Page, hands: Hands): Promise<void> {
  const guide = new Guide(page);
  const driver = new InstrumentDriver(page);
  await guide.says('play-first', 'play');
  await expect(guide.panel).toContainText('1 de 5');
  // La guía no ha hecho sonar nada, ni ha creado el contexto de audio.
  expect(await audioCalls(page)).toEqual([]);

  await hands.press('play');
  await guide.says('open-menu', 'main', 2);
  await driver.expectScreen('EN MARCHA');
  await hands.press('main');
  // Hasta SONIDO: no tiene por qué ser lo primero del menú.
  for (let i = 0; i < MENU.sound; i++) {
    await guide.says('root-turn', 'main');
    await hands.nextItem();
  }
  await guide.says('root', 'main');
  await hands.press('main');
  await guide.says('families', 'main');
  await hands.nextItem();
  await guide.says('family', 'main');
  await hands.press('main');
  await guide.says('sounds', 'main', 2);
  await hands.press('main');
  // El sonido entra en el compás siguiente; el menú sigue abierto y el paso 3 dice cómo se sale.
  await guide.says('level-menu', 'layer-1', 2);
  await expect(guide.panel).toContainText('3 de 5');
  await hands.leaveMenu();
  await guide.says('level', 'layer-1', 2);
  await hands.lower();
  await guide.says('shape', 'arm');
  await hands.slideArm();
  await guide.says('record-pick', 'layer-2', 3);
  await hands.press('layer-2');
  await guide.says('record', 'record');
  // El micrófono, solo con la tecla de grabar.
  expect(await streamCount(page)).toBe(0);
  await hands.press('record');
  await guide.says('recording', 'record');
  await page.waitForTimeout(1000);
  await hands.press('record');
  await guide.says('end', null);
  await driver.expectScreen('CAPA 3 · GRABACIÓN');
  await expect(guide.skip).toHaveCount(0);
  await hands.press('play');

  await guide.close.click();
  await expect(guide.panel).toHaveCount(0);
  // Y no vuelve a salir.
  await page.reload();
  await driver.control('main').waitFor();
  await expect(guide.panel).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-guia');
}

test.describe('«Tu primer bucle»', () => {
  test('con el ratón, los cinco pasos; al final se cierra y no vuelve', async ({ page }) => {
    test.setTimeout(60_000);
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    /** Arrastra desde el centro. Rápido mueve más: en un movimiento, tras la pausa, lo justo. */
    const drag = async (id: string, dx: number, dy: number, steps = 8) => {
      await driver.control(id).scrollIntoViewIfNeeded();
      const box = (await driver.control(id).boundingBox())!;
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.waitForTimeout(50);
      await page.mouse.move(x + dx, y + dy, { steps });
      await page.mouse.up();
    };
    const { axis } = PLATE.arm;
    await walk(page, {
      press: (id) => driver.control(id).click(),
      nextItem: () => drag('main', ONE_ITEM_PX, 0, 1),
      lower: () => drag('layer-1', 0, 60),
      slideArm: () => drag('arm', 60 * axis.x, 60 * axis.y),
      leaveMenu: async () => {
        for (let i = 0; i < 3; i++) await driver.control('main').click({ delay: 700 });
      },
    });
  });

  test.describe('en el móvil', () => {
    test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

    test('con el dedo, los cinco pasos', async ({ page }) => {
      test.setTimeout(60_000);
      await instrumentAudio(page);
      const driver = new InstrumentDriver(page);
      await driver.open();
      const cdp = await page.context().newCDPSession(page);
      const swipe = async (id: string, dx: number, dy: number, steps = 8, holdMs = 50) => {
        await driver.control(id).scrollIntoViewIfNeeded();
        const box = (await driver.control(id).boundingBox())!;
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await page.waitForTimeout(holdMs);
        for (let i = 1; i <= steps; i++) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }],
          });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const { axis } = PLATE.arm;
      await walk(page, {
        press: (id) => driver.control(id).tap(),
        nextItem: () => swipe('main', ONE_ITEM_PX, 0, 1),
        lower: () => swipe('layer-1', 0, 60),
        slideArm: () => swipe('arm', 60 * axis.x, 60 * axis.y),
        leaveMenu: async () => {
          for (let i = 0; i < 3; i++) await swipe('main', 0, 0, 0, 700);
        },
      });
    });
  });

  test('con el teclado, los cinco pasos', async ({ page }) => {
    test.setTimeout(60_000);
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    await walk(page, {
      press: (id) => driver.key(id, 'Enter'),
      nextItem: () => driver.key('main', 'ArrowDown'),
      lower: () => driver.key('layer-1', 'Shift+ArrowDown', 2),
      slideArm: () => driver.key('arm', 'Shift+ArrowRight'),
      leaveMenu: () => driver.key('main', 'Escape', 3),
    });
  });

  test('se salta con una pulsación por paso, sin que suene nada, y no vuelve', async ({ page }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    const guide = new Guide(page);
    await guide.says('play-first', 'play');
    // Mirarla no la gasta: al recargar, sigue ahí.
    await page.reload();
    await driver.control('main').waitFor();
    await guide.says('play-first', 'play');
    await guide.skip.focus();
    for (let step = 1; step <= 5; step++) {
      await expect(guide.panel).toContainText(`${step} de 5`);
      await expect(guide.skip).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await guide.says('end-empty', null);
    // «Saltar paso» ya no está: el foco no se pierde.
    await expect(guide.close).toBeFocused();
    await driver.expectScreen('PAUSA');
    expect(await streamCount(page)).toBe(0);
    expect(await outputPeak(page, 300)).toBe(0);
    await page.reload();
    await driver.control('main').waitFor();
    await expect(guide.panel).toHaveCount(0);
  });

  test('se cierra (también con Esc), el foco pasa al control que señalaba, y se relanza desde «Atajos»', async ({
    page,
  }) => {
    await instrumentAudio(page);
    const driver = new InstrumentDriver(page);
    await driver.open();
    const guide = new Guide(page);
    await guide.skip.click();
    await guide.says('open-menu', 'main');
    await page.keyboard.press('Escape');
    await expect(guide.panel).toHaveCount(0);
    await expect(driver.control('main')).toBeFocused();
    await expect(page.locator('[data-guiado]')).toHaveCount(0);
    await page.reload();
    await driver.control('main').waitFor();
    await expect(guide.panel).toHaveCount(0);

    // Otra vez, desde la chuleta: empieza por el principio y el foco pasa a ella.
    const again = page.getByRole('button', { name: FIRST_LOOP_CONTENT.open });
    await page.getByRole('button', { name: 'Atajos' }).click();
    await again.click();
    await expect(page.getByRole('heading', { name: 'Atajos de teclado' })).toBeHidden();
    await expect(guide.panel).toBeFocused();
    await guide.says('play-first', 'play');
    await guide.close.click();
    await expect(driver.control('play')).toBeFocused();
    // Con algo sonando, reproducir ya está hecho: empieza por el sonido.
    await driver.key('play', 'Enter');
    await driver.expectScreen('EN MARCHA');
    await driver.key('main', '?');
    await again.press('Enter');
    await expect(guide.panel).toContainText('2 de 5');
    await guide.says('open-menu', 'main', 2);
  });

  test('en voz: describe el instrumento, y al cambiar se anuncia solo lo que cambia', async ({
    page,
  }) => {
    const driver = new InstrumentDriver(page);
    await driver.open();
    const guide = new Guide(page);
    await guide.says('play-first', 'play');
    const group = page.locator('.instrument');
    await expect(group).toHaveAccessibleDescription(/^Paso 1 de 5\. Pulsa la tecla de reproducir/);
    const cue = guide.panel.locator('.cue');
    await expect(cue).toHaveAttribute('aria-live', 'polite');
    // Al llegar no se mueve el foco a la guía.
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    // Recorriendo el menú, el paso no se repite: solo cambia la frase (y solo si dice otra cosa).
    await guide.skip.click();
    await guide.says('open-menu', 'main');
    await driver.menu(MENU.sound);
    await guide.says('families', 'main');
    await page.evaluate(() => {
      const changes: string[] = [];
      (window as unknown as { __guia: string[] }).__guia = changes;
      new MutationObserver((records) => {
        for (const { target } of records) changes.push((target.textContent ?? '').trim());
      }).observe(document.querySelector('trn-first-loop .cue')!, {
        subtree: true,
        characterData: true,
        childList: true,
      });
    });
    await driver.key('main', 'ArrowDown', 3);
    await guide.says('family', 'main');
    const changes = await page.evaluate(() => (window as unknown as { __guia: string[] }).__guia);
    expect(changes.filter((text) => text.startsWith('Paso'))).toEqual([]);
    // Tres giros y un solo cambio de frase (en sus tres partes).
    expect(changes.length).toBeLessThanOrEqual(3);
  });

  test('sin almacenamiento, sale, se cierra y no da errores', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('Bloqueado', 'SecurityError');
        },
      });
    });
    const driver = new InstrumentDriver(page);
    await driver.open();
    const guide = new Guide(page);
    await guide.says('play-first', 'play');
    await guide.close.click();
    await expect(guide.panel).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('no sale en las capturas (`?captura=1`), salvo con `&guia=1`', async ({ page }) => {
    const driver = new InstrumentDriver(page);
    const guide = new Guide(page);
    await driver.open('/?captura=1');
    await expect(guide.panel).toHaveCount(0);
    await driver.open('/?captura=1&guia=1');
    await guide.says('play-first', 'play');
  });

  for (const [width, height] of [
    [1440, 900],
    [320, 640],
  ] as const) {
    test(`a ${width} px: axe sin violaciones, sin tapar controles y con el espaciado de WCAG 1.4.12`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height });
      const driver = new InstrumentDriver(page);
      await driver.open();
      const guide = new Guide(page);
      await guide.panel.scrollIntoViewIfNeeded();
      await settleReveal(page);
      const axe = async () => {
        const { violations } = await new AxeBuilder({ page })
          .include('#instrumento')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
          .analyze();
        return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join()}`);
      };
      const layout = () =>
        page.evaluate(() => {
          const panel = document.querySelector('trn-first-loop')!.getBoundingClientRect();
          const controls = [...document.querySelectorAll('.instrument [data-control]')];
          const inside = [...document.querySelectorAll<HTMLElement>('trn-first-loop button')];
          return {
            controls: controls.length,
            covered: controls
              .filter((element) => {
                const box = element.getBoundingClientRect();
                return box.bottom > panel.top && box.top < panel.bottom;
              })
              .map((element) => element.getAttribute('data-control')),
            small: inside.filter((b) => Math.min(b.offsetWidth, b.offsetHeight) < 44).length,
            clipped: inside.filter((b) => b.scrollWidth > b.clientWidth + 1).length,
            wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          };
        });
      const fine = { controls: 12, covered: [], small: 0, clipped: 0, wide: false };
      expect(await axe()).toEqual([]);
      expect(await layout()).toEqual(fine);
      for (let i = 0; i < 5; i++) await guide.skip.click();
      await guide.says('end-empty', null);
      expect(await axe()).toEqual([]);
      await page.addStyleTag({
        content: `* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
          p { margin-block-end: 2em !important; }`,
      });
      expect(await layout()).toEqual(fine);
    });
  }
});
