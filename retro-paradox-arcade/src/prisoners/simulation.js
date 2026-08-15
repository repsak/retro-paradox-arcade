// Не обращается к DOM — исполняется и в основном потоке, и в Web Worker.
//
// Ключевое решение: прогон вычисляется целиком заранее, анимация — это
// воспроизведение готовой трассы (docs/01_architecture.md §2.1). Пауза,
// перемотка и скорость не влияют на результат; логика тестируется без
// единого кадра отрисовки.

import { hashSeed, makeRng } from '../core/rng.js';
import { randomPermutation, decomposeCycles, maxCycleLength, compose } from '../core/permutation.js';
import { isExactFormula } from '../core/math-utils.js';
import { getStrategy } from './strategies/index.js';

/**
 * @typedef {Object} PrisonerConfig
 * @property {number} n
 * @property {number} k
 * @property {string} strategyId
 * @property {string} seed
 */

/**
 * @typedef {Object} TraceStep
 * @property {'enter'|'open'|'found'|'fail'|'leave'|'end'} type
 * @property {number} [prisoner]
 * @property {number} [box]
 * @property {number} [paper]
 * @property {number} [attempt]
 */

/**
 * Честный прогон на уже готовой перестановке и потоке случайности стратегии.
 * Ядро `runSingle` — вынесено отдельно ради «Дуэли стратегий» (STAGE_13):
 * там обе стратегии обязаны получить одну и ту же перестановку, но
 * независимую собственную случайность, и генерировать перестановку дважды
 * нельзя.
 * @param {PrisonerConfig} config
 * @param {Int32Array} permutation
 * @param {() => number} rngStrat
 * @returns {{config: PrisonerConfig, permutation: Int32Array,
 *   decomposition: import('../core/permutation.js').CycleDecomposition,
 *   steps: TraceStep[], survived: Uint8Array, allSurvived: boolean,
 *   survivorCount: number, theoreticalP: number|null, theoreticalExact: boolean}}
 */
export function runSingleWithPermutation(config, permutation, rngStrat) {
  const { n, k, strategyId } = config;
  const strategy = getStrategy(strategyId);

  const decomposition = decomposeCycles(permutation);
  const shared = strategy.prepare(rngStrat, n, k, permutation);

  const steps = [];
  const survived = new Uint8Array(n);
  let survivorCount = 0;

  for (let prisoner = 0; prisoner < n; prisoner++) {
    steps.push({ type: 'enter', prisoner });

    const run = strategy.begin(prisoner, rngStrat, shared, k);
    let lastPaper = null;
    let found = false;

    for (let attempt = 1; attempt <= k; attempt++) {
      const box = run.next(lastPaper);
      const paper = permutation[box];
      steps.push({ type: 'open', prisoner, box, paper, attempt });
      lastPaper = paper;
      if (paper === prisoner) {
        found = true;
        break;
      }
    }

    if (found) {
      steps.push({ type: 'found', prisoner });
      survived[prisoner] = 1;
      survivorCount++;
    } else {
      steps.push({ type: 'fail', prisoner });
    }
    steps.push({ type: 'leave', prisoner });
  }

  steps.push({ type: 'end' });

  // Оговорка «k < n/2» относится только к формуле цикл-семейства
  // (1 − Σ1/l); у random-naive и fixed-half своя формула точна всегда,
  // у cycle-random-start теоретического значения нет вовсе.
  const theoreticalExact = strategy.reducibleToMaxCycle ? isExactFormula(n, k) : true;
  const theoreticalP = strategy.theoreticalProbability(n, k);

  return {
    config,
    permutation,
    decomposition,
    steps,
    survived,
    allSurvived: survivorCount === n,
    survivorCount,
    theoreticalP,
    theoreticalExact,
  };
}

/**
 * Полный честный прогон с трассой шагов: генерирует свою перестановку и
 * поток случайности стратегии, затем делегирует в `runSingleWithPermutation`.
 * Публичный API не меняется относительно STAGE_08/10.
 * @param {PrisonerConfig} config
 * @returns {ReturnType<typeof runSingleWithPermutation>}
 */
export function runSingle(config) {
  const { n, seed } = config;
  const rngPerm = makeRng(hashSeed(`${seed}:perm`));
  const rngStrat = makeRng(hashSeed(`${seed}:strat`));
  const permutation = randomPermutation(n, rngPerm);
  return runSingleWithPermutation(config, permutation, rngStrat);
}

/**
 * Предвыделённые буферы для быстрого пути Монте-Карло — переиспользуются
 * между прогонами, ноль аллокаций в горячем цикле.
 * @param {number} n
 * @param {number} k
 * @param {import('./strategies/index.js').PrisonerStrategy} strategy
 */
export function createSilentContext(n, k, strategy) {
  return {
    n,
    k,
    strategy,
    permBuffer: new Int32Array(n),
    visitedBuffer: new Int32Array(n),
    // Нужны только cycle-shared-sigma (композиция perm∘σ), но выделяются для
    // всех — маленькие буферы N-размера, а условная лениваая аллокация внутри
    // горячего цикла хуже, чем несколько лишних N-массивов один раз на старте.
    sigmaBuffer: new Int32Array(n),
    composedBuffer: new Int32Array(n),
    epoch: 0,
    // Пишется runSilentTracked() — длина максимального цикла последнего прогона.
    lastMaxCycleLength: 0,
  };
}

// Честная посимвольная симуляция без построения трассы, на уже сгенерированной
// ctx.permBuffer. У стратегий без reducibleToMaxCycle нет замкнутой формулы,
// поэтому prepare()/begin() неизбежно выделяют небольшие объекты на прогон —
// это не тот горячий путь, для которого NFR-02 требует 10⁶ прогонов за секунды
// (то требование закрывается веткой maxCycleLength в runSilent/runSilentTracked).
function honestSimulate(ctx, rng) {
  const { n, k, strategy, permBuffer } = ctx;
  const shared = strategy.prepare(rng, n, k, permBuffer);
  for (let prisoner = 0; prisoner < n; prisoner++) {
    const run = strategy.begin(prisoner, rng, shared, k);
    let lastPaper = null;
    let found = false;
    for (let attempt = 0; attempt < k; attempt++) {
      const box = run.next(lastPaper);
      lastPaper = permBuffer[box];
      if (lastPaper === prisoner) {
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

// cycle-following и cycle-reverse сводятся к maxCycleLength(perm) — обе
// стратегии проходят ровно цикл, содержащий заключённого, в perm (см.
// cycle-following.js, cycle-reverse.js).
//
// cycle-shared-sigma — ИСКЛЮЧЕНИЕ: реальная последовательность открытий
// строится через σ на каждом шаге (next возвращает sigma[lastPaper]), поэтому
// группа успевает ⟺ maxCycleLength(perm∘σ) ≤ k, а НЕ maxCycleLength(perm) ≤ k —
// это две разные перестановки (см. комментарий в cycle-shared-sigma.js).
// σ перегенерируется на каждый прогон.
function effectiveCyclePerm(ctx, rng) {
  const { strategy, permBuffer } = ctx;
  if (strategy.id !== 'cycle-shared-sigma') return permBuffer;
  randomPermutation(ctx.n, rng, ctx.sigmaBuffer);
  compose(permBuffer, ctx.sigmaBuffer, ctx.composedBuffer);
  return ctx.composedBuffer;
}

/**
 * Быстрый путь без трассы — для Монте-Карло (10⁴…10⁶ прогонов).
 * Для reducibleToMaxCycle сводится к одной проверке maxCycleLength(perm) ≤ k
 * (O(n), ранний выход, ноль аллокаций) — вместо честных n×k шагов.
 * @param {ReturnType<typeof createSilentContext>} ctx
 * @param {() => number} rng
 * @returns {boolean} allSurvived
 */
export function runSilent(ctx, rng) {
  const { n, k, strategy, visitedBuffer } = ctx;
  ctx.epoch++;
  randomPermutation(n, rng, ctx.permBuffer);

  if (strategy.reducibleToMaxCycle) {
    const effectivePerm = effectiveCyclePerm(ctx, rng);
    const maxL = maxCycleLength(effectivePerm, visitedBuffer, ctx.epoch, k);
    return maxL <= k;
  }

  return honestSimulate(ctx, rng);
}

/**
 * Как runSilent, но дополнительно сохраняет в ctx.lastMaxCycleLength точную
 * длину максимального цикла (без раннего выхода) — нужна гистограмме
 * Монте-Карло (STAGE_11), которая заполняется для всех стратегий.
 *
 * Для reducibleToMaxCycle это то самое значение, что решает успех/провал —
 * гистограмма и итог совпадают побитово. Для честных стратегий записывается
 * длина цикла «сырой» перестановки: она статистически равномерна независимо
 * от стратегии, поэтому гистограмма информативна, даже когда сама стратегия
 * не сводится к maxCycleLength (docs/01_architecture.md §2.2).
 * @param {ReturnType<typeof createSilentContext>} ctx
 * @param {() => number} rng
 * @returns {boolean} allSurvived
 */
export function runSilentTracked(ctx, rng) {
  const { n, k, strategy, visitedBuffer } = ctx;
  ctx.epoch++;
  randomPermutation(n, rng, ctx.permBuffer);

  if (strategy.reducibleToMaxCycle) {
    const effectivePerm = effectiveCyclePerm(ctx, rng);
    const maxL = maxCycleLength(effectivePerm, visitedBuffer, ctx.epoch);
    ctx.lastMaxCycleLength = maxL;
    return maxL <= k;
  }

  ctx.lastMaxCycleLength = maxCycleLength(ctx.permBuffer, visitedBuffer, ctx.epoch);
  return honestSimulate(ctx, rng);
}
