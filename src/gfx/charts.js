import { rect, hline, vline, dither, text as drawText } from './draw.js';
import { C, hex } from './palette.js';

const AXIS_COLOR = C.GRAY_MID;
const LABEL_COLOR = C.GRAY_LIGHT;
const GRID_COLOR = C.GRAY_DARK;

function plotLine(ctx, x0, y0, x1, y1, colorIndex, thickness = 1) {
  ctx.fillStyle = hex(colorIndex);
  let x = Math.round(x0);
  let y = Math.round(y0);
  const ex = Math.round(x1);
  const ey = Math.round(y1);
  const dx = Math.abs(ex - x);
  const dy = -Math.abs(ey - y);
  const sx = x < ex ? 1 : -1;
  const sy = y < ey ? 1 : -1;
  let err = dx + dy;
  const half = Math.floor(thickness / 2);

  for (;;) {
    ctx.fillRect(x - half, y - half, thickness, thickness);
    if (x === ex && y === ey) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function dashedHLine(ctx, x, y, w, colorIndex, dash = 3, gap = 3) {
  ctx.fillStyle = hex(colorIndex);
  let cx = x;
  const end = x + w;
  while (cx < end) {
    const segW = Math.min(dash, end - cx);
    ctx.fillRect(cx, y, segW, 1);
    cx += dash + gap;
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {{labels:string[], values:number[], colors:number[], maxValue?:number,
 *          valueFormatter?:(v:number)=>string, horizontal?:boolean}} opts
 */
export function barChart(ctx, box, opts) {
  const { labels, values, colors, maxValue, valueFormatter, horizontal = false } = opts;
  const max = maxValue ?? Math.max(...values, 1);
  const n = values.length;

  if (!horizontal) {
    const axisY = box.y + box.h - 12;
    hline(ctx, box.x, axisY, box.w, AXIS_COLOR);
    const slot = box.w / n;
    const barW = Math.max(1, Math.floor(slot * 0.6));
    for (let i = 0; i < n; i++) {
      const barH = Math.round((values[i] / max) * (box.h - 20));
      const barX = Math.round(box.x + i * slot + (slot - barW) / 2);
      const barY = axisY - barH;
      rect(ctx, barX, barY, barW, barH, colors ? colors[i % colors.length] : C.CYAN);
      if (valueFormatter) {
        drawText(ctx, valueFormatter(values[i]), barX + barW / 2, Math.max(box.y, barY - 9), {
          size: 'small', color: LABEL_COLOR, align: 'center',
        });
      }
      if (labels?.[i] !== undefined) {
        drawText(ctx, String(labels[i]), Math.round(box.x + i * slot + slot / 2), axisY + 3, {
          size: 'small', color: LABEL_COLOR, align: 'center', maxWidth: slot,
        });
      }
    }
  } else {
    const labelW = 48;
    const axisX = box.x + labelW;
    vline(ctx, axisX, box.y, box.h, AXIS_COLOR);
    const slot = box.h / n;
    const barH = Math.max(1, Math.floor(slot * 0.6));
    for (let i = 0; i < n; i++) {
      const barW = Math.round((values[i] / max) * (box.w - labelW - 8));
      const barY = Math.round(box.y + i * slot + (slot - barH) / 2);
      rect(ctx, axisX, barY, barW, barH, colors ? colors[i % colors.length] : C.CYAN);
      if (labels?.[i] !== undefined) {
        drawText(ctx, String(labels[i]), box.x, barY, {
          size: 'small', color: LABEL_COLOR, align: 'left', maxWidth: labelW - 4,
        });
      }
      if (valueFormatter) {
        drawText(ctx, valueFormatter(values[i]), axisX + barW + 3, barY, {
          size: 'small', color: LABEL_COLOR,
        });
      }
    }
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {{series:Array<{points:Array<{x:number,y:number}>, color:number}>,
 *          xRange:[number,number], yRange:[number,number],
 *          referenceLines?:Array<{y:number,label?:string,color:number}>,
 *          band?:{points:Array<{x:number,yLow:number,yHigh:number}>, color?:number, pattern?:number},
 *          logX?:boolean, gridStep?:number}} opts
 */
export function lineChart(ctx, box, opts) {
  const { series, xRange, yRange, referenceLines, band, logX = false, gridStep } = opts;
  const [x0, x1] = xRange;
  const [y0, y1] = yRange;

  const plotX = box.x + 4;
  const plotY = box.y + 4;
  const plotW = box.w - 8;
  const plotH = box.h - 16;

  function mapX(x) {
    if (logX) {
      const lx0 = Math.log10(x0);
      const lx1 = Math.log10(x1);
      const lx = Math.log10(Math.max(x, 1e-12));
      return plotX + ((lx - lx0) / (lx1 - lx0)) * plotW;
    }
    return plotX + ((x - x0) / (x1 - x0)) * plotW;
  }
  function mapY(y) {
    return plotY + plotH - ((y - y0) / (y1 - y0)) * plotH;
  }

  rect(ctx, box.x, box.y, box.w, box.h, C.BG_DARK);

  if (logX) {
    const decadeStart = Math.ceil(Math.log10(x0));
    const decadeEnd = Math.floor(Math.log10(x1));
    for (let d = decadeStart; d <= decadeEnd; d++) {
      const gx = Math.round(mapX(Math.pow(10, d)));
      vline(ctx, gx, plotY, plotH, GRID_COLOR);
      drawText(ctx, `10${superscript(d)}`, gx, plotY + plotH + 3, { size: 'small', color: LABEL_COLOR, align: 'center' });
    }
  } else if (gridStep) {
    for (let gxVal = x0; gxVal <= x1; gxVal += gridStep) {
      const gx = Math.round(mapX(gxVal));
      vline(ctx, gx, plotY, plotH, GRID_COLOR);
    }
  }

  // Коридор ±3σ: сужающаяся к правому краю дизерингованная полоса вокруг
  // теоретического значения (docs/stages/STAGE_12.md). Рисуется трапециями
  // между соседними точками band.points — до осей/опорной линии/кривых,
  // чтобы те оставались поверх и не терялись под стипплингом.
  if (band && band.points.length > 1) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(plotX, plotY, plotW, plotH);
    ctx.clip();
    for (let i = 1; i < band.points.length; i++) {
      const p0 = band.points[i - 1];
      const p1 = band.points[i];
      const bx0 = Math.round(mapX(p0.x));
      const bx1 = Math.round(mapX(p1.x));
      const byTop = Math.round(Math.min(mapY(p0.yHigh), mapY(p1.yHigh)));
      const byBot = Math.round(Math.max(mapY(p0.yLow), mapY(p1.yLow)));
      dither(
        ctx, bx0, byTop, Math.max(1, bx1 - bx0), Math.max(1, byBot - byTop),
        band.color ?? C.GREEN, C.BG_DARK, band.pattern ?? 25
      );
    }
    ctx.restore();
  }

  hline(ctx, plotX, Math.round(mapY(y0)), plotW, AXIS_COLOR);
  vline(ctx, Math.round(mapX(x0)), plotY, plotH, AXIS_COLOR);

  if (referenceLines) {
    for (const ref of referenceLines) {
      const ry = Math.round(mapY(ref.y));
      dashedHLine(ctx, plotX, ry, plotW, ref.color);
      if (ref.label) {
        drawText(ctx, ref.label, plotX + plotW - 2, ry - 9, {
          size: 'small', color: ref.color, align: 'right',
        });
      }
    }
  }

  for (const s of series) {
    const pts = s.points;
    for (let i = 1; i < pts.length; i++) {
      plotLine(ctx, mapX(pts[i - 1].x), mapY(pts[i - 1].y), mapX(pts[i].x), mapY(pts[i].y), s.color, 1);
    }
  }
}

function superscript(n) {
  const map = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(n).split('').map((ch) => map[ch] ?? ch).join('');
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {{counts:number[], binLabels?:string[], cutoffIndex?:number,
 *          colorLeft?:number, colorRight?:number,
 *          overlayCurve?:{points:Array<{index:number,value:number}>, color?:number}}} opts
 */
export function histogram(ctx, box, opts) {
  const { counts, binLabels, cutoffIndex, colorLeft = C.GREEN, colorRight = C.RED, overlayCurve } = opts;
  const overlayMax = overlayCurve ? Math.max(...overlayCurve.points.map((p) => p.value), 0) : 0;
  const max = Math.max(...counts, overlayMax, 1);
  const n = counts.length;
  const axisY = box.y + box.h - 12;
  const slot = box.w / n;

  hline(ctx, box.x, axisY, box.w, AXIS_COLOR);

  for (let i = 0; i < n; i++) {
    const barH = Math.round((counts[i] / max) * (box.h - 16));
    const barX = Math.round(box.x + i * slot);
    const barW = Math.max(1, Math.ceil(slot) - 1);
    const color = cutoffIndex !== undefined && i >= cutoffIndex ? colorRight : colorLeft;
    rect(ctx, barX, axisY - barH, barW, barH, color);
  }

  if (cutoffIndex !== undefined && cutoffIndex >= 0 && cutoffIndex <= n) {
    const cx = Math.round(box.x + cutoffIndex * slot);
    vline(ctx, cx, box.y, box.h - 12, C.ORANGE);
  }

  // Теоретическая кривая 1/l поверх правого хвоста — визуальная проверка
  // формулы (docs/08_math_prisoners.md, шаг 7; docs/stages/STAGE_12.md).
  if (overlayCurve && overlayCurve.points.length > 1) {
    const color = overlayCurve.color ?? C.YELLOW;
    const pts = overlayCurve.points;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const x0 = box.x + p0.index * slot + slot / 2;
      const y0 = axisY - (p0.value / max) * (box.h - 16);
      const x1 = box.x + p1.index * slot + slot / 2;
      const y1 = axisY - (p1.value / max) * (box.h - 16);
      plotLine(ctx, x0, y0, x1, y1, color, 1);
    }
  }

  if (binLabels) {
    const labelEvery = Math.max(1, Math.ceil(n / 10));
    for (let i = 0; i < n; i += labelEvery) {
      drawText(ctx, String(binLabels[i]), Math.round(box.x + i * slot + slot / 2), axisY + 3, {
        size: 'small', color: LABEL_COLOR, align: 'center', maxWidth: slot * labelEvery,
      });
    }
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {{matrix:number[][], size?:number, labels?:string[],
 *          colorScale:(v:number)=>number, highlightCell?:{row:number,col:number}}} opts
 */
export function heatmap(ctx, box, opts) {
  const { matrix, labels, colorScale, highlightCell } = opts;
  const rows = matrix.length;
  const cols = matrix[0]?.length ?? 0;
  const labelW = labels ? 40 : 0;
  const cell = opts.size ?? Math.floor(Math.min((box.w - labelW) / cols, box.h / rows));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = box.x + labelW + c * cell;
      const cy = box.y + r * cell;
      rect(ctx, cx, cy, cell, cell, colorScale(matrix[r][c]));
      if (highlightCell && highlightCell.row === r && highlightCell.col === c) {
        ctx.fillStyle = hex(C.YELLOW);
        ctx.fillRect(cx, cy, cell, 1);
        ctx.fillRect(cx, cy + cell - 1, cell, 1);
        ctx.fillRect(cx, cy, 1, cell);
        ctx.fillRect(cx + cell - 1, cy, 1, cell);
      }
    }
  }

  if (labels) {
    for (let r = 0; r < rows; r++) {
      drawText(ctx, String(labels[r]), box.x + labelW - 4, box.y + r * cell + Math.floor(cell / 2) - 3, {
        size: 'small', color: LABEL_COLOR, align: 'right', maxWidth: labelW - 4,
      });
    }
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number,w:number,h:number}} box
 * @param {{series:number[][], labels?:string[], colors:number[], xRange?:[number,number]}} opts
 */
export function stackedArea(ctx, box, opts) {
  const { series, colors, xRange } = opts;
  const steps = series[0]?.length ?? 0;
  if (steps === 0) return;

  const max = Math.max(
    ...Array.from({ length: steps }, (_, i) => series.reduce((sum, s) => sum + s[i], 0)),
    1
  );
  const axisY = box.y + box.h - 12;
  const colW = box.w / steps;

  for (let i = 0; i < steps; i++) {
    let cumulative = 0;
    const colX = Math.round(box.x + i * colW);
    const colWidth = Math.max(1, Math.ceil(colW));
    for (let s = 0; s < series.length; s++) {
      const v = series[s][i];
      const segH = Math.round((v / max) * (box.h - 16));
      const segY = axisY - Math.round((cumulative / max) * (box.h - 16)) - segH;
      rect(ctx, colX, segY, colWidth, segH, colors[s % colors.length]);
      cumulative += v;
    }
  }

  hline(ctx, box.x, axisY, box.w, AXIS_COLOR);

  if (opts.labels) {
    const labelEvery = Math.max(1, Math.ceil(steps / 6));
    for (let i = 0; i < steps; i += labelEvery) {
      drawText(ctx, String(opts.labels[i]), Math.round(box.x + i * colW), axisY + 3, {
        size: 'small', color: LABEL_COLOR, align: 'left',
      });
    }
  }
}
