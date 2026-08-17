// Модульный Web Worker для режима «Монте-Карло» (docs/stages/STAGE_11.md).
// Импортирует только DOM-независимые модули — работает без изменений и как
// настоящий Worker, и как обычный ES-модуль в фолбэке (see runInMainThread).

import { hashSeed, makeRng } from '../core/rng.js';
import { getStrategy } from './strategies/index.js';
import { createSilentContext, runSilentTracked } from './simulation.js';
import { isExactFormula } from '../core/math-utils.js';

const CHUNK_SIZE = 2000;
const PROGRESS_MIN_INTERVAL_MS = 50; // не чаще 20 раз/сек (docs/stages/STAGE_11.md)
const MAX_CONVERGENCE_POINTS = 60;

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/** Контрольные точки сходимости по логарифмической шкале: 10, 20, 50, 100, 200, 500, … */
function buildConvergencePoints(runs) {
  const points = [];
  let exp = 1;
  outer: while (points.length < MAX_CONVERGENCE_POINTS) {
    for (const m of [1, 2, 5]) {
      const v = m * 10 ** exp;
      if (v > runs) break outer;
      points.push(v);
      if (points.length >= MAX_CONVERGENCE_POINTS) break outer;
    }
    exp++;
  }
  return points;
}

/**
 * Прогоняет Монте-Карло чанками по CHUNK_SIZE, между чанками — точка отмены
 * и (не чаще 20 Гц) отправка прогресса. Работает одинаково в воркере и в
 * основном потоке (фолбэк) — вызывающая сторона решает, как доставлять
 * прогресс/результат (postMessage либо прямой колбэк).
 * @returns {{cancel(): void}}
 */
export function runMonteCarlo(config, { onProgress, onDone, onError } = {}) {
  let strategy;
  try {
    strategy = getStrategy(config.strategyId);
  } catch (err) {
    onError?.(err.message || String(err));
    return { cancel() {} };
  }

  const { n, k, seed, runs } = config;
  const rng = makeRng(hashSeed(`${seed}:mc`));
  const ctx = createSilentContext(n, k, strategy);
  const maxCycleHistogram = new Int32Array(n + 1);
  const convergenceAt = buildConvergencePoints(runs);
  const convergence = new Array(convergenceAt.length).fill(0);

  let done = 0;
  let successes = 0;
  let convergenceIdx = 0;
  let cancelled = false;
  let finished = false;
  const startedAt = now();
  let lastProgressAt = 0;

  function emitProgress(force) {
    const t = now();
    if (!force && t - lastProgressAt < PROGRESS_MIN_INTERVAL_MS) return;
    lastProgressAt = t;
    onProgress?.({ done, successes, elapsedMs: t - startedAt });
  }

  function buildResult() {
    return {
      strategyId: strategy.id,
      runs: done,
      successes,
      empiricalP: done > 0 ? successes / done : 0,
      theoreticalP: strategy.theoreticalProbability(n, k),
      theoreticalExact: strategy.reducibleToMaxCycle ? isExactFormula(n, k) : true,
      maxCycleHistogram,
      convergence,
      convergenceAt,
      elapsedMs: now() - startedAt,
      cancelled,
    };
  }

  function runChunk() {
    if (cancelled || finished) return;

    const end = Math.min(done + CHUNK_SIZE, runs);
    while (done < end) {
      const survived = runSilentTracked(ctx, rng);
      const cycleLen = ctx.lastMaxCycleLength;
      if (cycleLen >= 0 && cycleLen < maxCycleHistogram.length) maxCycleHistogram[cycleLen]++;
      if (survived) successes++;
      done++;

      if (convergenceIdx < convergenceAt.length && done === convergenceAt[convergenceIdx]) {
        convergence[convergenceIdx] = successes / done;
        convergenceIdx++;
      }
    }

    if (cancelled) return;

    if (done >= runs) {
      finished = true;
      emitProgress(true);
      onDone?.(buildResult());
      return;
    }

    emitProgress(false);
    setTimeout(runChunk, 0);
  }

  runChunk();

  return {
    cancel() {
      cancelled = true;
    },
  };
}

function isWorkerScope() {
  return typeof window === 'undefined';
}

if (isWorkerScope()) {
  self.onmessage = (e) => {
    runMonteCarlo(e.data, {
      onProgress: (value) => self.postMessage({ type: 'progress', value }),
      onDone: (value) => self.postMessage({ type: 'done', value }),
      onError: (message) => self.postMessage({ type: 'error', error: message }),
    });
  };
}

/** Фолбэк-точка входа для core/worker-pool.js, если модульный Worker недоступен. */
export function runInMainThread(payload, callbacks) {
  return runMonteCarlo(payload, callbacks);
}
