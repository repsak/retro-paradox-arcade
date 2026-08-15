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
