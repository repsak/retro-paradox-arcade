// Экран «100 заключённых», режим «Один прогон» (docs/stages/STAGE_10.md).
// Первая полностью рабочая контрольная точка проекта.

import { Screen } from '../gfx/screen.js';
import { Scheduler } from '../core/scheduler.js';
import { runSingle } from './simulation.js';
import { createRoomView } from './view.js';
import { createPanel } from './panel.js';
import { drawHud } from './hud.js';
import { getStrategy } from './strategies/index.js';
import { createButton } from '../ui/controls.js';
import { C } from '../gfx/palette.js';
import { text } from '../gfx/draw.js';
import * as hotkeys from '../ui/hotkeys.js';

const STEP_DURATION_MS = 180;
const HINT_PLAY_KEY = 'retro-paradox-arcade:prisoners-hint-play';
const HINT_MONTECARLO_KEY = 'retro-paradox-arcade:prisoners-hint-montecarlo';
const HINT_CYCLIC_KEY = 'retro-paradox-arcade:prisoners-hint-cyclic';

export const id = 'prisoners';

let ctxRef = null;
let wrap = null;
let canvas = null;
let screen = null;
let panel = null;
let hintEl = null;
let resultEl = null;

let scheduler = null;
let trace = null;
let view = null;

let lastAlpha = 0;
let failedCount = 0;
let resultShown = false;
let storeUnsubs = [];
let hotkeyToken = null;
let playBtn = null;
let pauseBtn = null;
let stepBtn = null;
let skipBtn = null;
let endBtn = null;
let resetBtn = null;

function t(key, params) {
  return ctxRef?.i18n?.t(key, params) ?? key;
}

function hintSeen(key) {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return true;
  }
}

function markHintSeen(key) {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // приватный режим — подсказка просто не запомнится, не критично
  }
}

function showHint(storageKey, textKey) {
  // hintEl-гвард: если в этом же onFinished() уже показан один баннер,
  // второй условие не «сжигает» — оно останется непоказанным и сработает
  // при следующем подходящем прогоне, а не потеряется молча.
  if (hintEl || hintSeen(storageKey) || !ctxRef.settings.hints) return;
  markHintSeen(storageKey);
  hintEl?.remove();
  hintEl = document.createElement('div');
  hintEl.className = 'prisoners-hint';
  const span = document.createElement('span');
  span.textContent = t(textKey);
  const closeBtn = createButton(hintEl, {
    label: t('common.ok'),
    onClick: () => { hintEl?.remove(); hintEl = null; },
  });
  hintEl.prepend(span);
  hintEl.appendChild(closeBtn.el);
  wrap.prepend(hintEl);
}

function clampAlphaSafe(a) {
  return Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 0;
}

function buildHudData() {
  const snap = view.getSnapshot();
  const strategy = getStrategy(trace.config.strategyId);
  return {
    prisonerNumber: snap.currentPrisoner >= 0 ? snap.currentPrisoner + 1 : null,
    boxNumber: snap.currentBox >= 0 ? snap.currentBox + 1 : null,
    opened: snap.attempt,
    k: trace.config.k,
    chainLength: snap.chainLength,
    survived: snap.survivedCount,
    failed: failedCount,
    n: trace.config.n,
    theoreticalP: trace.theoreticalP,
    theoreticalExact: trace.theoreticalExact,
    probabilityKind: strategy.probabilityKind,
    maxCycleLength: trace.decomposition.maxCycleLength,
    finished: scheduler.finished,
    allSurvived: trace.allSurvived,
  };
}

function renderAll(alpha) {
  if (!screen || !view || !scheduler) return;
  if (ctxRef.store.get('pMode') !== 'single') return;
  view.render(clampAlphaSafe(alpha));
  drawHud(screen.ctx, t, buildHudData());
  syncUI();

  if (scheduler.finished && !resultShown) {
    resultShown = true;
    onFinished();
  }
}

function syncUI() {
  if (!scheduler) return;
  const playing = scheduler.playing;
  const finished = scheduler.finished;
  playBtn?.setDisabled(playing || finished);
  pauseBtn?.setDisabled(!playing);
  stepBtn?.setDisabled(playing || finished);
  skipBtn?.setDisabled(playing || finished);
  endBtn?.setDisabled(playing || finished);
  panel?.setDisabled(playing);
}

function onFinished() {
  ctxRef.audio?.play(trace.allSurvived ? 'victory' : 'defeat');
  showResultOverlay();

  if (!trace.allSurvived) showHint(HINT_MONTECARLO_KEY, 'prisoners.hint.montecarlo');
  if (trace.config.strategyId === 'random-naive') showHint(HINT_CYCLIC_KEY, 'prisoners.hint.cyclic');
}

function showResultOverlay() {
  hideResultOverlay();
  resultEl = document.createElement('div');
  resultEl.className = `prisoners-result ${trace.allSurvived ? 'prisoners-result--success' : 'prisoners-result--fail'}`;

  const title = document.createElement('div');
  title.className = 'prisoners-result__title';
  title.textContent = t(trace.allSurvived ? 'prisoners.result.success' : 'prisoners.result.fail');
  resultEl.appendChild(title);

  const cmp = trace.decomposition.maxCycleLength <= trace.config.k ? '≤' : '>';
  const lines = [
    `${t('prisoners.hud.max-cycle')}: ${trace.decomposition.maxCycleLength} ${cmp} ${trace.config.k}`,
    `${t('prisoners.result.strategy')}: ${t(getStrategy(trace.config.strategyId).nameKey)}`,
    `${t('common.seed')}: ${trace.config.seed}`,
  ];
  for (const line of lines) {
    const p = document.createElement('div');
    p.className = 'prisoners-result__line';
    p.textContent = line;
    resultEl.appendChild(p);
  }

  const actions = document.createElement('div');
  actions.className = 'prisoners-result__actions';
  createButton(actions, { label: t('prisoners.result.again'), onClick: () => rebuild() });
  createButton(actions, {
    label: t('prisoners.result.new-seed'),
    onClick: () => ctxRef.store.set('pSeed', Math.random().toString(36).slice(2, 10)),
  });
  createButton(actions, { label: t('prisoners.result.run-montecarlo'), onClick: () => {} }).setDisabled(true);
  resultEl.appendChild(actions);

  wrap.querySelector('.prisoners-screen__canvas').appendChild(resultEl);
}

function hideResultOverlay() {
  resultEl?.remove();
  resultEl = null;
}

function drawSoonStub() {
  screen.clear(C.BG_DARK);
  text(screen.ctx, t('common.soon'), screen.width / 2, screen.height / 2, {
    size: 'big', color: C.YELLOW, align: 'center',
  });
}

function rebuild() {
  const mode = ctxRef.store.get('pMode');
  if (mode !== 'single') {
    scheduler?.pause();
    hideResultOverlay();
    drawSoonStub();
    for (const btn of [playBtn, pauseBtn, stepBtn, skipBtn, endBtn]) btn?.setDisabled(true);
    panel?.setDisabled(false);
    return;
  }

  const n = ctxRef.store.get('pN');
  const k = ctxRef.store.get('pK');
  const strategyId = ctxRef.store.get('pStrategy');
  const seed = ctxRef.store.get('pSeed');

  failedCount = 0;
  resultShown = false;
  hideResultOverlay();

  trace = runSingle({ n, k, strategyId, seed });
  view = createRoomView(screen, trace);
  view.setShowCycles(ctxRef.store.get('pShowCycles'));
  view.setShowNumbers(ctxRef.store.get('pShowNumbers'));

  scheduler.setStepDuration(STEP_DURATION_MS);
  scheduler.setSpeed(ctxRef.store.get('pSpeed'));
  scheduler.load(trace.steps.length);

  lastAlpha = 0;
  renderAll(0);
}

function skipToNextPrisoner() {
  if (!scheduler || scheduler.finished || scheduler.playing) return;
  let target = trace.steps.length;
  for (let i = scheduler.index; i < trace.steps.length; i++) {
    if (trace.steps[i].type === 'leave') {
      target = i + 1;
      break;
    }
  }
  scheduler.seek(target);
  lastAlpha = 0;
  renderAll(0);
}

export function mount(container, ctx) {
  ctxRef = ctx;

  wrap = document.createElement('div');
  wrap.className = 'prisoners-screen';
  container.appendChild(wrap);

  const left = document.createElement('div');
  left.className = 'prisoners-screen__left';
  wrap.appendChild(left);

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'prisoners-screen__canvas';
  canvas = document.createElement('canvas');
  canvasWrap.appendChild(canvas);
  left.appendChild(canvasWrap);
  screen = new Screen(canvas, 480, 270);

  const playback = document.createElement('div');
  playback.className = 'prisoners-screen__playback';
  left.appendChild(playback);

  playBtn = createButton(playback, { label: t('common.play'), onClick: () => { scheduler.play(); syncUI(); } });
  pauseBtn = createButton(playback, { label: t('common.pause'), onClick: () => { scheduler.pause(); syncUI(); } });
  stepBtn = createButton(playback, { label: t('common.step'), onClick: () => { scheduler.stepOnce(); syncUI(); } });
  skipBtn = createButton(playback, { label: t('prisoners.panel.skip-prisoner'), onClick: () => skipToNextPrisoner() });
  endBtn = createButton(playback, { label: t('common.skip-to-end'), onClick: () => { scheduler.skipToEnd(); syncUI(); } });
  resetBtn = createButton(playback, { label: t('common.reset'), onClick: () => rebuild() });

  const panelHost = document.createElement('div');
  panelHost.className = 'prisoners-screen__panel';
  wrap.appendChild(panelHost);
  panel = createPanel(panelHost, ctx);

  scheduler = new Scheduler({
    onStep: (index) => {
      const step = trace.steps[index];
      view.applyStep(step);
      if (step.type === 'fail') failedCount++;
    },
    onFrame: (alpha) => {
      lastAlpha = alpha;
      renderAll(alpha);
    },
  });

  storeUnsubs = [
    ctx.store.subscribe('pN', rebuild),
    ctx.store.subscribe('pK', rebuild),
    ctx.store.subscribe('pStrategy', rebuild),
    ctx.store.subscribe('pSeed', rebuild),
    ctx.store.subscribe('pMode', rebuild),
    ctx.store.subscribe('pSpeed', (v) => scheduler.setSpeed(v)),
    ctx.store.subscribe('pShowCycles', (v) => { view?.setShowCycles(v); renderAll(lastAlpha); }),
    ctx.store.subscribe('pShowNumbers', (v) => { view?.setShowNumbers(v); renderAll(lastAlpha); }),
  ];

  hotkeyToken = hotkeys.register({
    space: () => { if (scheduler) { scheduler.toggle(); syncUI(); } },
    arrowright: () => { scheduler?.stepOnce(); syncUI(); },
    'shift+arrowright': () => skipToNextPrisoner(),
    end: () => { scheduler?.skipToEnd(); syncUI(); },
    r: () => rebuild(),
    n: () => ctx.store.set('pSeed', Math.random().toString(36).slice(2, 10)),
    c: () => ctx.store.set('pShowCycles', !ctx.store.get('pShowCycles')),
  });

  rebuild();
  showHint(HINT_PLAY_KEY, 'prisoners.hint.play');
}

export function unmount() {
  hotkeys.unregister(hotkeyToken);
  hotkeyToken = null;

  storeUnsubs.forEach((fn) => fn());
  storeUnsubs = [];

  scheduler?.pause();
  scheduler = null;

  panel?.destroy();
  panel = null;

  hintEl?.remove();
  hintEl = null;
  resultEl = null;

  screen?.destroy();
  screen = null;
  canvas = null;

  wrap?.remove();
  wrap = null;

  trace = null;
  view = null;
  ctxRef = null;
}

function redraw() {
  if (!screen) return;
  if (ctxRef.store.get('pMode') !== 'single') {
    drawSoonStub();
    return;
  }
  if (scheduler) renderAll(lastAlpha);
}

export function onResize() {
  screen?.resize();
  redraw();
}

export function onLangChange() {
  panel?.refreshLabels();
  playBtn?.refreshLabels(t('common.play'));
  pauseBtn?.refreshLabels(t('common.pause'));
  stepBtn?.refreshLabels(t('common.step'));
  skipBtn?.refreshLabels(t('prisoners.panel.skip-prisoner'));
  endBtn?.refreshLabels(t('common.skip-to-end'));
  resetBtn?.refreshLabels(t('common.reset'));
  redraw();
  if (resultEl) showResultOverlay();
}

export default { id, mount, unmount, onResize, onLangChange };
