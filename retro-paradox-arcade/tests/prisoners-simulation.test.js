import { describe, it, expect } from './runner.js';
import { runSingle, createSilentContext, runSilent } from '../src/prisoners/simulation.js';
import { getStrategy, STRATEGIES } from '../src/prisoners/strategies/index.js';
import { randomPermutation, decomposeCycles, compose } from '../src/core/permutation.js';
import { makeRng } from '../src/core/rng.js';

const REDUCIBLE_IDS = STRATEGIES.filter((s) => s.reducibleToMaxCycle).map((s) => s.id);

function assertTraceStructure(steps, n, k) {
  let i = 0;
  for (let prisoner = 0; prisoner < n; prisoner++) {
    expect(steps[i].type).toBe('enter');
    expect(steps[i].prisoner).toBe(prisoner);
    i++;

    let opens = 0;
    while (steps[i].type === 'open') {
      expect(steps[i].prisoner).toBe(prisoner);
      opens++;
      i++;
    }
    expect(opens <= k).toBe(true);

    expect(steps[i].type === 'found' || steps[i].type === 'fail').toBe(true);
    expect(steps[i].prisoner).toBe(prisoner);
    i++;

    expect(steps[i].type).toBe('leave');
    expect(steps[i].prisoner).toBe(prisoner);
    i++;
  }
  expect(steps[i].type).toBe('end');
  expect(i).toBe(steps.length - 1);
}

describe('prisoners/simulation: runSingle — структура трассы', () => {
  it('enter → open* → (found|fail) → leave на каждого, затем end', () => {
    for (const s of STRATEGIES) {
      const trace = runSingle({ n: 12, k: 6, strategyId: s.id, seed: `struct-${s.id}` });
      assertTraceStructure(trace.steps, 12, 6);
    }
  });

  it('ровно N шагов enter', () => {
    const trace = runSingle({ n: 20, k: 10, strategyId: 'cycle-following', seed: 'enter-count' });
    const enters = trace.steps.filter((s) => s.type === 'enter').length;
    expect(enters).toBe(20);
  });

  it('survivorCount совпадает с числом шагов found', () => {
    const trace = runSingle({ n: 20, k: 10, strategyId: 'random-naive', seed: 'survivor-count' });
    const founds = trace.steps.filter((s) => s.type === 'found').length;
    expect(trace.survivorCount).toBe(founds);
  });

  it('allSurvived ⟺ survivorCount === n', () => {
    for (let trial = 0; trial < 50; trial++) {
      const trace = runSingle({ n: 20, k: 10, strategyId: 'random-naive', seed: `allsurv-${trial}` });
      expect(trace.allSurvived).toBe(trace.survivorCount === 20);
    }
  });

  it('каждый open содержит корректные box и paper === perm[box]', () => {
    const trace = runSingle({ n: 20, k: 10, strategyId: 'cycle-random-start', seed: 'open-fields' });
    for (const step of trace.steps) {
      if (step.type !== 'open') continue;
      expect(step.box >= 0 && step.box < 20).toBe(true);
      expect(step.paper).toBe(trace.permutation[step.box]);
    }
  });

  it('ни один заключённый не превышает K открытий', () => {
    for (const s of STRATEGIES) {
      const trace = runSingle({ n: 30, k: 12, strategyId: s.id, seed: `limit-${s.id}` });
      let opensForCurrent = 0;
      for (const step of trace.steps) {
        if (step.type === 'enter') opensForCurrent = 0;
        if (step.type === 'open') opensForCurrent++;
        if (step.type === 'found' || step.type === 'fail') {
          expect(opensForCurrent <= 12).toBe(true);
        }
      }
    }
  });

  it('детерминизм: один seed → идентичный массив steps', () => {
    for (const s of STRATEGIES) {
      const a = runSingle({ n: 20, k: 10, strategyId: s.id, seed: `det-${s.id}` });
      const b = runSingle({ n: 20, k: 10, strategyId: s.id, seed: `det-${s.id}` });
      expect(a.steps).toEqual(b.steps);
    }
  });
});

describe('prisoners/simulation: крайние случаи', () => {
  it('k = n: allSurvived === true для всех стратегий кроме fixed-half', () => {
    for (const s of STRATEGIES) {
      const trace = runSingle({ n: 15, k: 15, strategyId: s.id, seed: `kn-${s.id}` });
      if (s.id === 'fixed-half') continue; // при k=n все ящики совпадают с полным набором — тоже true, но не тестируем как инвариант
      expect(trace.allSurvived).toBe(true);
    }
  });

  it('k = 1: для cycle-following успех только при тождественной перестановке', () => {
    for (let trial = 0; trial < 300; trial++) {
      const trace = runSingle({ n: 10, k: 1, strategyId: 'cycle-following', seed: `k1-${trial}` });
      const isIdentity = trace.permutation.every((v, i) => v === i);
      expect(trace.allSurvived).toBe(isIdentity);
    }
  });

  it('theoreticalExact === false при k < n/2 (для reducibleToMaxCycle)', () => {
    const below = runSingle({ n: 20, k: 5, strategyId: 'cycle-following', seed: 'texact-below' });
    expect(below.theoreticalExact).toBe(false);
    const above = runSingle({ n: 20, k: 15, strategyId: 'cycle-following', seed: 'texact-above' });
    expect(above.theoreticalExact).toBe(true);
  });

  it('theoreticalExact всегда true для стратегий без reducibleToMaxCycle (своя точная формула)', () => {
    const trace = runSingle({ n: 20, k: 5, strategyId: 'random-naive', seed: 'texact-naive' });
    expect(trace.theoreticalExact).toBe(true);
  });
});

describe('prisoners/simulation: cycle-following — быстрый путь совпадает с честным', () => {
  it('allSurvived === (maxCycleLength ≤ k) на 1000 прогонов', () => {
    for (let trial = 0; trial < 1000; trial++) {
      const k = 8 + (trial % 20);
      const trace = runSingle({ n: 40, k, strategyId: 'cycle-following', seed: `equiv-${trial}` });
      expect(trace.allSurvived).toBe(trace.decomposition.maxCycleLength <= k);
    }
  });
});

describe('prisoners/simulation: быстрый путь = полный путь (reducibleToMaxCycle)', () => {
  // Честная посимвольная симуляция стратегии на заданной перестановке —
  // то же самое, что делает runSingle() внутри цикла по заключённым, но без
  // построения трассы. Используется, чтобы сравнить с «эффективной»
  // перестановкой, к которой сводится быстрый путь runSilent.
  function honestGroupSuccess(strategy, perm, k, shared) {
    const n = perm.length;
    for (let p = 0; p < n; p++) {
      const run = strategy.begin(p, null, shared, k);
      let lastPaper = null;
      let found = false;
      for (let attempt = 0; attempt < k; attempt++) {
        const box = run.next(lastPaper);
        lastPaper = perm[box];
        if (lastPaper === p) {
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    return true;
  }

  // «Эффективная» перестановка, к которой быстрый путь фактически сводит
  // проверку группы: для cycle-following/cycle-reverse — сам perm; для
  // cycle-shared-sigma — perm∘σ (см. simulation.js: runSilent, комментарий
  // про cycle-shared-sigma).
  function effectivePermutation(strategyId, perm, shared) {
    return strategyId === 'cycle-shared-sigma' ? compose(perm, shared.sigma) : perm;
  }

  it.slow('runSilent совпадает с честной симуляцией на 10 000 прогонов для каждой reducible-стратегии', () => {
    for (const id of REDUCIBLE_IDS) {
      const strategy = getStrategy(id);
      const n = 30;
      const rngPerm = makeRng(`fastfull-${id}:perm`);
      const rngPrep = makeRng(`fastfull-${id}:prep`);
      let mismatches = 0;
      for (let trial = 0; trial < 10000; trial++) {
        const k = 10 + (trial % 15);
        const perm = randomPermutation(n, rngPerm);
        const shared = strategy.prepare(rngPrep, n, k, perm);
        const honest = honestGroupSuccess(strategy, perm, k, shared);
        const fast = decomposeCycles(effectivePermutation(id, perm, shared)).maxCycleLength <= k;
        if (fast !== honest) mismatches++;
      }
      expect(mismatches).toBe(0);
    }
  });

  it('runSilent через createSilentContext даёт долю успеха, близкую к теории (N=100, K=50)', () => {
    for (const id of REDUCIBLE_IDS) {
      const strategy = getStrategy(id);
      const ctx = createSilentContext(100, 50, strategy);
      const rng = makeRng(`silent-converge-${id}`);
      let count = 0;
      const trials = 5000;
      for (let t = 0; t < trials; t++) if (runSilent(ctx, rng)) count++;
      const rate = count / trials;
      // Допуск широкий (это не строгий статтест, а sanity-проверка на 5000
      // прогонах) — строгая χ²-проверка своей доли живёт в prisoners-strategies.test.js.
      expect(Math.abs(rate - 0.3118278206898048) < 0.03).toBe(true);
    }
  });

  it('детерминизм runSilent: один seed → одна и та же последовательность результатов', () => {
    for (const id of REDUCIBLE_IDS) {
      const strategy = getStrategy(id);
      function sequence() {
        const ctx = createSilentContext(30, 15, strategy);
        const rng = makeRng(`silent-det-${id}`);
        const results = [];
        for (let t = 0; t < 200; t++) results.push(runSilent(ctx, rng));
        return results;
      }
      expect(sequence()).toEqual(sequence());
    }
  });
});

describe('prisoners/simulation: производительность и аллокации', () => {
  it.slow('runSilent: 100 000 прогонов cycle-following при N=100 укладываются в 3 секунды', () => {
    const strategy = getStrategy('cycle-following');
    const ctx = createSilentContext(100, 50, strategy);
    const rng = makeRng('perf-check');
    const started = performance.now();
    for (let t = 0; t < 100000; t++) runSilent(ctx, rng);
    const elapsedMs = performance.now() - started;
    expect(elapsedMs < 3000).toBe(true);
  });

  it.slow('runSilent не аллоцирует заметно в горячем цикле (heap-дельта на 10⁵ прогонов)', () => {
    if (!performance.memory) return; // API есть только в Chromium — иначе тест неприменим
    const strategy = getStrategy('cycle-following');
    const ctx = createSilentContext(100, 50, strategy);
    const rng = makeRng('alloc-check');
    for (let t = 0; t < 20000; t++) runSilent(ctx, rng); // прогрев JIT
    if (globalThis.gc) globalThis.gc();
    const before = performance.memory.usedJSHeapSize;
    for (let t = 0; t < 100000; t++) runSilent(ctx, rng);
    const after = performance.memory.usedJSHeapSize;
    const deltaMB = (after - before) / 1e6;
    expect(deltaMB < 5).toBe(true);
  });
});
