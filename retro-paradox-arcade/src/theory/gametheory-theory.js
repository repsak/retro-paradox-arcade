// Подраздел «Дилемма заключённого» раздела «Теория» — 13 блоков по шагам
// docs/09_math_gametheory.md (STAGE_21). Нумерация блоков = нумерация шагов
// документа.

import {
  frac, sub, paren, op, txt, num, formula, block, refreshNums,
} from './formula.js';
import { createSlider, createButton } from '../ui/controls.js';
import { DEFAULT_PAYOFF, validatePayoff } from '../gametheory/payoff.js';
import { playMatch } from '../gametheory/match.js';
import { getStrategy, DEFAULT_PARTICIPANTS } from '../gametheory/strategies/index.js';
import { runTournament } from '../gametheory/tournament.js';
import { runEvolution } from '../gametheory/evolution.js';
import { makeRng, hashSeed } from '../core/rng.js';
import {
  rect, hline, vline, dither, text as drawText, hexToRgba,
} from '../gfx/draw.js';
import { C, hex } from '../gfx/palette.js';

const SECTION_KEY = 'hub.card.gametheory.title';
const TOTAL = 13;

function tryItTitle(t) {
  const el = document.createElement('div');
  el.className = 'theory-block__controls-title';
  el.textContent = t('theory.try-it');
  return el;
}

function resultLine() {
  const el = document.createElement('div');
  el.className = 'theory-block__result';
  return el;
}

// ---------------------------------------------------------------------------
// Матрица выплат — переиспользуемый мини-компонент (блоки 1 и 2)
// ---------------------------------------------------------------------------

function buildMatrixEl(payoffGetter, highlight) {
  const wrap = document.createElement('div');
  wrap.className = 'theory-matrix';
  const cells = [
    ['R', 'S'],
    ['T', 'P'],
  ];
  const table = document.createElement('table');
  table.className = 'theory-matrix__table';
  for (let r = 0; r < 2; r++) {
    const row = document.createElement('tr');
    for (let c = 0; c < 2; c++) {
      const cell = document.createElement('td');
      const key = cells[r][c];
      cell.className = 'theory-matrix__cell';
      if (highlight && highlight(r, c)) cell.classList.add('theory-matrix__cell--hi');
      const span = num(() => payoffGetter()[key], (v) => String(v));
      cell.appendChild(span);
      row.appendChild(cell);
    }
    table.appendChild(row);
  }
  wrap.appendChild(table);
  return wrap;
}

// ---------------------------------------------------------------------------
// Блок 1 — Матрица и два условия
// ---------------------------------------------------------------------------

function buildBlock1(t) {
  let payoff = { ...DEFAULT_PAYOFF };
  const b = block({
    id: 'gametheory-1', sectionLabelKey: SECTION_KEY, stepIndex: 1, stepTotal: TOTAL, t,
    titleKey: 'theory.g1.title', bodyKey: 'theory.g1.body',
    nodes: [formula(
      txt('T'), op('>'), txt('R'), op('>'), txt('P'), op('>'), txt('S'),
      op(';'), '2', txt('R'), op('>'), txt('T'), op('+'), txt('S'),
    )],
  });

  const matrix = buildMatrixEl(() => payoff);
  b.el.insertBefore(matrix, b.el.querySelector('.theory-block__controls'));

  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const fieldsRow = document.createElement('div');
  fieldsRow.className = 'theory-block__fields';
  b.controlsHost.appendChild(fieldsRow);
  const result = resultLine();
  b.controlsHost.appendChild(result);

  for (const key of ['T', 'R', 'P', 'S']) {
    createSlider(fieldsRow, {
      label: key, min: -5, max: 15, step: 1, value: payoff[key],
      onChange: (v) => { payoff = { ...payoff, [key]: v }; recompute(); },
    });
  }

  function recompute() {
    refreshNums(b.el);
    const { errors } = validatePayoff(payoff);
    const orderOk = !errors.includes('error.payoff.order');
    const convexOk = !errors.includes('error.payoff.convexity');
    result.textContent = t('theory.g1.result', {
      order: orderOk ? '✓' : '✗',
      convex: convexOk ? '✓' : '✗',
    });
  }
  recompute();

  return {
    id: 'gametheory-1', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 2 — Равновесие Нэша
// ---------------------------------------------------------------------------

function buildBlock2(t) {
  const b = block({
    id: 'gametheory-2', sectionLabelKey: SECTION_KEY, stepIndex: 2, stepTotal: TOTAL, t,
    titleKey: 'theory.g2.title', bodyKey: 'theory.g2.body',
    nodes: [formula(paren(['D', ', ', 'D']), op('='), paren(['P', ', ', 'P']))],
  });
  const matrix = buildMatrixEl(() => DEFAULT_PAYOFF, (r, c) => r === 1);
  b.el.insertBefore(matrix, b.el.querySelector('.theory-block__controls'));
  return { id: 'gametheory-2', el: b.el, footerHost: b.footerHost, refreshLabels(tf) { b.refreshLabels(tf); } };
}

// ---------------------------------------------------------------------------
// Блок 3 — Обратная индукция
// ---------------------------------------------------------------------------

function buildBlock3(t) {
  let M = 5;
  const b = block({
    id: 'gametheory-3', sectionLabelKey: SECTION_KEY, stepIndex: 3, stepTotal: TOTAL, t,
    titleKey: 'theory.g3.title', bodyKey: 'theory.g3.body',
  });

  const output = document.createElement('div');
  output.className = 'theory-block__mono-output';
  b.el.insertBefore(output, b.el.querySelector('.theory-block__controls'));

  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  createSlider(b.controlsHost, {
    label: 'M', min: 2, max: 10, step: 1, value: M,
    onChange: (v) => { M = v; render(); },
  });

  let lastT = t;
  function render() {
    const lines = [];
    for (let round = M; round >= 1; round--) {
      const key = round === M ? 'theory.g3.line-last' : round === 1 ? 'theory.g3.line-first' : 'theory.g3.line-mid';
      lines.push(lastT(key, { round }));
    }
    output.textContent = lines.join('\n');
  }
  render();

  return {
    id: 'gametheory-3', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { lastT = tf; b.refreshLabels(tf); render(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 4 — Дисконт
// ---------------------------------------------------------------------------

function buildBlock4(t) {
  let delta = 0.99;
  const R = DEFAULT_PAYOFF.R;
  const b = block({
    id: 'gametheory-4', sectionLabelKey: SECTION_KEY, stepIndex: 4, stepTotal: TOTAL, t,
    titleKey: 'theory.g4.title', bodyKey: 'theory.g4.body',
    nodes: [formula(
      sub('V', 'coop'), op('='), frac('R', paren([txt('1'), op('−'), txt('δ')])), op('='),
      num(() => R / (1 - delta), (v) => v.toFixed(1)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();
  b.controlsHost.appendChild(result);

  createSlider(b.controlsHost, {
    label: 'δ', min: 0.5, max: 0.999, step: 0.001, value: delta, format: (v) => v.toFixed(3),
    onChange: (v) => { delta = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    result.textContent = t('theory.g4.result', { em: (1 / (1 - delta)).toFixed(1) });
  }
  recompute();

  return {
    id: 'gametheory-4', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блоки 5/6 — пороги GRIM и TFT (сопоставляются рядом)
// ---------------------------------------------------------------------------

function buildThresholdBlock(t, { id, stepIndex, titleKey, bodyKey, thresholdFn, formulaLabel }) {
  let payoff = { ...DEFAULT_PAYOFF };
  let delta = 0.6;
  const b = block({
    id, sectionLabelKey: SECTION_KEY, stepIndex, stepTotal: TOTAL, t, titleKey, bodyKey,
    nodes: [formula(txt('δ*'), op('='), txt(formulaLabel), op('='), num(() => thresholdFn(payoff), (v) => v.toFixed(4)))],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const fieldsRow = document.createElement('div');
  fieldsRow.className = 'theory-block__fields';
  b.controlsHost.appendChild(fieldsRow);
  const result = resultLine();
  b.controlsHost.appendChild(result);

  for (const key of ['T', 'R', 'P', 'S']) {
    createSlider(fieldsRow, {
      label: key, min: -5, max: 15, step: 1, value: payoff[key],
      onChange: (v) => { payoff = { ...payoff, [key]: v }; recompute(); },
    });
  }
  createSlider(b.controlsHost, {
    label: 'δ', min: 0, max: 0.999, step: 0.001, value: delta, format: (v) => v.toFixed(3),
    onChange: (v) => { delta = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    const threshold = thresholdFn(payoff);
    const stable = delta >= threshold;
    result.textContent = t(stable ? 'theory.threshold.stable' : 'theory.threshold.unstable', {
      threshold: threshold.toFixed(4),
    });
  }
  recompute();

  return {
    id, el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); recompute(); },
  };
}

function grimThreshold({ T, R, P }) {
  return (T - R) / (T - P);
}

function tftThreshold(payoff) {
  const { T, R, S } = payoff;
  return Math.max((T - R) / (R - S), grimThreshold(payoff));
}

function buildBlock5(t) {
  return buildThresholdBlock(t, {
    id: 'gametheory-5', stepIndex: 5, titleKey: 'theory.g5.title', bodyKey: 'theory.g5.body',
    thresholdFn: grimThreshold, formulaLabel: '(T−R)/(T−P)',
  });
}

function buildBlock6(t) {
  return buildThresholdBlock(t, {
    id: 'gametheory-6', stepIndex: 6, titleKey: 'theory.g6.title', bodyKey: 'theory.g6.body',
    thresholdFn: tftThreshold, formulaLabel: 'max((T−R)/(R−S), (T−R)/(T−P))',
  });
}

// ---------------------------------------------------------------------------
// Блок 7 — Folk theorem
// ---------------------------------------------------------------------------

function drawFolkChart(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const w = canvas.width;
  const h = canvas.height;
  rect(ctx, 0, 0, w, h, C.BG_DARK);

  const { T, R, P, S } = DEFAULT_PAYOFF;
  const pad = 30;
  const plotX = pad;
  const plotY = 6;
  const plotW = w - pad - 10;
  const plotH = h - pad - 6;

  function mapX(v) { return plotX + ((v - S) / (T - S)) * plotW; }
  function mapY(v) { return plotY + plotH - ((v - S) / (T - S)) * plotH; }

  hline(ctx, plotX, mapY(S), plotW, C.GRAY_MID);
  vline(ctx, plotX, plotY, plotH, C.GRAY_MID);

  // Недостижимая зона: ниже минимакса (P) по любой оси.
  dither(ctx, plotX, mapY(P), Math.round(mapX(P) - plotX), Math.round(mapY(S) - mapY(P)), C.RED_DARK, C.BG_DARK, 25);

  // Выпуклая область: (P,P) → (T,S) → (R,R) → (S,T) → обратно.
  const pts = [[P, P], [T, S], [R, R], [S, T]];
  ctx.beginPath();
  ctx.moveTo(mapX(pts[0][0]), mapY(pts[0][1]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(mapX(pts[i][0]), mapY(pts[i][1]));
  ctx.closePath();
  ctx.fillStyle = hexToRgba(hex(C.GREEN), 0.35);
  ctx.fill();
  ctx.strokeStyle = hex(C.GREEN);
  ctx.lineWidth = 1;
  ctx.stroke();

  for (const [label, v1, v2] of [['P,P', P, P], ['T,S', T, S], ['R,R', R, R], ['S,T', S, T]]) {
    drawText(ctx, label, Math.round(mapX(v1)), Math.round(mapY(v2)) - 10, { size: 'small', color: C.WHITE, align: 'center' });
  }
}

function buildBlock7(t) {
  const b = block({
    id: 'gametheory-7', sectionLabelKey: SECTION_KEY, stepIndex: 7, stepTotal: TOTAL, t,
    titleKey: 'theory.g7.title', bodyKey: 'theory.g7.body',
  });
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 220;
  canvas.className = 'theory-block__canvas';
  b.el.insertBefore(canvas, b.el.querySelector('.theory-block__controls'));
  drawFolkChart(canvas);

  return { id: 'gametheory-7', el: b.el, footerHost: b.footerHost, refreshLabels(tf) { b.refreshLabels(tf); } };
}

// ---------------------------------------------------------------------------
// Блок 8 — Аналитические выплаты пар
// ---------------------------------------------------------------------------

// M=200, ε=0, T/R/P/S=5/3/1/0 — docs/09_math_gametheory.md §8, приложение A.
const PAIR_TABLE = [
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

function buildBlock8(t, checkDuel) {
  const b = block({
    id: 'gametheory-8', sectionLabelKey: SECTION_KEY, stepIndex: 8, stepTotal: TOTAL, t,
    titleKey: 'theory.g8.title', bodyKey: 'theory.g8.body',
  });

  const table = document.createElement('table');
  table.className = 'theory-pairs-table';
  const tbody = document.createElement('tbody');
  for (const [a, b2, sa, sb] of PAIR_TABLE) {
    const row = document.createElement('tr');
    row.className = 'theory-pairs-table__row';
    const nameCell = document.createElement('td');
    nameCell.textContent = `${getStrategy(a).shortLabel} — ${getStrategy(b2).shortLabel}`;
    const scoreCell = document.createElement('td');
    scoreCell.textContent = `${sa} : ${sb}`;
    row.append(nameCell, scoreCell);
    row.addEventListener('click', () => checkDuel({ a, b: b2 }));
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  b.el.insertBefore(table, b.el.querySelector('.theory-block__controls'));

  return { id: 'gametheory-8', el: b.el, footerHost: b.footerHost, refreshLabels(tf) { b.refreshLabels(tf); } };
}

// ---------------------------------------------------------------------------
// Блок 9 — Шум
// ---------------------------------------------------------------------------

function meanScorePerRound(idA, idB, noise, rounds = 2000, seedTag = '') {
  const result = playMatch(getStrategy(idA), getStrategy(idB), {
    rounds, noise, rng: makeRng(hashSeed(`theory-noise:${idA}:${idB}:${seedTag}`)), recordMoves: false,
  });
  return result.scoreA / rounds;
}

function buildBlock9(t) {
  let eps = 0.01;
  const b = block({
    id: 'gametheory-9', sectionLabelKey: SECTION_KEY, stepIndex: 9, stepTotal: TOTAL, t,
    titleKey: 'theory.g9.title', bodyKey: 'theory.g9.body',
    nodes: [formula(
      sub('V', '∞'), op('='), frac('R+S+T+P', '4'), op('='),
      num(() => (DEFAULT_PAYOFF.R + DEFAULT_PAYOFF.S + DEFAULT_PAYOFF.T + DEFAULT_PAYOFF.P) / 4, (v) => v.toFixed(2)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();
  b.controlsHost.appendChild(result);

  createSlider(b.controlsHost, {
    label: 'ε', min: 0, max: 0.3, step: 0.01, value: eps, format: (v) => `${Math.round(v * 100)} %`,
    onChange: (v) => { eps = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    const tft = meanScorePerRound('tit-for-tat', 'tit-for-tat', eps, 2000, 'tft');
    const grim = meanScorePerRound('grim-trigger', 'grim-trigger', eps, 2000, 'grim');
    result.textContent = t('theory.g9.result', { tft: tft.toFixed(3), grim: grim.toFixed(3) });
  }
  recompute();

  return {
    id: 'gametheory-9', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 10 — Оптимальная щедрость GTFT
// ---------------------------------------------------------------------------

// Самоигра GTFT(g) против самой себя МОНОТОННО растёт с g (больше прощения —
// меньше эха взаимных ударов, при g→1 это почти ALLC) — сама по себе она не
// даёт внутреннего максимума при g*=1/3. Формула g* Nowak & Sigmund (1992)
// оптимизирует другой критерий — устойчивость к вторжению ALLD, а не голый
// счёт самоигры. Поэтому график показывает ДВЕ кривые: самоигра (растёт) и
// счёт против ALLD (падает — чем больше прощения, тем легче эксплуатировать),
// и g* отмечен как теоретический компромисс между ними, а не как пик одной
// линии — это честнее по отношению к тому, что несёт в себе формула.
function gtftSelfScore(g, eps, seedTag) {
  const strategy = getStrategy('generous-tft');
  const player = { id: 'gtft-g', play: strategy.play, params: { generosity: g } };
  const result = playMatch(player, player, {
    rounds: 2000, noise: eps, rng: makeRng(hashSeed(`theory-gtft-self:${seedTag}`)), recordMoves: false,
  });
  return result.scoreA / 2000;
}

function gtftAlldScore(g, seedTag) {
  const strategy = getStrategy('generous-tft');
  const player = { id: 'gtft-g', play: strategy.play, params: { generosity: g } };
  const result = playMatch(player, getStrategy('always-defect'), {
    rounds: 2000, noise: 0, rng: makeRng(hashSeed(`theory-gtft-alld:${seedTag}`)), recordMoves: false,
  });
  return result.scoreA / 2000;
}

function drawGtftSweep(canvas, eps) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const w = canvas.width;
  const h = canvas.height;
  rect(ctx, 0, 0, w, h, C.BG_DARK);

  const plotX = 24;
  const plotY = 6;
  const plotW = w - plotX - 8;
  const plotH = h - 28;
  hline(ctx, plotX, plotY + plotH, plotW, C.GRAY_MID);
  vline(ctx, plotX, plotY, plotH, C.GRAY_MID);

  const N = 21;
  const selfPts = [];
  const alldPts = [];
  let maxV = 0;
  for (let i = 0; i < N; i++) {
    const g = i / (N - 1);
    const sv = gtftSelfScore(g, eps, i);
    const av = gtftAlldScore(g, i);
    selfPts.push({ g, v: sv });
    alldPts.push({ g, v: av });
    if (sv > maxV) maxV = sv;
    if (av > maxV) maxV = av;
  }

  function plotLine(pts, color) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    pts.forEach(({ g, v }, i) => {
      const x = plotX + g * plotW;
      const y = plotY + plotH - (v / maxV) * plotH;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  plotLine(selfPts, hex(C.CYAN));
  plotLine(alldPts, hex(C.RED));

  const gx = plotX + (1 / 3) * plotW;
  vline(ctx, Math.round(gx), plotY, plotH, C.YELLOW);
  drawText(ctx, 'g*=1/3', Math.round(gx), plotY, { size: 'small', color: C.YELLOW, align: 'center' });

  drawText(ctx, 'GTFT—GTFT', plotX, plotY + plotH + 4, { size: 'small', color: C.CYAN });
  drawText(ctx, 'GTFT—ALLD', plotX + 90, plotY + plotH + 4, { size: 'small', color: C.RED });
}

function buildBlock10(t) {
  let eps = 0.05;
  const b = block({
    id: 'gametheory-10', sectionLabelKey: SECTION_KEY, stepIndex: 10, stepTotal: TOTAL, t,
    titleKey: 'theory.g10.title', bodyKey: 'theory.g10.body',
    nodes: [formula(
      txt('g*'), op('='), txt('min(1−(T−R)/(R−S), (R−P)/(T−P))'), op('='), '1/3',
    )],
  });
  const canvas = document.createElement('canvas');
  canvas.width = 380;
  canvas.height = 160;
  canvas.className = 'theory-block__canvas';
  b.el.insertBefore(canvas, b.el.querySelector('.theory-block__controls'));

  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  createSlider(b.controlsHost, {
    label: 'ε', min: 0, max: 0.2, step: 0.01, value: eps, format: (v) => `${Math.round(v * 100)} %`,
    onChange: (v) => { eps = v; drawGtftSweep(canvas, eps); },
  });
  drawGtftSweep(canvas, eps);

  return {
    id: 'gametheory-10', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); },
  };
}

// ---------------------------------------------------------------------------
// Блок 11 — ESS
// ---------------------------------------------------------------------------

function buildBlock11(t) {
  const b = block({
    id: 'gametheory-11', sectionLabelKey: SECTION_KEY, stepIndex: 11, stepTotal: TOTAL, t,
    titleKey: 'theory.g11.title', bodyKey: 'theory.g11.body',
  });
  const output = document.createElement('div');
  output.className = 'theory-block__mono-output';
  b.el.insertBefore(output, b.el.querySelector('.theory-block__controls'));

  function render(tf) {
    output.textContent = tf('theory.g11.cycle');
  }
  render(t);

  return {
    id: 'gametheory-11', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); render(tf); },
  };
}

// ---------------------------------------------------------------------------
// Блок 12 — Репликаторная динамика
// ---------------------------------------------------------------------------

function buildBlock12(t) {
  const b = block({
    id: 'gametheory-12', sectionLabelKey: SECTION_KEY, stepIndex: 12, stepTotal: TOTAL, t,
    titleKey: 'theory.g12.title', bodyKey: 'theory.g12.body',
    nodes: [formula(
      sub('x', 'i'), paren('t+1'), op('='), sub('x', 'i'), paren('t'), op('·'),
      frac(sub('π', 'i'), txt('π̄')),
    )],
  });

  b.controlsHost.hidden = false;
  const runRow = document.createElement('div');
  b.controlsHost.appendChild(runRow);
  const runBtn = createButton(runRow, { label: t('theory.g12.run'), onClick: () => run() });
  const output = document.createElement('div');
  output.className = 'theory-block__mono-output';
  b.controlsHost.appendChild(output);

  let lastT = t;
  let running = false;

  function run() {
    if (running) return;
    running = true;
    runBtn.setDisabled(true);
    output.textContent = lastT('theory.g12.running');
    setTimeout(() => {
      const tournament = runTournament(DEFAULT_PARTICIPANTS, {
        rounds: 200, repeats: 1, noise: 0, selfPlay: true, seed: 'theory-evolution',
      });
      const result = runEvolution(tournament, { generations: 200 });
      const extinctLines = Object.entries(result.extinctions)
        .sort((a, b2) => a[1] - b2[1])
        .map(([id, gen]) => `${lastT('theory.g12.extinct-item', { name: getStrategy(id).shortLabel, gen })}`);
      const finalLines = Object.entries(result.finalShares)
        .filter(([, share]) => share > 0.005)
        .sort((a, b2) => b2[1] - a[1])
        .map(([id, share]) => `${getStrategy(id).shortLabel} ${(share * 100).toFixed(1)}%`);
      output.textContent = [
        lastT('theory.g12.extinct-title'),
        ...extinctLines,
        '',
        lastT('theory.g12.final-title'),
        finalLines.join(', '),
      ].join('\n');
      running = false;
      runBtn.setDisabled(false);
    }, 0);
  }

  return {
    id: 'gametheory-12', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { lastT = tf; b.refreshLabels(tf); runBtn.refreshLabels(tf('theory.g12.run')); },
  };
}

// ---------------------------------------------------------------------------
// Блок 13 — Мост между задачами
// ---------------------------------------------------------------------------

function buildBlock13(t) {
  const b = block({
    id: 'gametheory-13', sectionLabelKey: SECTION_KEY, stepIndex: 13, stepTotal: TOTAL, t,
    titleKey: 'theory.g13.title', bodyKey: 'theory.g13.body',
  });
  const output = document.createElement('div');
  output.className = 'theory-block__mono-output';
  b.el.insertBefore(output, b.el.querySelector('.theory-block__controls'));

  function render(tf) {
    output.textContent = tf('theory.g13.table');
  }
  render(t);

  return {
    id: 'gametheory-13', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); render(tf); },
  };
}

/**
 * @param {{t: (key: string, params?: Object) => string,
 *          checkDuel: (params: {a: string, b: string}) => void}} opts
 * @returns {Array<{id: string, el: HTMLElement, footerHost: HTMLElement,
 *                  refreshLabels: (t: Function) => void}>}
 */
export function buildGametheoryBlocks({ t, checkDuel }) {
  return [
    buildBlock1(t),
    buildBlock2(t),
    buildBlock3(t),
    buildBlock4(t),
    buildBlock5(t),
    buildBlock6(t),
    buildBlock7(t),
    buildBlock8(t, checkDuel),
    buildBlock9(t),
    buildBlock10(t),
    buildBlock11(t),
    buildBlock12(t),
    buildBlock13(t),
  ];
}
