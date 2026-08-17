// Три графика режима «Монте-Карло»: сходимость, гистограмма длин
// максимального цикла, сравнение стратегий (docs/stages/STAGE_12.md).
// Модуль только рисует на переданный ctx — экран сам решает, когда вызывать
// и откуда брать данные (result Монте-Карло / результаты сравнения).

import { lineChart, histogram, barChart } from '../gfx/charts.js';
import { rect, text } from '../gfx/draw.js';
import { C } from '../gfx/palette.js';
import { formatProbability, formatInt, binomialSigma } from '../core/math-utils.js';
import { STRATEGIES } from './strategies/index.js';

export const TABS = ['convergence', 'histogram', 'compare'];

const SIGMA_MULT = 3;
// Если теоретическое значение меньше этой доли высоты графика — считаем,
// что опорная линия физически не помещается на шкале (наивная стратегия).
const OFF_SCALE_RATIO = 0.01;

const SHORT_NAME_KEYS = {
  'random-naive': 'prisoners.strategy.random-naive.short',
  'fixed-half': 'prisoners.strategy.fixed-half.short',
  'cycle-following': 'prisoners.strategy.cycle-following.short',
  'cycle-reverse': 'prisoners.strategy.cycle-reverse.short',
  'cycle-shared-sigma': 'prisoners.strategy.cycle-shared-sigma.short',
  'cycle-random-start': 'prisoners.strategy.cycle-random-start.short',
};

function chartBox(w, h, topPad = 20) {
  return { x: 8, y: topPad, w: w - 16, h: h - topPad - 8 };
}

function drawTitle(ctx, w, str) {
  text(ctx, str, Math.round(w / 2), 5, { size: 'small', color: C.WHITE, align: 'center' });
}

function drawEmptyState(ctx, box, message) {
  rect(ctx, box.x, box.y, box.w, box.h, C.BG_DARK);
  text(ctx, message, Math.round(box.x + box.w / 2), Math.round(box.y + box.h / 2 - 3), {
    size: 'small', color: C.GRAY_MID, align: 'center', maxWidth: box.w - 16,
  });
}

// theoreticalP === 0 — доказуемо нулевая вероятность (напр. fixed-half),
// она отлично помещается на шкале у нулевой отметки. «Вне шкалы» — только
// для положительных, но исчезающе малых значений (напр. наивная стратегия).
function isOffScale(theoreticalP, maxY) {
  return theoreticalP !== null && theoreticalP > 0 && theoreticalP / maxY < OFF_SCALE_RATIO;
}

// ---------------------------------------------------------------------------
// 1. Сходимость
// ---------------------------------------------------------------------------

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {(key: string, params?: Object) => string} t
 * @param {{config: {n:number,k:number,runs:number}, result: Object|null}} data
 */
export function drawConvergence(ctx, w, h, t, { config, result }) {
  drawTitle(ctx, w, t('prisoners.mc.tab.convergence'));
  const box = chartBox(w, h);

  if (!result || result.convergence.length === 0) {
    drawEmptyState(ctx, box, t('prisoners.mc.chart.no-data'));
    return;
  }

  const theoreticalP = result.theoreticalP;
  const points = result.convergenceAt.map((x, i) => ({ x, y: result.convergence[i] }));
  const maxY = Math.max(0.4, (theoreticalP ?? 0.4) * 1.3);
  const offScale = isOffScale(theoreticalP, maxY);

  const opts = {
    series: [{ points, color: C.CYAN }],
    xRange: [10, Math.max(10, config.runs)],
    yRange: [0, maxY],
    logX: true,
  };

  if (theoreticalP !== null && !offScale) {
    opts.referenceLines = [{ y: theoreticalP, label: formatProbability(theoreticalP), color: C.YELLOW }];
    opts.band = {
      points: result.convergenceAt.map((m) => {
        const sigma = binomialSigma(theoreticalP, m);
        return {
          x: m,
          yLow: Math.max(0, theoreticalP - SIGMA_MULT * sigma),
          yHigh: theoreticalP + SIGMA_MULT * sigma,
        };
      }),
      color: C.GREEN,
      pattern: 25,
    };
  }

  lineChart(ctx, box, opts);

  if (theoreticalP === null) {
    text(ctx, t('prisoners.mc.chart.no-theory-line'), box.x + box.w - 4, box.y + 4, {
      size: 'small', color: C.GRAY_LIGHT, align: 'right', maxWidth: box.w - 8,
    });
  } else if (offScale) {
    text(ctx, t('prisoners.mc.chart.off-scale', { p: formatProbability(theoreticalP) }), box.x + box.w - 4, box.y + 4, {
      size: 'small', color: C.GRAY_LIGHT, align: 'right', maxWidth: box.w - 8,
    });
  }
}

// ---------------------------------------------------------------------------
// 2. Гистограмма длин максимального цикла
// ---------------------------------------------------------------------------

function histogramGeometry(w, h, n) {
  const box = chartBox(w, h, 32);
  return { box, slot: box.w / n };
}

/** Индекс столбца (длина цикла − 1) под курсором либо null, если мимо графика. */
export function hitTestHistogram(w, h, n, mouseX, mouseY) {
  const { box, slot } = histogramGeometry(w, h, n);
  if (mouseX < box.x || mouseX >= box.x + box.w || mouseY < box.y || mouseY >= box.y + box.h) return null;
  const index = Math.floor((mouseX - box.x) / slot);
  return index >= 0 && index < n ? index : null;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {(key: string, params?: Object) => string} t
 * @param {{config: {n:number,k:number}, result: Object|null, hoverIndex?: number|null}} data
 */
export function drawHistogram(ctx, w, h, t, { config, result, hoverIndex = null }) {
  drawTitle(ctx, w, t('prisoners.mc.tab.histogram'));
  const { box } = histogramGeometry(w, h, config.n);

  if (!result || !result.maxCycleHistogram) {
    drawEmptyState(ctx, box, t('prisoners.mc.chart.no-data'));
    return;
  }

  const n = config.n;
  const k = config.k;
  const runs = result.runs;
  const hist = result.maxCycleHistogram;
  const counts = Array.from({ length: n }, (_, i) => hist[i + 1] ?? 0);

  const overlayPoints = [];
  for (let l = Math.floor(n / 2) + 1; l <= n; l++) {
    overlayPoints.push({ index: l - 1, value: runs / l });
  }

  histogram(ctx, box, {
    counts,
    binLabels: counts.map((_, i) => String(i + 1)),
    cutoffIndex: k,
    colorLeft: C.GREEN,
    colorRight: C.RED,
    overlayCurve: { points: overlayPoints, color: C.YELLOW },
  });

  const leftSum = counts.slice(0, k).reduce((a, b) => a + b, 0);
  const rightSum = runs - leftSum;
  const successPct = formatProbability(runs > 0 ? leftSum / runs : 0);
  const failPct = formatProbability(runs > 0 ? rightSum / runs : 0);

  text(
    ctx,
    `${t('prisoners.mc.chart.success')} ${successPct} ◄ K=${k} ► ${failPct} ${t('prisoners.mc.chart.fail')}`,
    Math.round(box.x + box.w / 2), box.y - 12,
    { size: 'small', color: C.WHITE, align: 'center', maxWidth: box.w }
  );

  if (hoverIndex !== null && hoverIndex >= 0 && hoverIndex < n) {
    const value = counts[hoverIndex];
    const pct = formatProbability(runs > 0 ? value / runs : 0);
    text(
      ctx,
      t('prisoners.mc.chart.hover-length', { l: hoverIndex + 1, count: formatInt(value), pct }),
      box.x + 4, box.y + 4,
      { size: 'small', color: C.YELLOW, maxWidth: box.w - 8 }
    );
  }
}

// ---------------------------------------------------------------------------
// 3. Сравнение стратегий
// ---------------------------------------------------------------------------

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {(key: string, params?: Object) => string} t
 * @param {{config: {runs:number}, results: Object[]|null, progress: Object|null}} data
 */
export function drawCompare(ctx, w, h, t, { config, results, progress }) {
  drawTitle(ctx, w, t('prisoners.mc.chart.compare-title', { runs: formatInt(config.runs) }));
  const box = chartBox(w, h);

  if (!results || results.length === 0) {
    const message = progress
      ? t('prisoners.mc.compare-progress', { i: progress.index + 1, n: progress.total })
      : t('prisoners.mc.chart.no-data');
    drawEmptyState(ctx, box, message);
    return;
  }

  const labels = STRATEGIES.map((s) => t(SHORT_NAME_KEYS[s.id]));
  const values = results.map((r) => r.empiricalP * 100);
  const colors = STRATEGIES.map((s) => (s.reducibleToMaxCycle ? C.GREEN : C.RED));
  const maxValue = Math.max(...values, 1) * 1.15;

  barChart(ctx, box, {
    labels,
    values,
    colors,
    maxValue,
    horizontal: true,
    valueFormatter: (v) => formatProbability(v / 100),
  });
}

export function drawChartsPanel(ctx, w, h, t, tab, data) {
  rect(ctx, 0, 0, w, h, C.BG_DARK);
  if (tab === 'histogram') drawHistogram(ctx, w, h, t, data);
  else if (tab === 'compare') drawCompare(ctx, w, h, t, data);
  else drawConvergence(ctx, w, h, t, data);
}
