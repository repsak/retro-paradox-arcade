import { GLYPHS_5x7, GLYPHS_7x7, CYRILLIC_ALIASES } from './glyphs.js';
import { hex } from './palette.js';

const PLACEHOLDER = '▒';
const ELLIPSIS = '…';
const ATLAS_CACHE_LIMIT = 32;
const DEFAULT_LINE_GAP = 3;

const BASE_SIZES = {
  small: { w: 5, h: 7, advance: 6, glyphs: GLYPHS_5x7 },
  normal: { w: 7, h: 7, advance: 8, glyphs: GLYPHS_7x7 },
};

let compiled = false;
let atlasBuildCount = 0;

/** offscreen-канвасы «размер+цвет → атлас»; LRU на ATLAS_CACHE_LIMIT записей. */
const atlasCache = new Map();

function createOffscreen(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function initFont() {
  compiled = true;
}

function buildAtlas(sizeId, color) {
  initFont();
  const { w, h, glyphs } = BASE_SIZES[sizeId];
  const chars = Object.keys(glyphs);
  const canvas = createOffscreen(chars.length * w, h);
  const actx = canvas.getContext('2d');
  actx.imageSmoothingEnabled = false;
  actx.fillStyle = hex(color);

  const index = new Map();
  chars.forEach((ch, i) => {
    index.set(ch, i);
    const rows = glyphs[ch];
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < w; x++) {
        if (row[x] === '#') actx.fillRect(i * w + x, y, 1, 1);
      }
    }
  });

  atlasBuildCount++;
  return { canvas, index, w, h };
}

function getAtlas(sizeId, color) {
  const key = `${sizeId}:${color}`;
  if (atlasCache.has(key)) {
    const entry = atlasCache.get(key);
    atlasCache.delete(key);
    atlasCache.set(key, entry); // обновить позицию для LRU
    return entry;
  }
  const entry = buildAtlas(sizeId, color);
  atlasCache.set(key, entry);
  if (atlasCache.size > ATLAS_CACHE_LIMIT) {
    const oldestKey = atlasCache.keys().next().value;
    atlasCache.delete(oldestKey);
  }
  return entry;
}

function resolveSize(size) {
  if (size === 'big') {
    return { ...BASE_SIZES.normal, id: 'normal', scale: 2 };
  }
  const cfg = BASE_SIZES[size] || BASE_SIZES.normal;
  return { ...cfg, id: size in BASE_SIZES ? size : 'normal', scale: 1 };
}

function lineWidth(str, sizeInfo) {
  if (str.length === 0) return 0;
  return (str.length - 1) * sizeInfo.advance * sizeInfo.scale + sizeInfo.w * sizeInfo.scale;
}

function glyphHeightPx(sizeInfo) {
  return sizeInfo.h * sizeInfo.scale;
}

function truncateToWidth(str, maxWidth, sizeInfo) {
  if (lineWidth(str, sizeInfo) <= maxWidth) return str;
  const ellipsisWidth = lineWidth(ELLIPSIS, sizeInfo);
  let result = '';
  for (const ch of str) {
    const candidate = result + ch;
    if (lineWidth(candidate, sizeInfo) + ellipsisWidth > maxWidth) break;
    result = candidate;
  }
  return result + ELLIPSIS;
}

/**
 * @param {string} str
 * @param {'small'|'normal'|'big'} size
 * @returns {{width: number, height: number}}
 */
export function measureText(str, size = 'normal') {
  const sizeInfo = resolveSize(size);
  const upper = str.toLocaleUpperCase();
  const lines = upper.split('\n');
  const width = Math.max(0, ...lines.map((line) => lineWidth(line, sizeInfo)));
  const gh = glyphHeightPx(sizeInfo);
  const height = lines.length <= 1
    ? gh
    : lines.length * gh + (lines.length - 1) * DEFAULT_LINE_GAP;
  return { width, height };
}

/**
 * @param {string} str
 * @param {number} maxWidth
 * @param {'small'|'normal'|'big'} size
 * @returns {string[]}
 */
export function wrapText(str, maxWidth, size = 'normal') {
  const sizeInfo = resolveSize(size);
  const upper = str.toLocaleUpperCase();
  const paragraphs = upper.split('\n');
  const lines = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(' ').filter((w) => w.length > 0);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (lineWidth(candidate, sizeInfo) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current) {
        lines.push(current);
        current = '';
      }

      if (lineWidth(word, sizeInfo) <= maxWidth) {
        current = word;
      } else {
        // Слово длиннее строки — режем принудительно посимвольно.
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (lineWidth(next, sizeInfo) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
    if (current) lines.push(current);
  }

  return lines;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} str
 * @param {number} x
 * @param {number} y
 * @param {{color?: number, size?: 'small'|'normal'|'big', align?: 'left'|'center'|'right',
 *          maxWidth?: number, lineHeight?: number, locale?: string}} opts
 */
export function drawText(ctx, str, x, y, opts = {}) {
  const {
    color = 5,
    size = 'normal',
    align = 'left',
    maxWidth,
    lineHeight,
    locale,
  } = opts;

  const sizeInfo = resolveSize(size);
  const upper = str.toLocaleUpperCase(locale);
  let lines = upper.split('\n');

  if (maxWidth !== undefined) {
    lines = lines.map((line) => truncateToWidth(line, maxWidth, sizeInfo));
  }

  const gh = glyphHeightPx(sizeInfo);
  const lh = lineHeight ?? gh + DEFAULT_LINE_GAP;
  const atlas = getAtlas(sizeInfo.id, color);

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  lines.forEach((line, lineIndex) => {
    const w = lineWidth(line, sizeInfo);
    let drawX = x;
    if (align === 'center') drawX = x - Math.floor(w / 2);
    else if (align === 'right') drawX = x - w;

    const drawY = y + lineIndex * lh;
    let cursor = drawX;

    for (const ch of line) {
      const glyphIdx = atlas.index.has(ch)
        ? atlas.index.get(ch)
        : atlas.index.has(CYRILLIC_ALIASES[ch]) ? atlas.index.get(CYRILLIC_ALIASES[ch]) : atlas.index.get(PLACEHOLDER);

      ctx.drawImage(
        atlas.canvas,
        glyphIdx * atlas.w, 0, atlas.w, atlas.h,
        cursor, drawY, atlas.w * sizeInfo.scale, atlas.h * sizeInfo.scale
      );
      cursor += sizeInfo.advance * sizeInfo.scale;
    }
  });

  ctx.restore();
}

export function _getAtlasCacheSize() {
  return atlasCache.size;
}

export function _getAtlasBuildCount() {
  return atlasBuildCount;
}
