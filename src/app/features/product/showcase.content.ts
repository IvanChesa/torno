import cenital from '../../../images/cenital.webp' with { loader: 'file' };
import { siteUrl } from '../../core/site-url';

/**
 * Textos de la banda azul de la portada («Marfil», fase 11): el aparato visto desde arriba.
 * Adaptados de la maqueta; pendientes de revisar.
 */
export const SHOWCASE_CONTENT = {
  reviewed: false,
  kicker: 'Un objeto, no un dibujo',
  /** El titular, una frase por renglón; la última, en azul claro. */
  title: ['Bien desde', 'cualquier lado.'],
  /** El texto del sello que gira (decorativo: no llega a los lectores de pantalla). */
  badge: 'Torno · Marfil y cobalto · T—01 ·',
  /** La imagen: un render del motor desde arriba, sobre el azul de la banda (render-poster.mjs). */
  image: {
    src: siteUrl(cenital),
    width: 1024,
    height: 1024,
    alt: 'Torno visto desde arriba sobre el azul: el cuerpo marfil, el disco negro con su etiqueta a la izquierda, el brazo, los cuatro diales numerados delante, el dial grande, la pantalla ámbar y las tres teclas cobalto.',
  },
  caption: [
    'Aluminio marfil · disco negro · teclas cobalto',
    'Gíralo con «Inspeccionar»: se deja mirar desde cualquier lado.',
  ],
} as const;
