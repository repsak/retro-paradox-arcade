// Вкладка «Турнир» экрана «Теория игр» (docs/stages/STAGE_18.md,
// docs/03_ui_ux_screens.md §3.1). Смонтирована не напрямую роутером, а
// экраном-обёрткой `gametheory/screen.js` в контейнер активной вкладки —
// как и `duel-screen.js` из STAGE_17.
//
// Параметры (раунды/шум/повторы/self-play/seed/матрица выплат/участники)
// живут в общем сторе (`gRounds`, `gNoise`, …) и не запускают турнир заново
// сами по себе — как и в режиме Монте-Карло у заключённых, пересчёт только
// по явному клику «Запустить турнир»: турнир может идти секунды, автозапуск
// на каждый чих слайдера был бы саморазрушительным UX.

import { Screen } from '../gfx/screen.js';
import { createTournamentRunner } from './tournament-runner.js';
import { runTournament } from './tournament.js';
import { computeInsights } from './insights.js';
import { createStandingsTable, standingsToTSV } from './table.js';
import { drawHeatmap, hitTestHeatmap, heatmapLogicalSize } from './heatmap.js';
import { STRATEGIES, getStrategy, CLASSIC_SET, DEFAULT_PARTICIPANTS } from './strategies/index.js';
import { validatePayoff } from './payoff.js';
import {
  createSlider, createToggle, createSeedInput, createNumberField, createButton, createCheckList,
} from '../ui/controls.js';
import * as hotkeys from '../ui/hotkeys.js';

export const id = 'gametheory-tournament';

const DEFAULT_DELTA = 0.99; // фиксированное δ для randomLength — см. мокап §3.1
const COPY_FEEDBACK_MS = 1500;

let ctxRef = null;
let wrap = null;

let participantsTitleEl = null;
let paramsTitleEl = null;
let payoffTitleEl = null;
let heatmapTitleEl = null;
let insightsTitleEl = null;
let insightsMoreEl = null;

let checklistCtl = null;
let selectAllBtn = null;
let clearBtn = null;
let classicBtn = null;

let roundsSlider = null;
let randomLengthToggle = null;
let deltaLabelEl = null;
let noiseSlider = null;
let repeatsSlider = null;
let selfPlayToggle = null;
let seedControl = null;
let payoffValidEl = null;

let runBtn = null;
let cancelBtn = null;
let errorEl = null;
let progressWrap = null;
let progressFill = null;
let progressText = null;
let fallbackNoteEl = null;

let tableHost = null;
let tableCtl = null;
let copyBtn = null;
let copyFeedbackEl = null;
let copyFeedbackTimer = null;

let heatmapWrap = null;
let heatmapCanvas = null;
let heatmapScreen = null;
let heatmapHover = null;

let insightsListEl = null;

let cardEl = null;
let cardEscToken = null;

let runner = null;
let runState = 'idle'; // 'idle' | 'running'
let lastResult = null;
let lastBaseline = null;

function t(key, params) {
  return ctxRef?.i18n?.t(key, params) ?? key;
}

function idsToValues(ids) {
  return Object.fromEntries(STRATEGIES.map((s) => [s.id, ids.includes(s.id)]));
}

// ---------------------------------------------------------------------------
// Участники / параметры / матрица выплат
// ---------------------------------------------------------------------------

function syncRunEnabled() {
  const ids = ctxRef.store.get('gParticipants');
  const { valid } = validatePayoff(ctxRef.store.get('gPayoff'));
  runBtn?.setDisabled(runState === 'running' || ids.length < 2 || !valid);
  cancelBtn?.setDisabled(runState !== 'running');
}

function setParticipants(ids) {
  ctxRef.store.set('gParticipants', ids);
  checklistCtl?.setValue(idsToValues(ids));
  syncRunEnabled();
}

function refreshPayoffValidity() {
  const payoff = ctxRef.store.get('gPayoff');
  const { errors } = validatePayoff(payoff);
  const orderOk = !errors.includes('error.payoff.order');
  const convexOk = !errors.includes('error.payoff.convexity');

  payoffValidEl.innerHTML = '';
  for (const [ok, label] of [[orderOk, 'T > R > P > S'], [convexOk, '2R > T + S']]) {
    const span = document.createElement('span');
    span.className = ok ? 'gametheory-tournament__valid-ok' : 'gametheory-tournament__valid-bad';
    span.textContent = `${ok ? '✓' : '✗'} ${label}`;
    payoffValidEl.appendChild(span);
  }
  syncRunEnabled();
}

function updatePayoff(key, value) {
  const next = { ...ctxRef.store.get('gPayoff'), [key]: value };
  ctxRef.store.set('gPayoff', next);
  refreshPayoffValidity();
}

function buildSetupPanels() {
  const setup = document.createElement('div');
  setup.className = 'gametheory-tournament__setup';
  wrap.appendChild(setup);

  // ---- Участники ----
  const participantsPanel = document.createElement('div');
  participantsPanel.className = 'pixel-panel gametheory-tournament__participants';
  setup.appendChild(participantsPanel);
  participantsTitleEl = document.createElement('div');
  participantsTitleEl.className = 'pixel-panel__title';
  participantsTitleEl.textContent = t('gt.tournament.participants');
  participantsPanel.appendChild(participantsTitleEl);

  const checklistHost = document.createElement('div');
  checklistHost.className = 'gametheory-tournament__checklist';
  participantsPanel.appendChild(checklistHost);
  checklistCtl = createCheckList(checklistHost, {
    items: STRATEGIES.map((s) => ({ id: s.id, label: t(s.nameKey) })),
    values: idsToValues(ctxRef.store.get('gParticipants')),
    onChange: (values) => {
      const ids = STRATEGIES.filter((s) => values[s.id]).map((s) => s.id);
      ctxRef.store.set('gParticipants', ids);
      syncRunEnabled();
    },
  });

  const actionsRow = document.createElement('div');
  actionsRow.className = 'gametheory-tournament__actions';
  participantsPanel.appendChild(actionsRow);
  selectAllBtn = createButton(actionsRow, {
    label: t('gt.tournament.select-all'), onClick: () => setParticipants(DEFAULT_PARTICIPANTS.slice()),
  });
  clearBtn = createButton(actionsRow, {
    label: t('gt.tournament.select-none'), onClick: () => setParticipants([]),
  });
  classicBtn = createButton(actionsRow, {
    label: t('gt.tournament.classic-only'), onClick: () => setParticipants(CLASSIC_SET.slice()),
  });

  // ---- Параметры ----
  const paramsPanel = document.createElement('div');
  paramsPanel.className = 'pixel-panel gametheory-tournament__params';
  setup.appendChild(paramsPanel);
  paramsTitleEl = document.createElement('div');
  paramsTitleEl.className = 'pixel-panel__title';
  paramsTitleEl.textContent = t('gt.tournament.params');
  paramsPanel.appendChild(paramsTitleEl);

  roundsSlider = createSlider(paramsPanel, {
    label: t('common.rounds'), min: 10, max: 1000, step: 10,
    value: ctxRef.store.get('gRounds'), onChange: (v) => ctxRef.store.set('gRounds', v),
  });

  randomLengthToggle = createToggle(paramsPanel, {
    label: t('gt.tournament.random-length'), value: ctxRef.store.get('gRandomLength'),
    onChange: (v) => { ctxRef.store.set('gRandomLength', v); deltaLabelEl.hidden = !v; },
  });
  deltaLabelEl = document.createElement('div');
  deltaLabelEl.className = 'gametheory-tournament__delta';
  deltaLabelEl.textContent = `δ = ${DEFAULT_DELTA}`;
  deltaLabelEl.hidden = !ctxRef.store.get('gRandomLength');
  paramsPanel.appendChild(deltaLabelEl);

  noiseSlider = createSlider(paramsPanel, {
    label: t('gt.tournament.noise'), min: 0, max: 0.3, step: 0.01,
    value: ctxRef.store.get('gNoise'), format: (v) => `${Math.round(v * 100)} %`,
    onChange: (v) => ctxRef.store.set('gNoise', v),
  });

  repeatsSlider = createSlider(paramsPanel, {
    label: t('gt.tournament.repeats'), min: 1, max: 50, step: 1,
    value: ctxRef.store.get('gRepeats'), onChange: (v) => ctxRef.store.set('gRepeats', v),
  });

  selfPlayToggle = createToggle(paramsPanel, {
    label: t('gt.tournament.self-play'), value: ctxRef.store.get('gSelfPlay'),
    onChange: (v) => ctxRef.store.set('gSelfPlay', v),
  });

  seedControl = createSeedInput(paramsPanel, {
    value: ctxRef.store.get('gSeed'), onChange: (v) => ctxRef.store.set('gSeed', v),
    onRandomize: () => {
      const s = Math.random().toString(36).slice(2, 10);
      ctxRef.store.set('gSeed', s);
      return s;
    },
  });

  payoffTitleEl = document.createElement('div');
  payoffTitleEl.className = 'pixel-panel__title gametheory-tournament__payoff-title';
  payoffTitleEl.textContent = t('gt.tournament.payoff');
  paramsPanel.appendChild(payoffTitleEl);

  const payoffRow = document.createElement('div');
  payoffRow.className = 'gametheory-tournament__payoff-fields';
  paramsPanel.appendChild(payoffRow);
  const payoff = ctxRef.store.get('gPayoff');
  for (const key of ['T', 'R', 'P', 'S']) {
    createNumberField(payoffRow, {
      label: key, min: -20, max: 20, value: payoff[key],
      onChange: (v) => updatePayoff(key, v),
    });
  }
  payoffValidEl = document.createElement('div');
  payoffValidEl.className = 'gametheory-tournament__payoff-valid';
  paramsPanel.appendChild(payoffValidEl);
  refreshPayoffValidity();

  errorEl = document.createElement('div');
  errorEl.className = 'gametheory-tournament__error';
  errorEl.hidden = true;
  paramsPanel.appendChild(errorEl);

  const runRow = document.createElement('div');
  runRow.className = 'gametheory-tournament__run-row';
  paramsPanel.appendChild(runRow);
  runBtn = createButton(runRow, { label: t('gt.tournament.run'), variant: 'primary', onClick: startTournament });
  cancelBtn = createButton(runRow, { label: t('gt.tournament.cancel'), variant: 'danger', onClick: cancelTournament });

  progressWrap = document.createElement('div');
  progressWrap.className = 'gametheory-tournament__progress';
  progressWrap.hidden = true;
  paramsPanel.appendChild(progressWrap);
  const barOuter = document.createElement('div');
  barOuter.className = 'gametheory-tournament__bar';
  progressFill = document.createElement('div');
  progressFill.className = 'gametheory-tournament__bar-fill';
  barOuter.appendChild(progressFill);
  progressWrap.appendChild(barOuter);
  progressText = document.createElement('div');
  progressText.className = 'gametheory-tournament__progress-text';
  progressWrap.appendChild(progressText);

  fallbackNoteEl = document.createElement('div');
  fallbackNoteEl.className = 'gametheory-tournament__fallback';
  fallbackNoteEl.hidden = true;
  fallbackNoteEl.textContent = t('error.worker.unavailable');
  paramsPanel.appendChild(fallbackNoteEl);

  syncRunEnabled();
}

function showError(message) {
  errorEl.hidden = false;
  errorEl.textContent = message;
}

function hideError() {
  errorEl.hidden = true;
  errorEl.textContent = '';
}

// ---------------------------------------------------------------------------
// Запуск / отмена
// ---------------------------------------------------------------------------

function readConfig() {
  return {
    ids: ctxRef.store.get('gParticipants'),
    rounds: ctxRef.store.get('gRounds'),
    repeats: ctxRef.store.get('gRepeats'),
    noise: ctxRef.store.get('gNoise'),
    payoff: ctxRef.store.get('gPayoff'),
    seed: ctxRef.store.get('gSeed'),
    selfPlay: ctxRef.store.get('gSelfPlay'),
    randomLength: ctxRef.store.get('gRandomLength'),
    delta: DEFAULT_DELTA,
    knowLength: false,
  };
}

function startTournament() {
  const cfg = readConfig();
  if (cfg.ids.length < 2) {
    showError(t('error.tournament.empty'));
    return;
  }
  if (!validatePayoff(cfg.payoff).valid) return;

  hideError();
  runState = 'running';
  syncRunEnabled();
  progressWrap.hidden = false;
  progressFill.style.width = '0%';
  progressText.textContent = '';
  fallbackNoteEl.hidden = true;

  runner.start(cfg.ids, {
    rounds: cfg.rounds, repeats: cfg.repeats, noise: cfg.noise, payoff: cfg.payoff,
    seed: cfg.seed, selfPlay: cfg.selfPlay, randomLength: cfg.randomLength,
    delta: cfg.delta, knowLength: cfg.knowLength,
  });
}

function cancelTournament() {
  if (runState !== 'running') return;
  runner.cancel();
  runState = 'idle';
  progressWrap.hidden = true;
  syncRunEnabled();
}

function computeBaseline(result) {
  if (result.config.noise <= 0) return null;
  try {
    return runTournament(result.participants, {
      rounds: result.config.rounds,
      repeats: 1,
      noise: 0,
      payoff: result.config.payoff,
      seed: `${result.config.seed}:baseline`,
      selfPlay: result.config.selfPlay,
      randomLength: result.config.randomLength,
      delta: result.config.delta,
      knowLength: result.config.knowLength,
    });
  } catch {
    return null;
  }
}

function onRunnerProgress(p) {
  const ratio = p.totalPairs > 0 ? p.donePairs / p.totalPairs : 0;
  progressFill.style.width = `${Math.round(ratio * 100)}%`;
  progressText.textContent = t('gt.tournament.progress', {
    done: p.donePairs, total: p.totalPairs, ms: Math.round(p.elapsedMs),
  });
}

function onRunnerDone(result) {
  runState = 'idle';
  progressWrap.hidden = true;
  fallbackNoteEl.hidden = !runner.usingFallback;
  lastResult = result;
  lastBaseline = computeBaseline(result);
  syncRunEnabled();
  renderResults();
}

function onRunnerError(message) {
  runState = 'idle';
  progressWrap.hidden = true;
  syncRunEnabled();
  showError(message || t('error.generic'));
}

// ---------------------------------------------------------------------------
// Результаты: таблица, тепловая карта, выводы
// ---------------------------------------------------------------------------

function buildResultsSection() {
  tableHost = document.createElement('div');
  tableHost.className = 'pixel-panel gametheory-tournament__table-panel';
  wrap.appendChild(tableHost);
  tableCtl = createStandingsTable(tableHost, { t, onRowClick: openStrategyCard });

  copyBtn = createButton(tableHost, { label: t('gt.table.copy'), onClick: onCopyClick });
  copyBtn.setDisabled(true);
  copyFeedbackEl = document.createElement('span');
  copyFeedbackEl.className = 'gametheory-tournament__copy-feedback';
  tableHost.appendChild(copyFeedbackEl);

  const heatmapPanel = document.createElement('div');
  heatmapPanel.className = 'pixel-panel gametheory-tournament__heatmap-panel';
  wrap.appendChild(heatmapPanel);
  heatmapTitleEl = document.createElement('div');
  heatmapTitleEl.className = 'pixel-panel__title';
  heatmapTitleEl.textContent = t('gt.heatmap.title');
  heatmapPanel.appendChild(heatmapTitleEl);
  heatmapWrap = document.createElement('div');
  heatmapWrap.className = 'gametheory-tournament__heatmap-wrap';
  heatmapPanel.appendChild(heatmapWrap);

  const insightsPanel = document.createElement('div');
  insightsPanel.className = 'pixel-panel gametheory-tournament__insights-panel';
  wrap.appendChild(insightsPanel);
  insightsTitleEl = document.createElement('div');
  insightsTitleEl.className = 'pixel-panel__title';
  insightsTitleEl.textContent = t('gt.insights.title');
  insightsPanel.appendChild(insightsTitleEl);
  insightsListEl = document.createElement('div');
  insightsListEl.className = 'gametheory-tournament__insights-list';
  insightsPanel.appendChild(insightsListEl);
  insightsMoreEl = document.createElement('div');
  insightsMoreEl.className = 'gametheory-tournament__insights-more';
  insightsMoreEl.textContent = t('gt.insights.more');
  insightsPanel.appendChild(insightsMoreEl);
}

function destroyHeatmapScreen() {
  heatmapCanvas?.removeEventListener('mousemove', onHeatmapMouseMove);
  heatmapCanvas?.removeEventListener('mouseleave', onHeatmapMouseLeave);
  heatmapCanvas?.removeEventListener('click', onHeatmapClick);
  heatmapScreen?.destroy();
  heatmapScreen = null;
  heatmapCanvas?.remove();
  heatmapCanvas = null;
}

function drawCurrentHeatmap() {
  if (!heatmapScreen || !lastResult) return;
  const strategies = lastResult.participants.map((pid) => getStrategy(pid));
  const box = { x: 0, y: 0, w: heatmapScreen.width, h: heatmapScreen.height };
  drawHeatmap(heatmapScreen.ctx, box, {
    ids: lastResult.participants,
    strategies,
    pairMeanScore: lastResult.pairMeanScore,
    payoff: lastResult.config.payoff,
    hover: heatmapHover,
    t,
  });
}

function onHeatmapMouseMove(e) {
  if (!heatmapScreen || !lastResult) return;
  const { x, y } = heatmapScreen.toLogical(e.clientX, e.clientY);
  const box = { x: 0, y: 0, w: heatmapScreen.width, h: heatmapScreen.height };
  const hit = hitTestHeatmap(box, lastResult.participants.length, x, y);
  if (hit === heatmapHover || (hit && heatmapHover && hit.row === heatmapHover.row && hit.col === heatmapHover.col)) return;
  heatmapHover = hit;
  drawCurrentHeatmap();
}

function onHeatmapMouseLeave() {
  if (!heatmapHover) return;
  heatmapHover = null;
  drawCurrentHeatmap();
}

function onHeatmapClick(e) {
  if (!heatmapScreen || !lastResult) return;
  const { x, y } = heatmapScreen.toLogical(e.clientX, e.clientY);
  const box = { x: 0, y: 0, w: heatmapScreen.width, h: heatmapScreen.height };
  const hit = hitTestHeatmap(box, lastResult.participants.length, x, y);
  if (!hit) return;
  const idA = lastResult.participants[hit.row];
  const idB = lastResult.participants[hit.col];
  ctxRef.store.set('gDuelA', idA);
  ctxRef.store.set('gDuelB', idB);
  ctxRef.store.set('gTab', 'duel');
}

function rebuildHeatmap() {
  destroyHeatmapScreen();
  if (!lastResult) return;

  heatmapHover = null;
  heatmapCanvas = document.createElement('canvas');
  heatmapWrap.appendChild(heatmapCanvas);
  const size = heatmapLogicalSize(lastResult.participants.length);
  heatmapScreen = new Screen(heatmapCanvas, size.width, size.height);
  heatmapCanvas.addEventListener('mousemove', onHeatmapMouseMove);
  heatmapCanvas.addEventListener('mouseleave', onHeatmapMouseLeave);
  heatmapCanvas.addEventListener('click', onHeatmapClick);
  drawCurrentHeatmap();
}

function resolveInsightParams(insight) {
  const params = { ...insight.params };
  if (params.winnerId) {
    params.winnerName = t(getStrategy(params.winnerId).nameKey);
    delete params.winnerId;
  }
  return params;
}

function renderInsights() {
  insightsListEl.innerHTML = '';
  if (!lastResult) return;
  const insights = computeInsights(lastResult, lastBaseline);
  for (const insight of insights) {
    const line = document.createElement('div');
    const arrow = insight.key !== 'kindness-stats' ? ' gametheory-tournament__insight--arrow' : '';
    line.className = `gametheory-tournament__insight gametheory-tournament__insight--${insight.importance}${arrow}`;
    line.textContent = t(`gt.insight.${insight.key}`, resolveInsightParams(insight));
    insightsListEl.appendChild(line);
  }
}

function renderResults() {
  if (!lastResult) {
    tableCtl.clear();
    destroyHeatmapScreen();
    insightsListEl.innerHTML = '';
    copyBtn?.setDisabled(true);
    return;
  }
  tableCtl.setResult(lastResult);
  rebuildHeatmap();
  renderInsights();
  copyBtn?.setDisabled(false);
}

function onCopyClick() {
  if (!lastResult) return;
  const tsv = standingsToTSV(lastResult, t);
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(tsv).then(() => showCopyFeedback(true), () => fallbackCopy(tsv));
  } else {
    fallbackCopy(tsv);
  }
}

function fallbackCopy(tsv) {
  const ta = document.createElement('textarea');
  ta.value = tsv;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  showCopyFeedback(ok);
}

function showCopyFeedback(ok) {
  clearTimeout(copyFeedbackTimer);
  copyFeedbackEl.textContent = t(ok ? 'gt.table.copied' : 'error.generic');
  copyFeedbackTimer = setTimeout(() => {
    copyFeedbackEl.textContent = '';
  }, COPY_FEEDBACK_MS);
}

// ---------------------------------------------------------------------------
// Карточка стратегии (клик по строке таблицы)
// ---------------------------------------------------------------------------

function closeStrategyCard() {
  if (!cardEl) return;
  cardEl.remove();
  cardEl = null;
  hotkeys.unregister(cardEscToken);
  cardEscToken = null;
}

function openStrategyCard(strategyId) {
  closeStrategyCard();
  const strategy = getStrategy(strategyId);
  const standing = lastResult?.standings.find((s) => s.id === strategyId) ?? null;

  cardEl = document.createElement('div');
  cardEl.className = 'strategy-card-overlay';
  const panel = document.createElement('div');
  panel.className = 'strategy-card-overlay__panel pixel-panel';
  cardEl.appendChild(panel);

  const title = document.createElement('div');
  title.className = 'pixel-panel__title';
  title.textContent = t(strategy.nameKey);
  panel.appendChild(title);

  const desc = document.createElement('p');
  desc.className = 'strategy-card-overlay__desc';
  desc.textContent = t(strategy.descKey);
  panel.appendChild(desc);

  const lesson = document.createElement('p');
  lesson.className = 'strategy-card-overlay__lesson';
  lesson.textContent = t(`gt.strategy.${strategyId}.lesson`);
  panel.appendChild(lesson);

  const traits = document.createElement('div');
  traits.className = 'strategy-card-overlay__traits';
  traits.textContent = [
    `${strategy.nice ? '✓' : '✗'} ${t('gt.table.col.nice')}`,
    `${strategy.forgiving ? '✓' : '✗'} ${t('gt.table.col.forgiving')}`,
  ].join('   ');
  panel.appendChild(traits);

  if (standing) {
    const stats = document.createElement('div');
    stats.className = 'strategy-card-overlay__stats';
    stats.textContent = `${t('gt.table.col.rank')} ${standing.rank} · ${t('gt.table.col.wdl')} ${standing.wins}-${standing.draws}-${standing.losses}`;
    panel.appendChild(stats);
  }

  createButton(panel, { label: t('common.close'), onClick: closeStrategyCard });

  cardEl.addEventListener('click', (e) => {
    if (e.target === cardEl) closeStrategyCard();
  });
  document.body.appendChild(cardEl);
  cardEscToken = hotkeys.register({ escape: () => closeStrategyCard() });
}

// ---------------------------------------------------------------------------
// ScreenModule
// ---------------------------------------------------------------------------

export function mount(container, ctx) {
  ctxRef = ctx;
  runState = 'idle';
  heatmapHover = null;

  wrap = document.createElement('div');
  wrap.className = 'gametheory-tournament';
  container.appendChild(wrap);

  buildSetupPanels();
  buildResultsSection();

  runner = createTournamentRunner({
    onProgress: onRunnerProgress,
    onDone: onRunnerDone,
    onError: onRunnerError,
  });

  // Результаты турнира переживают переключение вкладок (unmount/mount) —
  // пересчёт может занимать секунды, недопустимо терять его случайным кликом
  // по «Дуэль» и обратно.
  if (lastResult) renderResults();
}

export function unmount() {
  runner?.cancel();
  runner = null;

  closeStrategyCard();
  clearTimeout(copyFeedbackTimer);
  copyFeedbackTimer = null;
  destroyHeatmapScreen();

  tableCtl?.destroy();
  tableCtl = null;

  wrap?.remove();
  wrap = null;

  ctxRef = null;
  participantsTitleEl = null;
  paramsTitleEl = null;
  payoffTitleEl = null;
  heatmapTitleEl = null;
  insightsTitleEl = null;
  insightsMoreEl = null;
  checklistCtl = null;
  selectAllBtn = null;
  clearBtn = null;
  classicBtn = null;
  roundsSlider = null;
  randomLengthToggle = null;
  deltaLabelEl = null;
  noiseSlider = null;
  repeatsSlider = null;
  selfPlayToggle = null;
  seedControl = null;
  payoffValidEl = null;
  runBtn = null;
  cancelBtn = null;
  errorEl = null;
  progressWrap = null;
  progressFill = null;
  progressText = null;
  fallbackNoteEl = null;
  tableHost = null;
  copyBtn = null;
  copyFeedbackEl = null;
  heatmapWrap = null;
  insightsListEl = null;
  // lastResult/lastBaseline намеренно НЕ обнуляются — переживают unmount,
  // см. комментарий в mount().
}

export function onResize() {
  heatmapScreen?.resize();
  drawCurrentHeatmap();
}

export function onLangChange() {
  if (participantsTitleEl) participantsTitleEl.textContent = t('gt.tournament.participants');
  if (paramsTitleEl) paramsTitleEl.textContent = t('gt.tournament.params');
  if (payoffTitleEl) payoffTitleEl.textContent = t('gt.tournament.payoff');
  if (heatmapTitleEl) heatmapTitleEl.textContent = t('gt.heatmap.title');
  if (insightsTitleEl) insightsTitleEl.textContent = t('gt.insights.title');
  if (insightsMoreEl) insightsMoreEl.textContent = t('gt.insights.more');

  checklistCtl?.refreshLabels(Object.fromEntries(STRATEGIES.map((s) => [s.id, t(s.nameKey)])));
  selectAllBtn?.refreshLabels(t('gt.tournament.select-all'));
  clearBtn?.refreshLabels(t('gt.tournament.select-none'));
  classicBtn?.refreshLabels(t('gt.tournament.classic-only'));

  roundsSlider?.refreshLabels(t('common.rounds'));
  randomLengthToggle?.refreshLabels(t('gt.tournament.random-length'));
  noiseSlider?.refreshLabels(t('gt.tournament.noise'));
  repeatsSlider?.refreshLabels(t('gt.tournament.repeats'));
  selfPlayToggle?.refreshLabels(t('gt.tournament.self-play'));
  seedControl?.refreshLabels(t('common.seed'));

  runBtn?.refreshLabels(t('gt.tournament.run'));
  cancelBtn?.refreshLabels(t('gt.tournament.cancel'));
  if (fallbackNoteEl) fallbackNoteEl.textContent = t('error.worker.unavailable');
  refreshPayoffValidity();

  copyBtn?.refreshLabels(t('gt.table.copy'));
  tableCtl?.refreshLabels();

  renderResults();

  if (cardEl) closeStrategyCard();
}

export default { id, mount, unmount, onResize, onLangChange };
