/**
 * Las etiquetas de los botones de icono (`.toggle__tip`, base.css) salen solas al pasar el puntero o
 * con el foco del teclado. WCAG 1.4.13 pide poder cerrarlas sin mover ni el uno ni el otro, por si
 * tapan algo: Escape las calla (`data-sin-etiqueta` en el botón) hasta que el puntero o el foco
 * vuelvan a entrar. El resto (que aguanten el puntero encima y que no se vayan solas) es CSS.
 *
 * No se queda con la tecla: Escape sigue haciendo lo suyo (salir del menú, de la pantalla completa…).
 */

/** Los botones con la etiqueta a la vista, o a punto: tras un clic, Escape pinta el foco. */
const OPEN = '.toggle--icon:is(:hover, :focus)';
const CLOSED = 'data-sin-etiqueta';

/** Empieza a escuchar. Devuelve la función que lo para. */
export function closeTipsOnEscape(document: Document): () => void {
  const onKey = ({ key }: KeyboardEvent) => {
    if (key !== 'Escape') return;
    for (const button of document.querySelectorAll(OPEN)) {
      button.setAttribute(CLOSED, '');
      const restore = () => button.removeAttribute(CLOSED);
      button.addEventListener('pointerenter', restore, { once: true });
      button.addEventListener('focus', restore, { once: true });
    }
  };
  document.addEventListener('keydown', onKey, true);
  return () => document.removeEventListener('keydown', onKey, true);
}
