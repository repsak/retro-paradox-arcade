import { describe, it, expect } from './runner.js';
import { hashSeed, makeRng, randInt, sampleWithoutReplacement } from '../src/core/rng.js';

describe('core/rng', () => {
  it('makeRng детерминирован при повторных вызовах', () => {
    const a = makeRng('abc');
    const b = makeRng('abc');
    const seqA = Array.from({ length: 50 }, () => a());
    const seqB = Array.from({ length: 50 }, () => b());
    expect(seqA).toEqual(seqB);
  });

  it('все значения rng() лежат в [0, 1)', () => {
    const rng = makeRng('range-check');
    for (let i = 0; i < 10000; i++) {
      const v = rng();
      expect(v >= 0 && v < 1).toBe(true);
    }
  });

  it('разные seed расходятся в первых 10 значениях', () => {
    const a = makeRng('a');
    const b = makeRng('b');
    const seqA = Array.from({ length: 10 }, () => a());
    const seqB = Array.from({ length: 10 }, () => b());
    expect(JSON.stringify(seqA) === JSON.stringify(seqB)).toBe(false);
  });

  it('hashSeed стабилен: hashSeed("1337") — фиксированная константа', () => {
    expect(hashSeed('1337')).toBe(2762716116);
    expect(hashSeed('1337')).toBe(hashSeed('1337'));
  });

  it.slow('randInt(rng, 3) без смещения на 10⁶ вызовов', () => {
    const rng = makeRng('bias-check');
    const counts = [0, 0, 0];
    for (let i = 0; i < 1_000_000; i++) counts[randInt(rng, 3)]++;
    for (const c of counts) {
      const ratio = c / 1_000_000;
      expect(ratio >= 0.3323 && ratio <= 0.3343).toBe(true);
    }
  });

  it('randInt никогда не возвращает maxExclusive', () => {
    const rng = makeRng('bounds-check');
    for (let i = 0; i < 100000; i++) {
      expect(randInt(rng, 7) < 7).toBe(true);
    }
  });

  it('sampleWithoutReplacement: ровно m различных значений в [0, n)', () => {
    const rng = makeRng('sample-check');
    const result = sampleWithoutReplacement(rng, 100, 20);
    expect(result.length).toBe(20);
    expect(new Set(result).size).toBe(20);
    for (const v of result) {
      expect(v >= 0 && v < 100).toBe(true);
    }
  });

  it('одинаковый seed в основном потоке и в воркере совпадает', async () => {
    const main = makeRng('worker-parity');
    const mainSeq = Array.from({ length: 10 }, () => main());

    const workerCode = `
      import { makeRng } from '${new URL('../src/core/rng.js', import.meta.url).href}';
      const rng = makeRng('worker-parity');
      const seq = Array.from({ length: 10 }, () => rng());
      self.postMessage(seq);
    `;
    const blob = new Blob([workerCode], { type: 'text/javascript' });
    const worker = new Worker(URL.createObjectURL(blob), { type: 'module' });

    const workerSeq = await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = reject;
    });
    worker.terminate();

    expect(workerSeq).toEqual(mainSeq);
  });
});
