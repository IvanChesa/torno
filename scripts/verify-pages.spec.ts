// Las vueltas de la comprobación del despliegue (scripts/verify-pages.mjs, `--esperar`). La
// comprobación en sí, y la orden entera con un despliegue a medio llegar, van en e2e/headers.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyUntil } from './verify-pages.mjs';

const check = (ok: boolean) => ({ name: 'la 404', ok, detail: '' });

describe('la comprobación del despliegue, vuelta a vuelta', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Repite `seconds` como mucho una comprobación que falla las `late` primeras vueltas. */
  async function run(late: number, seconds: number) {
    let calls = 0;
    const start = Date.now();
    const result = verifyUntil(
      () => Promise.resolve([check(true), check(++calls > late)]),
      start + seconds * 1000,
    );
    await vi.runAllTimersAsync();
    const { checks, round } = await result;
    return { round, passed: checks.every((item) => item.ok), seconds: (Date.now() - start) / 1000 };
  }

  it('si todo va bien, una vuelta y sin esperar', async () => {
    expect(await run(0, 120)).toEqual({ round: 1, passed: true, seconds: 0 });
  });

  it('si algo falla, repite hasta que va bien', async () => {
    expect(await run(2, 120)).toEqual({ round: 3, passed: true, seconds: 10 });
  });

  it('si no se arregla, se rinde al pasar el plazo, con la última vuelta', async () => {
    expect(await run(Infinity, 120)).toEqual({ round: 25, passed: false, seconds: 120 });
  });

  it('sin `--esperar`, una sola vuelta aunque falle', async () => {
    expect(await run(1, 0)).toEqual({ round: 1, passed: false, seconds: 0 });
  });

  it('un corte de red es otra vuelta fallida, y si no vuelve, el error', async () => {
    const verify = vi.fn(() => Promise.reject(new Error('fetch failed')));
    const lost = expect(verifyUntil(verify, Date.now() + 10_000)).rejects.toThrow('fetch failed');
    await vi.runAllTimersAsync();
    await lost;
    expect(verify).toHaveBeenCalledTimes(3);

    const back = verifyUntil(
      vi
        .fn(() => Promise.resolve([check(true)]))
        .mockImplementationOnce(() => Promise.reject(new Error('fetch failed'))),
      Date.now() + 10_000,
    );
    await vi.runAllTimersAsync();
    expect((await back).round).toBe(2);
  });
});
