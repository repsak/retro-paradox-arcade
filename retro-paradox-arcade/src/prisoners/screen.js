// Экран «100 заключённых», режим «Один прогон» (docs/stages/STAGE_10.md).
// Первая полностью рабочая контрольная точка проекта.

import { Screen } from '../gfx/screen.js';
import { Scheduler } from '../core/scheduler.js';
import { runSingle, createSilentContext, runSilentTracked } from './simulation.js';
import { createRoomView } from './view.js';
import { createPanel } from './panel.js';
import { drawHud } from './hud.js';
import { getStrategy } from './strategies/index.js';
import { createButton } from '../ui/controls.js';
import { createMonteCarloRunner } from './montecarlo.js';
import { hashSeed, makeRng } from '../core/rng.js';
import { binomialSigma, formatInt, formatProbability } from '../core/math-utils.js';
import { C } from '../gfx/palette.js';
import { text } from '../gfx/draw.js';
import * as hotkeys from '../ui/hotkeys.js';

// Свыше этой прикидки длительности (мс) перед запуском Монте-Карло
// показывается предупреждение с возможностью отменить (docs/stages/STAGE_11.md).
const MC_WARN_THRESHOLD_MS = 10000;
const MC_ETA_SAMPLE_RUNS = 1000;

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

// ---- Монте-Карло (docs/stages/STAGE_11.md) ----
let mcRunner = null;
let mcPanelEl = null;
let mcStartBtn = null;
let mcStopBtn = null;
let mcWarningEl = null;
let mcWarningText = null;
let mcWarningConfirmBtn = null;
let mcWarningCancelBtn = null;
let mcProgressEl = null;
let mcProgressFill = null;
let mcProgressText = null;
let mcFallbackNoteEl = null;
let mcResultEl = null;
let mcResultTitleEl = null;
let mcSuccessesRow = null;
let mcEmpiricalRow = null;
let mcTheoryRow = null;
let mcDeltaRow = null;
let mcTimeRow = null;
let mcCancelledNote = null;
// 'idle' | 'warning' | 'running' | 'done'
let mcState = 'idle';
let mcPendingConfig = null;
let mcCurrentConfig = null;
let mcLastResult = null;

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

function drawMonteCarloStub() {
  screen.clear(C.BG_DARK);
  text(screen.ctx, t('common.montecarlo'), screen.width / 2, screen.height / 2 - 10, {
    size: 'big', color: C.CYAN, align: 'center',
  });
  const strategy = getStrategy(ctxRef.store.get('pStrategy'));
  text(screen.ctx, t(strategy.nameKey), screen.width / 2, screen.height / 2 + 14, {
    size: 'small', color: C.GRAY_LIGHT, align: 'center',
  });
}

// ---------------------------------------------------------------------------
// Монте-Карло: панель справа (запуск/стоп/прогресс/результат), холст занят
// статичной заглушкой drawMonteCarloStub() — графики появляются в STAGE_12.
// ---------------------------------------------------------------------------

function mcConfig() {
  return {
    n: ctxRef.store.get('pN'),
    k: ctxRef.store.get('pK'),
    strategyId: ctxRef.store.get('pStrategy'),
    seed: ctxRef.store.get('pSeed'),
    runs: ctxRef.store.get('pRuns'),
  };
}

/** Микро-замер на MC_ETA_SAMPLE_RUNS прогонов в основном потоке — только для оценки ETA. */
function estimateEtaMs(config) {
  const strategy = getStrategy(config.strategyId);
  const ctx = createSilentContext(config.n, config.k, strategy);
  const rng = makeRng(hashSeed(`${config.seed}:eta`));
  const sample = Math.min(MC_ETA_SAMPLE_RUNS, config.runs);
  if (sample <= 0) return 0;
  const started = performance.now();
  for (let i = 0; i < sample; i++) runSilentTracked(ctx, rng);
  const elapsed = performance.now() - started;
  return (elapsed / sample) * config.runs;
}

function formatPP(fraction) {
  return (fraction * 100).toFixed(2);
}

function mcResultRow(container, labelText) {
  const row = document.createElement('div');
  row.className = 'prisoners-mc__result-row';
  const label = document.createElement('span');
  label.className = 'prisoners-mc__result-label';
  label.textContent = labelText;
  const value = document.createElement('span');
  value.className = 'prisoners-mc__result-value';
  row.append(label, value);
  container.appendChild(row);
  return { row, label, value };
}

function buildMcPanel(container) {
  const wrap = document.createElement('div');
  wrap.className = 'pixel-panel prisoners-mc';
  container.appendChild(wrap);

  const actions = document.createElement('div');
  actions.className = 'prisoners-mc__actions';
  wrap.appendChild(actions);
  mcStartBtn = createButton(actions, { label: t('prisoners.mc.start'), variant: 'primary', onClick: startMcClicked });
  mcStopBtn = createButton(actions, { label: t('prisoners.mc.stop'), variant: 'danger', onClick: stopMcClicked });

  mcWarningEl = document.createElement('div');
  mcWarningEl.className = 'prisoners-mc__warning';
  mcWarningEl.hidden = true;
  wrap.appendChild(mcWarningEl);
  mcWarningText = document.createElement('div');
  mcWarningEl.appendChild(mcWarningText);
  const warningActions = document.createElement('div');
  warningActions.className = 'prisoners-mc__warning-actions';
  mcWarningEl.appendChild(warningActions);
  mcWarningConfirmBtn = createButton(warningActions, {
    label: t('common.confirm'),
    onClick: () => { hideMcWarning(); runMc(mcPendingConfig); },
  });
  mcWarningCancelBtn = createButton(warningActions, {
    label: t('common.cancel'),
    onClick: () => { hideMcWarning(); mcState = 'idle'; panel?.setDisabled(false); syncMcUI(); },
  });

  mcProgressEl = document.createElement('div');
  mcProgressEl.className = 'prisoners-mc__progress';
  wrap.appendChild(mcProgressEl);
  const barOuter = document.createElement('div');
  barOuter.className = 'prisoners-mc__bar';
  mcProgressFill = document.createElement('div');
  mcProgressFill.className = 'prisoners-mc__bar-fill';
  barOuter.appendChild(mcProgressFill);
  mcProgressEl.appendChild(barOuter);
  mcProgressText = document.createElement('div');
  mcProgressText.className = 'prisoners-mc__progress-text';
  mcProgressEl.appendChild(mcProgressText);

  mcFallbackNoteEl = document.createElement('div');
  mcFallbackNoteEl.className = 'prisoners-mc__fallback';
  mcFallbackNoteEl.hidden = true;
  mcFallbackNoteEl.textContent = t('error.worker.unavailable');
  wrap.appendChild(mcFallbackNoteEl);

  mcResultEl = document.createElement('div');
  mcResultEl.className = 'prisoners-mc__result';
  mcResultEl.hidden = true;
  wrap.appendChild(mcResultEl);
  mcResultTitleEl = document.createElement('div');
  mcResultTitleEl.className = 'pixel-panel__title';
  mcResultTitleEl.textContent = t('common.results');
  mcResultEl.appendChild(mcResultTitleEl);
  mcSuccessesRow = mcResultRow(mcResultEl, t('prisoners.mc.successes'));
  mcEmpiricalRow = mcResultRow(mcResultEl, t('prisoners.mc.empirical'));
  mcTheoryRow = mcResultRow(mcResultEl, t('prisoners.hud.theory'));
  mcDeltaRow = mcResultRow(mcResultEl, 'Δ');
  mcTimeRow = mcResultRow(mcResultEl, t('prisoners.mc.time'));
  mcCancelledNote = document.createElement('div');
  mcCancelledNote.className = 'prisoners-mc__cancelled';
  mcCancelledNote.hidden = true;
  mcResultEl.appendChild(mcCancelledNote);

  return wrap;
}

function syncMcUI() {
  if (!mcStartBtn) return;
  const running = mcState === 'running';
  const warning = mcState === 'warning';
  mcStartBtn.setDisabled(running || warning);
  mcStopBtn.setDisabled(!running);
  mcWarningEl.hidden = !warning;
  mcProgressEl.style.display = running || mcState === 'done' ? '' : 'none';
  mcFallbackNoteEl.hidden = !(mcRunner?.usingFallback && (running || mcState === 'done'));
  mcResultEl.hidden = mcState !== 'done';
}

function renderMcProgress(value, totalRuns) {
  const ratio = totalRuns > 0 ? Math.min(1, value.done / totalRuns) : 0;
  mcProgressFill.style.width = `${Math.round(ratio * 100)}%`;

  const rate = value.done > 0 ? value.elapsedMs / value.done : 0;
  const remaining = totalRuns - value.done;
  let etaText = '';
  if (mcState === 'running' && rate > 0 && remaining > 0) {
    etaText = `   ${t('prisoners.mc.eta', { n: Math.ceil((remaining * rate) / 1000) })}`;
  }
  mcProgressText.textContent = `${formatInt(value.done)} / ${formatInt(totalRuns)}${etaText}`;
}

function renderMcResult(result) {
  mcSuccessesRow.value.textContent = formatInt(result.successes);
  mcEmpiricalRow.value.textContent = formatProbability(result.empiricalP);

  if (result.theoreticalP === null) {
    mcTheoryRow.value.textContent = t('prisoners.mc.no-theory');
    mcDeltaRow.row.hidden = true;
  } else {
    mcTheoryRow.value.textContent = formatProbability(result.theoreticalP)
      + (result.theoreticalExact ? '' : ` (${t('prisoners.desc.estimate-short')})`);

    mcDeltaRow.row.hidden = false;
    const delta = Math.abs(result.empiricalP - result.theoreticalP);
    const sigma3 = 3 * binomialSigma(result.theoreticalP, Math.max(result.runs, 1));
    const within = delta <= sigma3;
    mcDeltaRow.value.textContent = t('prisoners.mc.delta-line', {
      delta: formatPP(delta),
      status: t(within ? 'prisoners.mc.within' : 'prisoners.mc.outside'),
      sigma3: formatPP(sigma3),
      mark: within ? '✓' : '✗',
    });
  }

  mcTimeRow.value.textContent = `${formatInt(result.elapsedMs)} ${t('prisoners.mc.ms')}`;

  mcCancelledNote.hidden = !result.cancelled;
  if (result.cancelled) {
    mcCancelledNote.textContent = t('prisoners.mc.cancelled', { n: formatInt(result.runs) });
  }
}

function refreshMcResultLabels() {
  if (!mcSuccessesRow) return;
  mcResultTitleEl.textContent = t('common.results');
  mcSuccessesRow.label.textContent = t('prisoners.mc.successes');
  mcEmpiricalRow.label.textContent = t('prisoners.mc.empirical');
  mcTheoryRow.label.textContent = t('prisoners.hud.theory');
  mcTimeRow.label.textContent = t('prisoners.mc.time');
}

function hideMcWarning() {
  mcWarningEl.hidden = true;
}

function runMc(config) {
  mcCurrentConfig = config;
  mcLastResult = null;
  mcState = 'running';
  panel?.setDisabled(true);
  mcCancelledNote.hidden = true;
  renderMcProgress({ done: 0, successes: 0, elapsedMs: 0 }, config.runs);
  syncMcUI();
  mcRunner.start(config);
}

function startMcClicked() {
  if (mcState === 'running' || mcState === 'warning') return;
  const config = mcConfig();
  const etaMs = estimateEtaMs(config);
  if (etaMs > MC_WARN_THRESHOLD_MS) {
    mcPendingConfig = config;
    mcState = 'warning';
    mcWarningText.textContent = t('prisoners.mc.eta-warning', { n: Math.ceil(etaMs / 1000) });
    panel?.setDisabled(true);
    syncMcUI();
    return;
  }
  runMc(config);
}

function stopMcClicked() {
  if (mcState !== 'running') return;
  mcRunner.cancel(); // синхронно вызывает onMcDone с частичным результатом
}

function onMcProgress(value) {
  if (mcState !== 'running' || !mcCurrentConfig) return;
  renderMcProgress(value, mcCurrentConfig.runs);
}

function onMcDone(result) {
  mcState = 'done';
  mcLastResult = result;
  panel?.setDisabled(false);
  renderMcProgress(
    { done: result.runs, successes: result.successes, elapsedMs: result.elapsedMs },
    mcCurrentConfig ? mcCurrentConfig.runs : result.runs
  );
  renderMcResult(result);
  syncMcUI();
}

function onMcError(message) {
  mcState = 'idle';
  panel?.setDisabled(false);
  mcProgressText.textContent = message;
  syncMcUI();
}

function resetMcUI() {
  if (mcRunner?.running) mcRunner.cancel();
  mcState = 'idle';
  mcPendingConfig = null;
  mcCurrentConfig = null;
  mcLastResult = null;
  if (mcResultEl) mcResultEl.hidden = true;
  syncMcUI();
}

function rebuild() {
  const mode = ctxRef.store.get('pMode');

  if (mode !== 'montecarlo') resetMcUI();
  if (mcPanelEl) mcPanelEl.style.display = mode === 'montecarlo' ? '' : 'none';

  if (mode !== 'single') {
    scheduler?.pause();
    hideResultOverlay();
    for (const btn of [playBtn, pauseBtn, stepBtn, skipBtn, endBtn]) btn?.setDisabled(true);

    if (mode === 'montecarlo') {
      drawMonteCarloStub();
      panel?.setDisabled(mcState === 'running' || mcState === 'warning');
    } else {
      drawSoonStub();
      panel?.setDisabled(false);
    }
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

  mcPanelEl = buildMcPanel(panelHost);
  mcPanelEl.style.display = 'none';
  mcRunner = createMonteCarloRunner({
    onProgress: onMcProgress,
    onDone: onMcDone,
    onError: onMcError,
  });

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

  mcRunner?.cancel();
  mcRunner = null;
  mcPanelEl?.remove();
  mcPanelEl = null;
  mcStartBtn = null;
  mcStopBtn = null;
  mcWarningEl = null;
  mcWarningText = null;
  mcWarningConfirmBtn = null;
  mcWarningCancelBtn = null;
  mcProgressEl = null;
  mcProgressFill = null;
  mcProgressText = null;
  mcFallbackNoteEl = null;
  mcResultEl = null;
  mcResultTitleEl = null;
  mcSuccessesRow = null;
  mcEmpiricalRow = null;
  mcTheoryRow = null;
  mcDeltaRow = null;
  mcTimeRow = null;
  mcCancelledNote = null;
  mcState = 'idle';
  mcPendingConfig = null;
  mcCurrentConfig = null;
  mcLastResult = null;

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
  const mode = ctxRef.store.get('pMode');
  if (mode === 'montecarlo') {
    drawMonteCarloStub();
    return;
  }
  if (mode !== 'single') {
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

  mcStartBtn?.refreshLabels(t('prisoners.mc.start'));
  mcStopBtn?.refreshLabels(t('prisoners.mc.stop'));
  mcWarningConfirmBtn?.refreshLabels(t('common.confirm'));
  mcWarningCancelBtn?.refreshLabels(t('common.cancel'));
  if (mcFallbackNoteEl) mcFallbackNoteEl.textContent = t('error.worker.unavailable');
  refreshMcResultLabels();
  if (mcState === 'done' && mcLastResult) renderMcResult(mcLastResult);

  redraw();
  if (resultEl) showResultOverlay();
}

export default { id, mount, unmount, onResize, onLangChange };
