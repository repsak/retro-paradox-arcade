// Последовательный прогон Монте-Карло по всем 6 стратегиям для вкладки
// «Сравнение» (docs/stages/STAGE_12.md). Каждая стратегия считается по
// очереди через createMonteCarloRunner — общий прогресс «стратегия N из 6»
// строится поверх прогресса текущего под-прогона.

import { STRATEGIES } from './strategies/index.js';
import { createMonteCarloRunner } from './montecarlo.js';

/**
 * @param {{onProgress?: (value: {index:number, total:number, strategyId:string,
 *            done:number, runs:number, elapsedMs:number}) => void,
 *          onDone?: (results: Object[]) => void, onError?: (message: string) => void}} callbacks
 */
export function createCompareRunner({ onProgress, onDone, onError } = {}) {
  let runner = null;
  let cancelled = false;
  let results = [];
  let index = 0;
  let baseConfig = null;

  function runNext() {
    if (cancelled) return;

    if (index >= STRATEGIES.length) {
      const finished = results;
      results = [];
      onDone?.(finished);
      return;
    }

    const strategyId = STRATEGIES[index].id;
    const config = { ...baseConfig, strategyId };

    runner = createMonteCarloRunner({
      onProgress: (value) => {
        onProgress?.({
          index, total: STRATEGIES.length, strategyId,
          done: value.done, runs: config.runs, elapsedMs: value.elapsedMs,
        });
      },
      onDone: (result) => {
        if (cancelled) return;
        results.push(result);
        index++;
        runNext();
      },
      onError: (message) => {
        if (cancelled) return;
        onError?.(message);
      },
    });
    runner.start(config);
  }

  return {
    start(config) {
      cancelled = false;
      results = [];
      index = 0;
      baseConfig = config;
      runNext();
    },
    cancel() {
      if (cancelled) return;
      cancelled = true;
      // Прерывание текущего под-прогона отбрасывается (незавершённая
      // стратегия не попадает в таблицу) — наружу отдаём уже готовые
      // результаты, чтобы вызывающая сторона не осталась в «running» навечно.
      runner?.cancel();
      const partial = results;
      results = [];
      onDone?.(partial);
    },
    get running() {
      return !cancelled && index < STRATEGIES.length;
    },
  };
}
