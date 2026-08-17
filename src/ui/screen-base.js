// Контракт экрана. Только типы и валидация — рантайм-логики здесь нет.
//
// ПРАВИЛО: unmount() обязан снять ВСЕ подписки, таймеры, rAF-циклы и воркеры,
// запущенные в mount(). Утечка здесь не будет заметна сразу — она проявится
// на STAGE_22 (NFR-10) при частых переключениях экранов, когда искать будет
// уже поздно.

/**
 * @typedef {Object} AppContext
 * @property {import('../core/store.js').createStore} store
 * @property {ReturnType<typeof import('../core/i18n.js').createI18n>} i18n
 * @property {ReturnType<typeof import('../core/eventbus.js').createEventBus>} bus
 * @property {ReturnType<typeof import('../core/audio.js').createAudio>} audio
 * @property {{lang: string, sound: boolean, crt: boolean, hints: boolean}} settings
 */

/**
 * @typedef {Object} ScreenModule
 * @property {string} id
 * @property {(container: HTMLElement, ctx: AppContext) => void} mount
 * @property {() => void} unmount
 * @property {() => void} onResize
 * @property {() => void} onLangChange
 * @property {(params: Object) => void} [applyParams]
 */

const REQUIRED_METHODS = ['mount', 'unmount', 'onResize', 'onLangChange'];

/**
 * Бросает исключение, если модуль не реализует контракт ScreenModule.
 * Используется роутером при регистрации экранов — ошибка обнаруживается
 * сразу при старте, а не в момент первого mount().
 */
export function assertScreenModule(mod) {
  if (!mod || typeof mod.id !== 'string' || mod.id.length === 0) {
    throw new Error('ScreenModule must have a non-empty string id field');
  }
  for (const name of REQUIRED_METHODS) {
    if (typeof mod[name] !== 'function') {
      throw new Error(`ScreenModule "${mod.id}" does not implement ${name}()`);
    }
  }
}
