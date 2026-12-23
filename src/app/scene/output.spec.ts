// El destino en el que se pinta el 3D (`SceneOutput`): qué suaviza los cantos en cada caso y que nada
// se queda en la memoria de vídeo. En Node, con un *renderer* que solo apunta lo que se le pide; lo
// que se ve, en `e2e/stage.spec.ts`.
import { Camera, Mesh, Scene, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { SceneOutput } from './output';

/** Lo que se pinta y dónde (`null`: en el lienzo). */
interface Painted {
  readonly what: unknown;
  readonly where: WebGLRenderTarget | null;
}

function setup() {
  let where: WebGLRenderTarget | null = null;
  const painted: Painted[] = [];
  const renderer = {
    setRenderTarget: (target: WebGLRenderTarget | null) => (where = target),
    render: (what: unknown) => painted.push({ what, where }),
  };
  const output = new SceneOutput(renderer as unknown as WebGLRenderer);
  const scene = new Scene();
  const camera = new Camera();
  /** Pinta un fotograma y devuelve el destino de la escena y el material de la copia. */
  const frame = () => {
    painted.length = 0;
    output.render(scene, camera);
    output.present();
    const [first, second] = painted as [Painted, Painted];
    expect(painted).toHaveLength(2);
    expect(first.what).toBe(scene);
    expect(second.where, 'la copia, en el lienzo').toBeNull();
    const { material } = second.what as Mesh;
    const { uniforms } = material as unknown as { uniforms: Record<string, { value: unknown }> };
    expect(uniforms['scene']!.value, 'copia lo que se acaba de pintar').toBe(first.where?.texture);
    return { target: first.where!, filter: uniforms['smoothEdges']!.value };
  };
  return { output, frame };
}

/** Cuántas veces se libera algo de `three` (su evento `dispose`). */
function disposals(target: WebGLRenderTarget): () => number {
  let count = 0;
  target.addEventListener('dispose', () => count++);
  return () => count;
}

describe('SceneOutput', () => {
  it('con MSAA copia tal cual; sin él, suaviza el filtro', () => {
    const { output, frame } = setup();
    output.setSize(640, 512, 4);
    expect(output.samples).toBe(4);
    const smooth = frame();
    expect(smooth.filter).toBe(false);
    expect([smooth.target.width, smooth.target.height, smooth.target.samples]).toEqual([
      640, 512, 4,
    ]);

    output.setSize(2000, 1600, 0);
    expect(output.samples).toBe(0);
    const filtered = frame();
    expect(filtered.filter).toBe(true);
    expect([filtered.target.width, filtered.target.height, filtered.target.samples]).toEqual([
      2000, 1600, 0,
    ]);
  });

  it('al cambiar de tamaño o de suavizado, y al final, libera lo de antes', () => {
    const { output, frame } = setup();
    output.setSize(640, 512, 4);
    const { target } = frame();
    const freed = disposals(target);
    output.setSize(640, 512, 4);
    expect(freed(), 'el mismo tamaño').toBe(0);
    output.setSize(800, 640, 4);
    expect(frame().target, 'el mismo destino, con otro tamaño').toBe(target);
    expect(freed()).toBe(1);
    // Las muestras no se pueden cambiar: es otro destino.
    output.setSize(800, 640, 0);
    const other = frame().target;
    expect(other).not.toBe(target);
    expect(freed()).toBe(2);
    const freedOther = disposals(other);
    output.dispose();
    expect(freedOther()).toBe(1);
  });
});
