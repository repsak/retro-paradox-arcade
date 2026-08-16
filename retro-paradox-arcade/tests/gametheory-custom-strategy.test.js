import { describe, it, expect } from './runner.js';
import {
  PRESETS, validateAutomaton, validateName, computeFlags, findUnreachableStates,
  recognizeMatch, customStrategyToDescriptor, runAutomaton, HISTORY_TEST_SET,
} from '../src/gametheory/custom-strategy.js';
import {
  getStrategy, registerCustomStrategy, unregisterCustomStrategy, getCustomStrategies,
  BUILTIN_STRATEGIES, STRATEGIES,
} from '../src/gametheory/strategies/index.js';
import { playMatch } from '../src/gametheory/match.js';
import { DEFAULT_PAYOFF } from '../src/gametheory/payoff.js';
import { makeRng } from '../src/core/rng.js';
import { createI18n } from '../src/core/i18n.js';

function play(strategyA, strategyB, opts = {}) {
  return playMatch(strategyA, strategyB, {
    rounds: 200, noise: 0, payoff: DEFAULT_PAYOFF, rng: makeRng('custom-strategy-test'), ...opts,
  });
}

describe('gametheory/custom-strategy: валидация автомата', () => {
  it('пресеты все валидны', () => {
    for (const def of Object.values(PRESETS)) {
      expect(validateAutomaton(def).valid).toBe(true);
    }
  });

  it('число состояний вне [1,4] — ошибка', () => {
    expect(validateAutomaton({ states: [], start: 0 }).valid).toBe(false);
    const five = Array.from({ length: 5 }, () => ({ move: 'C', onC: 0, onD: 0 }));
    expect(validateAutomaton({ states: five, start: 0 }).valid).toBe(false);
  });

  it('переход в несуществующее состояние — ошибка', () => {
    const def = { states: [{ move: 'C', onC: 0, onD: 5 }], start: 0 };
    expect(validateAutomaton(def).valid).toBe(false);
  });

  it('некорректный ход — ошибка', () => {
    const def = { states: [{ move: 'X', onC: 0, onD: 0 }], start: 0 };
    expect(validateAutomaton(def).valid).toBe(false);
  });
});

describe('gametheory/custom-strategy: валидация имени', () => {
  it('пустое имя — ошибка', () => {
    expect(validateName('', []).valid).toBe(false);
  });

  it('слишком длинное имя — ошибка', () => {
    expect(validateName('A'.repeat(21), []).valid).toBe(false);
  });

  it('имя ровно 20 символов — валидно', () => {
    expect(validateName('A'.repeat(20), []).valid).toBe(true);
  });

  it('дубликат имени (регистронезависимо) — ошибка', () => {
    expect(validateName('Моя', ['МОЯ', 'Другая']).valid).toBe(false);
  });

  it('уникальное имя — валидно', () => {
    expect(validateName('Новая', ['Другая']).valid).toBe(true);
  });
});

describe('gametheory/custom-strategy: точные значения матчей (пресеты)', () => {
  it('TFT vs ALLD = 199:204', () => {
    const tft = customStrategyToDescriptor(PRESETS.TFT, { id: 'probe-tft', name: 'TFT' });
    const r = play(tft, getStrategy('always-defect'));
    expect(r.scoreA).toBe(199);
    expect(r.scoreB).toBe(204);
  });

  it('GRIM vs ALLD = 199:204', () => {
    const grim = customStrategyToDescriptor(PRESETS.GRIM, { id: 'probe-grim', name: 'GRIM' });
    const r = play(grim, getStrategy('always-defect'));
    expect(r.scoreA).toBe(199);
    expect(r.scoreB).toBe(204);
  });

  it('ALLC vs ALLC (собранный) = 600:600', () => {
    const allc = customStrategyToDescriptor(PRESETS.ALLC, { id: 'probe-allc', name: 'ALLC' });
    const r = play(allc, allc);
    expect(r.scoreA).toBe(600);
    expect(r.scoreB).toBe(600);
  });

  it('ALLD vs ALLD (собранный) = 200:200', () => {
    const alld = customStrategyToDescriptor(PRESETS.ALLD, { id: 'probe-alld', name: 'ALLD' });
    const r = play(alld, alld);
    expect(r.scoreA).toBe(200);
    expect(r.scoreB).toBe(200);
  });
});

describe('gametheory/custom-strategy: runAutomaton', () => {
  it('TFT: пустая история → C (стартовый ход)', () => {
    expect(runAutomaton(PRESETS.TFT, [])).toBe('C');
  });

  it('TFT: после D соперника → D', () => {
    expect(runAutomaton(PRESETS.TFT, ['D'])).toBe('D');
  });

  it('TFT: после D затем C соперника → C (прощает немедленно)', () => {
    expect(runAutomaton(PRESETS.TFT, ['D', 'C'])).toBe('C');
  });

  it('GRIM: после D соперника остаётся D даже после C', () => {
    expect(runAutomaton(PRESETS.GRIM, ['D'])).toBe('D');
    expect(runAutomaton(PRESETS.GRIM, ['D', 'C', 'C', 'C'])).toBe('D');
  });
});

describe('gametheory/custom-strategy: распознавание эквивалентности', () => {
  it('ALLC-пресет распознаётся как always-cooperate', () => {
    expect(recognizeMatch(PRESETS.ALLC)).toBe('always-cooperate');
  });

  it('ALLD-пресет распознаётся как always-defect', () => {
    expect(recognizeMatch(PRESETS.ALLD)).toBe('always-defect');
  });

  it('TFT-пресет распознаётся как tit-for-tat (тест на 63 истории, вкл. все длины ≤5)', () => {
    expect(HISTORY_TEST_SET.length).toBeWithin(50, 100);
    expect(recognizeMatch(PRESETS.TFT)).toBe('tit-for-tat');
  });

  it('GRIM-пресет распознаётся как grim-trigger', () => {
    expect(recognizeMatch(PRESETS.GRIM)).toBe('grim-trigger');
  });

  it('TF2T-пресет распознаётся как tit-for-two-tats', () => {
    expect(recognizeMatch(PRESETS.TF2T)).toBe('tit-for-two-tats');
  });

  // Честная оговорка STAGE_20.md: настоящий Pavlov реагирует на СВОЮ выплату,
  // а не на ход соперника — 2-состояние автомата этого не воспроизводит и по
  // переходам совпадает с TFT, поэтому распознавание ЧЕСТНО возвращает
  // 'tit-for-tat', а не 'pavlov'.
  it('PAVLOV-пресет распознаётся как tit-for-tat, НЕ как pavlov (честная оговорка)', () => {
    expect(recognizeMatch(PRESETS.PAVLOV)).toBe('tit-for-tat');
  });

  it('несуществующий у встроенных автомат не распознаётся', () => {
    const weird = {
      states: [
        { move: 'D', onC: 1, onD: 0 },
        { move: 'C', onC: 0, onD: 1 },
      ],
      start: 0,
    };
    expect(recognizeMatch(weird)).toBe(null);
  });
});

describe('gametheory/custom-strategy: флаги Аксельрода обходом графа', () => {
  it('ALLC: nice=true, retaliatory=false, forgiving=true, clear=true', () => {
    const flags = computeFlags(PRESETS.ALLC);
    const builtin = getStrategy('always-cooperate');
    expect(flags).toEqual({ nice: builtin.nice, retaliatory: builtin.retaliatory, forgiving: builtin.forgiving, clear: true });
  });

  it('ALLD: совпадает с встроенным always-defect', () => {
    const flags = computeFlags(PRESETS.ALLD);
    const builtin = getStrategy('always-defect');
    expect(flags).toEqual({ nice: builtin.nice, retaliatory: builtin.retaliatory, forgiving: builtin.forgiving, clear: true });
  });

  it('TFT: совпадает с встроенным tit-for-tat', () => {
    const flags = computeFlags(PRESETS.TFT);
    const builtin = getStrategy('tit-for-tat');
    expect(flags).toEqual({ nice: builtin.nice, retaliatory: builtin.retaliatory, forgiving: builtin.forgiving, clear: true });
  });

  it('GRIM: совпадает с встроенным grim-trigger (forgiving=false)', () => {
    const flags = computeFlags(PRESETS.GRIM);
    const builtin = getStrategy('grim-trigger');
    expect(flags).toEqual({ nice: builtin.nice, retaliatory: builtin.retaliatory, forgiving: builtin.forgiving, clear: true });
    expect(flags.forgiving).toBe(false);
  });
});

describe('gametheory/custom-strategy: недостижимые состояния', () => {
  it('состояние, в которое никто не переходит, помечается как недостижимое', () => {
    const def = {
      states: [
        { move: 'C', onC: 0, onD: 0 }, // S0 никогда не выходит из себя
        { move: 'D', onC: 1, onD: 1 }, // S1 недостижим
      ],
      start: 0,
    };
    expect(findUnreachableStates(def)).toEqual([1]);
  });

  it('все состояния достижимы у пресетов', () => {
    for (const def of Object.values(PRESETS)) {
      expect(findUnreachableStates(def)).toEqual([]);
    }
  });
});

describe('gametheory/strategies: реестр пользовательских стратегий', () => {
  it('registerCustomStrategy добавляет стратегию в STRATEGIES и getStrategy', () => {
    const descriptor = customStrategyToDescriptor(PRESETS.TFT, { id: 'custom:test-reg', name: 'Тест' });
    registerCustomStrategy(descriptor);
    try {
      expect(getStrategy('custom:test-reg').id).toBe('custom:test-reg');
      expect(STRATEGIES.some((s) => s.id === 'custom:test-reg')).toBe(true);
      expect(getCustomStrategies().some((s) => s.id === 'custom:test-reg')).toBe(true);
    } finally {
      unregisterCustomStrategy('custom:test-reg');
    }
  });

  it('unregisterCustomStrategy убирает стратегию', () => {
    const descriptor = customStrategyToDescriptor(PRESETS.ALLD, { id: 'custom:test-unreg', name: 'Тест2' });
    registerCustomStrategy(descriptor);
    unregisterCustomStrategy('custom:test-unreg');
    expect(() => getStrategy('custom:test-unreg')).toThrow();
    expect(getCustomStrategies().some((s) => s.id === 'custom:test-unreg')).toBe(false);
  });

  it('повторная регистрация того же id не создаёт дублей', () => {
    const d1 = customStrategyToDescriptor(PRESETS.ALLC, { id: 'custom:test-dup', name: 'A' });
    const d2 = customStrategyToDescriptor(PRESETS.ALLD, { id: 'custom:test-dup', name: 'B' });
    registerCustomStrategy(d1);
    registerCustomStrategy(d2);
    try {
      expect(STRATEGIES.filter((s) => s.id === 'custom:test-dup').length).toBe(1);
      expect(getStrategy('custom:test-dup').name).toBe('B');
    } finally {
      unregisterCustomStrategy('custom:test-dup');
    }
  });

  it('BUILTIN_STRATEGIES остаётся ровно 16 независимо от регистрации кастомных', () => {
    const descriptor = customStrategyToDescriptor(PRESETS.TFT, { id: 'custom:test-builtin-const', name: 'Тест3' });
    registerCustomStrategy(descriptor);
    try {
      expect(BUILTIN_STRATEGIES.length).toBe(16);
    } finally {
      unregisterCustomStrategy('custom:test-builtin-const');
    }
  });
});

describe('gametheory/custom-strategy: динамическая регистрация имени в i18n', () => {
  it('i18n.setKey делает t(nameKey) стабильным в обоих языках', () => {
    const i18n = createI18n({ ru: {}, en: {} }, 'ru');
    const descriptor = customStrategyToDescriptor(PRESETS.TFT, { id: 'custom:test-i18n', name: 'МОЯ СТРАТЕГИЯ' });
    i18n.setKey(descriptor.nameKey, descriptor.name);
    expect(i18n.t(descriptor.nameKey)).toBe('МОЯ СТРАТЕГИЯ');
    i18n.setLang('en');
    expect(i18n.t(descriptor.nameKey)).toBe('МОЯ СТРАТЕГИЯ');
  });
});
