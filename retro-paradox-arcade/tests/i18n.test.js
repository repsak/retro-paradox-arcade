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

// ---------------------------------------------------------------------------
// Статический анализ src/ (STAGE_22, docs/stages/STAGE_22.md §1).
//
// Работает только при локальном dev-сервере с автогенерируемым HTML-листингом
// каталогов (`python3 -m http.server`, как рекомендует README) — так тесты
// узнают список файлов без Node fs. На статическом хостинге (GitHub Pages и
// т.п.) листинга нет, `listFilesRecursive` возвращает null, и оба теста ниже
// молча пропускаются (return без assert), а не падают: их задача — ловить
// забытые строки при разработке, а не блокировать прод рантайм.
// ---------------------------------------------------------------------------

const CYRILLIC_RE = /[А-Яа-яЁё]/;

// Ключи, значение которых собирается ТОЛЬКО шаблонной строкой
// (`t(\`gt.strategy.${id}.lesson\`)` и т.п.) — их полный текст никогда не
// встречается литералом в исходниках, поэтому обычный grep их не найдёт.
// Список сверен вручную с `grep -rnE "t\(\`[^\`]*\$\{" src/`.
const DYNAMIC_KEY_PATTERNS = [
  /^gt\.strategy\..*\.lesson$/,
  /^gt\.duel\.comment\./,
  /^gt\.duel\.preset\./,
  /^gt\.insight\./,
  /^gt\.evo\.story\./,
  /^prisoners\.mc\.tab\./,
  /^prisoners\.duel\.preset\./,
  /^common\.(tournament|duel|evolution|custom)$/,
];

function isDynamicKey(key) {
  return DYNAMIC_KEY_PATTERNS.some((re) => re.test(key));
}

// Не текст — таблица растровых глифов шрифта, где кириллические буквы служат
// КЛЮЧАМИ словаря (сама форма пиксельного глифа), а не отображаемой строкой.
// Поддержка RU-алфавита в bitmap-font структурно требует этих символов.
const CYRILLIC_EXEMPT_FILES = ['/src/gfx/glyphs.js'];

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

async function listFilesRecursive(basePath) {
  let res;
  try {
    res = await fetch(basePath, { cache: 'no-store' });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const html = await res.text();
  if (!html.includes('Directory listing')) return null;

  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  const files = [];
  for (const href of hrefs) {
    if (href.startsWith('..') || href.startsWith('http')) continue;
    const full = basePath + href;
    if (href.endsWith('/')) {
      const nested = await listFilesRecursive(full);
      if (nested) files.push(...nested);
    } else if (href.endsWith('.js')) {
      files.push(full);
    }
  }
  return files;
}

describe('src/: статический анализ исходников (только с python http.server)', () => {
  it.slow('в src/ нет кириллицы вне data/strings.ru.js и таблицы глифов', async () => {
    const files = await listFilesRecursive('/src/');
    if (!files) return;

    const offenders = [];
    for (const path of files) {
      if (path.endsWith('/data/strings.ru.js')) continue;
      if (CYRILLIC_EXEMPT_FILES.includes(path)) continue;
      const text = await (await fetch(path, { cache: 'no-store' })).text();
      if (CYRILLIC_RE.test(stripComments(text))) offenders.push(path);
    }
    expect(offenders).toEqual([]);
  });

  it.slow('каждый нединамический ключ RU встречается в src/ хотя бы один раз', async () => {
    const files = await listFilesRecursive('/src/');
    if (!files) return;

    const sources = await Promise.all(files.map(async (p) => (await fetch(p, { cache: 'no-store' })).text()));
    const combined = sources.join('\n');
    const missing = Object.keys(ru).filter((key) => !isDynamicKey(key) && !combined.includes(key));
    expect(missing).toEqual([]);
  });
});
