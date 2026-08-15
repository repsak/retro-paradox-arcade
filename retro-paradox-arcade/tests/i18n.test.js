import { describe, it, expect } from './runner.js';
import { createI18n } from '../src/core/i18n.js';
import ru from '../src/data/strings.ru.js';
import en from '../src/data/strings.en.js';

function placeholders(str) {
  return new Set([...str.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
}

describe('core/i18n: словари RU/EN', () => {
  it('одинаковый набор ключей', () => {
    const ruKeys = Object.keys(ru).sort();
    const enKeys = Object.keys(en).sort();
    expect(ruKeys).toEqual(enKeys);
  });

  it('нет пустых значений (undefined/null)', () => {
    for (const [key, value] of Object.entries(ru)) {
      expect(value === undefined || value === null).toBe(false);
    }
    for (const [key, value] of Object.entries(en)) {
      expect(value === undefined || value === null).toBe(false);
    }
  });

  it('совпадение множества плейсхолдеров {…} для каждого ключа', () => {
    const mismatches = [];
    for (const key of Object.keys(ru)) {
      if (!(key in en)) continue;
      const a = placeholders(ru[key]);
      const b = placeholders(en[key]);
      const same = a.size === b.size && [...a].every((p) => b.has(p));
      if (!same) mismatches.push(key);
    }
    expect(mismatches).toEqual([]);
  });
});

describe('core/i18n: createI18n', () => {
  it('t() возвращает строку и подставляет плейсхолдеры', () => {
    const i18n = createI18n({ ru, en }, 'ru');
    expect(i18n.t('common.opened', { k: 12, K: 50 })).toBe('ОТКРЫТО: 12 / 50');
  });

  it('setLang меняет lang и вызывает onChange', () => {
    const i18n = createI18n({ ru, en }, 'ru');
    let changedTo = null;
    i18n.onChange((lang) => { changedTo = lang; });
    i18n.setLang('en');
    expect(i18n.lang).toBe('en');
    expect(changedTo).toBe('en');
    expect(i18n.t('common.play')).toBe('PLAY');
  });

  it('setLang с тем же языком не вызывает onChange', () => {
    const i18n = createI18n({ ru, en }, 'ru');
    let calls = 0;
    i18n.onChange(() => { calls++; });
    i18n.setLang('ru');
    expect(calls).toBe(0);
  });

  it('отсутствующий ключ в dev-режиме возвращает ⟦ключ⟧', () => {
    const i18n = createI18n({ ru, en }, 'ru');
    expect(i18n.t('common.does-not-exist')).toBe('⟦common.does-not-exist⟧');
  });
});
