// Сетка ящиков для произвольного N ∈ [10, 200] (docs/stages/STAGE_09.md).
// Работает и в основном потоке, и в Web Worker: не обращается к document/window.

import { ROOM_X, ROOM_Y } from '../gfx/layout-consts.js';

export const FIELD_SIZE = 236; // доступное поле под сетку, логических пикселей
const GAP = 4;
const MIN_CELL = 6;
const NUMBERS_MIN_CELL = 14;

/**
 * `fieldSize`/`originX`/`originY` параметризуются ради «Дуэли стратегий»
 * (STAGE_13): там две панели делят canvas пополам, и каждая получает
 * уменьшенное поле (~110×110) со своим смещением вместо полноразмерного.
 * @param {number} n
 * @param {{fieldSize?: number, originX?: number, originY?: number}} [opts]
 * @returns {{cols: number, rows: number, cell: number, step: number,
 *            originX: number, originY: number, showNumbers: boolean}}
 */
export function computeGrid(n, opts = {}) {
  const fieldSize = opts.fieldSize ?? FIELD_SIZE;
  const originX = opts.originX ?? ROOM_X;
  const originY = opts.originY ?? ROOM_Y;

  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  const step = Math.floor(fieldSize / Math.max(cols, rows));
  const cell = Math.max(MIN_CELL, step - GAP);

  return {
    cols,
    rows,
    cell,
    step,
    originX,
    originY,
    showNumbers: cell >= NUMBERS_MIN_CELL,
  };
}

/**
 * Верхний левый угол ящика с данным индексом.
 * @param {ReturnType<typeof computeGrid>} grid
 * @param {number} index
 * @returns {{x: number, y: number}}
 */
export function boxPosition(grid, index) {
  const col = index % grid.cols;
  const row = Math.floor(index / grid.cols);
  return {
    x: grid.originX + col * grid.step,
    y: grid.originY + row * grid.step,
  };
}

/**
 * @param {ReturnType<typeof computeGrid>} grid
 * @param {number} n
 * @param {number} x логический X
 * @param {number} y логический Y
 * @returns {number|null} индекс ящика под курсором, либо null
 */
export function hitTestGrid(grid, n, x, y) {
  const localX = x - grid.originX;
  const localY = y - grid.originY;
  if (localX < 0 || localY < 0) return null;

  const col = Math.floor(localX / grid.step);
  const row = Math.floor(localY / grid.step);
  if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) return null;

  // Промежуток между ящиками (GAP) курсору не принадлежит ни одному ящику.
  if (localX - col * grid.step >= grid.cell) return null;
  if (localY - row * grid.step >= grid.cell) return null;

  const index = row * grid.cols + col;
  return index < n ? index : null;
}
