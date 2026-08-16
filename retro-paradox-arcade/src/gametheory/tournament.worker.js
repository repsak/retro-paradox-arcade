// Модульный Web Worker для турнирного режима теории игр (docs/stages/STAGE_16.md).
// Импортирует только DOM-независимые модули — работает без изменений и как
// настоящий Worker, и как обычный ES-модуль в фолбэке (see runInMainThread).

import { iterateTournament } from './tournament.js';
import { registerCustomStrategy } from './strategies/index.js';
import { customStrategyToDescriptor } from './custom-strategy.js';

const PROGRESS_MIN_INTERVAL_MS = 50; // не чаще 20 раз/сек (docs/stages/STAGE_16.md)

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

// Web Worker выполняется в отдельном модульном графе: пользовательские
// стратегии, зарегистрированные в основном потоке (STAGE_20), здесь не видны
// автоматически — вызывающая сторона (tournament-runner.js) прикладывает их
// определения (чистые данные, без функций) к каждому сообщению, а здесь они
// регистрируются заново перед запуском турнира.
function registerCustoms(customDefinitions) {
  for (const c of customDefinitions || []) {
    registerCustomStrategy(customStrategyToDescriptor(c.definition, { id: c.id, name: c.name }));
  }
}

/**
 * Дренирует `iterateTournament` по одной паре за макротаск (`setTimeout(…, 0)`).
 * Это даёт две вещи разом: прогресс, отправляемый не чаще 20 раз в секунду
 * (а не после каждой пары, что при большом числе пар само стало бы узким
 * местом postMessage), и кооперативную отмену между парами — критично для
 * фолбэка без Worker, где `terminate()` недоступен и `cancel()` обязан
 * реально прерывать вычисление, а не просто игнорировать его результат.
 * @returns {{cancel(): void}}
 */
export function runTournamentTask({ ids, opts, customDefinitions }, { onProgress, onDone, onError } = {}) {
  registerCustoms(customDefinitions);

  let gen;
  try {
    gen = iterateTournament(ids, opts);
  } catch (err) {
    onError?.(err.message || String(err));
    return { cancel() {} };
  }

  let cancelled = false;
  let lastProgressAt = 0;

  function step() {
    if (cancelled) return;

    let result;
    try {
      result = gen.next();
    } catch (err) {
      onError?.(err.message || String(err));
      return;
    }

    if (result.done) {
      onDone?.(result.value);
      return;
    }

    const t = now();
    if (t - lastProgressAt >= PROGRESS_MIN_INTERVAL_MS) {
      lastProgressAt = t;
      onProgress?.(result.value);
    }
    setTimeout(step, 0);
  }

  step();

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
    runTournamentTask(e.data, {
      onProgress: (value) => self.postMessage({ type: 'progress', value }),
      onDone: (value) => self.postMessage({ type: 'done', value }),
      onError: (message) => self.postMessage({ type: 'error', error: message }),
    });
  };
}

/** Фолбэк-точка входа для core/worker-pool.js, если модульный Worker недоступен. */
export function runInMainThread(payload, callbacks) {
  return runTournamentTask(payload, callbacks);
}
