import { expect, type Locator, type Page } from '@playwright/test';

interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * La etiqueta de un botón de icono (WCAG 1.4.13), con el puntero: sale al pasar, no tapa ningún otro
 * botón ni enlace (el puntero se quedaría en ella), aguanta que el puntero vaya a ella por el camino
 * más corto, Escape la cierra sin moverlo y vuelve a salir al volver al botón.
 */
export async function expectTipBehaves(
  page: Page,
  button: Locator,
  tip: Locator,
  where: string,
): Promise<void> {
  await page.mouse.move(2, 700);
  await expect(tip, where).toBeHidden();
  const from = center((await button.boundingBox())!);
  await page.mouse.move(from.x, from.y);
  await expect(tip, where).toHaveCSS('opacity', '1');
  const box = (await tip.boundingBox())!;
  const covered = await button.evaluate(
    (own, { x, y, width, height }) =>
      [...document.querySelectorAll('a, button')]
        .filter((other) => other !== own && other.checkVisibility())
        .filter((other) => {
          const { left, right, top, bottom } = other.getBoundingClientRect();
          return left < x + width && right > x && top < y + height && bottom > y;
        })
        .map((other) => other.textContent!.trim()),
    box,
  );
  expect(covered, `${where}, tapado por la etiqueta`).toEqual([]);
  const near = {
    x: clamp(from.x, box.x + 2, box.x + box.width - 2),
    y: clamp(from.y, box.y + 2, box.y + box.height - 2),
  };
  // Despacio: si por el camino se perdiera el botón, a la etiqueta le daría tiempo a irse.
  await drift(page, from, near);
  await drift(page, near, center(box));
  await page.waitForTimeout(700);
  await expect(tip, `${where}, con el puntero encima`).toHaveCSS('opacity', '1');
  await page.keyboard.press('Escape');
  await expect(tip, `${where}, tras Escape`).toBeHidden();
  await page.mouse.move(2, 700);
  await page.mouse.move(from.x, from.y);
  await expect(tip, `${where}, al volver`).toBeVisible();
}

async function drift(page: Page, from: Point, to: Point): Promise<void> {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 4);
  for (let step = 1; step <= steps; step++) {
    await page.mouse.move(
      from.x + ((to.x - from.x) * step) / steps,
      from.y + ((to.y - from.y) * step) / steps,
    );
    await page.waitForTimeout(20);
  }
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

function center(box: Point & { readonly width: number; readonly height: number }): Point {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
