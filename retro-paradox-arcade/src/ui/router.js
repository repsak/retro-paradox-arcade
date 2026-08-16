import { assertScreenModule } from './screen-base.js';

/**
 * @param {{container: HTMLElement, screens: Record<string, import('./screen-base.js').ScreenModule>,
 *          store: ReturnType<typeof import('../core/store.js').createStore>,
 *          defaultScreen: string, ctx?: Object}} opts
 * @returns {{go: (id: string, params?: Object) => void, current: string}}
 */
export function createRouter({ container, screens, store, defaultScreen, ctx = {} }) {
  const validIds = new Set(Object.keys(screens));
  for (const mod of Object.values(screens)) assertScreenModule(mod);

  let currentId = null;
  let banner = null;

  // Хэш может нести параметры экрана (`#/theory?block=prisoners-8`, STAGE_21
  // «Якорные ссылки») — id и query разбираются раздельно, чтобы вкладки
  // с параметрами не ломали резолюцию текущего экрана.
  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    const qIndex = raw.indexOf('?');
    const idPart = qIndex === -1 ? raw : raw.slice(0, qIndex);
    const id = validIds.has(idPart) ? idPart : null;
    const params = {};
    if (qIndex !== -1) {
      for (const pair of raw.slice(qIndex + 1).split('&')) {
        if (!pair) continue;
        const [key, value] = pair.split('=');
        if (key) params[decodeURIComponent(key)] = value !== undefined ? decodeURIComponent(value) : true;
      }
    }
    return { id, params: Object.keys(params).length ? params : undefined };
  }

  function showErrorBanner() {
    hideErrorBanner();
    banner = document.createElement('div');
    banner.className = 'screen-error-banner';
    banner.textContent = ctx.i18n ? ctx.i18n.t('error.screen.mount-failed') : 'SCREEN FAILED TO LOAD';
    container.parentElement?.insertBefore(banner, container);
  }

  function hideErrorBanner() {
    banner?.remove();
    banner = null;
  }

  function unmountCurrent() {
    if (currentId === null) return;
    try {
      screens[currentId].unmount();
    } catch (err) {
      console.error(`[router] unmount() failed for screen "${currentId}":`, err);
    }
    currentId = null;
  }

  // silent=true — служебный вызов автоматического отката после сбоя mount();
  // баннер об ошибке в этом случае не скрывается, иначе пользователь никогда
  // его не увидит (откат происходит синхронно, в том же тике, без отрисовки).
  function go(id, params, silent = false) {
    const targetId = validIds.has(id) ? id : defaultScreen;

    if (targetId === currentId) {
      if (!silent) hideErrorBanner();
      if (params && typeof screens[targetId].applyParams === 'function') {
        screens[targetId].applyParams(params);
      }
      return;
    }

    unmountCurrent();

    const newHash = `#/${targetId}`;
    if (location.hash !== newHash) location.hash = newHash;

    try {
      if (!silent) hideErrorBanner();
      container.innerHTML = '';
      screens[targetId].mount(container, ctx);
      if (params && typeof screens[targetId].applyParams === 'function') {
        screens[targetId].applyParams(params);
      }
      currentId = targetId;
      store.set('screen', targetId);
    } catch (err) {
      console.error(`[router] screen "${targetId}" failed to load:`, err);
      showErrorBanner();
      if (targetId !== defaultScreen) {
        go(defaultScreen, undefined, true);
      }
    }
  }

  window.addEventListener('hashchange', () => {
    const { id, params } = parseHash();
    go(id ?? defaultScreen, params);
  });

  {
    const { id, params } = parseHash();
    go(id ?? defaultScreen, params);
  }

  return {
    go,
    get current() {
      return currentId;
    },
  };
}
