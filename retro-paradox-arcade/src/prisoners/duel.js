// Домен режима «Дуэль стратегий» (docs/stages/STAGE_13.md).
// Не обращается к DOM — исполняется в основном потоке.

import { hashSeed, makeRng } from '../core/rng.js';
import { randomPermutation } from '../core/permutation.js';
import { runSingleWithPermutation } from './simulation.js';

/**
 * Обе стратегии обязаны получить побитово одинаковую перестановку — иначе
 * сравнение бессмысленно: разница объяснялась бы разными расстановками,
 * а не стратегиями. Случайность самих стратегий при этом независима.
 * @param {{n: number, k: number, strategyIdA: string, strategyIdB: string, seed: string}} config
 * @returns {{traceA: ReturnType<typeof runSingleWithPermutation>,
 *            traceB: ReturnType<typeof runSingleWithPermutation>, permutation: Int32Array}}
 */
export function runDuel({ n, k, strategyIdA, strategyIdB, seed }) {
  const rngPerm = makeRng(hashSeed(`${seed}:perm`));
  const permutation = randomPermutation(n, rngPerm);

  const rngStratA = makeRng(hashSeed(`${seed}:strat:A`));
  const rngStratB = makeRng(hashSeed(`${seed}:strat:B`));

  const traceA = runSingleWithPermutation({ n, k, strategyId: strategyIdA, seed }, permutation, rngStratA);
  const traceB = runSingleWithPermutation({ n, k, strategyId: strategyIdB, seed }, permutation, rngStratB);

  return { traceA, traceB, permutation };
}

/** Разбивает плоскую трассу на n блоков enter…leave (по одному на заключённого). */
function splitStepsByPrisoner(steps, n) {
  const blocks = Array.from({ length: n }, () => []);
  for (const step of steps) {
    if (step.type === 'end') break;
    blocks[step.prisoner].push(step);
  }
  return blocks;
}

/** Обрезает блок сразу после первого `fail` — «дальше не анимируется» (STAGE_13). */
function truncateAtFail(block) {
  const failIdx = block.findIndex((s) => s.type === 'fail');
  return failIdx === -1 ? block : block.slice(0, failIdx + 1);
}

/**
 * Строит объединённое «расписание» для `core/scheduler.js`: один tick —
 * это шаг панели A и/или панели B. Синхронизация — по номеру заключённого
 * (барьер на границе), а не по шагу: заключённый может открыть 50 ящиков
 * слева и 12 справа, но следующий заключённый начинается только когда обе
 * панели закончили текущего. Как только у панели случился первый `fail`,
 * она замораживается (перестаёт получать шаги) — вторая доигрывает одна,
 * чтобы был виден контраст.
 * @returns {Array<{a: import('./simulation.js').TraceStep|null, b: import('./simulation.js').TraceStep|null}>}
 */
export function buildDuelSchedule(traceA, traceB) {
  const n = traceA.config.n;
  const blocksA = splitStepsByPrisoner(traceA.steps, n);
  const blocksB = splitStepsByPrisoner(traceB.steps, n);

  const ticks = [];
  let failedA = false;
  let failedB = false;

  for (let i = 0; i < n && !(failedA && failedB); i++) {
    const blockA = failedA ? [] : truncateAtFail(blocksA[i]);
    const blockB = failedB ? [] : truncateAtFail(blocksB[i]);
    const len = Math.max(blockA.length, blockB.length);

    for (let j = 0; j < len; j++) {
      ticks.push({ a: blockA[j] ?? null, b: blockB[j] ?? null });
    }

    if (blockA.length && blockA[blockA.length - 1].type === 'fail') failedA = true;
    if (blockB.length && blockB[blockB.length - 1].type === 'fail') failedB = true;
  }

  ticks.push({ a: failedA ? null : { type: 'end' }, b: failedB ? null : { type: 'end' } });
  return ticks;
}
