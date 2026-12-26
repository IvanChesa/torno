import noche from '../../../images/noche.webp' with { loader: 'file' };
import { siteUrl } from '../../core/site-url';

/** Textos de la sección nocturna de la portada («Marfil», fase 11). Pendientes de revisar. */
export const NIGHT_CONTENT = {
  reviewed: false,
  kicker: 'Haz un poco de sitio',
  /** El titular, una frase por renglón (sin cobalto: va sobre la noche). */
  title: ['Una vuelta más.', 'Y lo dejamos.'],
  text: 'Un sitio para la idea mientras da vueltas. La sesión se guarda sola, en tu equipo.',
  /** Generada con Gemini por Iván a partir de una descripción propia (docs/FUENTES.md). */
  image: {
    src: siteUrl(noche),
    width: 1280,
    height: 800,
    alt: 'Torno sobre una mesa de nogal, de noche, en un estudio casero: la pantalla ámbar encendida y un altavoz al fondo.',
  },
} as const;
