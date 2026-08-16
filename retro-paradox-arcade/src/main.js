import { loadSettings, saveSettings, loadCustomStrategies } from './core/storage.js';
import { createI18n } from './core/i18n.js';
import { createStore, DEFAULT_STATE } from './core/store.js';
import { createEventBus } from './core/eventbus.js';
import { createAudio } from './core/audio.js';
import { createButton } from './ui/controls.js';
import { createRouter } from './ui/router.js';
import { initSprites } from './gfx/sprites.js';
import * as hotkeys from './ui/hotkeys.js';
import * as helpOverlay from './ui/help-overlay.js';
import { registerCustomStrategy } from './gametheory/strategies/index.js';
import { customStrategyToDescriptor } from './gametheory/custom-strategy.js';
import ru from './data/strings.ru.js';
import en from './data/strings.en.js';

import hubScreen from './hub/screen.js';
import prisonersScreen from './prisoners/screen.js';
import gametheoryScreen from './gametheory/screen.js';
import theoryScreen from './theory/screen.js';

// Порядок инициализации — docs/01_architecture.md §10.

// 0. Атлас спрайтов — компилируется один раз до первой отрисовки любого экрана.
initSprites();

// 1. Настройки из localStorage
const settings = loadSettings();

// 2. i18n
const i18n = createI18n({ ru, en }, settings.lang);
document.documentElement.lang = i18n.lang;

// 1b. Пользовательские стратегии конструктора (STAGE_20) — регистрируются
// сразу, независимо от того, откроет ли пользователь вкладку «Конструктор»:
// иначе они не появятся в списках турнира/дуэли до первого визита туда.
for (const saved of loadCustomStrategies()) {
  const descriptor = customStrategyToDescriptor(saved.definition, { id: saved.id, name: saved.name });
  registerCustomStrategy(descriptor);
  i18n.setKey(descriptor.nameKey, saved.name);
}

// 3. Стор
const store = createStore({ ...DEFAULT_STATE, lang: settings.lang, sound: settings.sound });

// 4. Шина событий
const bus = createEventBus();

// 5. Аудио, без AudioContext — лениво, до первого клика
const audio = createAudio();
audio.setMuted(!store.get('sound'));

const ctx = { store, i18n, bus, audio, settings };

// 6. Сохранение настроек с debounce 300 мс
let saveTimer = null;
store.subscribeAll(() => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveSettings({ lang: store.get('lang'), sound: store.get('sound') });
  }, 300);
});

// 7. Регистрация экранов в роутере
const screens = {
  hub: hubScreen,
  prisoners: prisonersScreen,
  gametheory: gametheoryScreen,
  theory: theoryScreen,
};

// 8. router.go(hash || 'hub') выполняется внутри createRouter при инициализации
const router = createRouter({
  container: document.getElementById('app'),
  screens,
  store,
  defaultScreen: 'hub',
  ctx,
});

bus.on('nav:go', ({ id, params }) => router.go(id, params));

// 9. Resize — throttle через rAF, доставляется активному экрану
window.addEventListener('resize', () => {
  requestAnimationFrame(() => {
    screens[router.current]?.onResize?.();
  });
});

// 10. Глобальные горячие клавиши
hotkeys.install();
hotkeys.register({
  '1': () => router.go('hub'),
  '2': () => router.go('prisoners'),
  '3': () => router.go('gametheory'),
  '4': () => router.go('theory'),
  '?': () => helpOverlay.toggle(i18n),
});

// ---- Шапка: навигация, язык, звук ----
const navEl = document.getElementById('nav');
const settingsEl = document.getElementById('settings');

const NAV_ITEMS = [
  { id: 'hub', key: 'common.hub' },
  { id: 'prisoners', key: 'hub.card.prisoners.name' },
  { id: 'gametheory', key: 'hub.card.gametheory.name' },
  { id: 'theory', key: 'common.theory' },
];

const navButtons = NAV_ITEMS.map((item) => ({
  ...item,
  btn: createButton(navEl, {
    label: i18n.t(item.key),
    onClick: () => router.go(item.id),
  }),
}));

function updateActiveNav(activeId) {
  for (const { id: itemId, btn } of navButtons) {
    btn.el.classList.toggle('pixel-btn--active-nav', itemId === activeId);
  }
}
store.subscribe('screen', updateActiveNav);
updateActiveNav(router.current);

function langLabel() {
  return i18n.lang.toUpperCase();
}

function soundLabel() {
  return store.get('sound') ? i18n.t('common.sound-on') : i18n.t('common.sound-off');
}

const langBtn = createButton(settingsEl, {
  label: langLabel(),
  onClick: () => {
    const next = i18n.lang === 'ru' ? 'en' : 'ru';
    i18n.setLang(next);
    store.set('lang', next);
  },
});

function toggleSound() {
  audio.unlock();
  const next = !store.get('sound');
  store.set('sound', next);
  audio.setMuted(!next);
  audio.play('select');
  soundBtn.refreshLabels(soundLabel());
}

const soundBtn = createButton(settingsEl, { label: soundLabel(), onClick: toggleSound });

// Горячая клавиша 'M' — заявлена в оверлее справки (common.hotkeys.mute),
// регистрируется здесь, а не в блоке §10, т.к. toggleSound() замкнут на
// soundBtn, который определяется только сейчас.
hotkeys.register({ m: toggleSound });

i18n.onChange(() => {
  document.documentElement.lang = i18n.lang;
  for (const { key, btn } of navButtons) btn.refreshLabels(i18n.t(key));
  langBtn.refreshLabels(langLabel());
  soundBtn.refreshLabels(soundLabel());
  screens[router.current]?.onLangChange?.();
});
