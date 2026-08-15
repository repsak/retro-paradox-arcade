import { Screen } from './gfx/screen.js';
import { rect, text } from './gfx/draw.js';
import { initFont } from './gfx/bitmap-font.js';
import { C } from './gfx/palette.js';
import { loadSettings, saveSettings } from './core/storage.js';
import { createI18n } from './core/i18n.js';
import { createStore, DEFAULT_STATE } from './core/store.js';
import { createEventBus } from './core/eventbus.js';
import { createAudio } from './core/audio.js';
import { createButton } from './ui/controls.js';
import ru from './data/strings.ru.js';
import en from './data/strings.en.js';

// Порядок инициализации — docs/01_architecture.md §10.
// Шаги 7-8 (регистрация экранов в роутере) появятся в STAGE_05.

// 1. Настройки из localStorage
const settings = loadSettings();

// 2. i18n
const i18n = createI18n({ ru, en }, settings.lang);
document.documentElement.lang = i18n.lang;

// 3. Стор
const store = createStore({ ...DEFAULT_STATE, lang: settings.lang, sound: settings.sound });

// 4. Шина событий
const bus = createEventBus();

// 5. Аудио, без AudioContext — лениво, до первого клика
const audio = createAudio();
audio.setMuted(!store.get('sound'));

// 6. Сохранение настроек с debounce 300 мс
let saveTimer = null;
store.subscribeAll(() => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveSettings({ lang: store.get('lang'), sound: store.get('sound') });
  }, 300);
});

// ---- Шапка: переключатели языка и звука ----
const navEl = document.getElementById('nav');
const settingsEl = document.getElementById('settings');

function langLabel() {
  return i18n.lang.toUpperCase();
}

function soundLabel() {
  return store.get('sound') ? i18n.t('common.sound-on') : i18n.t('common.sound-off');
}

const langBtn = createButton(navEl, {
  label: langLabel(),
  onClick: () => {
    const next = i18n.lang === 'ru' ? 'en' : 'ru';
    i18n.setLang(next);
    store.set('lang', next);
  },
});

const soundBtn = createButton(settingsEl, {
  label: soundLabel(),
  onClick: () => {
    audio.unlock();
    const next = !store.get('sound');
    store.set('sound', next);
    audio.setMuted(!next);
    audio.play('select');
    soundBtn.refreshLabels(soundLabel());
  },
});

i18n.onChange(() => {
  document.documentElement.lang = i18n.lang;
  langBtn.refreshLabels(langLabel());
  soundBtn.refreshLabels(soundLabel());
  requestAnimationFrame(draw);
});

// ---- Демонстрационный canvas (STAGE_00/01), теперь с текстом из шрифта ----
initFont();

const canvas = document.createElement('canvas');
document.getElementById('app').appendChild(canvas);
const screen = new Screen(canvas, 480, 270);

function draw() {
  screen.clear(C.BG_DARK);
  const ctx = screen.ctx;
  const size = 24;

  rect(ctx, 0, 0, size, size, C.RED);
  rect(ctx, screen.width - size, 0, size, size, C.GREEN);
  rect(ctx, 0, screen.height - size, size, size, C.BLUE);
  rect(ctx, screen.width - size, screen.height - size, size, size, C.YELLOW);
  rect(ctx, (screen.width - size) / 2, (screen.height - size) / 2, size, size, C.WHITE);

  text(ctx, i18n.t('common.hub'), screen.width / 2, screen.height - 40, {
    size: 'small', color: C.GRAY_LIGHT, align: 'center',
  });
}

draw();

window.addEventListener('resize', () => {
  requestAnimationFrame(draw);
});
