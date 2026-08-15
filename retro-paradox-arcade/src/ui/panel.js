let uid = 0;

export function createPanel(container, { title, hi = false } = {}) {
  const el = document.createElement('div');
  el.className = hi ? 'pixel-panel pixel-panel--hi' : 'pixel-panel';

  const titleEl = document.createElement('div');
  titleEl.className = 'pixel-panel__title';
  titleEl.hidden = !title;
  titleEl.textContent = title || '';
  el.appendChild(titleEl);

  const body = document.createElement('div');
  body.className = 'pixel-panel__body';
  el.appendChild(body);

  container.appendChild(el);

  return {
    el,
    body,
    id: `panel-${++uid}`,
    setTitle(text) {
      titleEl.textContent = text || '';
      titleEl.hidden = !text;
    },
    destroy() {
      el.remove();
    },
  };
}
