/**
 * Las imágenes de la web (`src/images/`) se importan donde se usan, con el atributo
 * `with { loader: 'file' }`: el build las publica en `media/` con el hash de su contenido en el
 * nombre, y el import vale su URL (`siteUrl()`). Se guardan un año, como el JS, y al volver a
 * renderizar una cambia su nombre: nadie se queda con la anterior (fase 13; antes, `/img/…?v=`).
 */
declare module '*.webp' {
  const url: string;
  export default url;
}

declare module '*.jpg' {
  const url: string;
  export default url;
}
