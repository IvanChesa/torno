/**
 * Textos del sitio que usa la configuración. Revisados por Iván (05-11); el texto alternativo de la
 * imagen para compartir cambió en la fase 10 (el fondo claro y el modelo nuevo): pendiente de revisar.
 * El rol del autor es el mismo que en ivanchesa.com, en minúscula dentro de la frase (Iván, 03-12).
 */
export const SITE_CONTENT = {
  reviewed: false,
  description: 'Instrumento de bucles de cuatro capas, en 3D, que se toca en el navegador.',
  authorRole: 'desarrollador full stack',
  /** El texto alternativo de la imagen Open Graph (lo que se ve al compartir un enlace). */
  shareImageAlt:
    'Torno, un instrumento de bucles redondo de barro, latón y cerámica, sobre fondo gris claro, con su nombre al lado.',
  legal: { notice: 'Aviso legal', privacy: 'Privacidad', cookies: 'Cookies' },
} as const;
