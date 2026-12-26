// El destino en el que se pinta el 3D (`SceneOutput`): que las franjas tapan el lienzo entero, cada
// una con su trozo de la imagen, y que nada se queda en la memoria de vídeo. En Node, con un
// *renderer* que solo apunta lo que se le pide; lo que se ve, en `e2e/stage.spec.ts`.
import {
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  type RawShaderMaterial,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it } from 'vitest';
import { SceneOutput } from './output';

/** Una franja: las filas del lienzo que ocupa y la proyección con la que se ha pintado. */
interface Strip {
  readonly first: number;
  readonly rows: number;
  readonly total: number;
  readonly projection: Matrix4;
  /** Si al copiarla se borra antes el lienzo. */
  readonly clears: boolean;
}

function setup() {
  const scene = new Scene();
  const camera = new PerspectiveCamera(20, 1.25, 0.1, 10);
  let target: WebGLRenderTarget | null = null;
  let copy: Mesh | null = null;
  let current: WebGLRenderTarget | null = null;
  let projection: Matrix4 | null = null;
  const strips: Strip[] = [];
  const renderer = {
    autoClear: true,
    info: { render: { calls: 0, triangles: 0 } },
    setRenderTarget: (next: WebGLRenderTarget | null) => (current = next),
    render(what: Scene | Mesh, from: PerspectiveCamera) {
      if (what === scene) {
        expect(current, 'la escena, en el destino').not.toBeNull();
        expect(this.autoClear, 'el destino, limpio').toBe(true);
        target = current;
        projection = from.projectionMatrix.clone();
        this.info.render = { calls: 10, triangles: 1000 };
        return;
      }
      expect(current, 'la copia, en el lienzo').toBeNull();
      this.info.render = { calls: 1, triangles: 2 };
      copy = what as Mesh;
      const { uniforms } = copy.material as RawShaderMaterial;
      expect(uniforms['strip']!.value, 'copia lo que se acaba de pintar').toBe(target!.texture);
      const { x: first, y: rows, z: total } = uniforms['rows']!.value as Vector3;
      expect([target!.height, target!.samples]).toEqual([rows, 4]);
      strips.push({ first, rows, total, projection: projection!, clears: this.autoClear });
    },
  };
  const output = new SceneOutput(renderer as unknown as WebGLRenderer);
  /** Pinta un fotograma: sus franjas, su destino y lo que ha costado. */
  const frame = () => {
    strips.length = 0;
    const drawn = output.render(scene, camera);
    return { drawn, strips: [...strips], target: target!, copy: copy! };
  };
  return { output, frame, camera };
}

/** A qué altura del lienzo cae un punto (en filas) según la franja en la que se pinta. */
function rowOf(point: Vector3, { first, rows, projection }: Strip): number {
  return first + (0.5 + 0.5 * point.clone().applyMatrix4(projection).y) * rows;
}

describe('SceneOutput', () => {
  it('si cabe, pinta de una vez y con la cámara tal cual', () => {
    const { output, frame, camera } = setup();
    output.setSize(640, 511, 1);
    const { projectionMatrix } = camera.clone();
    const { drawn, strips } = frame();
    expect(output.strips).toBe(1);
    expect(strips).toEqual([
      { first: 0, rows: 511, total: 511, projection: projectionMatrix, clears: true },
    ]);
    expect(drawn, 'sin contar la copia').toEqual({ calls: 10, triangles: 1000 });
  });

  it('por franjas, tapa el lienzo entero sin borrar lo ya copiado', () => {
    const { output, frame } = setup();
    for (const [height, count] of [
      [1514, 3],
      [1769, 5],
      [2360, 30],
    ] as const) {
      output.setSize(1000, height, count);
      const { drawn, strips } = frame();
      expect(output.strips).toBe(count);
      let next = 0;
      for (const { first, rows, total, clears } of strips) {
        expect([first, total, clears]).toEqual([next, height, first === 0]);
        expect(rows % 2, 'pares').toBe(0);
        next += rows;
      }
      expect(next).toBeGreaterThanOrEqual(height);
      expect(strips.length).toBeLessThanOrEqual(count);
      expect(drawn).toEqual({ calls: 10 * strips.length, triangles: 1000 * strips.length });
    }
  });

  it('cada franja enseña su trozo de la imagen, y la cámara se queda como estaba', () => {
    const { output, frame, camera } = setup();
    const { aspect, projectionMatrix } = camera.clone();
    // Un punto cualquiera cae en la misma fila del lienzo en todas las franjas y pintando de una vez.
    const point = new Vector3(0.05, 0.11, -1);
    output.setSize(1000, 1181, 1);
    const [whole] = frame().strips;
    const row = rowOf(point, whole!);
    expect(row).toBeGreaterThan(0);
    expect(row).toBeLessThan(1181);
    for (const count of [2, 7, 16]) {
      output.setSize(1000, 1181, count);
      for (const strip of frame().strips) expect(rowOf(point, strip)).toBeCloseTo(row, 6);
      expect(camera.aspect).toBe(aspect);
      expect(camera.projectionMatrix).toEqual(projectionMatrix);
    }
  });

  it('al cambiar de tamaño, y al final, libera lo de antes', () => {
    const { output, frame } = setup();
    output.setSize(640, 512, 1);
    const { target, copy } = frame();
    let freed = 0;
    target.addEventListener('dispose', () => freed++);
    let copyFreed = 0;
    copy.geometry.addEventListener('dispose', () => copyFreed++);
    (copy.material as RawShaderMaterial).addEventListener('dispose', () => copyFreed++);
    output.setSize(640, 512, 1);
    expect(freed, 'el mismo tamaño').toBe(0);
    output.setSize(2000, 1600, 4);
    expect(freed).toBe(1);
    expect(frame().target, 'el mismo destino, con otro tamaño').toBe(target);
    expect([target.width, target.height]).toEqual([2000, 400]);
    expect(copyFreed).toBe(0);
    output.dispose();
    expect(freed).toBe(2);
    expect(copyFreed, 'la copia al lienzo').toBe(2);
  });
});
