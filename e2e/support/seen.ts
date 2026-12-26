import { expect, type Locator, type Page } from '@playwright/test';

// Lo que se ve de verdad. Para Playwright, un elemento con sitio y sin `visibility: hidden` ya es
// visible, aunque otro lo tape o quede fuera de la pantalla: lo que va detrás de lo que está a pantalla
// completa, por ejemplo.

/** Lo que se ve de algo: si no cabe en la pantalla o si tiene otra cosa encima. */
export const look = (target: Locator): Promise<string> =>
  target.evaluate((element) => {
    const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
    if (width * height === 0) return 'no ocupa nada';
    if (left < -0.5 || top < -0.5 || right > innerWidth + 0.5 || bottom > innerHeight + 0.5) {
      return 'se sale de la pantalla';
    }
    // El centro y cerca de los cuatro lados.
    const points = [
      [0.5, 0.5],
      [0.5, 0.15],
      [0.5, 0.85],
      [0.15, 0.5],
      [0.85, 0.5],
    ] as const;
    const free = points.every(([x, y]) =>
      element.contains(document.elementFromPoint(left + x * width, top + y * height)),
    );
    return free ? 'se ve' : 'está tapado';
  });

/** Espera a que algo se vea entero y sin nada encima. */
export const expectSeen = (target: Locator, what: string): Promise<void> =>
  expect.poll(() => look(target), { message: what }).toBe('se ve');

/** Si un lector de pantalla encuentra ese texto en el árbol de accesibilidad de la página. */
export async function heard(page: Page, text: string): Promise<boolean> {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  await cdp.detach();
  return nodes.some((node) => !node.ignored && String(node.name?.value ?? '').includes(text));
}
