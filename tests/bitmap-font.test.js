import { describe, it, expect } from './runner.js';
import {
  initFont, measureText, drawText, wrapText,
  _getAtlasCacheSize, _getAtlasBuildCount,
} from '../src/gfx/bitmap-font.js';
import { C } from '../src/gfx/palette.js';

function makeCtx() {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 270;
  return canvas.getContext('2d');
}

describe('bitmap-font: measureText', () => {
  initFont();

  it('ширина одиночного символа small равна ширине глифа (5px)', () => {
    expect(measureText('A', 'small').width).toBe(5);
  });

  it('ширина N символов = (N-1)*advance + w', () => {
    const { width } = measureText('ABCDE', 'small');
    expect(width).toBe(4 * 6 + 5);
  });

  it('big вдвое шире normal при одинаковой строке', () => {
    const normal = measureText('ВЕРОЯТНОСТЬ', 'normal');
    const big = measureText('ВЕРОЯТНОСТЬ', 'big');
    expect(big.width).toBe(normal.width * 2);
    expect(big.height).toBe(normal.height * 2);
  });

  it('высота small и normal равна 7', () => {
    expect(measureText('A', 'small').height).toBe(7);
    expect(measureText('A', 'normal').height).toBe(7);
  });

  it('measureText совпадает с фактической шириной отрисовки', () => {
    const ctx = makeCtx();
    const str = 'ТУРНИР 31.18%';
    const { width } = measureText(str, 'normal');
    drawText(ctx, str, 10, 10, { size: 'normal', color: C.WHITE });

    const imageData = ctx.getImageData(0, 0, 480, 270);
    let maxX = -1;
    for (let y = 0; y < 270; y++) {
      for (let x = 0; x < 480; x++) {
        const alpha = imageData.data[(y * 480 + x) * 4 + 3];
        if (alpha > 0 && x > maxX) maxX = x;
      }
    }
    const drawnWidth = maxX - 10 + 1;
    // Последний глиф может иметь пустые правые столбцы (например, «%» или «.») —
    // допускаем отклонение в пределах ширины одного глифа.
    expect(drawnWidth <= width).toBe(true);
    expect(width - drawnWidth < 8).toBe(true);
  });
});

describe('bitmap-font: wrapText', () => {
  it('переносит по словам, не превышая maxWidth', () => {
    const lines = wrapText('THE QUICK BROWN FOX', 60, 'small');
    for (const line of lines) {
      expect(measureText(line, 'small').width <= 60).toBe(true);
    }
    expect(lines.length > 1).toBe(true);
  });

  it('слово длиннее строки режется принудительно', () => {
    const lines = wrapText('СУПЕРДЛИННОЕСЛОВОБЕЗПРОБЕЛОВ', 30, 'small');
    expect(lines.length > 1).toBe(true);
    for (const line of lines) {
      expect(measureText(line, 'small').width <= 30).toBe(true);
    }
  });

  it('склеивает строки обратно в исходный текст без потери символов', () => {
    const src = 'ОДИН ДВА ТРИ ЧЕТЫРЕ ПЯТЬ';
    const lines = wrapText(src, 50, 'small');
    expect(lines.join(' ')).toBe(src);
  });
});

describe('bitmap-font: регистр', () => {
  it('строчные буквы приводятся к заглавным', () => {
    const ctx = makeCtx();
    const a = measureText('привет', 'small');
    const b = measureText('ПРИВЕТ', 'small');
    expect(a.width).toBe(b.width);
    drawText(ctx, 'привет', 0, 0); // не должно бросать исключение
  });

  it('ё не ломает отрисовку и измерение', () => {
    const { width } = measureText('ёлка', 'small');
    expect(width > 0).toBe(true);
  });
});

describe('bitmap-font: атлас-кэш', () => {
  it('повторная отрисовка одной строки не пересоздаёт атлас', () => {
    const ctx = makeCtx();
    drawText(ctx, 'КЭШ', 0, 0, { size: 'normal', color: C.CYAN });
    const before = _getAtlasBuildCount();
    for (let i = 0; i < 10; i++) {
      drawText(ctx, 'КЭШ', 0, 0, { size: 'normal', color: C.CYAN });
    }
    expect(_getAtlasBuildCount()).toBe(before);
  });

  it('LRU не даёт кэшу расти бесконечно при множестве цветов', () => {
    const ctx = makeCtx();
    for (let color = 0; color < 100; color++) {
      drawText(ctx, 'X', 0, 0, { size: 'small', color });
    }
    expect(_getAtlasCacheSize() <= 32).toBe(true);
  });
});
