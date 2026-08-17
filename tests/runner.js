const suites = [];
let currentSuite = null;

export function describe(name, fn) {
  const suite = { name, tests: [], parent: currentSuite };
  const prevSuite = currentSuite;
  currentSuite = suite;
  fn();
  currentSuite = prevSuite;
  if (prevSuite) {
    prevSuite.tests.push({ suite: true, ...suite });
  } else {
    suites.push(suite);
  }
}

export function it(name, fn) {
  if (!currentSuite) throw new Error('it() called outside describe()');
  currentSuite.tests.push({ name, fn, slow: false });
}

it.slow = function (name, fn) {
  if (!currentSuite) throw new Error('it.slow() called outside describe()');
  currentSuite.tests.push({ name, fn, slow: true });
};

class ExpectationError extends Error {}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;

  return aKeys.every((key) => deepEqual(a[key], b[key]));
}

export function expect(actual) {
  return {
    toBe(expected) {
      if (!Object.is(actual, expected)) {
        throw new ExpectationError(`ожидалось ${JSON.stringify(expected)}, получено ${JSON.stringify(actual)}`);
      }
    },
    toEqual(expected) {
      if (!deepEqual(actual, expected)) {
        throw new ExpectationError(`ожидалось ${JSON.stringify(expected)}, получено ${JSON.stringify(actual)}`);
      }
    },
    toBeCloseTo(expected, digits = 2) {
      const epsilon = Math.pow(10, -digits) / 2;
      if (Math.abs(actual - expected) >= epsilon) {
        throw new ExpectationError(`ожидалось ${expected} ± ${epsilon}, получено ${actual}`);
      }
    },
    toBeWithin(min, max) {
      if (actual < min || actual > max) {
        throw new ExpectationError(`ожидалось значение в [${min}, ${max}], получено ${actual}`);
      }
    },
    toThrow() {
      if (typeof actual !== 'function') {
        throw new ExpectationError('toThrow() требует функцию');
      }
      let threw = false;
      try {
        actual();
      } catch {
        threw = true;
      }
      if (!threw) {
        throw new ExpectationError('ожидалось исключение, но функция выполнилась без ошибок');
      }
    },
    toHaveLength(expected) {
      if (!actual || actual.length !== expected) {
        throw new ExpectationError(`ожидалась длина ${expected}, получено ${actual && actual.length}`);
      }
    },
  };
}

function flatten(suite, prefix = '') {
  const fullName = prefix ? `${prefix} > ${suite.name}` : suite.name;
  const results = [];
  for (const item of suite.tests) {
    if (item.suite) {
      results.push(...flatten(item, fullName));
    } else {
      results.push({ suiteName: fullName, ...item });
    }
  }
  return results;
}

export async function run({ includeSlow = false } = {}) {
  const allTests = suites.flatMap((s) => flatten(s));
  const toRun = includeSlow ? allTests : allTests.filter((t) => !t.slow);

  const started = performance.now();
  const results = [];
  for (const test of toRun) {
    try {
      await test.fn(); // fn может быть async
      results.push({ ...test, passed: true, error: null });
    } catch (err) {
      results.push({ ...test, passed: false, error: err.message || String(err) });
    }
  }
  const elapsedMs = Math.round(performance.now() - started);

  const passed = results.filter((r) => r.passed).length;
  const failed = results.length - passed;

  renderReport(results, passed, failed, allTests.length - toRun.length, elapsedMs);

  return { total: results.length, passed, failed };
}

function renderReport(results, passed, failed, skipped, elapsedMs) {
  const root = document.getElementById('test-report') || document.body;
  root.innerHTML = '';
  root.style.fontFamily = 'monospace';

  const summary = document.createElement('div');
  summary.textContent = results.length === 0
    ? '0 тестов'
    : `${results.length} тестов: ${passed} успешно, ${failed} провалено${skipped ? `, ${skipped} пропущено (slow)` : ''}. ВРЕМЯ: ${elapsedMs} мс`;
  summary.style.color = failed > 0 ? '#e0304f' : '#3fc969';
  summary.style.marginBottom = '8px';
  root.appendChild(summary);

  for (const r of results) {
    const line = document.createElement('div');
    line.style.color = r.passed ? '#3fc969' : '#e0304f';
    line.textContent = `${r.passed ? 'PASS' : 'FAIL'}  ${r.suiteName} > ${r.name}${r.error ? ` — ${r.error}` : ''}`;
    root.appendChild(line);
  }
}
