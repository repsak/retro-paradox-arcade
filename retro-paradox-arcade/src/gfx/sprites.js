import { SPRITES } from './sprite-data.js';
import { hex } from './palette.js';

function charToColorIndex(ch) {
  if (ch >= '0' && ch <= '9') return ch.charCodeAt(0) - '0'.charCodeAt(0);
  return ch.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
}

function createOffscreen(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const compiled = new Map(); // id -> { w, h, frames: HTMLCanvasElement[] }

export function initSprites() {
  if (compiled.size > 0) return;

  for (const [id, sprite] of Object.entries(SPRITES)) {
    const frames = sprite.data.map((rows) => {
      const canvas = createOffscreen(sprite.w, sprite.h);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      for (let y = 0; y < sprite.h; y++) {
        const row = rows[y];
        for (let x = 0; x < sprite.w; x++) {
          const ch = row[x];
          if (ch === '.') continue;
          ctx.fillStyle = hex(charToColorIndex(ch));
          ctx.fillRect(x, y, 1, 1);
        }
      }
      return canvas;
    });
    compiled.set(id, { w: sprite.w, h: sprite.h, frames });
  }
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} id
 * @param {number} x
 * @param {number} y
 * @param {{frame?: number, flipX?: boolean, flipY?: boolean, w?: number, h?: number}} [opts]
 *   w/h — целевой размер в логических пикселях; по умолчанию натуральный размер спрайта.
 *   Нужно для сетки узников: она масштабируется под произвольное N, а спрайты ящиков
 *   заданы фиксированно 24×24 (docs/stages/STAGE_09.md).
 */
export function drawSprite(ctx, id, x, y, opts = {}) {
  const sprite = compiled.get(id);
  if (!sprite) return;

  const { frame = 0, flipX = false, flipY = false, w = sprite.w, h = sprite.h } = opts;
  const canvas = sprite.frames[frame % sprite.frames.length];

  if (!flipX && !flipY) {
    ctx.drawImage(canvas, x, y, w, h);
    return;
  }

  ctx.save();
  ctx.translate(
    x + (flipX ? w : 0),
    y + (flipY ? h : 0)
  );
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.drawImage(canvas, 0, 0, w, h);
  ctx.restore();
}

/**
 * @param {string} id
 * @returns {{w: number, h: number, frames: number}}
 */
export function spriteSize(id) {
  const sprite = compiled.get(id) || SPRITES[id];
  if (!sprite) throw new Error(`Неизвестный спрайт: ${id}`);
  return { w: sprite.w, h: sprite.h, frames: sprite.frames.length ?? sprite.frames };
}
