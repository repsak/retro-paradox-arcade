// Тепловая карта «каждый против каждого» на canvas (docs/stages/STAGE_18.md
// §2). Рисование самой сетки делегировано `heatmap()` из `gfx/charts.js` —
// этот модуль добавляет вокруг нужную турниру обвязку: заголовки столбцов
// (heatmap() умеет подписывать только строки), рамку вокруг диагонали
// самоигры, легенду шкалы и попадание мыши в конкретную ячейку/строку/столбец
// для наведения и клика «открыть дуэль».

import { heatmap } from '../gfx/charts.js';
import { rect, rectOutline, text } from '../gfx/draw.js';
import { C } from '../gfx/palette.js';

export const CELL = 20; // логический px на ячейку
const LABEL_W = 40; // должно совпадать с внутренним labelW в gfx/charts.js heatmap()
const HEADER_H = 20; // полоса под подписи столбцов сверху
const LEGEND_H = 22; // полоса под легенду шкалы снизу

// Шкала «по палитре» (docs/stages/STAGE_18.md §2): пять стопов от худшей
// выплаты (S) к лучшей (T), без плавной RGB-интерполяции — 8-бит палитра
// ограничена дискретным набором цветов, поэтому шкала дискретна тоже.
const STOPS = [C.RED_DARK, C.RED, C.ORANGE, C.YELLOW, C.GREEN];

/**
 * @param {number} n — число участников
 * @returns {{width: number, height: number}} логический размер канваса
 */
const LEGEND_MIN_W = 460; // 5 стопов шкалы + подсказка про клик должны помещаться

export function heatmapLogicalSize(n) {
  return {
    width: Math.max(LEGEND_MIN_W, LABEL_W + Math.max(1, n) * CELL),
    height: HEADER_H + Math.max(1, n) * CELL + LEGEND_H,
  };
}

function makeColorScale(payoff) {
  const { S, T } = payoff;
  return (v) => {
    const t = T > S ? Math.max(0, Math.min(1, (v - S) / (T - S))) : 0;
    const idx = Math.min(STOPS.length - 1, Math.max(0, Math.round(t * (STOPS.length - 1))));
    return STOPS[idx];
  };
}

function gridBox(box, n) {
  return { x: box.x, y: box.y + HEADER_H, w: Math.max(1, n) * CELL + LABEL_W, h: Math.max(1, n) * CELL };
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {{ids: string[], strategies: Array<{shortLabel:string}>,
 *          pairMeanScore: Float64Array, payoff: {T:number,R:number,P:number,S:number},
 *          hover?: {row:number,col:number}|null, t: (key:string, params?:Object) => string}} opts
 */
export function drawHeatmap(ctx, box, { ids, strategies, pairMeanScore, payoff, hover, t }) {
  const n = ids.length;
  rect(ctx, box.x, box.y, box.w, box.h, C.BG_DARK);
  if (n === 0) return;

  const grid = gridBox(box, n);
  const matrix = [];
  for (let i = 0; i < n; i++) {
    const row = [];
    for (let j = 0; j < n; j++) row.push(pairMeanScore[i * n + j]);
    matrix.push(row);
  }
  const rowLabels = strategies.map((s) => s.shortLabel);
  const colorScale = makeColorScale(payoff);

  heatmap(ctx, grid, {
    matrix,
    labels: rowLabels,
    size: CELL,
    colorScale,
    highlightCell: hover ? { row: hover.row, col: hover.col } : undefined,
  });

  // Подписи столбцов — heatmap() из charts.js подписывает только строки.
  for (let j = 0; j < n; j++) {
    const cx = grid.x + LABEL_W + j * CELL + CELL / 2;
    text(ctx, strategies[j].shortLabel, cx, box.y + 2, {
      size: 'small', color: C.GRAY_LIGHT, align: 'center', maxWidth: CELL,
    });
  }

  // Диагональ самоигры — отдельная рамка вокруг каждой [i][i].
  for (let i = 0; i < n; i++) {
    const cx = grid.x + LABEL_W + i * CELL;
    const cy = grid.y + i * CELL;
    rectOutline(ctx, cx, cy, CELL, CELL, C.WHITE);
  }

  // Наведение временно заменяет легенду точным значением ячейки — рисовать
  // подсказку поверх подписей столбцов было бы нечитаемо при 16 колонках.
  if (hover) {
    drawTooltip(ctx, box, hover, strategies, pairMeanScore, n, t);
  } else {
    drawLegend(ctx, box, payoff, t);
  }
}

function drawLegend(ctx, box, payoff, t) {
  const y = box.y + box.h - LEGEND_H + 6;
  let x = box.x;
  const step = (payoff.T - payoff.S) / STOPS.length;
  for (let i = 0; i < STOPS.length; i++) {
    rect(ctx, x, y, 10, 10, STOPS[i]);
    const lo = (payoff.S + i * step).toFixed(1);
    const hi = (payoff.S + (i + 1) * step).toFixed(1);
    text(ctx, `${lo}-${hi}`, x + 13, y + 2, { size: 'small', color: C.GRAY_LIGHT });
    x += 60;
  }
  text(ctx, t('gt.heatmap.click-hint'), x + 10, y + 2, { size: 'small', color: C.GRAY_MID });
}

function drawTooltip(ctx, box, hover, strategies, pairMeanScore, n, t) {
  const { row, col } = hover;
  const value = pairMeanScore[row * n + col];
  const label = t('gt.heatmap.tooltip', {
    a: strategies[row].shortLabel,
    b: strategies[col].shortLabel,
    v: value.toFixed(3),
  });
  const y = box.y + box.h - LEGEND_H + 6;
  text(ctx, label, box.x + 2, y + 2, { size: 'small', color: C.YELLOW, maxWidth: box.w - 4 });
}

/**
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {number} n
 * @param {number} mouseX
 * @param {number} mouseY
 * @returns {{row:number, col:number}|null}
 */
export function hitTestHeatmap(box, n, mouseX, mouseY) {
  const grid = gridBox(box, n);
  const gx = grid.x + LABEL_W;
  const gy = grid.y;
  if (mouseX < gx || mouseY < gy) return null;
  const col = Math.floor((mouseX - gx) / CELL);
  const row = Math.floor((mouseY - gy) / CELL);
  if (col < 0 || col >= n || row < 0 || row >= n) return null;
  return { row, col };
}
