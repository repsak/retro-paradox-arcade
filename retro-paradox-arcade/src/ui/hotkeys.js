// Глобальные горячие клавиши. Один window-обработчик на всё приложение;
// экраны накладывают свои привязки через register() и обязаны снять их
// в unmount() через unregister(token).

const registry = new Map(); // normalizedKey -> entry[]
let installed = false;

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function normalizeKey(e) {
  const parts = [];
  if (e.ctrlKey) parts.push('ctrl');
  if (e.altKey) parts.push('alt');
  if (e.metaKey) parts.push('meta');
  const rawKey = e.key === ' ' ? 'space' : e.key;
  // Shift не добавляем для однобуквенных клавиш — e.key уже содержит
  // «сдвинутый» символ (например, '?'), дублирование даст ложный ключ.
  if (e.shiftKey && rawKey.length > 1) parts.push('shift');
  parts.push(rawKey.toLowerCase());
  return parts.join('+');
}

function handleKeydown(e) {
  if (isTypingTarget(e.target)) return;
  const key = normalizeKey(e);
  const handlers = registry.get(key);
  if (!handlers || handlers.length === 0) return;
  // Последний зарегистрированный обработчик — приоритет у активного экрана.
  handlers[handlers.length - 1].handler(e);
}

/** Устанавливает единственный глобальный обработчик keydown. Идемпотентно. */
export function install() {
  if (installed) return;
  installed = true;
  window.addEventListener('keydown', handleKeydown);
}

/**
 * @param {Record<string, (e: KeyboardEvent) => void>} map ключи в формате
 *   '1', 'space', 'arrowright', 'shift+arrowright', 'end', 'r', '?', …
 * @returns {object} токен для unregister()
 */
export function register(map) {
  const entries = Object.entries(map).map(([key, handler]) => {
    const normalized = key.toLowerCase();
    if (!registry.has(normalized)) registry.set(normalized, []);
    const entry = { handler };
    registry.get(normalized).push(entry);
    return [normalized, entry];
  });
  return { entries };
}

/** @param {object} token — значение, возвращённое register() */
export function unregister(token) {
  if (!token) return;
  for (const [normalized, entry] of token.entries) {
    const arr = registry.get(normalized);
    if (!arr) continue;
    const idx = arr.indexOf(entry);
    if (idx !== -1) arr.splice(idx, 1);
  }
}
