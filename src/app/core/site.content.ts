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
    'Torno, un aparato rectangular marfil con un disco negro a la izquierda, un brazo, diales de aluminio y teclas cobalto, sobre fondo crema, con su nombre al lado.',
  legal: { notice: 'Aviso legal', privacy: 'Privacidad', cookies: 'Cookies' },
} as const;
