/**
 * La URL en el sitio de un archivo importado con `with { loader: 'file' }` (las imágenes de
 * `src/images/`): el build lo publica en `media/`, con el hash de su contenido en el nombre, y el
 * import vale su ruta relativa (`./media/…`). Desde la raíz vale igual en cualquier página, en la
 * precarga del póster y en la imagen para compartir.
 */
export function siteUrl(file: string): string {
  return file.replace(/^\.?\/?/, '/');
}
