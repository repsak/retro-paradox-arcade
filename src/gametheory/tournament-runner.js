// Обёртка турнирного режима над core/worker-pool.js — сам движок и воркер
// реализованы в STAGE_16 (tournament.js / tournament.worker.js), здесь только
// протокол start/cancel для экрана, по образцу prisoners/montecarlo.js.
// BROWSER-ONLY: `new URL(..., import.meta.url)`.

import { createWorkerTask } from '../core/worker-pool.js';
import { getCustomStrategies } from './strategies/index.js';

const WORKER_URL = new URL('./tournament.worker.js', import.meta.url);

/**
 * @param {{onProgress?: (value: {donePairs:number, totalPairs:number, elapsedMs:number}) => void,
 *          onDone?: (result: import('./tournament.js').TournamentResult) => void,
 *          onError?: (message: string) => void}} callbacks
 */
export function createTournamentRunner({ onProgress, onDone, onError } = {}) {
  const task = createWorkerTask(WORKER_URL, { onProgress, onDone, onError });

  return {
    start(ids, opts) {
      // Воркер живёт в отдельном модульном графе (STAGE_20) — определения
      // пользовательских стратегий (чистые данные) едут вместе с сообщением,
      // чтобы он мог зарегистрировать их у себя перед запуском.
      const customDefinitions = getCustomStrategies().map((s) => ({
        id: s.id, name: s.name, definition: s.definition,
      }));
      task.start({ ids, opts, customDefinitions });
    },
    cancel() {
      task.cancel();
    },
    get running() {
      return task.running;
    },
    get usingFallback() {
      return task.usingFallback;
    },
  };
}
