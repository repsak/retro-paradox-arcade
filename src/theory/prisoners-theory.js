// Подраздел «100 заключённых» раздела «Теория» — 14 блоков по шагам
// docs/08_math_prisoners.md (STAGE_21). Нумерация блоков = нумерация шагов
// документа.

import {
  frac, sum, pow, sub, sqrt, paren, op, txt, num, formula, block, refreshNums,
} from './formula.js';
import { createSlider, createButton } from '../ui/controls.js';
import {
  harmonic, prisonersSuccessProbability, naiveSuccessProbability,
  asymptoticSuccessProbability, isExactFormula, formatProbability,
  formatScientific, formatInt,
} from '../core/math-utils.js';
import { randomPermutation, decomposeCycles } from '../core/permutation.js';
import { makeRng, hashSeed } from '../core/rng.js';
import { rect } from '../gfx/draw.js';
import { C } from '../gfx/palette.js';

const SECTION_KEY = 'hub.card.prisoners.title';
const TOTAL = 14;

function factorial(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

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
// Блок 1 — Интуиция, которая обманывает
// ---------------------------------------------------------------------------

function buildBlock1(t) {
  let N = 100;
  const b = block({
    id: 'prisoners-1', sectionLabelKey: SECTION_KEY, stepIndex: 1, stepTotal: TOTAL, t,
    titleKey: 'theory.p1.title', bodyKey: 'theory.p1.body',
    nodes: [formula(
      pow(paren(frac('1', '2')), num(() => N, (v) => String(v))), op('='),
      num(() => Math.pow(0.5, N), (v) => formatScientific(v, 3)),
    )],
  });

  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();
  b.controlsHost.appendChild(result);

  createSlider(b.controlsHost, {
    label: 'N', min: 10, max: 1000, step: 10, value: N,
    onChange: (v) => { N = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    const p = Math.pow(0.5, N);
    const years = p > 0 ? (1 / p) / (3600 * 24 * 365.25) : Infinity;
    result.textContent = t('theory.p1.result', { years: formatScientific(years, 2) });
  }
  recompute();

  return {
    id: 'prisoners-1', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 2 — Наивная стратегия
// ---------------------------------------------------------------------------

function buildBlock2(t) {
  let N = 100;
  let K = 50;
  const allWord = txt(t('theory.word.all'));
  const b = block({
    id: 'prisoners-2', sectionLabelKey: SECTION_KEY, stepIndex: 2, stepTotal: TOTAL, t,
    titleKey: 'theory.p2.title', bodyKey: 'theory.p2.body',
    nodes: [formula(
      txt('P'), paren(allWord), op('='),
      pow(paren(frac(sub('N', 'K'), 'N')), 'N'),
      op('='),
      num(() => naiveSuccessProbability(N, K), (v) => formatScientific(v, 3)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();
  b.controlsHost.appendChild(result);

  createSlider(b.controlsHost, {
    label: 'N', min: 4, max: 200, step: 1, value: N,
    onChange: (v) => { N = v; K = Math.min(K, N); recompute(); },
  });
  const kSlider = createSlider(b.controlsHost, {
    label: 'K', min: 1, max: N, step: 1, value: K,
    onChange: (v) => { K = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    kSlider.setRange(1, N);
    result.textContent = t('theory.p2.result', { p: formatScientific(naiveSuccessProbability(N, K), 3) });
  }
  recompute();

  return {
    id: 'prisoners-2', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); allWord.textContent = tf('theory.word.all'); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 3 — Индивидуальный шанс
// ---------------------------------------------------------------------------

function buildBlock3(t) {
  let N = 100;
  let K = 50;
  const oneWord = txt(t('theory.word.one'));
  const b = block({
    id: 'prisoners-3', sectionLabelKey: SECTION_KEY, stepIndex: 3, stepTotal: TOTAL, t,
    titleKey: 'theory.p3.title', bodyKey: 'theory.p3.body',
    nodes: [formula(
      txt('P'), paren(oneWord), op('='), frac('K', 'N'), op('='),
      num(() => K / N, (v) => v.toFixed(4)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));

  createSlider(b.controlsHost, {
    label: 'N', min: 4, max: 200, step: 1, value: N,
    onChange: (v) => { N = v; K = Math.min(K, N); refreshNums(b.el); kSlider.setRange(1, N); },
  });
  const kSlider = createSlider(b.controlsHost, {
    label: 'K', min: 1, max: N, step: 1, value: K,
    onChange: (v) => { K = v; refreshNums(b.el); },
  });

  return {
    id: 'prisoners-3', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); oneWord.textContent = tf('theory.word.one'); refreshNums(b.el); },
  };
}

// ---------------------------------------------------------------------------
// Блок 4 — Перестановка и циклы
// ---------------------------------------------------------------------------

function buildBlock4(t) {
  let N = 8;
  let perm = randomPermutation(N, makeRng(hashSeed('theory-perm-init')));

  const b = block({
    id: 'prisoners-4', sectionLabelKey: SECTION_KEY, stepIndex: 4, stepTotal: TOTAL, t,
    titleKey: 'theory.p4.title', bodyKey: 'theory.p4.body',
  });

  const display = document.createElement('div');
  display.className = 'theory-block__mono-output';
  b.el.insertBefore(display, b.el.querySelector('.theory-block__controls'));

  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));

  const nSlider = createSlider(b.controlsHost, {
    label: 'N', min: 2, max: 12, step: 1, value: N,
    onChange: (v) => { N = v; regenerate(); },
  });
  const genRow = document.createElement('div');
  b.controlsHost.appendChild(genRow);
  createButton(genRow, {
    label: t('theory.p4.generate'),
    onClick: () => regenerate(),
  });

  function regenerate() {
    perm = randomPermutation(N, makeRng(hashSeed(`theory-perm-${Date.now()}-${Math.random()}`)));
    render();
  }

  function render() {
    const { cycles } = decomposeCycles(perm);
    const mapLines = Array.from({ length: N }, (_, box) => `${box + 1} → ${perm[box] + 1}`).join('   ');
    const cycleLines = cycles
      .map((c) => `(${c.map((x) => x + 1).join(' ')})`)
      .join('  ');
    display.textContent = `${t('theory.p4.boxes')}: ${mapLines}\n${t('theory.p4.cycles')}: ${cycleLines}`;
  }
  render();

  return {
    id: 'prisoners-4', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); render(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 5 — Циклическая стратегия: разбор маршрута
// ---------------------------------------------------------------------------

// Канонический пример из docs/08_math_prisoners.md, шаг 4 (1-based в тексте,
// здесь храним 0-based: perm[box] = номер бумажки в коробке).
const EXAMPLE_PERM = Int32Array.from([3, 0, 6, 1, 7, 5, 2, 4]);

function buildBlock5(t) {
  let prisoner = 1; // 1-based
  const successWord = txt(t('theory.word.success'));
  const b = block({
    id: 'prisoners-5', sectionLabelKey: SECTION_KEY, stepIndex: 5, stepTotal: TOTAL, t,
    titleKey: 'theory.p5.title', bodyKey: 'theory.p5.body',
    nodes: [formula(successWord, op('⟹'), txt('L(i)'), op('≤'), txt('K'))],
  });

  const display = document.createElement('div');
  display.className = 'theory-block__mono-output';
  b.el.insertBefore(display, b.el.querySelector('.theory-block__controls'));

  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  createSlider(b.controlsHost, {
    label: 'i', min: 1, max: EXAMPLE_PERM.length, step: 1, value: prisoner,
    onChange: (v) => { prisoner = v; render(); },
  });

  function render() {
    const route = [prisoner - 1];
    let cur = EXAMPLE_PERM[prisoner - 1];
    while (cur !== prisoner - 1) {
      route.push(cur);
      cur = EXAMPLE_PERM[cur];
    }
    const steps = route.map((box, i) => `${t('theory.p5.step')} ${i + 1}: ${t('theory.p5.box')} ${box + 1} → ${EXAMPLE_PERM[box] + 1}`);
    display.textContent = `${steps.join('\n')}\n${t('theory.p5.found', { l: route.length })}`;
  }
  render();

  return {
    id: 'prisoners-5', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); successWord.textContent = tf('theory.word.success'); render(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 6 — Сведение задачи
// ---------------------------------------------------------------------------

function buildBlock6(t) {
  const allSucceedWord = txt(t('theory.word.all-succeed'));
  const b = block({
    id: 'prisoners-6', sectionLabelKey: SECTION_KEY, stepIndex: 6, stepTotal: TOTAL, t,
    titleKey: 'theory.p6.title', bodyKey: 'theory.p6.body',
    nodes: [formula(
      allSucceedWord, op('⟹'), txt('∀i'), op(':'), txt('L(i)'), op('≤'), txt('K'),
    )],
  });
  return {
    id: 'prisoners-6', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); allSucceedWord.textContent = tf('theory.word.all-succeed'); },
  };
}

// ---------------------------------------------------------------------------
// Блок 7 — Подсчёт
// ---------------------------------------------------------------------------

function buildBlock7(t) {
  let N = 100;
  let L = 51;
  const cycleWord = txt(t('theory.word.cycle-length-l'));
  const b = block({
    id: 'prisoners-7', sectionLabelKey: SECTION_KEY, stepIndex: 7, stepTotal: TOTAL, t,
    titleKey: 'theory.p7.title', bodyKey: 'theory.p7.body',
    nodes: [formula(
      txt('P'), paren(cycleWord), op('='), frac('1', 'l'),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();

  createSlider(b.controlsHost, {
    label: 'N', min: 4, max: 100, step: 1, value: N,
    onChange: (v) => { N = v; L = Math.min(L, N); lSlider.setRange(Math.floor(N / 2) + 1, N); recompute(); },
  });
  const lSlider = createSlider(b.controlsHost, {
    label: 'l', min: Math.floor(N / 2) + 1, max: N, step: 1, value: L,
    onChange: (v) => { L = v; recompute(); },
  });
  b.controlsHost.appendChild(result);

  function recompute() {
    const count = factorial(N) / L;
    result.textContent = t('theory.p7.result', {
      prob: (1 / L).toFixed(6),
      count: Number.isFinite(count) ? formatScientific(count, 2) : formatScientific(factorial(N), 2),
    });
  }
  recompute();

  return {
    id: 'prisoners-7', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); cycleWord.textContent = tf('theory.word.cycle-length-l'); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 8 — Сложение вероятностей
// ---------------------------------------------------------------------------

function buildBlock8(t, checkSimulation) {
  const N = 100;
  let K = 50;
  const b = block({
    id: 'prisoners-8', sectionLabelKey: SECTION_KEY, stepIndex: 8, stepTotal: TOTAL, t,
    titleKey: 'theory.p8.title', bodyKey: 'theory.p8.body',
    nodes: [formula(
      sum('l=K+1', 'N', frac('1', 'l')), op('='),
      sub('H', 'N'), op('−'), sub('H', 'K'), op('='),
      num(() => harmonic(N) - harmonic(K), (v) => v.toFixed(6)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  createSlider(b.controlsHost, {
    label: 'K', min: 1, max: N, step: 1, value: K,
    onChange: (v) => { K = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    b.setNote(isExactFormula(N, K) ? null : t('theory.p8.note'));
  }
  recompute();

  const simBtn = createButton(document.createElement('div'), {
    label: t('theory.check-simulation'),
    onClick: () => checkSimulation({ mode: 'montecarlo', n: N, k: K, strategy: 'cycle-following', runs: 100000, autostart: true }),
  });

  return {
    id: 'prisoners-8', el: b.el, footerHost: b.footerHost, simCheckBtn: simBtn.el,
    refreshLabels(tf) { b.refreshLabels(tf); recompute(); simBtn.refreshLabels(tf('theory.check-simulation')); },
  };
}

// ---------------------------------------------------------------------------
// Блок 9 — Ответ
// ---------------------------------------------------------------------------

function buildBlock9(t, checkSimulation) {
  let N = 100;
  let K = 50;
  const successWord = txt(t('theory.word.success'));
  const b = block({
    id: 'prisoners-9', sectionLabelKey: SECTION_KEY, stepIndex: 9, stepTotal: TOTAL, t,
    titleKey: 'theory.p9.title', bodyKey: 'theory.p9.body',
    nodes: [formula(
      txt('P'), paren(successWord), op('='), '1', op('−'), paren([sub('H', 'N'), op('−'), sub('H', 'K')]),
      op('='), num(() => prisonersSuccessProbability(N, K), (v) => v.toFixed(6)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();

  createSlider(b.controlsHost, {
    label: 'N', min: 4, max: 200, step: 1, value: N,
    onChange: (v) => { N = v; K = Math.min(K, N); kSlider.setRange(1, N); recompute(); },
  });
  const kSlider = createSlider(b.controlsHost, {
    label: 'K', min: 1, max: N, step: 1, value: K,
    onChange: (v) => { K = v; recompute(); },
  });
  b.controlsHost.appendChild(result);

  function recompute() {
    refreshNums(b.el);
    result.textContent = t('theory.p9.result', { p: formatProbability(prisonersSuccessProbability(N, K)) });
  }
  recompute();

  const simBtn = createButton(document.createElement('div'), {
    label: t('theory.check-simulation'),
    onClick: () => checkSimulation({ mode: 'montecarlo', n: N, k: K, strategy: 'cycle-following', runs: 100000, autostart: true }),
  });

  return {
    id: 'prisoners-9', el: b.el, footerHost: b.footerHost, simCheckBtn: simBtn.el,
    refreshLabels(tf) {
      b.refreshLabels(tf);
      successWord.textContent = tf('theory.word.success');
      recompute();
      simBtn.refreshLabels(tf('theory.check-simulation'));
    },
  };
}

// ---------------------------------------------------------------------------
// Блок 10 — Асимптотика
// ---------------------------------------------------------------------------

function buildBlock10(t) {
  let N = 100;
  const LIMIT = 1 - Math.log(2);
  const successWord = txt(t('theory.word.success'));
  const b = block({
    id: 'prisoners-10', sectionLabelKey: SECTION_KEY, stepIndex: 10, stepTotal: TOTAL, t,
    titleKey: 'theory.p10.title', bodyKey: 'theory.p10.body',
    nodes: [formula(
      txt('lim'), sub('', 'N→∞'), txt('P'), paren(successWord), op('='), '1', op('−'), txt('ln 2'), op('='),
      num(() => LIMIT, (v) => v.toFixed(6)),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();
  b.controlsHost.appendChild(result);

  createSlider(b.controlsHost, {
    label: 'N', min: 10, max: 1_000_000, step: 10, value: N,
    onChange: (v) => { N = v; recompute(); },
  });

  function recompute() {
    refreshNums(b.el);
    const p = prisonersSuccessProbability(N, Math.round(N / 2));
    result.textContent = t('theory.p10.result', {
      n: formatInt(N), p: p.toFixed(6), dev: (p - LIMIT).toFixed(6),
    });
  }
  recompute();

  return {
    id: 'prisoners-10', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); successWord.textContent = tf('theory.word.success'); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 11 — Обобщение
// ---------------------------------------------------------------------------

function buildBlock11(t) {
  let alpha = 0.5;
  const N = 100;
  const successWord = txt(t('theory.word.success'));
  const b = block({
    id: 'prisoners-11', sectionLabelKey: SECTION_KEY, stepIndex: 11, stepTotal: TOTAL, t,
    titleKey: 'theory.p11.title', bodyKey: 'theory.p11.body',
    nodes: [formula(
      txt('P'), paren(successWord), op('→'), '1', op('+'), txt('ln α'),
    )],
  });
  b.controlsHost.hidden = false;
  b.controlsHost.appendChild(tryItTitle(t));
  const result = resultLine();
  b.controlsHost.appendChild(result);

  createSlider(b.controlsHost, {
    label: 'α', min: 0.5, max: 1, step: 0.01, value: alpha, format: (v) => v.toFixed(2),
    onChange: (v) => { alpha = v; recompute(); },
  });

  function recompute() {
    const K = Math.round(alpha * N);
    result.textContent = t('theory.p11.result', {
      asym: asymptoticSuccessProbability(alpha).toFixed(6),
      exact: prisonersSuccessProbability(N, K).toFixed(6),
    });
  }
  recompute();

  return {
    id: 'prisoners-11', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); successWord.textContent = tf('theory.word.success'); recompute(); },
  };
}

// ---------------------------------------------------------------------------
// Блок 12 — Интуиция-2: два распределения
// ---------------------------------------------------------------------------

function binomialPmf(n, p, k) {
  // log-домен во избежание переполнения при n=100.
  let logC = 0;
  for (let i = 0; i < k; i++) logC += Math.log(n - i) - Math.log(i + 1);
  return Math.exp(logC + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

function drawDistributionChart(canvas, n, k) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const w = canvas.width;
  const h = canvas.height;
  rect(ctx, 0, 0, w, h, C.BG_DARK);

  const halfW = w / 2 - 4;
  const baseY = h - 10;
  const barW = Math.max(1, Math.floor(halfW / (n + 1)));

  // Наивная — Binomial(n, 0.5), левая половина.
  let maxNaive = 0;
  const naive = [];
  for (let s = 0; s <= n; s++) {
    const v = binomialPmf(n, 0.5, s);
    naive.push(v);
    if (v > maxNaive) maxNaive = v;
  }
  for (let s = 0; s <= n; s++) {
    const bh = Math.round((naive[s] / maxNaive) * (h - 20));
    rect(ctx, 4 + s * barW, baseY - bh, Math.max(1, barW - 1), bh, C.RED);
  }

  // Циклическая — атом в N (масса prisonersSuccessProbability), остальное — оценочно
  // размазано по [0, K) пропорционально 1/(N-s) (иллюстративно, не точное распределение).
  const pSuccess = prisonersSuccessProbability(n, k);
  let restMass = 0;
  const rest = [];
  for (let s = 0; s < k; s++) {
    const v = 1 / (n - s);
    rest.push(v);
    restMass += v;
  }
  const maxCyc = Math.max(pSuccess, ...rest.map((v) => (v / restMass) * (1 - pSuccess)));
  for (let s = 0; s < k; s++) {
    const v = (rest[s] / restMass) * (1 - pSuccess);
    const bh = Math.round((v / maxCyc) * (h - 20));
    rect(ctx, w / 2 + 4 + s * barW, baseY - bh, Math.max(1, barW - 1), bh, C.CYAN);
  }
  const atomH = Math.round((pSuccess / maxCyc) * (h - 20));
  rect(ctx, w / 2 + 4 + k * barW, baseY - atomH, Math.max(2, barW * 2), atomH, C.GREEN);
}

function buildBlock12(t) {
  const N = 100;
  const K = 50;
  const b = block({
    id: 'prisoners-12', sectionLabelKey: SECTION_KEY, stepIndex: 12, stepTotal: TOTAL, t,
    titleKey: 'theory.p12.title', bodyKey: 'theory.p12.body',
  });

  const canvas = document.createElement('canvas');
  canvas.width = 460;
  canvas.height = 140;
  canvas.className = 'theory-block__canvas';
  b.el.insertBefore(canvas, b.el.querySelector('.theory-block__controls'));
  drawDistributionChart(canvas, N, K);

  const caption = document.createElement('div');
  caption.className = 'theory-block__caption';
  b.el.insertBefore(caption, b.el.querySelector('.theory-block__controls'));

  function renderCaption(tf) {
    caption.textContent = tf('theory.p12.caption');
  }
  renderCaption(t);

  return {
    id: 'prisoners-12', el: b.el, footerHost: b.footerHost,
    refreshLabels(tf) { b.refreshLabels(tf); renderCaption(tf); },
  };
}

// ---------------------------------------------------------------------------
// Блок 13 — Оптимальность
// ---------------------------------------------------------------------------

function buildBlock13(t) {
  const b = block({
    id: 'prisoners-13', sectionLabelKey: SECTION_KEY, stepIndex: 13, stepTotal: TOTAL, t,
    titleKey: 'theory.p13.title', bodyKey: 'theory.p13.body',
  });
  return { id: 'prisoners-13', el: b.el, footerHost: b.footerHost, refreshLabels(tf) { b.refreshLabels(tf); } };
}

// ---------------------------------------------------------------------------
// Блок 14 — Проверка симуляцией
// ---------------------------------------------------------------------------

// `createRunner(callbacks)` — фабрика из prisoners/montecarlo.js: колбэки
// передаются в конструктор, поэтому раннер создаётся здесь же, один раз.
function buildBlock14(t, createRunner) {
  const N = 100;
  const K = 50;
  const RUNS = 100000;
  const theoryP = prisonersSuccessProbability(N, K);

  const b = block({
    id: 'prisoners-14', sectionLabelKey: SECTION_KEY, stepIndex: 14, stepTotal: TOTAL, t,
    titleKey: 'theory.p14.title', bodyKey: 'theory.p14.body',
    nodes: [formula(txt('σ'), op('='), sqrt(frac('p(1−p)', 'M')))],
  });

  const theoryLine = document.createElement('div');
  theoryLine.className = 'theory-block__result';
  b.el.insertBefore(theoryLine, b.el.querySelector('.theory-block__controls'));

  b.controlsHost.hidden = false;
  const runRow = document.createElement('div');
  b.controlsHost.appendChild(runRow);
  const runBtn = createButton(runRow, { label: t('theory.p14.run'), onClick: () => run() });

  const progressText = document.createElement('div');
  progressText.className = 'theory-block__result';
  b.controlsHost.appendChild(progressText);

  const resultEl = document.createElement('div');
  resultEl.className = 'theory-block__result';
  b.controlsHost.appendChild(resultEl);

  let lastT = t;
  let running = false;

  const runner = createRunner({
    onProgress: (p) => {
      progressText.textContent = lastT('theory.p14.progress', { done: formatInt(p.done), total: formatInt(RUNS) });
    },
    onDone: (result) => {
      running = false;
      runBtn.setDisabled(false);
      progressText.textContent = '';
      const sigma = Math.sqrt((theoryP * (1 - theoryP)) / result.runs);
      const deviationPP = Math.abs(result.empiricalP - theoryP) * 100;
      const ok = deviationPP < 3 * sigma * 100;
      resultEl.textContent = lastT('theory.p14.result', {
        p: formatProbability(result.empiricalP, 4),
        successes: formatInt(result.successes),
        runs: formatInt(result.runs),
        dev: deviationPP.toFixed(3),
        sigma: (sigma * 100).toFixed(3),
        mark: ok ? '✓' : '?',
      });
    },
    onError: () => {
      running = false;
      runBtn.setDisabled(false);
      progressText.textContent = '';
    },
  });

  function refreshTheoryLine(tf) {
    theoryLine.textContent = tf('theory.p14.theory', { p: formatProbability(theoryP, 4) });
  }
  refreshTheoryLine(t);

  function run() {
    if (running) return;
    running = true;
    runBtn.setDisabled(true);
    resultEl.textContent = '';
    runner.start({
      n: N, k: K, strategyId: 'cycle-following',
      seed: Math.random().toString(36).slice(2, 10), runs: RUNS,
    });
  }

  return {
    id: 'prisoners-14', el: b.el, footerHost: b.footerHost,
    destroy() { runner.cancel(); },
    refreshLabels(tf) {
      lastT = tf;
      b.refreshLabels(tf);
      refreshTheoryLine(tf);
      runBtn.refreshLabels(tf('theory.p14.run'));
    },
  };
}

/**
 * @param {{t: (key: string, params?: Object) => string,
 *          checkSimulation: (params: Object) => void,
 *          createMonteCarloRunner: (callbacks: Object) => Object}} opts
 * @returns {Array<{id: string, el: HTMLElement, footerHost: HTMLElement,
 *                  refreshLabels: (t: Function) => void, simCheckBtn?: HTMLElement}>}
 */
export function buildPrisonersBlocks({ t, checkSimulation, createMonteCarloRunner }) {
  return [
    buildBlock1(t),
    buildBlock2(t),
    buildBlock3(t),
    buildBlock4(t),
    buildBlock5(t),
    buildBlock6(t),
    buildBlock7(t),
    buildBlock8(t, checkSimulation),
    buildBlock9(t, checkSimulation),
    buildBlock10(t),
    buildBlock11(t),
    buildBlock12(t),
    buildBlock13(t),
    buildBlock14(t, createMonteCarloRunner),
  ];
}
