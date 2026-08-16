// Статистическая приёмка (docs/stages/STAGE_22.md §1, docs/11_testing_and_acceptance.md §5).
// Все тесты — медленные (`it.slow`), запускаются только кнопкой «ВКЛЮЧИТЬ МЕДЛЕННЫЕ»
// в tests/runner.html. Допуски считаются формулой σ = √(p(1−p)/M), а не задаются
// вручную — см. docs/11_testing_and_acceptance.md §5.1.

import { describe, it, expect } from './runner.js';
import { createSilentContext, runSilent, runSilentTracked } from '../src/prisoners/simulation.js';
import { getStrategy as getPrisonerStrategy } from '../src/prisoners/strategies/index.js';
import { binomialSigma, prisonersSuccessProbability, naiveSuccessProbability } from '../src/core/math-utils.js';
import { makeRng } from '../src/core/rng.js';
import { playMatch } from '../src/gametheory/match.js';
import { DEFAULT_PAYOFF } from '../src/gametheory/payoff.js';
import { getStrategy as getGameStrategy } from '../src/gametheory/strategies/index.js';

const CHI_SQUARE_CRITICAL_P001_DF1 = 6.635;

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

// Общий движок Монте-Карло из STAGE_11 (`runSilent`): быстрый путь для
// reducibleToMaxCycle-стратегий, честная посимвольная симуляция с ранним
// выходом на первом провалившемся заключённом для остальных — см. комментарий
// у `honestSimulate` в src/prisoners/simulation.js. Один и тот же вызов
// корректен для ЛЮБОЙ стратегии заключённых.
function monteCarloSuccesses(strategyId, n, k, trials, seed) {
  const strategy = getPrisonerStrategy(strategyId);
  const ctx = createSilentContext(n, k, strategy);
  const rng = makeRng(seed);
  let successes = 0;
  for (let t = 0; t < trials; t++) if (runSilent(ctx, rng)) successes++;
  return successes;
}

describe('statistical: заключённые — сходимость Монте-Карло к теории (§5.1)', () => {
  it.slow('N=100, K=50, cycle-following, 10⁵: |p̂ − 0.311828| < 3σ', () => {
    const trials = 100000;
    const successes = monteCarloSuccesses('cycle-following', 100, 50, trials, 'stat:cf:100:50');
    const pHat = successes / trials;
    const pTheory = prisonersSuccessProbability(100, 50);
    const sigma = binomialSigma(pTheory, trials);
    expect(Math.abs(pHat - pTheory) < 3 * sigma).toBe(true);
  });

  it.slow('N=10, K=5, cycle-following, 10⁵: |p̂ − 0.354365| < 3σ', () => {
    const trials = 100000;
    const successes = monteCarloSuccesses('cycle-following', 10, 5, trials, 'stat:cf:10:5');
    const pHat = successes / trials;
    const pTheory = prisonersSuccessProbability(10, 5);
    const sigma = binomialSigma(pTheory, trials);
    expect(Math.abs(pHat - pTheory) < 3 * sigma).toBe(true);
  });

  it.slow('N=20, K=10, cycle-following, 10⁵: |p̂ − 0.331229| < 3σ', () => {
    const trials = 100000;
    const successes = monteCarloSuccesses('cycle-following', 20, 10, trials, 'stat:cf:20:10');
    const pHat = successes / trials;
    const pTheory = prisonersSuccessProbability(20, 10);
    const sigma = binomialSigma(pTheory, trials);
    expect(Math.abs(pHat - pTheory) < 3 * sigma).toBe(true);
  });

  it.slow('N=100, K=50, random-naive, 10⁶: успехов ровно 0', () => {
    const successes = monteCarloSuccesses('random-naive', 100, 50, 1_000_000, 'stat:naive:100:50');
    expect(successes).toBe(0);
  });

  it.slow('N=100, K=50, fixed-half, 10³: успехов ровно 0', () => {
    const successes = monteCarloSuccesses('fixed-half', 100, 50, 1000, 'stat:fixedhalf:100:50');
    expect(successes).toBe(0);
  });

  it.slow('N=10, K=5, random-naive, 10⁶: p̂ ≈ 9.766·10⁻⁴ ± 3σ', () => {
    const trials = 1_000_000;
    const successes = monteCarloSuccesses('random-naive', 10, 5, trials, 'stat:naive:10:5');
    const pHat = successes / trials;
    const pTheory = naiveSuccessProbability(10, 5);
    const sigma = binomialSigma(pTheory, trials);
    expect(Math.abs(pHat - pTheory) < 3 * sigma).toBe(true);
  });

  it.slow('N=10, K=5, cycle-random-start строго ниже random-naive на 10⁶ прогонов', () => {
    const trials = 1_000_000;
    const naive = monteCarloSuccesses('random-naive', 10, 5, trials, 'stat:cmp:naive');
    const randomStart = monteCarloSuccesses('cycle-random-start', 10, 5, trials, 'stat:cmp:crs');
    expect(randomStart < naive).toBe(true);
  });

  it.slow('три циклические стратегии статистически неразличимы (χ² попарно, 10⁵ каждая)', () => {
    const trials = 100000;
    const following = monteCarloSuccesses('cycle-following', 100, 50, trials, 'stat:pair:following');
    const reverse = monteCarloSuccesses('cycle-reverse', 100, 50, trials, 'stat:pair:reverse');
    const sharedSigma = monteCarloSuccesses('cycle-shared-sigma', 100, 50, trials, 'stat:pair:sigma');
    for (const [a, b] of [[following, reverse], [following, sharedSigma], [reverse, sharedSigma]]) {
      expect(chiSquareTwoProportions(a, trials, b, trials) < CHI_SQUARE_CRITICAL_P001_DF1).toBe(true);
    }
  });
});

describe('statistical: гистограмма максимального цикла (§5.2)', () => {
  it.slow('доля прогонов с maxCycleLength = l согласуется с 1/l при l > N/2 (N=100, 10⁵ прогонов)', () => {
    // K=N: успех/провал стратегии не имеет значения — нужна только точная
    // длина максимального цикла «сырой» перестановки, которую runSilentTracked
    // всегда пишет в ctx.lastMaxCycleLength (см. её комментарий в simulation.js).
    const n = 100;
    const trials = 100000;
    const strategy = getPrisonerStrategy('cycle-following');
    const ctx = createSilentContext(n, n, strategy);
    const rng = makeRng('stat:histogram');
    const counts = new Map();
    for (let t = 0; t < trials; t++) {
      runSilentTracked(ctx, rng);
      const l = ctx.lastMaxCycleLength;
      counts.set(l, (counts.get(l) ?? 0) + 1);
    }
    for (const l of [51, 60, 75, 100]) {
      const observed = (counts.get(l) ?? 0) / trials;
      const theory = 1 / l;
      const sigma = binomialSigma(theory, trials);
      expect(Math.abs(observed - theory) < 3 * sigma).toBe(true);
    }
  });
});

describe('statistical: теория игр — влияние шума (§5.3)', () => {
  // Средняя выплата ЗА РАУНД, усреднённая по обеим сторонам и по всем повторам —
  // не по одному длинному матчу, а по `repeats` независимым матчам длины `rounds`
  // (иначе один матч самоигры с ε даёт слишком узкую, нерепрезентативную выборку).
  function meanPerRound(idA, idB, { noise, rounds, repeats, seedPrefix, gA, gB }) {
    let totalScore = 0;
    let totalRoundSides = 0;
    for (let rep = 0; rep < repeats; rep++) {
      const a = { ...getGameStrategy(idA), ...(gA !== undefined ? { params: { generosity: gA } } : {}) };
      const b = { ...getGameStrategy(idB), ...(gB !== undefined ? { params: { generosity: gB } } : {}) };
      const r = playMatch(a, b, {
        rounds, noise, payoff: DEFAULT_PAYOFF, recordMoves: false, rng: makeRng(`${seedPrefix}:${rep}`),
      });
      totalScore += r.scoreA + r.scoreB;
      totalRoundSides += r.rounds * 2;
    }
    return totalScore / totalRoundSides;
  }

  it.slow('TFT vs TFT, ε=0.10, 2000×150: среднее ≈ 2.25 ± 0.03', () => {
    const mean = meanPerRound('tit-for-tat', 'tit-for-tat', {
      noise: 0.10, rounds: 2000, repeats: 150, seedPrefix: 'stat:tft-tft:010',
    });
    expect(Math.abs(mean - 2.25) < 0.03).toBe(true);
  });

  it.slow('GRIM vs GRIM, ε=0.01, 2000×150: среднее < 1.3 (коллапс в P)', () => {
    const mean = meanPerRound('grim-trigger', 'grim-trigger', {
      noise: 0.01, rounds: 2000, repeats: 150, seedPrefix: 'stat:grim-grim',
    });
    expect(mean < 1.3).toBe(true);
  });

  it.slow('TF2T vs TF2T, ε=0.01: среднее > 2.9', () => {
    const mean = meanPerRound('tit-for-two-tats', 'tit-for-two-tats', {
      noise: 0.01, rounds: 2000, repeats: 150, seedPrefix: 'stat:tf2t-tf2t',
    });
    expect(mean > 2.9).toBe(true);
  });

  it.slow('GTFT(g=1/3) vs GTFT, ε=0.05 — среднее выше, чем у TFT vs TFT при том же ε', () => {
    const gtftMean = meanPerRound('generous-tft', 'generous-tft', {
      noise: 0.05, rounds: 2000, repeats: 150, seedPrefix: 'stat:gtft-gtft', gA: 1 / 3, gB: 1 / 3,
    });
    const tftMean = meanPerRound('tit-for-tat', 'tit-for-tat', {
      noise: 0.05, rounds: 2000, repeats: 150, seedPrefix: 'stat:tft-tft:005',
    });
    expect(gtftMean > tftMean).toBe(true);
  });
});
