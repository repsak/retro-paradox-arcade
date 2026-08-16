// Экран «Теория игр» — три вкладки: ТУРНИР · ДУЭЛЬ · ЭВОЛЮЦИЯ
// (docs/03_ui_ux_screens.md §3, docs/stages/STAGE_18.md).
//
// Сам экран — тонкая обёртка с переключателем вкладок (`gTab`); содержимое
// каждой вкладки — самостоятельный ScreenModule-подобный субмодуль,
// монтируемый в общий контейнер. «Эволюция» — заглушка до STAGE_19,
// «Дуэль» и «Турнир» реализованы полностью.

import { createSegmented } from '../ui/controls.js';
import { createStubScreen } from '../ui/stub-screen.js';
import duelScreen from './duel-screen.js';
import tournamentScreen from './tournament-screen.js';

export const id = 'gametheory';

const TABS = {
  tournament: tournamentScreen,
  duel: duelScreen,
  evolution: createStubScreen({ id: 'gametheory-evolution', titleKey: 'common.evolution' }),
};
const TAB_ORDER = ['tournament', 'duel', 'evolution'];

let ctxRef = null;
let wrap = null;
let contentHost = null;
let tabControl = null;
let activeTabId = null;
let storeUnsub = null;

function tabLabels() {
  return TAB_ORDER.map((tabId) => ctxRef.i18n.t(`common.${tabId}`));
}

function mountTab(tabId) {
  const targetId = TABS[tabId] ? tabId : 'tournament';
  if (targetId === activeTabId) return;
  if (activeTabId) TABS[activeTabId].unmount();
  activeTabId = targetId;
  TABS[targetId].mount(contentHost, ctxRef);
}

export function mount(container, ctx) {
  ctxRef = ctx;

  wrap = document.createElement('div');
  wrap.className = 'gametheory-screen';
  container.appendChild(wrap);

  const tabsHost = document.createElement('div');
  tabsHost.className = 'gametheory-screen__tabs';
  wrap.appendChild(tabsHost);

  tabControl = createSegmented(tabsHost, {
    options: TAB_ORDER.map((tabId) => ({ value: tabId, label: ctx.i18n.t(`common.${tabId}`) })),
    value: ctx.store.get('gTab'),
    onChange: (v) => ctx.store.set('gTab', v),
  });

  contentHost = document.createElement('div');
  contentHost.className = 'gametheory-screen__content';
  wrap.appendChild(contentHost);

  storeUnsub = ctx.store.subscribe('gTab', (v) => {
    tabControl.setValue(v);
    mountTab(v);
  });

  mountTab(ctx.store.get('gTab'));
}

export function unmount() {
  storeUnsub?.();
  storeUnsub = null;

  if (activeTabId) TABS[activeTabId].unmount();
  activeTabId = null;

  tabControl = null;
  contentHost = null;

  wrap?.remove();
  wrap = null;
  ctxRef = null;
}

export function onResize() {
  if (activeTabId) TABS[activeTabId].onResize();
}

export function onLangChange() {
  tabControl?.refreshLabels(undefined, tabLabels());
  if (activeTabId) TABS[activeTabId].onLangChange();
}

export default { id, mount, unmount, onResize, onLangChange };
