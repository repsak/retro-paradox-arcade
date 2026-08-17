import { hex } from './palette.js';
import { drawText } from './bitmap-font.js';
import { drawSprite } from './sprites.js';

export function hexToRgba(hexColor, alpha) {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function rect(ctx, x, y, w, h, colorIndex) {
  ctx.fillStyle = hex(colorIndex);
  ctx.fillRect(x, y, w, h);
}

export function rectOutline(ctx, x, y, w, h, colorIndex) {
  ctx.fillStyle = hex(colorIndex);
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
}

export function hline(ctx, x, y, len, colorIndex) {
  ctx.fillStyle = hex(colorIndex);
  ctx.fillRect(x, y, len, 1);
}

export function vline(ctx, x, y, len, colorIndex) {
  ctx.fillStyle = hex(colorIndex);
  ctx.fillRect(x, y, 1, len);
}

export function frame(ctx, x, y, w, h, { light, dark, fill } = {}) {
  if (fill !== undefined) {
    rect(ctx, x, y, w, h, fill);
  }
  if (light !== undefined) {
    hline(ctx, x, y, w, light);
    vline(ctx, x, y, h, light);
  }
  if (dark !== undefined) {
    hline(ctx, x, y + h - 1, w, dark);
    vline(ctx, x + w - 1, y, h, dark);
  }
}

const DITHER_RATIOS = { 12: 1 / 8, 25: 2 / 8, 50: 4 / 8, 75: 6 / 8 };
const ditherPatternCache = new Map();

function getDitherPattern(ctx, colorA, colorB, pattern) {
  const ratio = DITHER_RATIOS[pattern];
  if (ratio === undefined) {
    throw new Error(`Unknown dither pattern: ${pattern}`);
  }
  const key = `${colorA}:${colorB}:${pattern}`;
  if (ditherPatternCache.has(key)) {
    return ditherPatternCache.get(key);
  }

  const size = 4;
  const total = size * size;
  const filled = Math.round(total * ratio);

  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tileCtx = tile.getContext('2d');

  tileCtx.fillStyle = hex(colorA);
  tileCtx.fillRect(0, 0, size, size);

  tileCtx.fillStyle = hex(colorB);
  let placed = 0;
  for (let i = 0; i < total && placed < filled; i++) {
    // Bayer-like ordering (4x4) for even distribution.
    const bayerOrder = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const idx = bayerOrder[i];
    const px = idx % size;
    const py = Math.floor(idx / size);
    tileCtx.fillRect(px, py, 1, 1);
    placed++;
  }

  const pat = ctx.createPattern(tile, 'repeat');
  ditherPatternCache.set(key, pat);
  return pat;
}

export function dither(ctx, x, y, w, h, colorA, colorB, pattern) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = getDitherPattern(ctx, colorA, colorB, pattern);
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

export function progressBar(ctx, x, y, w, h, ratio, { fg, bg, border } = {}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  if (border !== undefined) {
    rectOutline(ctx, x, y, w, h, border);
  }
  const innerX = border !== undefined ? x + 1 : x;
  const innerY = border !== undefined ? y + 1 : y;
  const innerW = border !== undefined ? w - 2 : w;
  const innerH = border !== undefined ? h - 2 : h;

  if (bg !== undefined) {
    rect(ctx, innerX, innerY, innerW, innerH, bg);
  }
  if (fg !== undefined) {
    rect(ctx, innerX, innerY, Math.round(innerW * clamped), innerH, fg);
  }
}

export function scanlines(ctx, x, y, w, h, alphaColorIndex) {
  ctx.fillStyle = hexToRgba(hex(alphaColorIndex), 0.15);
  for (let row = 0; row < h; row += 2) {
    ctx.fillRect(x, y + row, w, 1);
  }
}

export function text(ctx, str, x, y, opts) {
  drawText(ctx, str, x, y, opts);
}

export function sprite(ctx, spriteId, x, y, opts) {
  drawSprite(ctx, spriteId, x, y, opts);
}
