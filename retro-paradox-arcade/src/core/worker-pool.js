// BROWSER-ONLY: Worker и dynamic import, не исполняется внутри самого Web Worker.
//
// Модуль по workerUrl должен уметь работать в двух режимах:
//  - как настоящий Worker (слушает self.onmessage, шлёт {type:'progress'|'done'|'error'});
//  - как обычный ES-модуль с именованным экспортом `runInMainThread(payload, callbacks)`,
//    который считает то же самое чанками через setTimeout(…, 0) — это и есть фолбэк.

export function createWorkerTask(workerUrl, { onProgress, onDone, onError } = {}) {
  let worker = null;
  let running = false;
  let fallbackHandle = null;
  let usingFallback = false;

  function handleMessage(msg) {
    if (!msg) return;
    if (msg.type === 'progress') onProgress?.(msg.value);
    else if (msg.type === 'done') { running = false; onDone?.(msg.value); }
    else if (msg.type === 'error') { running = false; onError?.(msg.error); }
  }

  async function runFallback(payload) {
    usingFallback = true;
    try {
      const mod = await import(/* @vite-ignore */ workerUrl);
      if (typeof mod.runInMainThread !== 'function') {
        throw new Error('Module does not support the no-Worker fallback (missing runInMainThread)');
      }
      fallbackHandle = mod.runInMainThread(payload, {
        onProgress: (value) => onProgress?.(value),
        onDone: (value) => { running = false; onDone?.(value); },
        onError: (err) => { running = false; onError?.(err); },
      });
    } catch (err) {
      running = false;
      onError?.(err?.message || String(err));
    }
  }

  async function start(payload) {
    if (running) return;
    running = true;
    usingFallback = false;

    let createdWorker = null;
    try {
      createdWorker = new Worker(workerUrl, { type: 'module' });
    } catch {
      createdWorker = null;
    }

    if (!createdWorker) {
      await runFallback(payload);
      return;
    }

    worker = createdWorker;
    worker.onmessage = (e) => handleMessage(e.data);
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      runFallback(payload);
    };
    worker.postMessage(payload);
  }

  function cancel() {
    running = false;
    if (worker) {
      worker.terminate();
      worker = null;
    }
    fallbackHandle?.cancel?.();
    fallbackHandle = null;
  }

  return {
    start,
    cancel,
    get running() {
      return running;
    },
    get usingFallback() {
      return usingFallback;
    },
  };
}
