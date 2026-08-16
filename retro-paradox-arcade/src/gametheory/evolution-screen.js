// Вкладка «Эволюция» экрана «Теория игр» (docs/stages/STAGE_19.md,
// docs/03_ui_ux_screens.md §3.3). Смонтирована не напрямую роутером, а
// экраном-обёрткой `gametheory/screen.js` в контейнер активной вкладки —
// как и `duel-screen.js`/`tournament-screen.js`.
//
// «Запуск» считает полный турнир (те же участники/параметры, что и вкладка
// «Турнир», из общего стора) через воркер, затем прогоняет репликаторную
// динамику по готовой `pairMeanScore` и проигрывает результат по поколениям
// планировщиком — независимо от вкладки «Турнир», как и «Дуэль» независимо
// считает свой матч.

import { Screen } from '../gfx/screen.js';
import { Scheduler } from '../core/scheduler.js';
import { rect, text } from '../gfx/draw.js';
import { stackedArea } from '../gfx/charts.js';
import { C, CYCLE_PALETTE, hex } from '../gfx/palette.js';
import { createTournamentRunner } from './tournament-runner.js';
import { runEvolution, detectStoryPhase } from './evolution.js';
import { getStrategy } from './strategies/index.js';
import { validatePayoff } from './payoff.js';
import { createSlider, createSegmented, createButton } from '../ui/controls.js';

export const id = 'gametheory-evolution';

const DEFAULT_DELTA = 0.99; // как в tournament-screen.js — фиксированное δ для randomLength
const CANVAS_W = 480;
const CANVAS_H = 220;

let ctxRef = null;
let wrap = null;
let canvas = null;
let screen = null;
let scheduler = null;
let runner = null;

let runState = 'idle'; // 'idle' | 'running'
let lastTournament = null;
let lastResult = null;
let currentGen = 0;

let manualShares = {};
let manualKey = '';

let generationsSlider = null;
let extinctionSlider = null;
let sharesModeControl = null;
let manualSlidersHost = null;
let manualTitleEl = null;
let runBtn = null;
let errorEl = null;
let progressWrap = null;
let progressFill = null;
let progressText = null;
let fallbackNoteEl = null;

let playBtn = null;
let pauseBtn = null;
let stepBtn = null;
let skipBtn = null;

let legendTitleEl = null;
let legendListEl = null;
let extinctTitleEl = null;
let extinctListEl = null;
let storyLineEl = null;
let caveatEl = null;

function t(key, params) {
  return ctxRef?.i18n?.t(key, params) ?? key;
}

// ---------------------------------------------------------------------------
// Рендер
// ---------------------------------------------------------------------------

function drawFrame(gen) {
  if (!screen) return;
  const { ctx, width, height } = screen;
  rect(ctx, 0, 0, width, height, C.BG_DARK);

  const total = lastResult ? lastResult.generations.length - 1 : ctxRef.store.get('gGenerations');
  text(ctx, t('gt.evo.title', { gen, total }), Math.round(width / 2), 4, {
    size: 'small', color: C.GRAY_LIGHT, align: 'center', maxWidth: width - 8,
  });

  if (!lastResult) return;

  const chartBox = { x: 4, y: 16, w: width - 8, h: height - 20 };
  const ids = lastResult.participants;
  const slice = lastResult.generations.slice(0, gen + 1);
  const series = ids.map((_, i) => slice.map((shares) => shares[i] * 100));
  const colors = ids.map((_, i) => CYCLE_PALETTE[i % CYCLE_PALETTE.length]);
  stackedArea(ctx, chartBox, { series, colors });
}

function updateLegend(gen) {
  legendListEl.innerHTML = '';
  if (!lastResult) return;
  const shares = lastResult.generations[gen];
  const rows = lastResult.participants
    .map((pid, i) => ({ id: pid, share: shares[i], color: CYCLE_PALETTE[i % CYCLE_PALETTE.length] }))
    .filter((r) => r.share > 0)
    .sort((a, b) => b.share - a.share);

  for (const row of rows) {
    const el = document.createElement('div');
    el.className = 'gametheory-evolution__legend-item';
    const swatch = document.createElement('span');
    swatch.className = 'gametheory-evolution__swatch';
    swatch.style.background = hex(row.color);
    const label = document.createElement('span');
    label.textContent = `${t(getStrategy(row.id).nameKey)} — ${(row.share * 100).toFixed(1)} %`;
    el.append(swatch, label);
    legendListEl.appendChild(el);
  }
}

function updateExtinctList(gen) {
  if (!lastResult) {
    extinctListEl.textContent = '';
    return;
  }
  const items = Object.entries(lastResult.extinctions)
    .filter(([, g]) => g <= gen)
    .sort((a, b) => a[1] - b[1]);

  extinctListEl.textContent = items.length
    ? items.map(([pid, g]) => t('gt.evo.extinct-item', { name: t(getStrategy(pid).nameKey), gen: g })).join(', ')
    : t('gt.evo.extinct-none');
}

function updateStory(gen) {
  if (!lastResult) {
    storyLineEl.textContent = '';
    return;
  }
  const phase = detectStoryPhase(lastResult, gen, (pid) => getStrategy(pid).nice);
  storyLineEl.textContent = phase ? t(`gt.evo.story.${phase.phase}`, phase.params) : '';
}

function syncUI() {
  const hasResult = !!lastResult;
  const playing = !!scheduler?.playing;
  const finished = !scheduler || scheduler.finished;
  playBtn?.setDisabled(!hasResult || playing || finished);
  pauseBtn?.setDisabled(!hasResult || !playing);
  stepBtn?.setDisabled(!hasResult || playing || finished);
  skipBtn?.setDisabled(!hasResult || playing || finished);
  runBtn?.setDisabled(runState === 'running');
}

function renderAll(gen) {
  drawFrame(gen);
  updateLegend(gen);
  updateExtinctList(gen);
  updateStory(gen);
  syncUI();
}

// ---------------------------------------------------------------------------
// Запуск: турнир (воркер) → репликаторная динамика → проигрывание
// ---------------------------------------------------------------------------

function showError(message) {
  errorEl.hidden = false;
  errorEl.textContent = message;
}

function hideError() {
  errorEl.hidden = true;
  errorEl.textContent = '';
}

function buildInitialShares(ids) {
  if (ctxRef.store.get('gEvoSharesMode') !== 'manual') return undefined;
  const weights = ids.map((pid) => manualShares[pid] ?? 0);
  const sum = weights.reduce((a, b) => a + b, 0);
  return sum > 0 ? weights : undefined;
}

function computeAndPlay() {
  const generations = ctxRef.store.get('gGenerations');
  const extinctionThreshold = ctxRef.store.get('gExtinctionThreshold');
  const initialShares = buildInitialShares(lastTournament.participants);

  try {
    lastResult = runEvolution(lastTournament, { generations, initialShares, extinctionThreshold });
  } catch {
    lastResult = null;
    runState = 'idle';
    progressWrap.hidden = true;
    showError(t('error.evolution.zero-fitness'));
    syncUI();
    return;
  }

  runState = 'idle';
  progressWrap.hidden = true;
  hideError();

  currentGen = 0;
  scheduler.load(lastResult.generations.length - 1);
  renderAll(0);
  scheduler.play();
  syncUI();
}

function startRun() {
  const ids = ctxRef.store.get('gParticipants');
  if (ids.length < 2) {
    showError(t('error.tournament.empty'));
    return;
  }
  const payoff = ctxRef.store.get('gPayoff');
  const { valid, errors } = validatePayoff(payoff);
  if (!valid) {
    showError(t(errors[0]));
    return;
  }

  hideError();
  scheduler.pause();
  runState = 'running';
  syncUI();
  progressWrap.hidden = false;
  progressFill.style.width = '0%';
  progressText.textContent = '';
  fallbackNoteEl.hidden = true;

  runner.start(ids, {
    rounds: ctxRef.store.get('gRounds'),
    repeats: ctxRef.store.get('gRepeats'),
    noise: ctxRef.store.get('gNoise'),
    payoff,
    seed: ctxRef.store.get('gSeed'),
    selfPlay: ctxRef.store.get('gSelfPlay'),
    randomLength: ctxRef.store.get('gRandomLength'),
    delta: DEFAULT_DELTA,
    knowLength: false,
  });
}

function onRunnerProgress(p) {
  const ratio = p.totalPairs > 0 ? p.donePairs / p.totalPairs : 0;
  progressFill.style.width = `${Math.round(ratio * 100)}%`;
  progressText.textContent = t('gt.tournament.progress', {
    done: p.donePairs, total: p.totalPairs, ms: Math.round(p.elapsedMs),
  });
}

function onRunnerDone(result) {
  fallbackNoteEl.hidden = !runner.usingFallback;
  lastTournament = result;
  computeAndPlay();
}

function onRunnerError(message) {
  runState = 'idle';
  progressWrap.hidden = true;
  syncUI();
  showError(message || t('error.generic'));
}

// ---------------------------------------------------------------------------
// Настройки: начальные доли вручную
// ---------------------------------------------------------------------------

function syncManualVisibility() {
  const manual = ctxRef.store.get('gEvoSharesMode') === 'manual';
  manualSlidersHost.hidden = !manual;
  manualTitleEl.hidden = !manual;
}

function rebuildManualSliders() {
  manualSlidersHost.innerHTML = '';

  const ids = ctxRef.store.get('gParticipants');
  const key = ids.join(',');
  if (key !== manualKey) {
    manualKey = key;
    manualShares = {};
    for (const pid of ids) manualShares[pid] = ids.length ? 100 / ids.length : 0;
  }

  for (const pid of ids) {
    const strategy = getStrategy(pid);
    createSlider(manualSlidersHost, {
      label: strategy.shortLabel, min: 0, max: 100, step: 1,
      value: manualShares[pid] ?? 0,
      onChange: (v) => { manualShares[pid] = v; },
    });
  }
}

// ---------------------------------------------------------------------------
// ScreenModule
// ---------------------------------------------------------------------------

export function mount(container, ctx) {
  ctxRef = ctx;
  runState = 'idle';
  lastTournament = null;
  lastResult = null;
  currentGen = 0;

  wrap = document.createElement('div');
  wrap.className = 'gametheory-evolution';
  container.appendChild(wrap);

  const left = document.createElement('div');
  left.className = 'gametheory-evolution__left';
  wrap.appendChild(left);

  const canvasWrap = document.createElement('div');
  canvasWrap.className = 'gametheory-evolution__canvas';
  canvas = document.createElement('canvas');
  canvasWrap.appendChild(canvas);
  left.appendChild(canvasWrap);
  screen = new Screen(canvas, CANVAS_W, CANVAS_H);

  const playback = document.createElement('div');
  playback.className = 'gametheory-evolution__playback';
  left.appendChild(playback);
  playBtn = createButton(playback, { label: t('common.play'), onClick: () => { scheduler.play(); syncUI(); } });
  pauseBtn = createButton(playback, { label: t('common.pause'), onClick: () => { scheduler.pause(); syncUI(); } });
  stepBtn = createButton(playback, { label: t('common.step'), onClick: () => { scheduler.stepOnce(); syncUI(); } });
  skipBtn = createButton(playback, { label: t('common.skip-to-end'), onClick: () => { scheduler.skipToEnd(); syncUI(); } });

  const resultsPanel = document.createElement('div');
  resultsPanel.className = 'pixel-panel gametheory-evolution__results';
  left.appendChild(resultsPanel);
  legendTitleEl = document.createElement('div');
  legendTitleEl.className = 'pixel-panel__title';
  legendTitleEl.textContent = t('gt.evo.legend-title');
  resultsPanel.appendChild(legendTitleEl);
  legendListEl = document.createElement('div');
  legendListEl.className = 'gametheory-evolution__legend';
  resultsPanel.appendChild(legendListEl);

  extinctTitleEl = document.createElement('div');
  extinctTitleEl.className = 'gametheory-evolution__extinct-title';
  extinctTitleEl.textContent = t('gt.evo.extinct-title');
  resultsPanel.appendChild(extinctTitleEl);
  extinctListEl = document.createElement('div');
  extinctListEl.className = 'gametheory-evolution__extinct-list';
  resultsPanel.appendChild(extinctListEl);

  storyLineEl = document.createElement('div');
  storyLineEl.className = 'gametheory-evolution__story';
  resultsPanel.appendChild(storyLineEl);

  caveatEl = document.createElement('div');
  caveatEl.className = 'gametheory-evolution__caveat';
  caveatEl.textContent = t('gt.evo.caveat');
  resultsPanel.appendChild(caveatEl);

  const settingsPanel = document.createElement('div');
  settingsPanel.className = 'pixel-panel gametheory-evolution__settings';
  wrap.appendChild(settingsPanel);

  generationsSlider = createSlider(settingsPanel, {
    label: t('gt.evo.generations'), min: 10, max: 500, step: 10,
    value: ctxRef.store.get('gGenerations'), onChange: (v) => ctxRef.store.set('gGenerations', v),
  });

  extinctionSlider = createSlider(settingsPanel, {
    label: t('gt.evo.extinction-threshold'), min: 0, max: 0.01, step: 0.0005,
    value: ctxRef.store.get('gExtinctionThreshold'), format: (v) => `${(v * 100).toFixed(2)} %`,
    onChange: (v) => ctxRef.store.set('gExtinctionThreshold', v),
  });

  sharesModeControl = createSegmented(settingsPanel, {
    label: t('gt.evo.initial-shares'),
    options: [
      { value: 'equal', label: t('gt.evo.shares-equal') },
      { value: 'manual', label: t('gt.evo.shares-manual') },
    ],
    value: ctxRef.store.get('gEvoSharesMode'),
    onChange: (v) => { ctxRef.store.set('gEvoSharesMode', v); syncManualVisibility(); },
  });

  manualTitleEl = document.createElement('div');
  manualTitleEl.className = 'gametheory-evolution__manual-title';
  manualTitleEl.textContent = t('gt.tournament.participants');
  settingsPanel.appendChild(manualTitleEl);
  manualSlidersHost = document.createElement('div');
  manualSlidersHost.className = 'gametheory-evolution__manual';
  settingsPanel.appendChild(manualSlidersHost);
  rebuildManualSliders();
  syncManualVisibility();

  errorEl = document.createElement('div');
  errorEl.className = 'gametheory-evolution__error';
  errorEl.hidden = true;
  settingsPanel.appendChild(errorEl);

  const runRow = document.createElement('div');
  runRow.className = 'gametheory-evolution__run-row';
  settingsPanel.appendChild(runRow);
  runBtn = createButton(runRow, { label: t('common.run'), variant: 'primary', onClick: startRun });

  progressWrap = document.createElement('div');
  progressWrap.className = 'gametheory-evolution__progress';
  progressWrap.hidden = true;
  settingsPanel.appendChild(progressWrap);
  const barOuter = document.createElement('div');
  barOuter.className = 'gametheory-evolution__bar';
  progressFill = document.createElement('div');
  progressFill.className = 'gametheory-evolution__bar-fill';
  barOuter.appendChild(progressFill);
  progressWrap.appendChild(barOuter);
  progressText = document.createElement('div');
  progressText.className = 'gametheory-evolution__progress-text';
  progressWrap.appendChild(progressText);

  fallbackNoteEl = document.createElement('div');
  fallbackNoteEl.className = 'gametheory-evolution__fallback';
  fallbackNoteEl.hidden = true;
  fallbackNoteEl.textContent = t('error.worker.unavailable');
  settingsPanel.appendChild(fallbackNoteEl);

  scheduler = new Scheduler({
    onStep: (index) => { currentGen = index + 1; renderAll(currentGen); },
    onFrame: () => {}, // доли меняются только по шагам поколений, интерполяция кадров не нужна
  });
  scheduler.setStepDuration(100); // «100 мс на поколение при ×1» — STAGE_19

  runner = createTournamentRunner({
    onProgress: onRunnerProgress,
    onDone: onRunnerDone,
    onError: onRunnerError,
  });

  // Результат переживает переключение вкладок — как и в tournament-screen.js,
  // пересчёт может занимать секунды.
  if (lastResult) renderAll(currentGen);
  else drawFrame(0);
  syncUI();
}

export function unmount() {
  runner?.cancel();
  runner = null;

  scheduler?.pause();
  scheduler = null;

  screen?.destroy();
  screen = null;
  canvas = null;

  wrap?.remove();
  wrap = null;

  ctxRef = null;
  generationsSlider = null;
  extinctionSlider = null;
  sharesModeControl = null;
  manualSlidersHost = null;
  manualTitleEl = null;
  runBtn = null;
  errorEl = null;
  progressWrap = null;
  progressFill = null;
  progressText = null;
  fallbackNoteEl = null;
  playBtn = null;
  pauseBtn = null;
  stepBtn = null;
  skipBtn = null;
  legendTitleEl = null;
  legendListEl = null;
  extinctTitleEl = null;
  extinctListEl = null;
  storyLineEl = null;
  caveatEl = null;
  // lastTournament/lastResult намеренно НЕ обнуляются — переживают unmount.
}

export function onResize() {
  screen?.resize();
  drawFrame(currentGen);
}

export function onLangChange() {
  if (legendTitleEl) legendTitleEl.textContent = t('gt.evo.legend-title');
  if (extinctTitleEl) extinctTitleEl.textContent = t('gt.evo.extinct-title');
  if (caveatEl) caveatEl.textContent = t('gt.evo.caveat');
  if (manualTitleEl) manualTitleEl.textContent = t('gt.tournament.participants');

  generationsSlider?.refreshLabels(t('gt.evo.generations'));
  extinctionSlider?.refreshLabels(t('gt.evo.extinction-threshold'));
  sharesModeControl?.refreshLabels(t('gt.evo.initial-shares'), [t('gt.evo.shares-equal'), t('gt.evo.shares-manual')]);

  playBtn?.refreshLabels(t('common.play'));
  pauseBtn?.refreshLabels(t('common.pause'));
  stepBtn?.refreshLabels(t('common.step'));
  skipBtn?.refreshLabels(t('common.skip-to-end'));
  runBtn?.refreshLabels(t('common.run'));
  if (fallbackNoteEl) fallbackNoteEl.textContent = t('error.worker.unavailable');

  renderAll(currentGen);
}

export default { id, mount, unmount, onResize, onLangChange };
