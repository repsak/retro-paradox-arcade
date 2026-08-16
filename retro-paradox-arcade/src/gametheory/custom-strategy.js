// Не обращается к DOM — работает и в основном потоке, и в Web Worker.
//
// docs/stages/STAGE_20.md.
//
// Модель: конечный автомат Мура (≤4 состояний), реагирующий только на ПОСЛЕДНИЙ
// ход соперника. Состояние = {move: 'C'|'D', onC: stateIndex, onD: stateIndex}.
// Честная оговорка, которую обязан показать UI: настоящий Pavlov реагирует на
// СВОЮ выплату, а не на ход соперника, поэтому автомат его не воспроизводит
// полностью — пресет PAVLOV ниже намеренно совпадает по переходам с TFT, и
// recognizeMatch() для него честно вернёт 'tit-for-tat', а не 'pavlov'.

import { playMatch } from './match.js';
import { DEFAULT_PAYOFF } from './payoff.js';
import { makeRng } from '../core/rng.js';
import { BUILTIN_STRATEGIES } from './strategies/index.js';

export const MIN_STATES = 1;
export const MAX_STATES = 4;
export const MAX_NAME_LENGTH = 20;

export const PRESETS = {
  ALLC: { states: [{ move: 'C', onC: 0, onD: 0 }], start: 0 },
  ALLD: { states: [{ move: 'D', onC: 0, onD: 0 }], start: 0 },
  TFT: {
    states: [
      { move: 'C', onC: 0, onD: 1 },
      { move: 'D', onC: 0, onD: 1 },
    ],
    start: 0,
  },
  GRIM: {
    states: [
      { move: 'C', onC: 0, onD: 1 },
      { move: 'D', onC: 1, onD: 1 },
    ],
    start: 0,
  },
  // Намеренно совпадает по переходам с TFT — см. комментарий в шапке файла.
  PAVLOV: {
    states: [
      { move: 'C', onC: 0, onD: 1 },
      { move: 'D', onC: 0, onD: 1 },
    ],
    start: 0,
  },
  TF2T: {
    states: [
      { move: 'C', onC: 0, onD: 1 },
      { move: 'C', onC: 0, onD: 2 },
      { move: 'D', onC: 0, onD: 2 },
    ],
    start: 0,
  },
};

/**
 * @param {{states: Array<{move:'C'|'D', onC:number, onD:number}>, start:number}} definition
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validateAutomaton(definition) {
  const errors = [];
  const states = definition?.states ?? [];
  const n = states.length;

  if (n < MIN_STATES || n > MAX_STATES) {
    errors.push('error.custom.states-count');
  }
  if (definition?.start === undefined || definition.start < 0 || definition.start >= n) {
    errors.push('error.custom.start-invalid');
  }
  for (const s of states) {
    if (s.move !== 'C' && s.move !== 'D') {
      errors.push('error.custom.move-invalid');
    }
    if (!Number.isInteger(s.onC) || s.onC < 0 || s.onC >= n) {
      errors.push('error.custom.transition-invalid');
    }
    if (!Number.isInteger(s.onD) || s.onD < 0 || s.onD >= n) {
      errors.push('error.custom.transition-invalid');
    }
  }

  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

/**
 * @param {{name?: string, existingNames?: string[]}} opts
 */
export function validateName(name, existingNames = []) {
  const errors = [];
  const trimmed = (name ?? '').trim();
  if (trimmed.length === 0) errors.push('error.custom.name-empty');
  if (trimmed.length > MAX_NAME_LENGTH) errors.push('error.custom.name-too-long');
  if (existingNames.some((n) => n.toLowerCase() === trimmed.toLowerCase())) {
    errors.push('error.custom.name-duplicate');
  }
  return { valid: errors.length === 0, errors };
}

function walk(definition, edgeFn, startSet) {
  const visited = new Set(startSet);
  const queue = [...startSet];
  while (queue.length > 0) {
    const s = queue.pop();
    for (const next of edgeFn(s)) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return visited;
}

/**
 * Флаги Аксельрода, вычисленные обходом графа состояний (не эвристикой).
 * @param {{states: Array, start: number}} definition
 * @returns {{nice: boolean, retaliatory: boolean, forgiving: boolean, clear: boolean}}
 */
export function computeFlags(definition) {
  const { states, start } = definition;

  // Добрая: пока соперник только сотрудничает, автомат остаётся в состояниях с ходом C.
  const cOnlyReachable = walk(definition, (s) => [states[s].onC], [start]);
  const nice = [...cOnlyReachable].every((s) => states[s].move === 'C');

  const allReachable = walk(definition, (s) => [states[s].onC, states[s].onD], [start]);

  // Отзывчивая: из какого-то достижимого состояния переход по D ведёт в состояние с ходом D.
  let retaliatory = false;
  for (const s of allReachable) {
    if (states[states[s].onD].move === 'D') {
      retaliatory = true;
      break;
    }
  }

  // Прощающая: из любого достижимого «наказывающего» состояния (ход D) можно
  // вернуться в состояние с ходом C, если соперник продолжает сотрудничать.
  let forgiving = true;
  for (const s of allReachable) {
    if (states[s].move !== 'D') continue;
    const viaC = walk(definition, (x) => [states[x].onC], [s]);
    const canEscape = [...viaC].some((x) => states[x].move === 'C');
    if (!canEscape) {
      forgiving = false;
      break;
    }
  }

  return { nice, retaliatory, forgiving, clear: true };
}

/** Состояния, недостижимые из стартового — подсвечиваются предупреждением, не ошибкой. */
export function findUnreachableStates(definition) {
  const { states, start } = definition;
  const reachable = walk(definition, (s) => [states[s].onC, states[s].onD], [start]);
  return states.map((_, i) => i).filter((i) => !reachable.has(i));
}

/**
 * Прогоняет автомат против явно заданной последовательности ходов соперника
 * и возвращает ход, который он сыграет СЛЕДУЮЩИМ (после наблюдения всей history).
 * @param {{states: Array, start: number}} definition
 * @param {Array<'C'|'D'>} opponentHistory
 * @returns {'C'|'D'}
 */
export function runAutomaton(definition, opponentHistory) {
  let current = definition.start;
  for (const move of opponentHistory) {
    const s = definition.states[current];
    current = move === 'C' ? s.onC : s.onD;
  }
  return definition.states[current].move;
}

/**
 * Адаптирует автомат в объект, совместимый с `Player`/`StrategyDescriptor`.
 * `nameKey`/`descKey` — детерминированные ключи; регистрация их текста в
 * словарях i18n (для пользовательского `name`) — забота вызывающего кода в
 * основном потоке (custom-builder.js), а не этого DOM-независимого модуля.
 * @param {{states: Array, start: number}} definition
 * @param {{id: string, name?: string}} meta
 */
export function customStrategyToDescriptor(definition, meta) {
  const { id, name = '' } = meta;
  const flags = computeFlags(definition);
  const shortLabel = (name.trim().slice(0, 4) || 'CUST').toUpperCase();

  return {
    id,
    name,
    definition,
    custom: true,
    nameKey: `gt.custom.name.${id}`,
    descKey: 'gt.custom.generic-desc',
    descParams: { states: definition.states.length },
    shortLabel,
    nice: flags.nice,
    retaliatory: flags.retaliatory,
    forgiving: flags.forgiving,
    clear: flags.clear,
    stochastic: false,

    init() {
      return { current: definition.start };
    },
    play(ctx, st) {
      if (ctx.round > 0) {
        const lastOpp = ctx.opponent[ctx.opponent.length - 1];
        const s = definition.states[st.current];
        st.current = lastOpp === 'C' ? s.onC : s.onD;
      }
      return definition.states[st.current].move;
    },
  };
}

// Все последовательности длины 0..5 (1+2+4+8+16+32 = 63 истории) — покрывает
// требование «включая все последовательности длины ≤ 5» из STAGE_20.md.
function buildHistoryTestSet() {
  const set = [];
  for (let len = 0; len <= 5; len++) {
    const total = 1 << len;
    for (let i = 0; i < total; i++) {
      const seq = [];
      for (let b = len - 1; b >= 0; b--) seq.push((i >> b) & 1 ? 'D' : 'C');
      set.push(seq);
    }
  }
  return set;
}

export const HISTORY_TEST_SET = buildHistoryTestSet();

function responseVector(player, historySet) {
  return historySet.map((h) => {
    const scripted = { id: 'scripted-probe', play: (ctx) => h[ctx.round] ?? 'C' };
    const result = playMatch(player, scripted, {
      rounds: h.length + 1,
      noise: 0,
      payoff: DEFAULT_PAYOFF,
      rng: makeRng('gt-custom-equivalence-probe'),
      recordMoves: true,
    });
    return result.movesA[h.length];
  });
}

/**
 * Сравнивает автомат с библиотекой встроенных (нестохастических) стратегий
 * на ~50 тестовых историях. При полном совпадении векторов ответов
 * возвращает id встроенной стратегии, иначе null.
 * @param {{states: Array, start: number}} definition
 * @param {Array} [builtins]
 * @returns {string|null}
 */
export function recognizeMatch(definition, builtins = BUILTIN_STRATEGIES) {
  const probe = customStrategyToDescriptor(definition, { id: '__probe__', name: '' });
  const automatonVector = responseVector(probe, HISTORY_TEST_SET);

  for (const candidate of builtins) {
    if (candidate.stochastic) continue;
    const candidateVector = responseVector(candidate, HISTORY_TEST_SET);
    if (automatonVector.every((m, i) => m === candidateVector[i])) return candidate.id;
  }
  return null;
}
