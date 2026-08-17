import { describe, it, expect } from './runner.js';
import { computeGrid, boxPosition, hitTestGrid, FIELD_SIZE } from '../src/prisoners/layout.js';

const N_VALUES = [10, 25, 50, 100, 144, 200];

describe('prisoners/layout: computeGrid', () => {
  it('cols/rows вмещают N ящиков', () => {
    for (const n of N_VALUES) {
      const grid = computeGrid(n);
      expect(grid.cols * grid.rows >= n).toBe(true);
    }
  });

  it('сетка не выходит за поле 236×236', () => {
    for (const n of N_VALUES) {
      const grid = computeGrid(n);
      const lastCol = grid.cols - 1;
      const lastRow = grid.rows - 1;
      expect(lastCol * grid.step + grid.cell <= FIELD_SIZE).toBe(true);
      expect(lastRow * grid.step + grid.cell <= FIELD_SIZE).toBe(true);
    }
  });

  it('ячейка не меньше минимума 6px', () => {
    for (const n of N_VALUES) {
      expect(computeGrid(n).cell >= 6).toBe(true);
    }
  });

  it('showNumbers=false при cell < 14 (N=200)', () => {
    expect(computeGrid(200).showNumbers).toBe(false);
  });

  it('showNumbers=true при N=100 (эталон из STAGE_09)', () => {
    const grid = computeGrid(100);
    expect(grid.cols).toBe(10);
    expect(grid.rows).toBe(10);
    expect(grid.step).toBe(23);
    expect(grid.cell).toBe(19);
    expect(grid.showNumbers).toBe(true);
  });

  it('N=200: сетка 15×14, номера выключены', () => {
    const grid = computeGrid(200);
    expect(grid.cols).toBe(15);
    expect(grid.rows).toBe(14);
  });
});

describe('prisoners/layout: boxPosition + hitTestGrid — согласованность', () => {
  it('hitTestGrid(центр ящика) возвращает тот же индекс для всех N', () => {
    for (const n of N_VALUES) {
      const grid = computeGrid(n);
      for (let i = 0; i < n; i++) {
        const { x, y } = boxPosition(grid, i);
        const cx = x + grid.cell / 2;
        const cy = y + grid.cell / 2;
        expect(hitTestGrid(grid, n, cx, cy)).toBe(i);
      }
    }
  });

  it('промежуток между ящиками (gap) не принадлежит ни одному ящику', () => {
    const grid = computeGrid(100);
    const { x, y } = boxPosition(grid, 0);
    // Точка сразу за правым краем первого ящика, но до начала второго.
    const gapX = x + grid.cell + 1;
    expect(gapX < x + grid.step).toBe(true);
    expect(hitTestGrid(grid, 100, gapX, y + 1)).toBe(null);
  });

  it('точка вне сетки (правее/ниже последнего ящика) возвращает null', () => {
    const grid = computeGrid(100);
    expect(hitTestGrid(grid, 100, grid.originX + grid.cols * grid.step + 10, grid.originY)).toBe(null);
    expect(hitTestGrid(grid, 100, grid.originX, grid.originY + grid.rows * grid.step + 10)).toBe(null);
  });

  it('точка левее/выше поля возвращает null', () => {
    const grid = computeGrid(100);
    expect(hitTestGrid(grid, 100, 0, 0)).toBe(null);
  });

  it('для N < cols*rows «лишние» слоты сетки возвращают null', () => {
    const grid = computeGrid(10); // cols=4, rows=3 → 12 слотов, но n=10
    const { x, y } = boxPosition(grid, 11); // 12-й слот, за пределами N
    expect(hitTestGrid(grid, 10, x + 1, y + 1)).toBe(null);
  });
});
