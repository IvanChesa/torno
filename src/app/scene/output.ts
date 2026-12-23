/**
 * Dónde se pinta el 3D y cómo llega al lienzo (PLAN fase 13.b).
 *
 * El MSAA del propio lienzo no se puede quitar una vez creado y, a pantalla completa en una pantalla
 * grande, no cabe en la memoria de §5. Por eso se pinta en un destino propio y de ahí se copia al
 * lienzo. Si el destino tampoco cabe entero, se pinta por franjas: una, se copia; la siguiente, en el
 * mismo sitio, y así hasta arriba. Se ve lo mismo que de una vez y solo ocupa lo de una franja.
 * Cuántas, lo dice `canvasPlan`.
 */
import {
  Camera,
  GLSL3,
  Mesh,
  NoBlending,
  PlaneGeometry,
  RawShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderTarget,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { MSAA_SAMPLES, stripRows } from './quality';

// La franja que se copia, en filas del lienzo y de abajo arriba: la primera, cuántas tiene y cuántas
// hay en total.
const VERTEX = /* glsl */ `
in vec3 position;
uniform ivec3 rows;
void main() {
  float row = float(position.y < 0.0 ? rows.x : rows.x + rows.y);
  gl_Position = vec4(position.x, 2.0 * row / float(rows.z) - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D strip;
uniform ivec3 rows;
out vec4 color;
void main() {
  color = texelFetch(strip, ivec2(gl_FragCoord.xy) - ivec2(0, rows.x), 0);
}`;

/**
 * Un destino que `three` trata como la pantalla: los materiales escriben ya con el *tone mapping* y
 * en sRGB, a 8 bits, y las transparencias se mezclan igual que en el lienzo. Lo hace con los destinos
 * de WebXR, y lo dice esta marca (`WebGLPrograms`, three 0.186). Si otra versión la quitara, saldría
 * de otros colores: lo vigila `e2e/stage.spec.ts`, que los compara con los del póster.
 */
function screenTarget(): WebGLRenderTarget {
  const target = new WebGLRenderTarget(1, 1, {
    samples: MSAA_SAMPLES,
    colorSpace: SRGBColorSpace,
    // Sin que la GPU convierta al leer y al escribir: los valores ya van en sRGB.
    internalFormat: 'RGBA8',
    // La profundidad solo hace falta mientras se pinta.
    resolveDepthBuffer: false,
    storeMultisampledDepthBuffer: false,
  });
  return Object.assign(target, { isXRRenderTarget: true });
}

/** Lo que se ha pintado en un fotograma, sin contar las copias al lienzo. */
export interface Drawn {
  readonly calls: number;
  readonly triangles: number;
}

export class SceneOutput {
  readonly #renderer: WebGLRenderer;
  readonly #target = screenTarget();
  readonly #rows = new Vector3(0, 1, 1);
  readonly #copy = new Mesh(
    new PlaneGeometry(2, 2),
    new RawShaderMaterial({
      name: 'copia al lienzo',
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { strip: { value: this.#target.texture }, rows: { value: this.#rows } },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  readonly #camera = new Camera();
  #strips = 1;

  constructor(renderer: WebGLRenderer) {
    this.#renderer = renderer;
    this.#copy.frustumCulled = false;
  }

  /** En cuántas franjas se pinta. */
  get strips(): number {
    return this.#strips;
  }

  /** Las muestras por píxel que da de verdad la tarjeta (0, con el contexto perdido). */
  get samples(): number {
    const gl = this.#renderer.getContext();
    this.#renderer.setRenderTarget(this.#target);
    const samples = gl.getParameter(gl.SAMPLES) as number | null;
    this.#renderer.setRenderTarget(null);
    return samples ?? 0;
  }

  /** El tamaño del lienzo, en píxeles, y en cuántas franjas se pinta. */
  setSize(width: number, height: number, strips: number): void {
    this.#strips = strips;
    this.#rows.set(0, stripRows(height, strips), height);
    this.#target.setSize(width, this.#rows.y);
  }

  /** Compila la copia al lienzo sin bloquear, para el primer fotograma. */
  async compile(): Promise<void> {
    await this.#renderer.compileAsync(this.#copy, this.#camera);
  }

  /** Pinta la escena en el lienzo. */
  render(scene: Scene, camera: PerspectiveCamera): Drawn {
    const renderer = this.#renderer;
    const { aspect } = camera;
    const { y: strip, z: height } = this.#rows;
    let calls = 0;
    let triangles = 0;
    for (let row = 0; row < height; row += strip) {
      // La cámara ve solo su franja, y `three` se salta las piezas que no caen en ella. Las medidas,
      // en alturas del lienzo y desde arriba.
      if (this.#strips > 1) {
        camera.setViewOffset(aspect, 1, 0, 1 - (row + strip) / height, aspect, strip / height);
      }
      renderer.setRenderTarget(this.#target);
      renderer.render(scene, camera);
      calls += renderer.info.render.calls;
      triangles += renderer.info.render.triangles;
      this.#rows.x = row;
      renderer.setRenderTarget(null);
      // Al copiar, sin borrar las franjas que ya están.
      renderer.autoClear = row === 0;
      renderer.render(this.#copy, this.#camera);
      renderer.autoClear = true;
    }
    if (this.#strips > 1) camera.clearViewOffset();
    return { calls, triangles };
  }

  dispose(): void {
    this.#target.dispose();
    this.#copy.geometry.dispose();
    this.#copy.material.dispose();
  }
}
