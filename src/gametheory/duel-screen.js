// Вкладка «Дуэль» экрана «Теория игр» (docs/stages/STAGE_17.md,
// docs/03_ui_ux_screens.md §3.2). Смонтирована не напрямую роутером, а
// экраном-обёрткой `gametheory/screen.js` в контейнер активной вкладки.

import { Screen } from '../gfx/screen.js';
import { Scheduler } from '../core/scheduler.js';
import { createDuelView } from './view.js';
import { detectPatterns, patternActor } from './commentary.js';
import { playMatch } from './match.js';
import { STRATEGIES, getStrategy } from './strategies/index.js';
import { hashSeed, makeRng } from '../core/rng.js';
import { createSelect, createButton } from '../ui/controls.js';
import * as hotkeys from '../ui/hotkeys.js';

const STEP_DURATION_MS = 300; // «300 мс на раунд» — STAGE_17
const COMMENTARY_HOLD_MS = 3000;
const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4, 8, 16];

// Аналитические выплаты при M=200, ε=0 (docs/06_gametheory_domain.md §4.5).
// Масштабируются линейно под текущее gRounds — точное совпадение с фактом
// гарантировано только при 200 раундах (канонический дефолт).
const ANALYTIC_BASE_ROUNDS = 200;
const ANALYTIC_PAIRS = [
  ['tit-for-tat', 'tit-for-tat', 600, 600],
  ['always-cooperate', 'always-cooperate', 600, 600],
  ['pavlov', 'pavlov', 600, 600],
  ['tit-for-tat', 'always-cooperate', 600, 600],
  ['always-defect', 'always-defect', 200, 200],
  ['suspicious-tft', 'suspicious-tft', 200, 200],
  ['always-cooperate', 'always-defect', 0, 1000],
  ['tit-for-tat', 'always-defect', 199, 204],
  ['grim-trigger', 'always-defect', 199, 204],
  ['two-tits-for-tat', 'always-defect', 199, 204],
  ['soft-majority', 'always-defect', 199, 204],
  ['tit-for-two-tats', 'always-defect', 198, 208],
  ['pavlov', 'always-defect', 100, 600],
  ['suspicious-tft', 'tit-for-tat', 500, 500],
  ['hard-majority', 'tit-for-tat', 500, 500],
];

// Восемь пресетов, обязательных к просмотру (docs/07_gametheory_strategies.md §18).
const PRESETS = [
  { key: 'tft-alld', a: 'tit-for-tat', b: 'always-defect', noise: 0 },
  { key: 'allc-alld', a: 'always-cooperate', b: 'always-defect', noise: 0 },
  { key: 'tft-stft', a: 'tit-for-tat', b: 'suspicious-tft', noise: 0 },
  { key: 'tft-tft-noise', a: 'tit-for-tat', b: 'tit-for-tat', noise: 0.05 },
  { key: 'gtft-gtft-noise', a: 'generous-tft', b: 'generous-tft', noise: 0.05 },
  { key: 'grim-tft-noise', a: 'grim-trigger', b: 'tit-for-tat', noise: 0.01 },
  { key: 'pavlov-alld', a: 'pavlov', b: 'always-defect', noise: 0 },
  { key: 'smaj-hmaj', a: 'soft-majority', b: 'hard-majority', noise: 0 },
];

export const id = 'gametheory-duel';

let ctxRef = null;
let wrap = null;
let canvas = null;
let screen = null;
let scheduler = null;
let match = null;
let view = null;
let duelSpeed = 1;

let lastAlpha = 0;
let suppressStepEffects = false;
let activeCommentaryKey = null;
let activeCommentaryText = '';
let activeCommentaryExpiresAt = 0;

let storeUnsubs = [];
let hotkeyToken = null;

let selectA = null;
let selectB = null;
let speedControl = null;
let playBtn = null;
let pauseBtn = null;
let stepBtn = null;
let endBtn = null;
let presetButtons = null;
let presetsTitle = null;
let predictionEl = null;

function t(key, params) {
  return ctxRef?.i18n?.t(key, params) ?? key;
}

function theoryPrediction(idA, idB, rounds) {
  const k = rounds / ANALYTIC_BASE_ROUNDS;
  for (const [x, y, sx, sy] of ANALYTIC_PAIRS) {
    if (x === idA && y === idB) return { a: Math.round(sx * k), b: Math.round(sy * k) };
    if (x === idB && y === idA) return { a: Math.round(sy * k), b: Math.round(sx * k) };
  }
  return null;
}

function buildPresetLabel(preset) {
  const a = getStrategy(preset.a).shortLabel;
  const b = getStrategy(preset.b).shortLabel;
  const noiseSuffix = preset.noise > 0 ? ` · ε=${Math.round(preset.noise * 100)}%` : '';
  return t('gt.duel.preset-label', { a, b, noiseSuffix });
}

function buildCommentaryText(key, round) {
  const actor = patternActor(key, match, round);
  const nameA = t(getStrategy(ctxRef.store.get('gDuelA')).nameKey);
  const nameB = t(getStrategy(ctxRef.store.get('gDuelB')).nameKey);
  if (key === 'exploitation') {
    return t('gt.duel.comment.exploitation', {
      x: actor === 'a' ? nameA : nameB,
      y: actor === 'a' ? nameB : nameA,
    });
  }
  if ((key === 'firstDefect' || key === 'retaliation') && actor) {
    return t(`gt.duel.comment.${key}`, { name: actor === 'a' ? nameA : nameB });
  }
  return t(`gt.duel.comment.${key}`);
}

/**
 * @param {number} round
 * @param {boolean} keepIfEmpty — при обычном шаге вперёд пустой набор паттернов
 *   держит уже показанный комментарий (истечёт по таймеру сам); при перемотке
 *   (клик по ленте, «до конца») это неверно — там нужен паттерн ровно ЭТОГО
 *   раунда, поэтому пустой набор явно гасит комментарий.
 */
function setCommentary(round, keepIfEmpty) {
  if (round < 0) {
    activeCommentaryKey = null;
    activeCommentaryText = '';
    return;
  }
  const patterns = detectPatterns(match, round);
  if (patterns.length === 0) {
    if (!keepIfEmpty) {
      activeCommentaryKey = null;
      activeCommentaryText = '';
    }
    return;
  }
  const key = patterns[0];
  activeCommentaryKey = key;
  activeCommentaryText = buildCommentaryText(key, round);
  activeCommentaryExpiresAt = performance.now() + COMMENTARY_HOLD_MS;
}

function currentCommentaryText() {
  if (!activeCommentaryKey) return '';
  if (performance.now() > activeCommentaryExpiresAt) {
    activeCommentaryKey = null;
    activeCommentaryText = '';
    return '';
  }
  return activeCommentaryText;
}

function playRoundEffects(round) {
  const bothCoop = match.movesA[round] === 'C' && match.movesB[round] === 'C';
  ctxRef.audio?.play(bothCoop ? 'coop' : 'defect');
  setCommentary(round, true);
}

/** Прыжок на конкретный (уже сыгранный) раунд без «взрыва» звуков/комментариев. */
function jumpTo(round) {
  suppressStepEffects = true;
  scheduler.seek(round + 1);
  suppressStepEffects = false;
  setCommentary(round, false);
  lastAlpha = 0;
  renderAll(0);
  syncUI();
}

function syncUI() {
  if (!scheduler) return;
  const playing = scheduler.playing;
  const finished = scheduler.finished;
  playBtn?.setDisabled(playing || finished);
  pauseBtn?.setDisabled(!playing);
  stepBtn?.setDisabled(playing || finished);
  endBtn?.setDisabled(playing || finished);
}

function updatePredictionLine() {
  if (!predictionEl || !view) return;
  const idA = ctxRef.store.get('gDuelA');
  const idB = ctxRef.store.get('gDuelB');
  const rounds = ctxRef.store.get('gRounds');
  const pred = theoryPrediction(idA, idB, rounds);
  const snap = view.getSnapshot();
  if (pred) {
    predictionEl.textContent = t('gt.duel.prediction', {
      a: pred.a, b: pred.b, factA: Math.round(snap.scoreA), factB: Math.round(snap.scoreB),
    });
  } else {
    predictionEl.textContent = t('gt.duel.no-theory');
  }
}

function renderAll(alpha) {
  if (!screen || !view) return;
  const a = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0;
  view.render(a, { commentaryText: currentCommentaryText() });
  updatePredictionLine();
  syncUI();
}

function onCanvasClick(e) {
  if (!screen || !view || !scheduler) return;
  const { x, y } = screen.toLogical(e.clientX, e.clientY);
  const round = view.hitTestRibbon(x, y);
  if (round === null || round === undefined) return;
  scheduler.pause();
  jumpTo(round);
}

function rebuild() {
  scheduler?.pause();

  const idA = ctxRef.store.get('gDuelA');
  const idB = ctxRef.store.get('gDuelB');
  const rounds = ctxRef.store.get('gRounds');
  const noise = ctxRef.store.get('gNoise');
  const payoff = ctxRef.store.get('gPayoff');
  const seed = ctxRef.store.get('gSeed');

  match = playMatch(getStrategy(idA), getStrategy(idB), {
    rounds,
    noise,
    payoff,
    rng: makeRng(hashSeed(`${seed}:duel`)),
    recordMoves: true,
  });

  view = createDuelView(screen, match, {
    nameA: t(getStrategy(idA).nameKey),
    nameB: t(getStrategy(idB).nameKey),
    payoff,
    t,
  });

  activeCommentaryKey = null;
  activeCommentaryText = '';

  scheduler.setStepDuration(STEP_DURATION_MS);
  scheduler.setSpeed(duelSpeed);
  scheduler.load(match.rounds);

  lastAlpha = 0;
  renderAll(0);
}

export function mount(container, ctx) {
  ctxRef = ctx;

  wrap = document.createElement('div');
  wrap.className = 'gametheory-duel';
  container.appendChild(wrap);

  const left = document.createElement('div');
  left.className = 'gametheory-duel__left';
  wrap.appendChild(left);

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'gametheory-duel__canvas';
  canvas = document.createElement('canvas');
  canvasWrap.appendChild(canvas);
  left.appendChild(canvasWrap);
  screen = new Screen(canvas, 480, 270);
  canvas.addEventListener('click', onCanvasClick);

  const controlsRow = document.createElement('div');
  controlsRow.className = 'gametheory-duel__controls';
  left.appendChild(controlsRow);

  const strategyOptions = STRATEGIES.map((s) => ({ value: s.id, label: t(s.nameKey) }));
  selectA = createSelect(controlsRow, {
    label: 'A', options: strategyOptions, value: ctxRef.store.get('gDuelA'),
    onChange: (v) => ctxRef.store.set('gDuelA', v),
  });
  selectB = createSelect(controlsRow, {
    label: 'B', options: strategyOptions, value: ctxRef.store.get('gDuelB'),
    onChange: (v) => ctxRef.store.set('gDuelB', v),
  });

  const playback = document.createElement('div');
  playback.className = 'gametheory-duel__playback';
  left.appendChild(playback);
  playBtn = createButton(playback, { label: t('common.play'), onClick: () => { scheduler.play(); syncUI(); } });
  pauseBtn = createButton(playback, { label: t('common.pause'), onClick: () => { scheduler.pause(); syncUI(); } });
  stepBtn = createButton(playback, { label: t('common.step'), onClick: () => { scheduler.stepOnce(); syncUI(); } });
  endBtn = createButton(playback, {
    label: t('common.skip-to-end'),
    onClick: () => { scheduler.pause(); jumpTo(match.rounds - 1); },
  });
  speedControl = createSelect(playback, {
    label: t('common.speed'),
    options: SPEED_OPTIONS.map((v) => ({ value: String(v), label: `×${v}` })),
    value: String(duelSpeed),
    onChange: (v) => { duelSpeed = Number(v); scheduler.setSpeed(duelSpeed); },
  });

  predictionEl = document.createElement('div');
  predictionEl.className = 'gametheory-duel__prediction';
  left.appendChild(predictionEl);

  const panelHost = document.createElement('div');
  panelHost.className = 'gametheory-duel__panel pixel-panel';
  wrap.appendChild(panelHost);
  presetsTitle = document.createElement('div');
  presetsTitle.className = 'pixel-panel__title';
  presetsTitle.textContent = t('gt.duel.presets');
  panelHost.appendChild(presetsTitle);
  const presetsBox = document.createElement('div');
  presetsBox.className = 'gametheory-duel__presets';
  panelHost.appendChild(presetsBox);
  presetButtons = PRESETS.map((preset) => {
    const btn = createButton(presetsBox, {
      label: buildPresetLabel(preset),
      onClick: () => {
        ctxRef.store.set('gDuelA', preset.a);
        ctxRef.store.set('gDuelB', preset.b);
        ctxRef.store.set('gNoise', preset.noise);
      },
    });
    btn.el.title = t(`gt.duel.preset.${preset.key}`);
    return btn;
  });

  scheduler = new Scheduler({
    onStep: (round) => {
      view.applyStep(round);
      if (!suppressStepEffects) playRoundEffects(round);
    },
    onFrame: (alpha) => {
      lastAlpha = alpha;
      renderAll(alpha);
    },
  });

  storeUnsubs = [
    ctxRef.store.subscribe('gDuelA', (v) => { selectA.setValue(v); rebuild(); }),
    ctxRef.store.subscribe('gDuelB', (v) => { selectB.setValue(v); rebuild(); }),
    ctxRef.store.subscribe('gRounds', rebuild),
    ctxRef.store.subscribe('gNoise', rebuild),
    ctxRef.store.subscribe('gPayoff', rebuild),
    ctxRef.store.subscribe('gSeed', rebuild),
  ];

  hotkeyToken = hotkeys.register({
    space: () => { scheduler.toggle(); syncUI(); },
    arrowright: () => { scheduler.stepOnce(); syncUI(); },
    end: () => { scheduler.pause(); jumpTo(match.rounds - 1); },
    r: () => rebuild(),
    n: () => ctxRef.store.set('gSeed', Math.random().toString(36).slice(2, 10)),
  });

  rebuild();
}

export function unmount() {
  hotkeys.unregister(hotkeyToken);
  hotkeyToken = null;

  storeUnsubs.forEach((fn) => fn());
  storeUnsubs = [];

  scheduler?.pause();
  scheduler = null;

  canvas?.removeEventListener('click', onCanvasClick);
  screen?.destroy();
  screen = null;
  canvas = null;

  wrap?.remove();
  wrap = null;

  match = null;
  view = null;
  ctxRef = null;
  selectA = null;
  selectB = null;
  speedControl = null;
  playBtn = null;
  pauseBtn = null;
  stepBtn = null;
  endBtn = null;
  presetButtons = null;
  presetsTitle = null;
  predictionEl = null;
  activeCommentaryKey = null;
  activeCommentaryText = '';
}

export function onResize() {
  screen?.resize();
  if (view) renderAll(lastAlpha);
}

function updateSelectOptionLabels(control, labels) {
  const select = control.el.querySelector('select');
  const current = select.value;
  labels.forEach((label, i) => {
    if (select.options[i]) select.options[i].textContent = label;
  });
  select.value = current;
}

export function onLangChange() {
  const strategyOptionLabels = STRATEGIES.map((s) => t(s.nameKey));
  if (selectA) updateSelectOptionLabels(selectA, strategyOptionLabels);
  if (selectB) updateSelectOptionLabels(selectB, strategyOptionLabels);

  if (presetsTitle) presetsTitle.textContent = t('gt.duel.presets');
  playBtn?.refreshLabels(t('common.play'));
  pauseBtn?.refreshLabels(t('common.pause'));
  stepBtn?.refreshLabels(t('common.step'));
  endBtn?.refreshLabels(t('common.skip-to-end'));
  speedControl?.refreshLabels(t('common.speed'));
  presetButtons?.forEach((btn, i) => {
    btn.refreshLabels(buildPresetLabel(PRESETS[i]));
    btn.el.title = t(`gt.duel.preset.${PRESETS[i].key}`);
  });

  // Имена ботов внутри view уже локализованы при создании — проще пересобрать,
  // чем протаскивать обновление имён отдельным сеттером.
  if (view) rebuild();
}

export default { id, mount, unmount, onResize, onLangChange };
