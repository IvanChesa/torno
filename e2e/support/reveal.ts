import type { Page } from '@playwright/test';

/**
 * Espera a que acabe la aparición escalonada de «Marfil» (fase 11, `core/reveal.ts`): las piezas
 * que entran en la vista suben y se funden en unos 0,7 s. A medio camino, su texto aún no tiene su
 * color del todo, y axe lo mediría así (contraste por debajo de 4,5:1 que no es real). Las
 * animaciones que no acaban (el sello que gira, la flotación) no cuentan: solo las transiciones.
 */
export async function settleReveal(page: Page): Promise<void> {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (animation) => !(animation instanceof CSSTransition) || animation.playState !== 'running',
      ),
  );
}
