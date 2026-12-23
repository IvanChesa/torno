import { expect, test } from '@playwright/test';
import { audioCalls, instrumentAudio, streamCount } from './support/audio';

// La guía de la portada (PLAN fase 7): «Ver en el instrumento» lleva al control y le pasa el foco,
// y **nunca inicia el audio ni pide el micrófono** (criterio de aceptación). Aquí, con el plato HTML
// (`?sin3d=1`); con el 3D, en stage.spec.ts (la cámara viaja hasta el control).
//
// Desde la fase 11 («Marfil»), los controles son pestañas (un grupo de opciones): cada botón está
// en el panel de su opción, y se ve al elegirla.

const ENTRIES = [
  ['Reproducir y pausar', 'play'],
  ['Grabar', 'record'],
  ['Mezclar las capas', 'layer-0'],
  ['Tempo', 'main'],
  ['El disco', 'disc'],
  ['El brazo', 'arm'],
  ['Ajustes del bucle', 'main'],
  ['Sonidos', 'main'],
  ['Canciones', 'main'],
  ['Sesión', 'main'],
] as const;

test.describe('la guía', () => {
  test('cada entrada lleva al instrumento sin que suene nada ni se pida el micrófono', async ({
    page,
  }) => {
    await instrumentAudio(page);
    await page.goto('/?sin3d=1');
    await expect(page.getByRole('heading', { name: 'Conoce tu instrumento' })).toBeVisible();
    const guide = page.locator('#guia');
    await expect(guide.getByRole('radio')).toHaveCount(ENTRIES.length);
    await expect(guide.locator('button[data-ver]')).toHaveCount(ENTRIES.length);
    // Al principio, la primera opción, con su panel.
    await expect(guide.getByRole('radio', { name: 'Reproducir y pausar' })).toBeChecked();
    await expect(guide.getByRole('button', { name: /^Ver en el instrumento: / })).toHaveCount(1);
    // Sin esperar a que la guía se hidrate: un clic en plena hidratación no llevaba el foco al
    // control (CI de main tras la fusión de la fase 7; revisión del bloque D, #3).
    for (const [title, control] of ENTRIES) {
      await guide.getByRole('radio', { name: title }).check();
      await page
        .getByRole('button', { name: `Ver en el instrumento: ${title.toLowerCase()}` })
        .click();
      await expect(page.locator(`[data-control="${control}"]`)).toBeFocused();
      await expect(page.locator(`[data-control="${control}"]`)).toBeInViewport();
    }
    // Ni un AudioContext, ni un `resume`, ni una pista del micrófono.
    expect(await audioCalls(page)).toEqual([]);
    expect(await streamCount(page)).toBe(0);
  });

  // Revisión del bloque D, #3: una persona puede pulsar mientras la guía se hidrata. Con la CPU
  // frenada (como un móvil lento) la ventana es más ancha; aquí no se espera a nada.
  for (const how of ['clic', 'Intro'] as const) {
    test(`un ${how} en plena hidratación de la guía también lleva el foco al control`, async ({
      page,
    }) => {
      await instrumentAudio(page);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
      await page.goto('/?sin3d=1', { waitUntil: 'commit' });
      // La opción se elige sin JS (y la hidratación no la cambia): su panel, con su botón, a la vista.
      await page.getByRole('radio', { name: 'El disco' }).check();
      const disc = page.getByRole('button', { name: 'Ver en el instrumento: el disco' });
      await disc.scrollIntoViewIfNeeded();
      if (how === 'clic') {
        await disc.click();
      } else {
        await disc.focus();
        await page.keyboard.press('Enter');
      }
      await expect(page.locator('[data-control="disc"]')).toBeFocused({ timeout: 20_000 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      expect(await audioCalls(page)).toEqual([]);
    });
  }

  test('con el teclado: Intro en el botón lleva el foco al control, sin audio', async ({
    page,
  }) => {
    await instrumentAudio(page);
    await page.goto('/?sin3d=1');
    // Sin esperar a que la guía se hidrate (revisión de la fase 7, #2, y del bloque D, #3).
    await page.getByRole('radio', { name: 'Tempo' }).check();
    const tempo = page.getByRole('button', { name: 'Ver en el instrumento: tempo' });
    await tempo.scrollIntoViewIfNeeded();
    await tempo.focus();
    await page.keyboard.press('Enter');
    const main = page.locator('[data-control="main"]');
    await expect(main).toBeFocused();
    expect(await audioCalls(page)).toEqual([]);
  });

  test('las pestañas: con las flechas se cambia de control, y la hidratación no cambia lo elegido', async ({
    page,
  }) => {
    // Con la CPU frenada, para elegir antes de que la guía se hidrate.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
    await page.goto('/?sin3d=1', { waitUntil: 'commit' });
    const guide = page.locator('#guia');
    // Se elige «Grabar» y se baja con la flecha hasta «Mezclar las capas».
    await guide.getByRole('radio', { name: 'Grabar' }).check();
    await page.keyboard.press('ArrowDown');
    const layers = guide.getByRole('radio', { name: 'Mezclar las capas' });
    await expect(layers).toBeChecked();
    await expect(layers).toBeFocused();
    await expect(
      page.getByRole('button', { name: 'Ver en el instrumento: mezclar las capas' }),
    ).toBeVisible();
    // Ya con todo cargado (y la guía hidratada al verse), sigue elegida.
    await page.waitForLoadState('networkidle');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.waitForTimeout(500);
    await expect(layers).toBeChecked();
    await expect(guide.getByRole('radio', { name: 'Reproducir y pausar' })).not.toBeChecked();
  });
});
