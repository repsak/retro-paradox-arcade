// Работает и в основном потоке, и в Web Worker: не обращается к document.
// (глобальный `location` доступен и в Window, и в WorkerGlobalScope — это не `window`).

const PLACEHOLDER_RE = /\{(\w+)\}/g;

function isDevEnv() {
  return typeof location !== 'undefined' && location.hostname === 'localhost';
}

/**
 * @param {{[lang: string]: Record<string, string>}} dicts
 * @param {string} initialLang
 */
export function createI18n(dicts, initialLang) {
  let lang = initialLang;
  const changeListeners = new Set();

  function t(key, params) {
    const dict = dicts[lang];
    let str = dict ? dict[key] : undefined;

    if (str === undefined) {
      if (isDevEnv()) {
        console.warn(`[i18n] отсутствует ключ "${key}" для языка "${lang}"`);
        return `⟦${key}⟧`;
      }
      return key;
    }

    if (params) {
      str = str.replace(PLACEHOLDER_RE, (match, name) => (
        name in params ? String(params[name]) : match
      ));
    }
    return str;
  }

  // Регистрирует значение ключа во ВСЕХ языках сразу — нужно для свободного
  // текста, который не переводится (напр. имя пользовательской стратегии в
  // STAGE_20): один и тот же текст должен показываться при переключении RU/EN.
  function setKey(key, value) {
    for (const dict of Object.values(dicts)) dict[key] = value;
  }

  function setLang(newLang) {
    if (newLang === lang) return;
    lang = newLang;
    changeListeners.forEach((fn) => fn(lang));
  }

  function onChange(fn) {
    changeListeners.add(fn);
    return () => changeListeners.delete(fn);
  }

  return {
    t,
    setLang,
    setKey,
    get lang() {
      return lang;
    },
    onChange,
  };
}
