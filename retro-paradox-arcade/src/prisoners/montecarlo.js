// Обёртка режима «Монте-Карло» над core/worker-pool.js (docs/stages/STAGE_11.md).
// BROWSER-ONLY: использует `new URL(..., import.meta.url)` для адреса воркера.

import { createWorkerTask } from '../core/worker-pool.js';
import { getStrategy } from './strategies/index.js';
import { isExactFormula } from '../core/math-utils.js';

const WORKER_URL = new URL('./montecarlo.worker.js', import.meta.url);

/**
 * Частичный результат при отмене: воркер убивается терминированием (мгновенно,
 * без «мягкого» финального сообщения), поэтому результат строится из последнего
 * известного прогресса — гистограмма/сходимость к этому моменту недоступны,
 * но успехи/эмпирика/время есть и этого достаточно для итоговой плашки.
 */
function buildCancelledResult(config, lastProgress) {
  const strategy = getStrategy(config.strategyId);
  const done = lastProgress?.done ?? 0;
  const successes = lastProgress?.successes ?? 0;
  return {
    strategyId: config.strategyId,
    runs: done,
    successes,
    empiricalP: done > 0 ? successes / done : 0,
    theoreticalP: strategy.theoreticalProbability(config.n, config.k),
    theoreticalExact: strategy.reducibleToMaxCycle ? isExactFormula(config.n, config.k) : true,
    maxCycleHistogram: null,
    convergence: [],
    convergenceAt: [],
    elapsedMs: lastProgress?.elapsedMs ?? 0,
    cancelled: true,
  };
}

/**
 * @param {{onProgress?: (value: Object) => void, onDone?: (result: Object) => void,
 *          onError?: (message: string) => void}} callbacks
 */
export function createMonteCarloRunner({ onProgress, onDone, onError } = {}) {
  let currentConfig = null;
  let lastProgress = null;

  const task = createWorkerTask(WORKER_URL, {
    onProgress: (value) => {
      lastProgress = value;
      onProgress?.(value);
    },
    onDone: (value) => {
      lastProgress = null;
      onDone?.(value);
    },
    onError: (message) => {
      lastProgress = null;
      onError?.(message);
    },
  });

  return {
    start(config) {
      currentConfig = config;
      lastProgress = null;
      task.start(config);
    },
    cancel() {
      if (!task.running) return;
      const partial = buildCancelledResult(currentConfig, lastProgress);
      task.cancel();
      lastProgress = null;
      onDone?.(partial);
    },
    get running() {
      return task.running;
    },
    get usingFallback() {
      return task.usingFallback;
    },
  };
}
