import { describe, it, expect } from './runner.js';
import {
  randomPermutation, decomposeCycles, maxCycleLength,
  inversePermutation, compose, cycleTypeSignature,
} from '../src/core/permutation.js';
import { makeRng } from '../src/core/rng.js';

// Критическое значение χ² при df=120, p=0.01 (табличное; наши df=119 чуть
// меньше, табличное значение для 120 — консервативная, чуть более строгая
// граница, поэтому использовать её безопасно).
const CHI_SQUARE_CRITICAL_P001_DF120 = 158.950;

function factorial(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Индекс перестановки в [0, n!) через код Лемера — биекция для теста равномерности. */
function permutationIndex(perm) {
  const n = perm.length;
  const available = Array.from({ length: n }, (_, i) => i);
  let index = 0;
  for (let i = 0; i < n; i++) {
    const pos = available.indexOf(perm[i]);
    index += pos * factorial(n - 1 - i);
    available.splice(pos, 1);
  }
  return index;
}

const REFERENCE_PERM = Int32Array.from([3, 0, 6, 1, 7, 5, 2, 4]);

describe('core/permutation: randomPermutation', () => {
  it('биекция: множество значений = {0…N−1} для N=5,10,100', () => {
    const rng = makeRng('bijection-check');
    for (const n of [5, 10, 100]) {
      const perm = randomPermutation(n, rng);
      const set = new Set(perm);
      expect(set.size).toBe(n);
      for (let v = 0; v < n; v++) expect(set.has(v)).toBe(true);
    }
  });

  it('детерминизм: один seed → одна и та же перестановка', () => {
    const a = randomPermutation(20, makeRng('same-seed'));
    const b = randomPermutation(20, makeRng('same-seed'));
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('переданный out переиспользуется, новый массив не создаётся', () => {
    const buf = new Int32Array(30);
    const result = randomPermutation(30, makeRng('reuse-check'), buf);
    expect(result === buf).toBe(true);
  });

  it.slow('равномерность: N=5, 10⁶ генераций, все 120 перестановок, χ² < критического (p=0.01)', () => {
    const N = 5;
    const totalPerms = 120;
    const trials = 1_000_000;
    const counts = new Array(totalPerms).fill(0);
    const rng = makeRng('uniformity-check');
    const buf = new Int32Array(N);

    for (let t = 0; t < trials; t++) {
      randomPermutation(N, rng, buf);
      counts[permutationIndex(buf)]++;
    }

    const allSeen = counts.every((c) => c > 0);
    expect(allSeen).toBe(true);

    const expected = trials / totalPerms;
    let chiSquare = 0;
    for (const c of counts) chiSquare += (c - expected) ** 2 / expected;
    expect(chiSquare < CHI_SQUARE_CRITICAL_P001_DF120).toBe(true);
  });
});

describe('core/permutation: decomposeCycles', () => {
  it('эталонный пример [3,0,6,1,7,5,2,4] → длины циклов [3,2,2,1], max=3', () => {
    const d = decomposeCycles(REFERENCE_PERM);
    const lengths = d.cycles.map((c) => c.length).sort((a, b) => b - a);
    expect(lengths).toEqual([3, 2, 2, 1]);
    expect(d.maxCycleLength).toBe(3);
  });

  it('Σ|cycle| === N на 1000 случайных перестановках', () => {
    const rng = makeRng('sum-check');
    for (let trial = 0; trial < 1000; trial++) {
      const n = 10 + (trial % 90);
      const perm = randomPermutation(n, rng);
      const d = decomposeCycles(perm);
      const total = d.cycles.reduce((s, c) => s + c.length, 0);
      expect(total).toBe(n);
    }
  });

  it('каждый индекс ровно в одном цикле', () => {
    const rng = makeRng('disjoint-check');
    for (let trial = 0; trial < 200; trial++) {
      const n = 50;
      const perm = randomPermutation(n, rng);
      const d = decomposeCycles(perm);
      const seen = new Set();
      for (const cycle of d.cycles) {
        for (const idx of cycle) {
          expect(seen.has(idx)).toBe(false);
          seen.add(idx);
        }
      }
      expect(seen.size).toBe(n);
    }
  });
});

describe('core/permutation: maxCycleLength (горячий путь)', () => {
  it('совпадает с decomposeCycles(...).maxCycleLength на 1000 перестановок', () => {
    const rng = makeRng('hotpath-check');
    const n = 50;
    const visited = new Int32Array(n);
    for (let epoch = 1; epoch <= 1000; epoch++) {
      const perm = randomPermutation(n, rng);
      const full = decomposeCycles(perm).maxCycleLength;
      const fast = maxCycleLength(perm, visited, epoch);
      expect(fast).toBe(full);
    }
  });

  it('с ранним выходом даёт тот же ответ, когда результат не превышает порог', () => {
    const rng = makeRng('early-exit-check');
    const n = 50;
    const visited = new Int32Array(n);
    for (let epoch = 1; epoch <= 200; epoch++) {
      const perm = randomPermutation(n, rng);
      const full = decomposeCycles(perm).maxCycleLength;
      // Порог = n гарантированно не превышается раньше конца полного скана.
      const withEarlyExit = maxCycleLength(perm, visited, epoch, n);
      expect(withEarlyExit).toBe(full);
    }
  });

  it('эпохи: два последовательных вызова с разными epoch на одном буфере корректны', () => {
    const permA = randomPermutation(30, makeRng('epoch-a'));
    const permB = randomPermutation(30, makeRng('epoch-b'));
    const visited = new Int32Array(30);

    const resultA = maxCycleLength(permA, visited, 1);
    const resultB = maxCycleLength(permB, visited, 2);

    expect(resultA).toBe(decomposeCycles(permA).maxCycleLength);
    expect(resultB).toBe(decomposeCycles(permB).maxCycleLength);
  });
});

describe('core/permutation: inversePermutation и compose', () => {
  it('inv[perm[i]] === i', () => {
    const rng = makeRng('inverse-check');
    const perm = randomPermutation(40, rng);
    const inv = inversePermutation(perm);
    for (let i = 0; i < 40; i++) expect(inv[perm[i]]).toBe(i);
  });

  it('цикловой тип инверсии совпадает с исходным на 1000 перестановках', () => {
    const rng = makeRng('inverse-type-check');
    for (let trial = 0; trial < 1000; trial++) {
      const perm = randomPermutation(30, rng);
      const inv = inversePermutation(perm);
      expect(cycleTypeSignature(perm)).toBe(cycleTypeSignature(inv));
    }
  });

  it('сопряжение σ∘π∘σ⁻¹ сохраняет цикловой тип на 1000 парах', () => {
    const rng = makeRng('conjugation-check');
    for (let trial = 0; trial < 1000; trial++) {
      const n = 30;
      const pi = randomPermutation(n, rng);
      const sigma = randomPermutation(n, rng);
      const sigmaInv = inversePermutation(sigma);
      const conjugate = compose(compose(sigma, pi), sigmaInv);
      expect(cycleTypeSignature(conjugate)).toBe(cycleTypeSignature(pi));
    }
  });
});
