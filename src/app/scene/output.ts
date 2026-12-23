/**
 * Dónde se pinta el 3D y cómo llega al lienzo (PLAN fase 13.b).
 *
 * El MSAA del propio lienzo no se puede quitar una vez creado y, a pantalla completa en una pantalla
 * grande, no cabe en la memoria de §5. Por eso se pinta en un destino propio, con las muestras que
 * diga `canvasPlan`, y de ahí se copia al lienzo:
 * - con MSAA, tal cual: sale lo mismo que con el del lienzo;
 * - sin él, con un filtro que suaviza los cantos: el algoritmo de FXAA 3.11 (T. Lottes), con código
 *   propio. Busca los bordes por su luminancia, sigue cada uno hasta sus dos extremos y desplaza el
 *   píxel hacia el otro lado lo que le toque.
 */
import {
  BufferGeometry,
  Camera,
  Float32BufferAttribute,
  GLSL3,
  Mesh,
  NoBlending,
  RawShaderMaterial,
  SRGBColorSpace,
  WebGLRenderTarget,
  type Scene,
  type WebGLRenderer,
} from 'three';

const VERTEX = /* glsl */ `
in vec3 position;
void main() {
  gl_Position = vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D scene;
uniform bool smoothEdges;
out vec4 color;

// Lo que se avanza en cada paso al seguir un borde, en píxeles.
const float STEPS[8] = float[8](1.0, 1.5, 2.0, 2.0, 2.0, 2.0, 4.0, 8.0);
// Lo que se suavizan los detalles más finos que un píxel (de 0 a 1).
const float SUBPIXEL = 0.5;

// Sobre blanco: fuera del aparato el lienzo es transparente y se ve la página, que es clara.
float luma(vec4 texel) {
  return dot(texel.rgb, vec3(0.2126, 0.7152, 0.0722)) + 1.0 - texel.a;
}
float lumaAt(vec2 uv) {
  return luma(textureLod(scene, uv, 0.0));
}

vec4 withSmoothEdges(vec2 uv, vec2 texel, vec4 center) {
  float m = luma(center);
  float n = lumaAt(uv + vec2(0.0, texel.y));
  float s = lumaAt(uv - vec2(0.0, texel.y));
  float e = lumaAt(uv + vec2(texel.x, 0.0));
  float w = lumaAt(uv - vec2(texel.x, 0.0));
  float high = max(m, max(max(n, s), max(e, w)));
  float range = high - min(m, min(min(n, s), min(e, w)));
  if (range < max(0.03, high * 0.125)) return center;

  float ne = lumaAt(uv + texel);
  float sw = lumaAt(uv - texel);
  float nw = lumaAt(uv + vec2(-texel.x, texel.y));
  float se = lumaAt(uv + vec2(texel.x, -texel.y));
  bool horizontal =
    abs(nw + sw - 2.0 * w) + 2.0 * abs(n + s - 2.0 * m) + abs(ne + se - 2.0 * e) >=
    abs(nw + ne - 2.0 * n) + 2.0 * abs(w + e - 2.0 * m) + abs(sw + se - 2.0 * s);
  vec2 along = horizontal ? vec2(texel.x, 0.0) : vec2(0.0, texel.y);
  vec2 across = horizontal ? vec2(0.0, texel.y) : vec2(texel.x, 0.0);

  // El lado del borde (el que más contrasta) y la luminancia entre los dos píxeles.
  float before = horizontal ? s : w;
  float after = horizontal ? n : e;
  bool backwards = abs(before - m) >= abs(after - m);
  float other = backwards ? before : after;
  if (backwards) across = -across;
  float gradient = 0.25 * abs(other - m);
  float edge = 0.5 * (other + m);

  // Hasta dónde llega el borde a cada lado.
  vec2 start = uv + 0.5 * across;
  vec2 reach = vec2(0.0);
  vec2 ends = vec2(0.0);
  bvec2 found = bvec2(false);
  for (int i = 0; i < 8 && !all(found); i++) {
    if (!found.x) {
      reach.x += STEPS[i];
      ends.x = lumaAt(start - along * reach.x) - edge;
      found.x = abs(ends.x) >= gradient;
    }
    if (!found.y) {
      reach.y += STEPS[i];
      ends.y = lumaAt(start + along * reach.y) - edge;
      found.y = abs(ends.y) >= gradient;
    }
  }
  bool first = reach.x < reach.y;
  bool turns = ((first ? ends.x : ends.y) < 0.0) != (m < edge);
  float shift = turns ? 0.5 - min(reach.x, reach.y) / (reach.x + reach.y) : 0.0;

  float average = (2.0 * (n + s + e + w) + ne + nw + se + sw) / 12.0;
  float thin = smoothstep(0.0, 1.0, abs(average - m) / range);
  return textureLod(scene, uv + across * max(shift, SUBPIXEL * thin * thin), 0.0);
}

void main() {
  color = texelFetch(scene, ivec2(gl_FragCoord.xy), 0);
  if (smoothEdges) {
    vec2 texel = 1.0 / vec2(textureSize(scene, 0));
    color = withSmoothEdges(gl_FragCoord.xy * texel, texel, color);
  }
}`;

/**
 * Un destino que `three` trata como la pantalla: los materiales escriben ya con el *tone mapping* y
 * en sRGB, a 8 bits, y las transparencias se mezclan igual que en el lienzo. Lo hace con los destinos
 * de WebXR, y lo dice esta marca (`WebGLPrograms`, three 0.186). Si otra versión la quitara, saldría
 * de otros colores: lo vigila `e2e/stage.spec.ts`, que los compara con los del póster.
 */
function screenTarget(samples: number): WebGLRenderTarget {
  const target = new WebGLRenderTarget(1, 1, {
    samples,
    colorSpace: SRGBColorSpace,
    // Sin que la GPU convierta al leer y al escribir: los valores ya van en sRGB.
    internalFormat: 'RGBA8',
    // La profundidad solo hace falta mientras se pinta.
    resolveDepthBuffer: false,
    storeMultisampledDepthBuffer: false,
  });
  return Object.assign(target, { isXRRenderTarget: true });
}

export class SceneOutput {
  readonly #renderer: WebGLRenderer;
  readonly #material = new RawShaderMaterial({
    name: 'copia al lienzo',
    glslVersion: GLSL3,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { scene: { value: null }, smoothEdges: { value: false } },
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  /** Un triángulo que tapa el lienzo entero. */
  readonly #quad = new Mesh(new BufferGeometry(), this.#material);
  readonly #camera = new Camera();
  #target: WebGLRenderTarget | null = null;

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer;
    this.#quad.geometry.setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    this.#quad.frustumCulled = false;
  }

  /** Las muestras del MSAA de ahora (`0`: sin él, con el filtro). */
  get samples(): number {
    return this.#target?.samples ?? 0;
  }

  /** El tamaño en píxeles del lienzo y las muestras del MSAA (`0`: con el filtro). */
  setSize(width: number, height: number, samples: number): void {
    if (this.#target && this.#target.samples !== samples) {
      this.#target.dispose();
      this.#target = null;
    }
    this.#target ??= screenTarget(samples);
    this.#target.setSize(width, height);
    this.#material.uniforms['scene']!.value = this.#target.texture;
    this.#material.uniforms['smoothEdges']!.value = samples === 0;
  }

  /** Compila la copia al lienzo sin bloquear, para el primer fotograma. */
  async compile(): Promise<void> {
    await this.#renderer.compileAsync(this.#quad, this.#camera);
  }

  /** Pinta la escena en su destino. Después, `present()`. */
  render(scene: Scene, camera: Camera): void {
    this.#renderer.setRenderTarget(this.#target);
    this.#renderer.render(scene, camera);
  }

  /** Lo pintado, al lienzo. */
  present(): void {
    this.#renderer.setRenderTarget(null);
    this.#renderer.render(this.#quad, this.#camera);
  }

  dispose(): void {
    this.#target?.dispose();
    this.#quad.geometry.dispose();
    this.#material.dispose();
  }
}
