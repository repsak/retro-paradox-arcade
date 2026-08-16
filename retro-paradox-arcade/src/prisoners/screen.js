// Экран «100 заключённых», режим «Один прогон» (docs/stages/STAGE_10.md).
// Первая полностью рабочая контрольная точка проекта.

import { Screen } from '../gfx/screen.js';
import { Scheduler } from '../core/scheduler.js';
import { runSingle, createSilentContext, runSilentTracked } from './simulation.js';
import { createRoomView } from './view.js';
import { createPanel } from './panel.js';
import { drawHud } from './hud.js';
import { getStrategy, STRATEGIES } from './strategies/index.js';
import { createButton, createSegmented } from '../ui/controls.js';
import { createMonteCarloRunner } from './montecarlo.js';
import { createCompareRunner } from './compare.js';
import { runDuel, buildDuelSchedule } from './duel.js';
import { hashSeed, makeRng } from '../core/rng.js';
import { binomialSigma, formatInt, formatProbability, formatScientific } from '../core/math-utils.js';
import { C, ROLE } from '../gfx/palette.js';
import { text, rectOutline } from '../gfx/draw.js';
import { LOGICAL_W, ROOM_Y } from '../gfx/layout-consts.js';
import * as hotkeys from '../ui/hotkeys.js';
import { drawChartsPanel, hitTestHistogram, TABS } from './charts-panel.js';

// Свыше этой прикидки длительности (мс) перед запуском Монте-Карло
// показывается предупреждение с возможностью отменить (docs/stages/STAGE_11.md).
const MC_WARN_THRESHOLD_MS = 10000;
const MC_ETA_SAMPLE_RUNS = 1000;

const STEP_DURATION_MS = 180;
const HINT_PLAY_KEY = 'retro-paradox-arcade:prisoners-hint-play';
const HINT_MONTECARLO_KEY = 'retro-paradox-arcade:prisoners-hint-montecarlo';
const HINT_CYCLIC_KEY = 'retro-paradox-arcade:prisoners-hint-cyclic';

// ---- Дуэль: геометрия панелей (docs/stages/STAGE_13.md) ----
const DUEL_MARGIN = 8;
const DUEL_GAP = 8;
const DUEL_PANEL_Y = 12;
const DUEL_PANEL_H = 254;
const DUEL_PANEL_W = (LOGICAL_W - DUEL_MARGIN * 2 - DUEL_GAP) / 2;
const DUEL_FIELD_SIZE = 140;
const DUEL_LINE_H = 11;

export const id = 'prisoners';

let ctxRef = null;
let wrap = null;
let canvas = null;
let screen = null;
let panel = null;
let hintEl = null;
let resultEl = null;

// Текстовая альтернатива canvas-анимации для скринридеров (STAGE_22, NFR-09):
// обновляется не на каждый кадр (60/с — скринридер захлебнётся), а только
// когда содержательный текст статуса реально меняется.
let liveRegionEl = null;
let lastLiveText = '';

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
// 'single' | 'compare' — какой запуск подтверждает/отменяет предупреждение ETA
let mcPendingKind = 'single';
let mcCurrentConfig = null;
let mcLastResult = null;

// ---- Графики Монте-Карло (docs/stages/STAGE_12.md) ----
let mcTab = 'convergence'; // 'convergence' | 'histogram' | 'compare'
let mcTabControl = null;
let hoverBinIndex = null;

// ---- Сравнение стратегий ----
let cmpRunner = null;
// 'idle' | 'warning' | 'running' | 'done'
let cmpState = 'idle';
let cmpProgress = null;
let cmpResults = null;
let cmpResultEl = null;
let cmpResultTitleEl = null;
let cmpTableEl = null;
let cmpNoteEl = null;

// ---- Дуэль стратегий (docs/stages/STAGE_13.md) ----
let duelViewA = null;
let duelViewB = null;
let duelTraceA = null;
let duelTraceB = null;
let duelSchedule = null;
let duelResultShown = false;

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

function setLiveText(text) {
  if (!liveRegionEl || text === lastLiveText) return;
  lastLiveText = text;
  liveRegionEl.textContent = text;
}

function updateSingleLiveRegion(hud) {
  if (hud.finished) {
    setLiveText(t(hud.allSurvived ? 'a11y.prisoners.finished-success' : 'a11y.prisoners.finished-fail', {
      survived: hud.survived, n: hud.n,
    }));
  } else if (hud.prisonerNumber != null) {
    setLiveText(t('a11y.prisoners.status', {
      prisoner: hud.prisonerNumber, opened: hud.opened, k: hud.k,
    }));
  }
}

function updateDuelLiveRegion() {
  const snapA = duelViewA.getSnapshot();
  const snapB = duelViewB.getSnapshot();
  if (snapA.currentPrisoner < 0 && snapB.currentPrisoner < 0) return;
  setLiveText(t('a11y.prisoners.duel-status', {
    prisonerA: snapA.currentPrisoner + 1,
    openedA: snapA.attempt,
    prisonerB: snapB.currentPrisoner + 1,
    openedB: snapB.attempt,
  }));
}

function renderAll(alpha) {
  if (!screen) return;
  const mode = ctxRef.store.get('pMode');
  if (mode === 'duel') {
    renderDuelFrame(clampAlphaSafe(alpha));
    return;
  }
  if (!view || !scheduler || mode !== 'single') return;
  view.render(clampAlphaSafe(alpha));
  const hud = buildHudData();
  drawHud(screen.ctx, t, hud);
  updateSingleLiveRegion(hud);
  syncUI();

  if (scheduler.finished && !resultShown) {
    resultShown = true;
    onFinished();
  }
}

function syncUI() {
  if (!scheduler) return;
  const mode = ctxRef.store.get('pMode');
  const playing = scheduler.playing;
  const finished = scheduler.finished;
  playBtn?.setDisabled(playing || finished);
  pauseBtn?.setDisabled(!playing);
  stepBtn?.setDisabled(playing || finished);
  // Пропуск заключённого реализован только для «Одного прогона» —
  // в «Дуэли» синхронизация идёт по объединённому расписанию (STAGE_13).
  skipBtn?.setDisabled(mode === 'duel' ? true : (playing || finished));
  endBtn?.setDisabled(playing || finished);
  panel?.setDisabled(playing);
}

function onFinished() {
  ctxRef.audio?.play(trace.allSurvived ? 'victory' : 'defeat');
  showResultOverlay();

  if (!trace.allSurvived) showHint(HINT_MONTECARLO_KEY, 'prisoners.hint.montecarlo');
  if (trace.config.strategyId === 'random-naive') showHint(HINT_CYCLIC_KEY, 'prisoners.hint.cyclic');
}

function onDuelFinished() {
  const bothSurvived = duelTraceA.allSurvived && duelTraceB.allSurvived;
  ctxRef.audio?.play(bothSurvived ? 'victory' : 'defeat');
  showResultOverlay();
}

function showResultOverlay() {
  hideResultOverlay();
  resultEl = document.createElement('div');
  if (ctxRef.store.get('pMode') === 'duel') buildDuelResultOverlay();
  else buildSingleResultOverlay();
  wrap.querySelector('.prisoners-screen__canvas').appendChild(resultEl);
}

function buildSingleResultOverlay() {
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
}

// «ОДНА И ТА ЖЕ РАССТАНОВКА» обязательна в плашке — снимает подозрение,
// что сравнение нечестное (docs/stages/STAGE_13.md).
function buildDuelResultOverlay() {
  const bothSurvived = duelTraceA.allSurvived && duelTraceB.allSurvived;
  resultEl.className = `prisoners-result ${bothSurvived ? 'prisoners-result--success' : 'prisoners-result--fail'}`;

  const maxCycle = duelTraceA.decomposition.maxCycleLength;
  const k = duelTraceA.config.k;
  const cmp = maxCycle <= k ? '≤' : '>';

  function outcomeLine(trace) {
    const outcome = t(trace.allSurvived ? 'prisoners.result.success' : 'prisoners.result.fail');
    return `${t(getStrategy(trace.config.strategyId).nameKey)}: ${outcome} (${t('prisoners.hud.survived')} ${trace.survivorCount}/${trace.config.n})`;
  }

  const lines = [
    outcomeLine(duelTraceA),
    outcomeLine(duelTraceB),
    `${t('prisoners.duel.same-permutation')}. ${t('prisoners.hud.max-cycle')} = ${maxCycle} ${cmp} ${k}`,
  ];
  for (const line of lines) {
    const p = document.createElement('div');
    p.className = 'prisoners-result__line';
    p.textContent = line;
    resultEl.appendChild(p);
  }

  const actions = document.createElement('div');
  actions.className = 'prisoners-result__actions';
  createButton(actions, {
    label: t('prisoners.duel.new-permutation'),
    onClick: () => ctxRef.store.set('pSeed', Math.random().toString(36).slice(2, 10)),
  });
  createButton(actions, { label: t('prisoners.result.run-montecarlo'), onClick: () => {} }).setDisabled(true);
  resultEl.appendChild(actions);
}

function hideResultOverlay() {
  resultEl?.remove();
  resultEl = null;
}

function duelPanelRegion(side) {
  const x = side === 'a' ? DUEL_MARGIN : DUEL_MARGIN + DUEL_PANEL_W + DUEL_GAP;
  return { x, y: DUEL_PANEL_Y, w: DUEL_PANEL_W, h: DUEL_PANEL_H };
}

function drawDuelPanelChrome(side, view, trace, strategyId) {
  const box = duelPanelRegion(side);
  const strategy = getStrategy(strategyId);
  const ctx = screen.ctx;

  rectOutline(ctx, box.x, box.y, box.w, box.h, C.GRAY_DARK);
  text(ctx, t(strategy.nameKey), Math.round(box.x + box.w / 2), box.y + 3, {
    size: 'small', color: C.WHITE, align: 'center', maxWidth: box.w - 8,
  });

  const snap = view.getSnapshot();
  const lx = box.x + 8;
  let y = box.y + ROOM_Y + DUEL_FIELD_SIZE + 10;

  if (snap.currentPrisoner >= 0) {
    text(ctx, `${t('prisoners.hud.prisoner')} ${snap.currentPrisoner + 1}`, lx, y, { size: 'small', color: C.GRAY_LIGHT });
    y += DUEL_LINE_H;
    text(ctx, `${t('prisoners.hud.opened')} ${snap.attempt}/${trace.config.k}`, lx, y, { size: 'small', color: C.GRAY_LIGHT });
    y += DUEL_LINE_H;
    if (snap.outcome === 'found') {
      text(ctx, t('prisoners.duel.found'), lx, y, { size: 'small', color: ROLE.SUCCESS_TEXT });
    } else if (snap.outcome === 'fail') {
      text(ctx, t('prisoners.duel.not-found'), lx, y, { size: 'small', color: ROLE.FAIL_TEXT });
    }
    y += DUEL_LINE_H;
    text(ctx, `${t('prisoners.hud.survived')} ${snap.survivedCount}/${snap.currentPrisoner + 1}`, lx, y, { size: 'small', color: C.WHITE });
    y += DUEL_LINE_H + 4;
  } else {
    y += DUEL_LINE_H * 3 + 4;
  }

  let itogText;
  let itogColor;
  if (snap.outcome === 'fail') {
    itogText = t('prisoners.result.fail');
    itogColor = ROLE.FAIL_TEXT;
  } else if (scheduler.finished) {
    itogText = t('prisoners.result.success');
    itogColor = ROLE.SUCCESS_TEXT;
  } else {
    itogText = t('prisoners.duel.pending');
    itogColor = C.GRAY_MID;
  }
  text(ctx, `${t('prisoners.duel.result')}: ${itogText}`, lx, y, { size: 'small', color: itogColor, maxWidth: box.w - 16 });
}

function renderDuelFrame(alpha) {
  if (!screen || !duelViewA || !duelViewB) return;
  screen.clear(C.BG_DEEP);
  text(screen.ctx, t('prisoners.duel.header'), Math.round(screen.width / 2), 4, {
    size: 'small', color: C.GRAY_LIGHT, align: 'center',
  });

  duelViewA.render(alpha);
  duelViewB.render(alpha);

  drawDuelPanelChrome('a', duelViewA, duelTraceA, ctxRef.store.get('pStrategy'));
  drawDuelPanelChrome('b', duelViewB, duelTraceB, ctxRef.store.get('pStrategyB'));

  updateDuelLiveRegion();
  syncUI();

  if (scheduler.finished && !duelResultShown) {
    duelResultShown = true;
    onDuelFinished();
  }
}

function mcCanvasConfig() {
  return { n: ctxRef.store.get('pN'), k: ctxRef.store.get('pK'), runs: ctxRef.store.get('pRuns') };
}

/** Перерисовывает выбранную вкладку графиков режима Монте-Карло на холсте. */
function renderMcCanvas() {
  if (!screen || !ctxRef) return;
  const config = mcCanvasConfig();
  let data;
  if (mcTab === 'histogram') {
    data = { config, result: mcLastResult, hoverIndex: hoverBinIndex };
  } else if (mcTab === 'compare') {
    data = { config, results: cmpResults, progress: cmpState === 'running' ? cmpProgress : null };
  } else {
    data = { config, result: mcLastResult };
  }
  drawChartsPanel(screen.ctx, screen.width, screen.height, t, mcTab, data);
}

function onCanvasMouseMove(e) {
  if (!screen || mcTab !== 'histogram' || ctxRef.store.get('pMode') !== 'montecarlo') return;
  const { x, y } = screen.toLogical(e.clientX, e.clientY);
  const n = ctxRef.store.get('pN');
  const index = hitTestHistogram(screen.width, screen.height, n, x, y);
  if (index === hoverBinIndex) return;
  hoverBinIndex = index;
  renderMcCanvas();
}

function onCanvasMouseLeave() {
  if (hoverBinIndex === null) return;
  hoverBinIndex = null;
  if (mcTab === 'histogram') renderMcCanvas();
}

// ---------------------------------------------------------------------------
// Монте-Карло: панель справа (вкладки/запуск/стоп/прогресс/результат), холст
// показывает графики выбранной вкладки (docs/stages/STAGE_12.md).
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

  mcTabControl = createSegmented(wrap, {
    options: TABS.map((id) => ({ value: id, label: t(`prisoners.mc.tab.${id}`) })),
    value: mcTab,
    onChange: (v) => {
      mcTab = v;
      mcStartBtn?.refreshLabels(t(v === 'compare' ? 'prisoners.mc.compare' : 'prisoners.mc.start'));
      syncMcUI();
      renderMcCanvas();
    },
  });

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
    onClick: () => {
      hideMcWarning();
      if (mcPendingKind === 'compare') runCompare(mcPendingConfig); else runMc(mcPendingConfig);
    },
  });
  mcWarningCancelBtn = createButton(warningActions, {
    label: t('common.cancel'),
    onClick: () => {
      hideMcWarning();
      if (mcPendingKind === 'compare') cmpState = 'idle'; else mcState = 'idle';
      panel?.setDisabled(false);
      syncMcUI();
    },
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

  cmpResultEl = document.createElement('div');
  cmpResultEl.className = 'prisoners-mc__result';
  cmpResultEl.hidden = true;
  wrap.appendChild(cmpResultEl);
  cmpResultTitleEl = document.createElement('div');
  cmpResultTitleEl.className = 'pixel-panel__title';
  cmpResultTitleEl.textContent = t('common.results');
  cmpResultEl.appendChild(cmpResultTitleEl);
  cmpTableEl = document.createElement('div');
  cmpTableEl.className = 'prisoners-cmp__table';
  cmpResultEl.appendChild(cmpTableEl);
  cmpNoteEl = document.createElement('div');
  cmpNoteEl.className = 'prisoners-mc__cancelled';
  cmpNoteEl.hidden = true;
  cmpResultEl.appendChild(cmpNoteEl);

  return wrap;
}

function cmpRow(container, cells, isHeader) {
  const row = document.createElement('div');
  row.className = isHeader ? 'prisoners-cmp__row prisoners-cmp__row--header' : 'prisoners-cmp__row';
  for (const cellText of cells) {
    const cell = document.createElement('span');
    cell.textContent = cellText;
    row.appendChild(cell);
  }
  container.appendChild(row);
}

function renderCmpResult(results) {
  cmpTableEl.innerHTML = '';
  cmpRow(cmpTableEl, [
    t('common.strategy'), t('prisoners.mc.empirical'), t('prisoners.hud.theory'), t('prisoners.mc.compare-table.ratio'),
  ], true);

  const cyclicResult = results.find((r) => getStrategy(r.strategyId).reducibleToMaxCycle);
  const cyclicP = cyclicResult ? cyclicResult.empiricalP : 0;
  let naiveExpectedRuns = null;

  for (const r of results) {
    const strategy = getStrategy(r.strategyId);
    const empirical = formatProbability(r.empiricalP);
    const theory = r.theoreticalP === null ? t('prisoners.mc.no-theory') : formatProbability(r.theoreticalP);
    const ratio = cyclicP > 0 ? `${(r.empiricalP / cyclicP).toFixed(2)}×` : '—';
    cmpRow(cmpTableEl, [t(strategy.nameKey), empirical, theory, ratio]);
    if (strategy.id === 'random-naive' && r.theoreticalP > 0) naiveExpectedRuns = 1 / r.theoreticalP;
  }

  cmpNoteEl.hidden = naiveExpectedRuns === null;
  if (naiveExpectedRuns !== null) {
    cmpNoteEl.textContent = t('prisoners.mc.compare-naive-note', { n: formatScientific(naiveExpectedRuns) });
  }
}

function anyMcBusy() {
  return mcState === 'running' || mcState === 'warning' || cmpState === 'running' || cmpState === 'warning';
}

function syncMcUI() {
  if (!mcStartBtn) return;
  const singleRunning = mcState === 'running';
  const cmpRunning = cmpState === 'running';
  const warning = mcState === 'warning' || cmpState === 'warning';
  const isCompareTab = mcTab === 'compare';
  const running = isCompareTab ? cmpRunning : singleRunning;
  const done = isCompareTab ? cmpState === 'done' : mcState === 'done';

  mcStartBtn.setDisabled(anyMcBusy());
  mcStopBtn.setDisabled(!(singleRunning || cmpRunning));
  mcWarningEl.hidden = !warning;
  mcProgressEl.style.display = running || done ? '' : 'none';
  mcFallbackNoteEl.hidden = !(!isCompareTab && mcRunner?.usingFallback && (singleRunning || mcState === 'done'));
  mcResultEl.hidden = !(!isCompareTab && mcState === 'done');
  cmpResultEl.hidden = !(isCompareTab && cmpState === 'done');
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

function renderCmpProgress(value) {
  const withinRun = value.runs > 0 ? value.done / value.runs : 0;
  const ratio = value.total > 0 ? Math.min(1, (value.index + withinRun) / value.total) : 0;
  mcProgressFill.style.width = `${Math.round(ratio * 100)}%`;

  const strategyName = t(getStrategy(value.strategyId).nameKey);
  const progressLabel = t('prisoners.mc.compare-progress', { i: value.index + 1, n: value.total });
  mcProgressText.textContent = `${progressLabel} · ${strategyName} · ${formatInt(value.done)} / ${formatInt(value.runs)}`;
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
  if (mcTab !== 'compare') renderMcCanvas();
  mcRunner.start(config);
}

function runCompare(config) {
  cmpState = 'running';
  cmpResults = null;
  cmpProgress = null;
  panel?.setDisabled(true);
  renderCmpProgress({ index: 0, total: STRATEGIES.length, strategyId: STRATEGIES[0].id, done: 0, runs: config.runs });
  syncMcUI();
  if (mcTab === 'compare') renderMcCanvas();
  cmpRunner.start(config);
}

function startMcClicked() {
  if (anyMcBusy()) return;
  const config = mcConfig();
  const isCompare = mcTab === 'compare';
  const etaMs = estimateEtaMs(config) * (isCompare ? STRATEGIES.length : 1);
  if (etaMs > MC_WARN_THRESHOLD_MS) {
    mcPendingConfig = config;
    mcPendingKind = isCompare ? 'compare' : 'single';
    if (isCompare) cmpState = 'warning'; else mcState = 'warning';
    mcWarningText.textContent = t('prisoners.mc.eta-warning', { n: Math.ceil(etaMs / 1000) });
    panel?.setDisabled(true);
    syncMcUI();
    return;
  }
  if (isCompare) runCompare(config); else runMc(config);
}

function stopMcClicked() {
  // Оба .cancel() синхронно вызывают onDone с частичным/итоговым результатом.
  if (mcState === 'running') mcRunner.cancel();
  if (cmpState === 'running') cmpRunner.cancel();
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
  if (mcTab !== 'compare') renderMcCanvas();
}

function onMcError(message) {
  mcState = 'idle';
  panel?.setDisabled(false);
  mcProgressText.textContent = message;
  syncMcUI();
}

function onCmpProgress(value) {
  if (cmpState !== 'running') return;
  const strategyChanged = !cmpProgress || cmpProgress.index !== value.index;
  cmpProgress = value;
  renderCmpProgress(value);
  if (mcTab === 'compare' && strategyChanged) renderMcCanvas();
}

function onCmpDone(results) {
  cmpState = 'done';
  cmpResults = results;
  cmpProgress = null;
  panel?.setDisabled(false);
  renderCmpResult(results);
  syncMcUI();
  if (mcTab === 'compare') renderMcCanvas();
}

function onCmpError(message) {
  cmpState = 'idle';
  panel?.setDisabled(false);
  mcProgressText.textContent = message;
  syncMcUI();
}

function resetMcUI() {
  if (mcRunner?.running) mcRunner.cancel();
  if (cmpRunner?.running) cmpRunner.cancel();
  mcState = 'idle';
  cmpState = 'idle';
  mcPendingConfig = null;
  mcPendingKind = 'single';
  mcCurrentConfig = null;
  mcLastResult = null;
  cmpProgress = null;
  cmpResults = null;
  hoverBinIndex = null;
  if (mcResultEl) mcResultEl.hidden = true;
  if (cmpResultEl) cmpResultEl.hidden = true;
  syncMcUI();
}

function rebuild() {
  const mode = ctxRef.store.get('pMode');

  if (mode !== 'montecarlo') resetMcUI();
  if (mcPanelEl) mcPanelEl.style.display = mode === 'montecarlo' ? '' : 'none';

  if (mode === 'montecarlo') {
    scheduler?.pause();
    hideResultOverlay();
    for (const btn of [playBtn, pauseBtn, stepBtn, skipBtn, endBtn]) btn?.setDisabled(true);
    renderMcCanvas();
    panel?.setDisabled(anyMcBusy());
    return;
  }

  if (mode === 'duel') {
    rebuildDuel();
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

function rebuildDuel() {
  scheduler?.pause();
  hideResultOverlay();

  const n = ctxRef.store.get('pN');
  const k = ctxRef.store.get('pK');
  const strategyIdA = ctxRef.store.get('pStrategy');
  const strategyIdB = ctxRef.store.get('pStrategyB');
  const seed = ctxRef.store.get('pSeed');

  const duel = runDuel({ n, k, strategyIdA, strategyIdB, seed });
  duelTraceA = duel.traceA;
  duelTraceB = duel.traceB;
  duelSchedule = buildDuelSchedule(duelTraceA, duelTraceB);
  duelResultShown = false;

  duelViewA = createRoomView(screen, duelTraceA, {
    region: duelPanelRegion('a'), fieldSize: DUEL_FIELD_SIZE, floorWidth: DUEL_PANEL_W,
  });
  duelViewB = createRoomView(screen, duelTraceB, {
    region: duelPanelRegion('b'), fieldSize: DUEL_FIELD_SIZE, floorWidth: DUEL_PANEL_W,
  });
  duelViewA.setShowCycles(ctxRef.store.get('pShowCycles'));
  duelViewB.setShowCycles(ctxRef.store.get('pShowCycles'));
  duelViewA.setShowNumbers(ctxRef.store.get('pShowNumbers'));
  duelViewB.setShowNumbers(ctxRef.store.get('pShowNumbers'));

  scheduler.setStepDuration(STEP_DURATION_MS);
  scheduler.setSpeed(ctxRef.store.get('pSpeed'));
  scheduler.load(duelSchedule.length);

  panel?.setDisabled(false);
  lastAlpha = 0;
  renderAll(0);
}

function skipToNextPrisoner() {
  if (ctxRef.store.get('pMode') !== 'single') return;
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

  liveRegionEl = document.createElement('div');
  liveRegionEl.className = 'visually-hidden';
  liveRegionEl.setAttribute('role', 'status');
  liveRegionEl.setAttribute('aria-live', 'polite');
  canvasWrap.appendChild(liveRegionEl);
  lastLiveText = '';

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
  cmpRunner = createCompareRunner({
    onProgress: onCmpProgress,
    onDone: onCmpDone,
    onError: onCmpError,
  });

  canvas.addEventListener('mousemove', onCanvasMouseMove);
  canvas.addEventListener('mouseleave', onCanvasMouseLeave);

  scheduler = new Scheduler({
    onStep: (index) => {
      if (ctxRef.store.get('pMode') === 'duel') {
        const tick = duelSchedule[index];
        if (tick.a) duelViewA.applyStep(tick.a);
        if (tick.b) duelViewB.applyStep(tick.b);
        return;
      }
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
    ctx.store.subscribe('pStrategyB', rebuild),
    ctx.store.subscribe('pSeed', rebuild),
    ctx.store.subscribe('pMode', rebuild),
    ctx.store.subscribe('pSpeed', (v) => scheduler.setSpeed(v)),
    ctx.store.subscribe('pShowCycles', (v) => {
      view?.setShowCycles(v);
      duelViewA?.setShowCycles(v);
      duelViewB?.setShowCycles(v);
      renderAll(lastAlpha);
    }),
    ctx.store.subscribe('pShowNumbers', (v) => {
      view?.setShowNumbers(v);
      duelViewA?.setShowNumbers(v);
      duelViewB?.setShowNumbers(v);
      renderAll(lastAlpha);
    }),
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

  canvas?.removeEventListener('mousemove', onCanvasMouseMove);
  canvas?.removeEventListener('mouseleave', onCanvasMouseLeave);

  liveRegionEl = null;

  mcRunner?.cancel();
  mcRunner = null;
  cmpRunner?.cancel();
  cmpRunner = null;
  mcPanelEl?.remove();
  mcPanelEl = null;
  mcTabControl = null;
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
  mcPendingKind = 'single';
  mcCurrentConfig = null;
  mcLastResult = null;
  mcTab = 'convergence';
  hoverBinIndex = null;

  cmpState = 'idle';
  cmpProgress = null;
  cmpResults = null;
  cmpResultEl = null;
  cmpResultTitleEl = null;
  cmpTableEl = null;
  cmpNoteEl = null;

  duelViewA = null;
  duelViewB = null;
  duelTraceA = null;
  duelTraceB = null;
  duelSchedule = null;
  duelResultShown = false;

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
    renderMcCanvas();
    return;
  }
  if (mode === 'duel') {
    renderDuelFrame(lastAlpha);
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

  mcTabControl?.refreshLabels(undefined, TABS.map((id) => t(`prisoners.mc.tab.${id}`)));
  mcStartBtn?.refreshLabels(t(mcTab === 'compare' ? 'prisoners.mc.compare' : 'prisoners.mc.start'));
  mcStopBtn?.refreshLabels(t('prisoners.mc.stop'));
  mcWarningConfirmBtn?.refreshLabels(t('common.confirm'));
  mcWarningCancelBtn?.refreshLabels(t('common.cancel'));
  if (mcFallbackNoteEl) mcFallbackNoteEl.textContent = t('error.worker.unavailable');
  refreshMcResultLabels();
  if (mcState === 'done' && mcLastResult) renderMcResult(mcLastResult);
  if (cmpResultTitleEl) cmpResultTitleEl.textContent = t('common.results');
  if (cmpState === 'done' && cmpResults) renderCmpResult(cmpResults);

  redraw();
  if (resultEl) showResultOverlay();
}

/**
 * Контракт ScreenModule.applyParams (STAGE_05) — используется кнопкой
 * «проверить симуляцией» раздела «Теория» (STAGE_21, FR-T-05):
 * `router.go('prisoners', {mode, n, k, strategy, runs, autostart})`.
 * Установка параметров через store синхронно триггерит rebuild() (см.
 * подписки в mount()), поэтому к моменту autostart-запуска панель уже
 * перестроена под нужный режим.
 * @param {{mode?: string, n?: number, k?: number, strategy?: string,
 *          runs?: number, autostart?: boolean}} params
 */
export function applyParams(params = {}) {
  if (!ctxRef) return;
  const { mode, n, k, strategy, runs, autostart } = params;
  if (mode !== undefined) ctxRef.store.set('pMode', mode);
  if (n !== undefined) ctxRef.store.set('pN', Number(n));
  if (k !== undefined) ctxRef.store.set('pK', Number(k));
  if (strategy !== undefined) ctxRef.store.set('pStrategy', strategy);
  if (runs !== undefined) ctxRef.store.set('pRuns', Number(runs));
  if (autostart && ctxRef.store.get('pMode') === 'montecarlo') startMcClicked();
}

export default { id, mount, unmount, onResize, onLangChange, applyParams };
