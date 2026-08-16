// BROWSER-ONLY: использует localStorage, не исполняется в Web Worker.

const STORAGE_KEY = 'retro-paradox-arcade:v1';

const DEFAULTS = {
  lang: 'ru',
  sound: false,
  crt: false,
  hints: true,
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULTS };
    return { ...DEFAULTS, ...parsed };
  } catch {
    // Повреждённые данные или QuotaExceededError (приватный режим Safari) —
    // молча возвращаем дефолты, не ломая загрузку страницы.
    return { ...DEFAULTS };
  }
}

export function saveSettings(partial) {
  try {
    const next = { ...loadSettings(), ...partial };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Тихо игнорируем — сохранение не критично для работы приложения.
  }
}

// Пользовательские стратегии конструктора (STAGE_20) — отдельный ключ,
// не смешивается с общими настройками.
const CUSTOM_STRATEGIES_KEY = 'retro-paradox-arcade:custom-strategies:v1';
export const MAX_CUSTOM_STRATEGIES = 5;

/** @returns {Array<{id: string, name: string, definition: Object}>} */
export function loadCustomStrategies() {
  try {
    const raw = localStorage.getItem(CUSTOM_STRATEGIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_CUSTOM_STRATEGIES) : [];
  } catch {
    return [];
  }
}

export function saveCustomStrategies(list) {
  try {
    localStorage.setItem(CUSTOM_STRATEGIES_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_STRATEGIES)));
  } catch {
    // Приватный режим / QuotaExceededError — тихо игнорируем.
  }
}
