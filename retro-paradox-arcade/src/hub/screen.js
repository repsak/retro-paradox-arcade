import { Screen } from '../gfx/screen.js';
import { rect, frame, rectOutline, text as drawText } from '../gfx/draw.js';
import { drawSprite } from '../gfx/sprites.js';
import { C, ROLE } from '../gfx/palette.js';
import * as hotkeys from '../ui/hotkeys.js';

const HINT_SEEN_KEY = 'retro-paradox-arcade:hub-hint-seen';

const CARDS = [
  { id: 'prisoners', titleKey: 'hub.card.prisoners.title', hookKey: 'hub.card.prisoners.hook', rect: { x: 20, y: 54, w: 210, h: 118 } },
  { id: 'gametheory', titleKey: 'hub.card.gametheory.title', hookKey: 'hub.card.gametheory.hook', rect: { x: 250, y: 54, w: 210, h: 118 } },
  { id: 'theory', titleKey: 'hub.card.theory.title', hookKey: 'hub.card.theory.hook', rect: { x: 20, y: 182, w: 440, h: 54 } },
];

const BOX_GRID_COLS = 9;
const BOX_GRID_ROWS = 3;
const BOX_SIZE = 6;
const BOX_GAP = 2;
const BOX_BLINK_INTERVAL_MS = 550;
const BOX_BLINK_DURATION_MS = 220;
const BOT_SWITCH_INTERVAL_MS = 1300;
const HINT_BLINK_INTERVAL_MS = 500;

export const id = 'hub';

let screen = null;
let canvas = null;
let ctxRef = null;
let rafId = null;
let hotkeyToken = null;

let selected = 0;
let lastTopSelected = 0;

let lastBoxBlinkAt = 0;
let blinkingBoxIndex = -1;
let blinkingBoxUntil = 0;

let lastBotSwitchAt = 0;
let botAState = 'cooperate';
let botBState = 'defect';

let showFirstVisitHint = false;
let hintVisible = true;
let lastHintBlinkAt = 0;

function t(key) {
  return ctxRef?.i18n?.t(key) ?? key;
}

function pointInRect(x, y, r) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

function setSelected(next, playSound = true) {
  if (next === selected) return;
  selected = next;
  if (selected !== 2) lastTopSelected = selected;
  if (playSound) ctxRef?.audio?.play('move');
}

function moveSelection(direction) {
  if (direction === 'left' && selected === 1) setSelected(0);
  else if (direction === 'right' && selected === 0) setSelected(1);
  else if (direction === 'down' && selected !== 2) setSelected(2);
  else if (direction === 'up' && selected === 2) setSelected(lastTopSelected);
}

function activate() {
  ctxRef?.audio?.play('select');
  ctxRef?.bus?.emit('nav:go', { id: CARDS[selected].id });
}

function drawBoxGrid(x, y) {
  let i = 0;
  for (let row = 0; row < BOX_GRID_ROWS; row++) {
    for (let col = 0; col < BOX_GRID_COLS; col++) {
      const bx = x + col * (BOX_SIZE + BOX_GAP);
      const by = y + row * (BOX_SIZE + BOX_GAP);
      const isBlinking = i === blinkingBoxIndex;
      rect(screen.ctx, bx, by, BOX_SIZE, BOX_SIZE, isBlinking ? ROLE.BOX_OPEN : ROLE.BOX_CLOSED);
      i++;
    }
  }
}

function drawCard(card, index) {
  const { x, y, w, h } = card.rect;
  const isSelected = index === selected;

  frame(screen.ctx, x, y, w, h, {
    light: isSelected ? C.YELLOW : C.BG_PANEL_HI,
    dark: C.GRAY_DARK,
    fill: isSelected ? C.BG_PANEL_HI : C.BG_PANEL,
  });
  if (isSelected) {
    rectOutline(screen.ctx, x, y, w, h, C.YELLOW);
  }

  drawText(screen.ctx, t(card.titleKey), x + w / 2, y + 8, {
    size: 'small', color: C.WHITE, align: 'center', maxWidth: w - 12,
  });

  if (card.id === 'prisoners') {
    drawBoxGrid(x + (w - (BOX_GRID_COLS * (BOX_SIZE + BOX_GAP) - BOX_GAP)) / 2, y + 30);
  } else if (card.id === 'gametheory') {
    const botY = y + 30;
    drawText(screen.ctx, 'C', x + w / 2 - 34, botY - 10, { size: 'small', color: ROLE.SUCCESS_TEXT, align: 'center' });
    drawText(screen.ctx, 'VS', x + w / 2, botY + 6, { size: 'small', color: C.GRAY_MID, align: 'center' });
    drawText(screen.ctx, 'D', x + w / 2 + 34, botY - 10, { size: 'small', color: ROLE.FAIL_TEXT, align: 'center' });
    drawSprite(screen.ctx, botAState === 'cooperate' ? 'bot-cooperate' : 'bot-defect', x + w / 2 - 50, botY, { frame: 0 });
    drawSprite(screen.ctx, botBState === 'cooperate' ? 'bot-cooperate' : 'bot-defect', x + w / 2 + 18, botY, { frame: 0 });
  }

  drawText(screen.ctx, t(card.hookKey), x + w / 2, y + h - 16, {
    size: 'small', color: C.GRAY_LIGHT, align: 'center', maxWidth: w - 12,
  });

  if (isSelected) {
    drawText(screen.ctx, '►', x - 10, y + h / 2 - 3, { size: 'small', color: C.YELLOW, align: 'left' });
  }
}

function draw() {
  if (!screen) return;
  screen.clear(C.BG_DARK);

  drawText(screen.ctx, t('hub.title'), screen.width / 2, 8, {
    size: 'big', color: C.WHITE, align: 'center',
  });
  drawText(screen.ctx, t('hub.subtitle'), screen.width / 2, 34, {
    size: 'small', color: C.GRAY_MID, align: 'center',
  });

  CARDS.forEach((card, index) => drawCard(card, index));

  drawText(screen.ctx, t('hub.nav.hint'), screen.width / 2, 246, {
    size: 'small', color: C.GRAY_MID, align: 'center',
  });

  if (showFirstVisitHint && hintVisible) {
    drawText(screen.ctx, t('hub.hint.server'), screen.width / 2, 258, {
      size: 'small', color: C.YELLOW, align: 'center',
    });
  }
}

function loop(now) {
  if (now - lastBoxBlinkAt > BOX_BLINK_INTERVAL_MS) {
    lastBoxBlinkAt = now;
    blinkingBoxIndex = Math.floor(Math.random() * BOX_GRID_COLS * BOX_GRID_ROWS);
    blinkingBoxUntil = now + BOX_BLINK_DURATION_MS;
  }
  if (blinkingBoxIndex !== -1 && now > blinkingBoxUntil) {
    blinkingBoxIndex = -1;
  }

  if (now - lastBotSwitchAt > BOT_SWITCH_INTERVAL_MS) {
    lastBotSwitchAt = now;
    botAState = botAState === 'cooperate' ? 'defect' : 'cooperate';
    botBState = botBState === 'cooperate' ? 'defect' : 'cooperate';
  }

  if (showFirstVisitHint && now - lastHintBlinkAt > HINT_BLINK_INTERVAL_MS) {
    lastHintBlinkAt = now;
    hintVisible = !hintVisible;
  }

  draw();
  rafId = requestAnimationFrame(loop);
}

function hitTestCard(logicalX, logicalY) {
  for (let i = 0; i < CARDS.length; i++) {
    if (pointInRect(logicalX, logicalY, CARDS[i].rect)) return i;
  }
  return -1;
}

function onMouseMove(e) {
  const { x, y } = screen.toLogical(e.clientX, e.clientY);
  const hit = hitTestCard(x, y);
  canvas.style.cursor = hit === -1 ? 'default' : 'pointer';
  if (hit !== -1) setSelected(hit);
}

function onClick(e) {
  const { x, y } = screen.toLogical(e.clientX, e.clientY);
  const hit = hitTestCard(x, y);
  if (hit !== -1) {
    setSelected(hit, false);
    activate();
  }
}

export function mount(container, ctx) {
  ctxRef = ctx;
  canvas = document.createElement('canvas');
  container.appendChild(canvas);
  screen = new Screen(canvas, 480, 270);

  selected = 0;
  lastTopSelected = 0;
  blinkingBoxIndex = -1;

  let seen = false;
  try {
    seen = localStorage.getItem(HINT_SEEN_KEY) === '1';
    if (!seen) localStorage.setItem(HINT_SEEN_KEY, '1');
  } catch {
    // приватный режим — считаем, что подсказка уже была показана
    seen = true;
  }
  showFirstVisitHint = !seen;

  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  hotkeyToken = hotkeys.register({
    arrowleft: () => moveSelection('left'),
    arrowright: () => moveSelection('right'),
    arrowup: () => moveSelection('up'),
    arrowdown: () => moveSelection('down'),
    enter: () => activate(),
  });

  rafId = requestAnimationFrame(loop);
}

export function unmount() {
  if (rafId !== null) cancelAnimationFrame(rafId);
  rafId = null;

  hotkeys.unregister(hotkeyToken);
  hotkeyToken = null;

  canvas?.removeEventListener('mousemove', onMouseMove);
  canvas?.removeEventListener('click', onClick);

  screen?.destroy();
  canvas?.remove();
  screen = null;
  canvas = null;
  ctxRef = null;
}

export function onResize() {
  screen?.resize();
}

export function onLangChange() {
  // draw() вызывается из активного rAF-цикла — здесь ничего дополнительно не нужно.
}

export default { id, mount, unmount, onResize, onLangChange };
