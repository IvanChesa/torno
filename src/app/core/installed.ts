/**
 * Si Torno está abierto desde su icono, en su propia ventana (instalado, PLAN fase 13.c): ahí se
 * viene a tocar, y el instrumento no espera a un gesto.
 */
export function isInstalled(win: Window): boolean {
  return win.matchMedia?.('(display-mode: standalone)').matches ?? false;
}
