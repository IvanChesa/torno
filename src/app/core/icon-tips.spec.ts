import { closeTipsOnEscape } from './icon-tips';

describe('closeTipsOnEscape: las etiquetas de los iconos se cierran con Escape (WCAG 1.4.13)', () => {
  let stop: () => void;
  let icon: HTMLButtonElement;
  let other: HTMLButtonElement;
  const press = (key: string, target: EventTarget = document.body) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const closed = (button: HTMLButtonElement) => button.hasAttribute('data-sin-etiqueta');

  beforeEach(() => {
    document.body.innerHTML = `
      <button class="toggle toggle--icon"><span class="toggle__tip">Atajos</span></button>
      <button class="toggle toggle--icon"><span class="toggle__tip">Pantalla completa</span></button>`;
    [icon, other] = document.querySelectorAll('button') as unknown as [
      HTMLButtonElement,
      HTMLButtonElement,
    ];
    stop = closeTipsOnEscape(document);
  });

  afterEach(() => {
    stop();
    document.body.innerHTML = '';
  });

  it('calla la del botón con el foco, sin moverlo, y ninguna otra', () => {
    icon.focus();
    press('a', icon);
    expect(closed(icon)).toBe(false);
    press('Escape', icon);
    expect(closed(icon)).toBe(true);
    expect(closed(other)).toBe(false);
    expect(document.activeElement).toBe(icon);
  });

  it('vuelve a salir cuando el foco o el puntero entran otra vez', () => {
    icon.focus();
    press('Escape', icon);
    icon.blur();
    expect(closed(icon)).toBe(true);
    icon.focus();
    expect(closed(icon)).toBe(false);

    press('Escape', icon);
    icon.dispatchEvent(new Event('pointerenter'));
    expect(closed(icon)).toBe(false);
  });

  it('no se queda con la tecla: el instrumento la recibe igual, aunque él la pare', () => {
    const heard: string[] = [];
    icon.addEventListener('keydown', (event) => {
      heard.push(event.key);
      event.stopPropagation();
    });
    icon.focus();
    press('Escape', icon);
    expect(heard).toEqual(['Escape']);
    expect(closed(icon)).toBe(true);
  });
});
