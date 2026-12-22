/**
 * La aparición escalonada de «Marfil» (fase 11, la maqueta): al llegar a una sección, sus piezas
 * (lo que lleva `data-aparece` en las plantillas) suben y se funden, cada una 70 ms después de la
 * anterior. El estado lo pone aquí el JS, en `data-aparicion` (`oculto` o `visto`), y base.css lo
 * anima; las plantillas solo marcan qué aparece.
 *
 * - Sin JS, todo se ve desde el principio (el HTML prerenderizado no esconde nada).
 * - Lo que ya está a la vista al llegar el JS no se esconde: ni parpadea ni retrasa el LCP.
 * - Con movimiento reducido, con «Pausar movimiento» o en las capturas, no se esconde nada (y si la
 *   pausa llega después, base.css lo enseña todo).
 * - Lo que llega más tarde (otra página, un `@defer`) lo recoge un `MutationObserver` antes de
 *   pintarse.
 */

/** El atributo con el que las plantillas marcan lo que aparece al llegar a ello. */
export const REVEAL_ATTRIBUTE = 'data-aparece';
/** El estado de cada pieza, que pone el JS y anima base.css. */
export const REVEAL_STATE = 'data-aparicion';

const STEP_MS = 70;
const MAX_DELAY_MS = 420;

/** El retraso de la pieza `index` de las que entran a la vez: 70 ms más que la anterior, hasta 420. */
export function revealDelay(index: number): number {
  return Math.min(Math.max(index, 0) * STEP_MS, MAX_DELAY_MS);
}

/**
 * Empieza a vigilar las piezas de `root` (el `main` de la web). Devuelve la función que lo para.
 * Solo en el navegador y solo con movimiento (lo decide quien la llama).
 */
export function startReveal(root: HTMLElement): () => void {
  const view = root.ownerDocument.defaultView;
  if (!view || typeof view.IntersectionObserver !== 'function') return () => undefined;

  const observer = new view.IntersectionObserver(
    (entries) => {
      let index = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const element = entry.target as HTMLElement;
        element.style.setProperty('--reveal-delay', `${revealDelay(index++)}ms`);
        element.setAttribute(REVEAL_STATE, 'visto');
        observer.unobserve(element);
      }
    },
    // Un poco antes del borde de abajo: entra cuando ya se ve, no en cuanto asoma.
    { rootMargin: '0px 0px -8% 0px' },
  );

  const take = (element: Element): void => {
    if (element.hasAttribute(REVEAL_STATE)) return;
    // Lo que ya se ve (o queda por encima) se queda como está.
    if (element.getBoundingClientRect().top < view.innerHeight) {
      element.setAttribute(REVEAL_STATE, 'visto');
      return;
    }
    element.setAttribute(REVEAL_STATE, 'oculto');
    observer.observe(element);
  };

  const scan = (node: Element): void => {
    if (node.hasAttribute(REVEAL_ATTRIBUTE)) take(node);
    for (const element of node.querySelectorAll(`[${REVEAL_ATTRIBUTE}]`)) take(element);
  };

  scan(root);
  const mutations = new view.MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType === 1) scan(node as Element);
      }
    }
  });
  mutations.observe(root, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    mutations.disconnect();
  };
}
