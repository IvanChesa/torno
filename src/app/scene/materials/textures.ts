/**
 * Las texturas del aparato (PLAN §4.6): las procedurales de datos (el grano del lacado, los surcos
 * del vinilo y el moleteado, sin DOM) y las de canvas (rótulos de las teclas y sombra de contacto),
 * que se pintan una vez, en el navegador. La pantalla y la cubierta impresa tienen su propio módulo.
 */
import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import { rad } from '../model/geometry';
import { PALETTE } from './palette';
import { ceramicMaps, grooveMaps, knurlNormal } from './procedural';

/** La letra de la pantalla y de lo impreso: la de los rótulos de la web (fase 11). */
export const MONO = '"IBM Plex Mono", ui-monospace, Consolas, monospace';

/** Una textura de datos RGBA lineal que se repite en mosaico, con mipmaps. */
function tiled(data: Uint8Array, width: number, height: number, name: string): DataTexture {
  const texture = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  texture.name = name;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export interface CoatTextures {
  readonly roughness: DataTexture;
  readonly normal: DataTexture;
}

/**
 * El lacado del aluminio: el grano de la cerámica de las fases 5–10 (en la rugosidad y en el
 * relieve), que con poca fuerza en el material es la piel de naranja de la pintura en polvo.
 */
export function ceramicTextures(size: number): CoatTextures {
  const maps = ceramicMaps(size);
  return {
    roughness: tiled(maps.roughness, size, size, 'lacado: rugosidad'),
    normal: tiled(maps.normal, size, size, 'lacado: grano'),
  };
}

export interface GrooveTextures {
  readonly color: DataTexture;
  readonly roughness: DataTexture;
}

/**
 * Los surcos del vinilo, a lo largo del radio (v), iguales alrededor (u): 2048 texeles en unos
 * 90 mm, para que de cerca se vean los anillos finos (de lejos, los mipmaps los funden).
 */
export function grooveTextures(): GrooveTextures {
  const size = 2048;
  const maps = grooveMaps(size);
  const color = tiled(maps.color, 1, size, 'vinilo: surcos');
  color.colorSpace = SRGBColorSpace;
  const roughness = tiled(maps.roughness, 1, size, 'vinilo: rugosidad');
  // El disco se ve tumbado: con filtrado anisótropo, los anillos no se emborronan a lo hondo.
  color.anisotropy = 8;
  roughness.anisotropy = 8;
  return { color, roughness };
}

/** El moleteado del faldón de los diales y del canto de la rueda (una estría por repetición). */
export function knurlTexture(): DataTexture {
  const width = 32;
  return tiled(knurlNormal(width), width, 2, 'moleteado');
}

export function canvas(
  width: number,
  height: number,
): {
  element: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
} {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d');
  if (!context) throw new Error('Sin canvas 2D');
  return { element, context };
}

export function canvasTexture(
  element: HTMLCanvasElement,
  name: string,
  color = true,
): CanvasTexture {
  const result = new CanvasTexture(element);
  result.name = name;
  if (color) result.colorSpace = SRGBColorSpace;
  return result;
}

/** Espera a que la fuente de la pantalla y de la cubierta esté cargada (si no, pintaría con otra). */
export async function loadScreenFont(): Promise<void> {
  try {
    await document.fonts.load(`500 64px ${MONO}`);
  } catch {
    // Sin la fuente, el canvas usa la de reserva: se ve igual de bien.
  }
}

export type LabelIcon = 'play' | 'record' | 'undo' | 'standby';

/**
 * El rótulo de una tecla: su icono en crema sobre transparente (las teclas son cobalto). El del
 * reposo, en la tinta del aparato: va en un botón de aluminio.
 */
export function labelTexture(icon: LabelIcon): CanvasTexture {
  const size = 256;
  const { element, context } = canvas(size, size);
  const ink = icon === 'standby' ? PALETTE.recess : PALETTE.keyInk;
  context.fillStyle = ink;
  context.strokeStyle = ink;
  context.lineWidth = 22;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  const c = size / 2;
  switch (icon) {
    case 'play':
      context.beginPath();
      context.moveTo(c - 52, c - 70);
      context.lineTo(c + 74, c);
      context.lineTo(c - 52, c + 70);
      context.closePath();
      context.fill();
      break;
    case 'record':
      context.beginPath();
      context.arc(c, c, 62, 0, 2 * Math.PI);
      context.fill();
      break;
    case 'undo':
      context.beginPath();
      context.arc(c + 6, c + 14, 62, rad(200), rad(110));
      context.stroke();
      context.beginPath();
      context.moveTo(c - 92, c - 40);
      context.lineTo(c - 56, c + 8);
      context.lineTo(c - 12, c - 28);
      context.stroke();
      break;
    case 'standby':
      context.lineWidth = 26;
      context.beginPath();
      context.arc(c, c + 10, 72, rad(-55), rad(235));
      context.stroke();
      context.beginPath();
      context.moveTo(c, c - 92);
      context.lineTo(c, c - 8);
      context.stroke();
      break;
  }
  return canvasTexture(element, `rótulo ${icon}`);
}

/**
 * La sombra de contacto: el rectángulo redondeado del aparato, emborronado, pintado una vez. Densa
 * bajo el zócalo y desvanecida del todo antes del borde del plano (alfa 0), para que el lienzo no la
 * corte en recto. `width` y `depth` son las del aparato y `margin`, lo que se extiende la sombra a
 * cada lado, todo en mm: el plano mide (`width` + 2 `margin`) × (`depth` + 2 `margin`).
 */
export function contactShadowTexture(width: number, depth: number, margin: number): CanvasTexture {
  const scale = 1.2;
  const w = Math.round((width + 2 * margin) * scale);
  const h = Math.round((depth + 2 * margin) * scale);
  const { element, context } = canvas(w, h);
  const blob = (inset: number, blur: number, alpha: number) => {
    // La sombra de un rectángulo dibujado fuera del lienzo, para pintar solo su borrón.
    const offset = w + h;
    context.shadowColor = `rgba(0, 0, 0, ${alpha})`;
    context.shadowBlur = blur * scale;
    context.shadowOffsetX = offset;
    context.fillStyle = '#000';
    context.beginPath();
    context.roundRect(
      (margin + inset) * scale - offset,
      (margin + inset) * scale,
      (width - 2 * inset) * scale,
      (depth - 2 * inset) * scale,
      24 * scale,
    );
    context.fill();
  };
  // Un halo ancho y suave, y el contacto, oscuro y corto, bajo las patas y el zócalo.
  blob(4, margin * 0.9, 0.32);
  blob(14, 10, 0.5);
  return canvasTexture(element, 'sombra de contacto');
}
