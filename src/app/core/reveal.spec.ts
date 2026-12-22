import { REVEAL_ATTRIBUTE, REVEAL_STATE, revealDelay, startReveal } from './reveal';

/** Un IntersectionObserver de mentira: guarda lo que vigila y deja disparar su aviso a mano. */
class FakeObserver {
  static last: FakeObserver | null = null;
  readonly watched = new Set<Element>();

  constructor(readonly callback: IntersectionObserverCallback) {
    FakeObserver.last = this;
  }

  observe(element: Element): void {
    this.watched.add(element);
  }

  unobserve(element: Element): void {
    this.watched.delete(element);
  }

  disconnect(): void {
    this.watched.clear();
  }

  /** Avisa de que `elements` entran en la vista, en ese orden. */
  enter(...elements: Element[]): void {
    const entries = elements.map(
      (target) => ({ target, isIntersecting: true }) as unknown as IntersectionObserverEntry,
    );
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

/** Una pieza que aparece, a `top` píxeles del borde de arriba de la ventana. */
function piece(parent: HTMLElement, top: number): HTMLElement {
  const element = document.createElement('p');
  element.setAttribute(REVEAL_ATTRIBUTE, '');
  element.getBoundingClientRect = () => ({ top }) as DOMRect;
  parent.append(element);
  return element;
}

describe('la aparición escalonada', () => {
  const original = globalThis.IntersectionObserver;
  let root: HTMLElement;

  beforeEach(() => {
    globalThis.IntersectionObserver = FakeObserver as unknown as typeof IntersectionObserver;
    root = document.createElement('main');
    document.body.append(root);
  });

  afterEach(() => {
    globalThis.IntersectionObserver = original;
    FakeObserver.last = null;
    root.remove();
  });

  it('cada pieza, 70 ms después de la anterior y como mucho 420 ms', () => {
    expect([0, 1, 2, 6, 7, 30].map(revealDelay)).toEqual([0, 70, 140, 420, 420, 420]);
    expect(revealDelay(-1)).toBe(0);
  });

  it('no esconde lo que ya se ve; lo de más abajo espera a verse', () => {
    const near = piece(root, 120);
    const far = piece(root, window.innerHeight + 400);
    const stop = startReveal(root);
    expect(near.getAttribute(REVEAL_STATE)).toBe('visto');
    expect(far.getAttribute(REVEAL_STATE)).toBe('oculto');
    expect(FakeObserver.last?.watched.has(far)).toBe(true);
    expect(FakeObserver.last?.watched.has(near)).toBe(false);
    stop();
  });

  it('al verse, aparecen escalonadas y se dejan de vigilar', () => {
    const first = piece(root, window.innerHeight + 100);
    const second = piece(root, window.innerHeight + 200);
    const stop = startReveal(root);
    FakeObserver.last?.enter(first, second);
    expect(first.getAttribute(REVEAL_STATE)).toBe('visto');
    expect(second.getAttribute(REVEAL_STATE)).toBe('visto');
    expect(first.style.getPropertyValue('--reveal-delay')).toBe('0ms');
    expect(second.style.getPropertyValue('--reveal-delay')).toBe('70ms');
    expect(FakeObserver.last?.watched.size).toBe(0);
    stop();
  });

  it('recoge lo que llega más tarde (un @defer o una página nueva)', async () => {
    const stop = startReveal(root);
    const later = piece(root, window.innerHeight + 300);
    // El MutationObserver avisa en una microtarea.
    await Promise.resolve();
    expect(later.getAttribute(REVEAL_STATE)).toBe('oculto');
    expect(FakeObserver.last?.watched.has(later)).toBe(true);
    stop();
  });

  it('sin IntersectionObserver no esconde nada', () => {
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
    const far = piece(root, window.innerHeight + 400);
    const stop = startReveal(root);
    expect(far.hasAttribute(REVEAL_STATE)).toBe(false);
    stop();
  });
});
