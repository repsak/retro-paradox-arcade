import * as hotkeys from './hotkeys.js';

const ROWS = [
  ['1 … 4', 'common.hotkeys.nav'],
  ['SPACE', 'common.hotkeys.playpause'],
  ['→', 'common.hotkeys.step'],
  ['SHIFT + →', 'common.hotkeys.skip'],
  ['END', 'common.hotkeys.end'],
  ['R', 'common.hotkeys.reset'],
  ['N', 'common.hotkeys.newseed'],
  ['C', 'common.hotkeys.cycles'],
  ['M', 'common.hotkeys.mute'],
  ['?', 'common.hotkeys.help'],
  ['ESC', 'common.hotkeys.close'],
];

let overlayEl = null;
let escToken = null;
let i18nRef = null;

function render() {
  const t = (key) => (i18nRef ? i18nRef.t(key) : key);

  overlayEl = document.createElement('div');
  overlayEl.className = 'help-overlay';

  const panel = document.createElement('div');
  panel.className = 'help-overlay__panel pixel-panel';

  const title = document.createElement('div');
  title.className = 'pixel-panel__title';
  title.textContent = t('common.hotkeys.title');
  panel.appendChild(title);

  const table = document.createElement('table');
  table.className = 'pixel-table';
  const tbody = document.createElement('tbody');
  for (const [key, descKey] of ROWS) {
    const tr = document.createElement('tr');
    const tdKey = document.createElement('td');
    tdKey.textContent = key;
    tdKey.className = 'help-overlay__key';
    const tdDesc = document.createElement('td');
    tdDesc.textContent = t(descKey);
    tr.append(tdKey, tdDesc);
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  panel.appendChild(table);

  overlayEl.appendChild(panel);
  overlayEl.addEventListener('click', (e) => {
    if (e.target === overlayEl) close();
  });
  document.body.appendChild(overlayEl);
}

export function open(i18n) {
  if (overlayEl) return;
  i18nRef = i18n || i18nRef;
  render();
  escToken = hotkeys.register({ escape: () => close() });
}

export function close() {
  if (!overlayEl) return;
  overlayEl.remove();
  overlayEl = null;
  hotkeys.unregister(escToken);
  escToken = null;
}

export function toggle(i18n) {
  if (overlayEl) close();
  else open(i18n);
}

export function isOpen() {
  return overlayEl !== null;
}
