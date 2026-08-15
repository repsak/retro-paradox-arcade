import { describe, it, expect } from './runner.js';
import { STRATEGIES, getStrategy, DEFAULT_STRATEGY_ID } from '../src/prisoners/strategies/index.js';
import { randomPermutation, decomposeCycles } from '../src/core/permutation.js';
import { makeRng } from '../src/core/rng.js';
import ru from '../src/data/strings.ru.js';
import en from '../src/data/strings.en.js';

// Критическое χ² при df=1, p=0.01 (сравнение двух долей успеха).
const CHI_SQUARE_CRITICAL_P001_DF1 = 6.635;

const REFERENCE_PERM = Int32Array.from([3, 0, 6, 1, 7, 5, 2, 4]);

/**
 * Мини-харнесс: то, что в STAGE_08 станет движком трассы. Прогоняет одного
 * заключённого через StrategyRun ровно до K открытий, останавливаясь при
 * находке — так же, как это будет делать реальный движок.
 */
function runPrisoner(strategy, prisoner, perm, k, rng, shared) {
  const run = strategy.begin(prisoner, rng, shared, k);
  const opened = [];
  let lastPaper = null;
  let foundAt = -1;
  for (let i = 0; i < k; i++) {
    const box = run.next(lastPaper);
    opened.push(box);
    lastPaper = perm[box];
    if (lastPaper === prisoner) {
      foundAt = i;
      break;
    }
  }
  return { opened, foundAt, survived: foundAt !== -1 };
}

function runGroup(strategy, perm, n, k, rng, shared) {
  let allSurvived = true;
  const results = [];
  for (let p = 0; p < n; p++) {
    const r = runPrisoner(strategy, p, perm, k, rng, shared);
    results.push(r);
    if (!r.survived) allSurvived = false;
  }
  return { allSurvived, results };
}

function chiSquareTwoProportions(k1, n1, k2, n2) {
  const total = n1 + n2;
  const pooled = (k1 + k2) / total;
  const e1s = n1 * pooled;
  const e1f = n1 * (1 - pooled);
  const e2s = n2 * pooled;
  const e2f = n2 * (1 - pooled);
  return (k1 - e1s) ** 2 / e1s + (n1 - k1 - e1f) ** 2 / e1f
       + (k2 - e2s) ** 2 / e2s + (n2 - k2 - e2f) ** 2 / e2f;
}

function groupSuccessCount(strategyId, n, k, trials, seedPrefix) {
  const s = getStrategy(strategyId);
  let count = 0;
  const rngPerm = makeRng(`${seedPrefix}:perm`);
  const rngStrat = makeRng(`${seedPrefix}:strat`);
  for (let t = 0; t < trials; t++) {
    const perm = randomPermutation(n, rngPerm);
    const shared = s.prepare(rngStrat, n, k, perm);
    if (runGroup(s, perm, n, k, rngStrat, shared).allSurvived) count++;
  }
  return count;
}

describe('prisoners/strategies: реестр', () => {
  it('все 6 стратегий реализованы и в драматургическом порядке', () => {
    expect(STRATEGIES.map((s) => s.id)).toEqual([
      'random-naive', 'fixed-half', 'cycle-following',
      'cycle-reverse', 'cycle-shared-sigma', 'cycle-random-start',
    ]);
  });

  it('DEFAULT_STRATEGY_ID = random-naive', () => {
    expect(DEFAULT_STRATEGY_ID).toBe('random-naive');
  });

  it('у каждой стратегии есть name и desc в обоих словарях', () => {
    for (const s of STRATEGIES) {
      expect(typeof ru[s.nameKey]).toBe('string');
      expect(typeof ru[s.descKey]).toBe('string');
      expect(typeof en[s.nameKey]).toBe('string');
      expect(typeof en[s.descKey]).toBe('string');
    }
  });
});

describe('prisoners/strategies: теоретические вероятности', () => {
  it('cycle-following(100,50) = 0.3118278206898048', () => {
    expect(getStrategy('cycle-following').theoreticalProbability(100, 50)).toBeCloseTo(0.3118278206898048, 9);
  });

  it('cycle-reverse и cycle-shared-sigma дают то же значение', () => {
    const expected = getStrategy('cycle-following').theoreticalProbability(100, 50);
    expect(getStrategy('cycle-reverse').theoreticalProbability(100, 50)).toBeCloseTo(expected, 9);
    expect(getStrategy('cycle-shared-sigma').theoreticalProbability(100, 50)).toBeCloseTo(expected, 9);
  });

  it('random-naive(100,50) = 7.888609052210118e-31', () => {
    expect(getStrategy('random-naive').theoreticalProbability(100, 50)).toBeCloseTo(7.888609052210118e-31, 9);
  });

  it('fixed-half: 0 при k<n, 1 при k=n', () => {
    expect(getStrategy('fixed-half').theoreticalProbability(100, 50)).toBe(0);
    expect(getStrategy('fixed-half').theoreticalProbability(100, 100)).toBe(1);
  });

  it('cycle-random-start: theoreticalProbability возвращает null', () => {
    expect(getStrategy('cycle-random-start').theoreticalProbability(100, 50)).toBe(null);
  });
});

describe('prisoners/strategies: общие инварианты (все 6, N=10…50)', () => {
  it('ни один заключённый не открывает больше K коробок', () => {
    for (const s of STRATEGIES) {
      for (let n = 10; n <= 50; n += 10) {
        const k = Math.ceil(n / 2);
        const rng = makeRng(`limit-${s.id}-${n}`);
        const perm = randomPermutation(n, rng);
        const shared = s.prepare(rng, n, k, perm);
        for (let p = 0; p < n; p++) {
          const { opened } = runPrisoner(s, p, perm, k, rng, shared);
          expect(opened.length <= k).toBe(true);
        }
      }
    }
  });

  it('ни одна коробка не открывается дважды одним заключённым', () => {
    for (const s of STRATEGIES) {
      for (let n = 10; n <= 50; n += 10) {
        const k = Math.ceil(n / 2);
        const rng = makeRng(`dup-${s.id}-${n}`);
        const perm = randomPermutation(n, rng);
        const shared = s.prepare(rng, n, k, perm);
        for (let p = 0; p < n; p++) {
          const { opened } = runPrisoner(s, p, perm, k, rng, shared);
          expect(new Set(opened).size).toBe(opened.length);
        }
      }
    }
  });

  it('заключённый прекращает открытия после находки (харнесс останавливается на found)', () => {
    // Если стратегия честно останавливается по правилам харнесса, opened.length
    // не может превышать K и последний элемент — всегда искомая коробка.
    for (const s of STRATEGIES) {
      const n = 30, k = 15;
      const rng = makeRng(`stop-${s.id}`);
      const perm = randomPermutation(n, rng);
      const shared = s.prepare(rng, n, k, perm);
      for (let p = 0; p < n; p++) {
        const { opened, foundAt } = runPrisoner(s, p, perm, k, rng, shared);
        if (foundAt !== -1) {
          expect(opened.length).toBe(foundAt + 1);
        }
      }
    }
  });

  it('детерминизм: один seed → одна и та же последовательность открытий', () => {
    for (const s of STRATEGIES) {
      const n = 20, k = 10;
      function trace(seed) {
        const rngPerm = makeRng(`${seed}:perm`);
        const perm = randomPermutation(n, rngPerm);
        const rngStrat = makeRng(`${seed}:strat`);
        const shared = s.prepare(rngStrat, n, k, perm);
        const all = [];
        for (let p = 0; p < n; p++) all.push(runPrisoner(s, p, perm, k, rngStrat, shared).opened);
        return JSON.stringify(all);
      }
      expect(trace(`det-${s.id}`)).toBe(trace(`det-${s.id}`));
    }
  });
});

describe('prisoners/strategies: random-naive', () => {
  it('использует честный sampleWithoutReplacement — K уникальных коробок при неудаче', () => {
    // N=100,K=50 с редким присоном без совпадений: opened.length===k при отсутствии находки.
    const s = getStrategy('random-naive');
    const rng = makeRng('naive-honesty');
    const n = 100, k = 50;
    const perm = randomPermutation(n, rng);
    const shared = s.prepare(rng, n, k, perm);
    let sawFullNonFind = false;
    for (let p = 0; p < n; p++) {
      const { opened, survived } = runPrisoner(s, p, perm, k, rng, shared);
      if (!survived) {
        expect(opened.length).toBe(k);
        expect(new Set(opened).size).toBe(k);
        sawFullNonFind = true;
      }
    }
    expect(sawFullNonFind).toBe(true);
  });
});

describe('prisoners/strategies: fixed-half', () => {
  it('allSurvived === false в 1000 из 1000 прогонов при K < N', () => {
    const s = getStrategy('fixed-half');
    const n = 20, k = 10;
    const rngPerm = makeRng('fh:perm');
    const rngStrat = makeRng('fh:strat');
    let anySurvived = false;
    for (let trial = 0; trial < 1000; trial++) {
      const perm = randomPermutation(n, rngPerm);
      const shared = s.prepare(rngStrat, n, k, perm);
      if (runGroup(s, perm, n, k, rngStrat, shared).allSurvived) anySurvived = true;
    }
    expect(anySurvived).toBe(false);
  });
});

describe('prisoners/strategies: cycle-following', () => {
  it('позиция находки === cycleLenOf[prisoner] на эталонном примере', () => {
    const s = getStrategy('cycle-following');
    const n = 8, k = 8;
    const d = decomposeCycles(REFERENCE_PERM);
    const rng = makeRng('cf-reference');
    const shared = s.prepare(rng, n, k, REFERENCE_PERM);
    for (let p = 0; p < n; p++) {
      const { foundAt } = runPrisoner(s, p, REFERENCE_PERM, k, rng, shared);
      expect(foundAt + 1).toBe(d.cycleLenOf[p]);
    }
  });

  it('позиция находки === cycleLenOf[prisoner] на случайных перестановках', () => {
    const s = getStrategy('cycle-following');
    const rng = makeRng('cf-random');
    for (let trial = 0; trial < 200; trial++) {
      const n = 40;
      const perm = randomPermutation(n, rng);
      const d = decomposeCycles(perm);
      const shared = s.prepare(rng, n, n, perm);
      for (let p = 0; p < n; p++) {
        const { foundAt } = runPrisoner(s, p, perm, n, rng, shared);
        expect(foundAt + 1).toBe(d.cycleLenOf[p]);
      }
    }
  });

  it('allSurvived === (maxCycleLength ≤ K) на 1000 прогонов', () => {
    const s = getStrategy('cycle-following');
    const n = 30;
    const rngPerm = makeRng('cf-equiv:perm');
    const rngStrat = makeRng('cf-equiv:strat');
    for (let trial = 0; trial < 1000; trial++) {
      const k = 5 + (trial % 26);
      const perm = randomPermutation(n, rngPerm);
      const d = decomposeCycles(perm);
      const shared = s.prepare(rngStrat, n, k, perm);
      const { allSurvived } = runGroup(s, perm, n, k, rngStrat, shared);
      expect(allSurvived).toBe(d.maxCycleLength <= k);
    }
  });
});

describe('prisoners/strategies: cycle-reverse и cycle-shared-sigma', () => {
  it.slow('cycle-reverse: доля успеха статистически неотличима от cycle-following (χ², 10⁵ прогонов)', () => {
    const trials = 100000;
    const kFollow = groupSuccessCount('cycle-following', 100, 50, trials, 'chi-follow-1');
    const kReverse = groupSuccessCount('cycle-reverse', 100, 50, trials, 'chi-reverse-1');
    const chi = chiSquareTwoProportions(kFollow, trials, kReverse, trials);
    expect(chi < CHI_SQUARE_CRITICAL_P001_DF1).toBe(true);
  });

  it.slow('cycle-shared-sigma: доля успеха статистически неотличима от cycle-following (χ², 10⁵ прогонов)', () => {
    const trials = 100000;
    const kFollow = groupSuccessCount('cycle-following', 100, 50, trials, 'chi-follow-2');
    const kSigma = groupSuccessCount('cycle-shared-sigma', 100, 50, trials, 'chi-sigma-1');
    const chi = chiSquareTwoProportions(kFollow, trials, kSigma, trials);
    expect(chi < CHI_SQUARE_CRITICAL_P001_DF1).toBe(true);
  });
});

describe('prisoners/strategies: cycle-random-start', () => {
  it.slow('доля успеха строго ниже random-naive при N=10, K=5 на 10⁶ прогонов', () => {
    const trials = 1_000_000;
    const naive = groupSuccessCount('random-naive', 10, 5, trials, 'trap-naive');
    const trap = groupSuccessCount('cycle-random-start', 10, 5, trials, 'trap-random-start');
    expect(trap < naive).toBe(true);
  });
});
