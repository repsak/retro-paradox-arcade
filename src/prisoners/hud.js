// HUD экрана «Один прогон» — правая колонка canvas (docs/03_ui_ux_screens.md §2.1).
// Чистая функция отрисовки: экран сам считает данные, hud.js их только рисует.

import { C, ROLE } from '../gfx/palette.js';
import { rect, rectOutline, hline, text } from '../gfx/draw.js';
import { HUD_X, HUD_W } from '../gfx/layout-consts.js';
import { formatProbability } from '../core/math-utils.js';

const PAD = 8;
const LINE_H = 12;

function line(ctx, label, value, y, valueColor = C.WHITE) {
  text(ctx, label, HUD_X + PAD, y, { size: 'small', color: C.GRAY_MID });
  text(ctx, value, HUD_X + HUD_W - PAD, y, { size: 'small', color: valueColor, align: 'right' });
}

function probabilityText(t, data) {
  if (data.probabilityKind === 'zero') return `${formatProbability(0)} (${t('prisoners.desc.proven')})`;
  if (data.probabilityKind === 'empirical') return t('prisoners.desc.empirical-short');
  const p = formatProbability(data.theoreticalP);
  return data.theoreticalExact ? p : `${p} (${t('prisoners.desc.estimate-short')})`;
}

function maxCycleText(t, data) {
  if (!data.finished) return '?';
  const cmp = data.maxCycleLength <= data.k ? '≤' : '>';
  const mark = data.allSurvived ? '✓' : '✗';
  return `${data.maxCycleLength} ${cmp} ${data.k} ${mark}`;
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {(key: string, params?: Object) => string} t
 * @param {{prisonerNumber: number|null, boxNumber: number|null, opened: number, k: number,
 *   chainLength: number, survived: number, failed: number, n: number,
 *   theoreticalP: number|null, theoreticalExact: boolean, probabilityKind: string,
 *   maxCycleLength: number, finished: boolean, allSurvived: boolean}} data
 */
export function drawHud(ctx, t, data) {
  rect(ctx, HUD_X, 24, HUD_W, 270 - 24 - 24, C.BG_PANEL);
  rectOutline(ctx, HUD_X, 24, HUD_W, 270 - 24 - 24, C.GRAY_DARK);

  let y = 24 + PAD;

  line(ctx, t('prisoners.hud.prisoner'), data.prisonerNumber === null ? '—' : `# ${data.prisonerNumber}`, y);
  y += LINE_H;
  line(ctx, t('prisoners.hud.opened'), `${data.opened} / ${data.k}`, y);
  y += LINE_H;
  line(ctx, t('prisoners.hud.chain'), String(data.chainLength), y, C.CYAN);
  y += LINE_H;
  line(ctx, t('prisoners.hud.in-box'), data.boxNumber === null ? '—' : `#${data.boxNumber}`, y);
  y += LINE_H + 4;

  hline(ctx, HUD_X + PAD, y - 2, HUD_W - PAD * 2, C.GRAY_DARK);

  line(ctx, t('prisoners.hud.survived'), `${data.survived}/${data.n}`, y, ROLE.SUCCESS_TEXT);
  y += LINE_H;
  line(ctx, t('prisoners.hud.failed'), String(data.failed), y, data.failed > 0 ? ROLE.FAIL_TEXT : C.WHITE);
  y += LINE_H + 4;

  hline(ctx, HUD_X + PAD, y - 2, HUD_W - PAD * 2, C.GRAY_DARK);

  line(ctx, t('prisoners.hud.theory'), probabilityText(t, data), y, C.YELLOW);
  y += LINE_H;
  line(ctx, t('prisoners.hud.max-cycle'), maxCycleText(t, data), y);
}
