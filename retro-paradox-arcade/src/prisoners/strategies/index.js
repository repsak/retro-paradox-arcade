// Работает и в основном потоке, и в Web Worker: не обращается к document/window.
//
// Индексация 0-based (см. src/core/permutation.js).
//
// prepare() моделирует единственное разрешённое правилами обсуждение —
// всё общее (перестановка σ, обратная перестановка) создаётся здесь.
// Ничего, зависящего от увиденного другими, здесь появиться не может.
//
// Сигнатуры prepare/begin расширены параметром k относительно базового
// наброска в docs/stages/STAGE_07.md: fixed-half и random-naive не могут
// честно работать без размера ограничения K, а он не выражается через n
// и perm — это минимальное необходимое дополнение интерфейса.

/**
 * @typedef {Object} PrisonerStrategy
 * @property {string} id
 * @property {string} nameKey
 * @property {string} descKey
 * @property {boolean} usesFeedback
 * @property {boolean} reducibleToMaxCycle
 * @property {'exact'|'zero'|'empirical'} probabilityKind
 * @property {(n: number, k: number) => (number|null)} theoreticalProbability
 * @property {(rng: () => number, n: number, k: number, perm: Int32Array) => Object} prepare
 * @property {(prisoner: number, rng: () => number, shared: Object, k: number) => StrategyRun} begin
 */

/**
 * @typedef {Object} StrategyRun
 * @property {(lastPaper: number|null) => number} next
 */

import randomNaive from './random-naive.js';
import fixedHalf from './fixed-half.js';
import cycleFollowing from './cycle-following.js';
import cycleReverse from './cycle-reverse.js';
import cycleSharedSigma from './cycle-shared-sigma.js';
import cycleRandomStart from './cycle-random-start.js';

// Порядок — драматургический (docs/05_prisoners_strategies.md §9), не алфавитный.
export const STRATEGIES = [
  randomNaive,
  fixedHalf,
  cycleFollowing,
  cycleReverse,
  cycleSharedSigma,
  cycleRandomStart,
];

export function getStrategy(id) {
  const found = STRATEGIES.find((s) => s.id === id);
  if (!found) throw new Error(`Неизвестная стратегия заключённых: ${id}`);
  return found;
}

// Пользователь должен сначала увидеть провал наивной стратегии, а не готовый ответ.
export const DEFAULT_STRATEGY_ID = 'random-naive';
