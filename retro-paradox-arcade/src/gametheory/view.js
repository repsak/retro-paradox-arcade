// Арена вкладки «Дуэль» (docs/stages/STAGE_17.md, docs/03_ui_ux_screens.md §3.2).
//
// Матч уже полностью посчитан (`playMatch` с `recordMoves: true`) — здесь
// только воспроизведение и отрисовка кадра. Кумулятивные очки/кооперация
// считаются один раз при создании вида, поэтому `applyStep(round)` и перемотка
// назад (клик по ленте, `Scheduler.seek`) не пересчитывают историю заново —
// это то же решение, что и в `prisoners/view.js` (RunTrace целиком заранее).

import { score } from './payoff.js';
import { C, ROLE } from '../gfx/palette.js';
import { rect, rectOutline, text, sprite } from '../gfx/draw.js';
import { spriteSize } from '../gfx/sprites.js';

const RIBBON_WINDOW = 60;
const CELL_W = 4;
const CELL_H = 8;
const ROW_A_Y = 118;
const ROW_B_Y = ROW_A_Y + CELL_H + 2;
const RIBBON_X = 64;

const BOT_A_CX = 110;
const BOT_B_CX = 370;
const BOT_TOP_Y = 18;
const BOT_SIZE = 32;

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * @param {import('../gfx/screen.js').Screen} screen
 * @param {import('./match.js').MatchResult} match — обязателен `recordMoves: true`
 * @param {{nameA: string, nameB: string, payoff: {T:number,R:number,P:number,S:number},
 *          t: (key: string, params?: Object) => string}} opts
 */
export function createDuelView(screen, match, opts) {
  const { nameA, nameB, payoff, t } = opts;
  const n = match.rounds;
  const reducedMotion = prefersReducedMotion();

  // Кумулятивные ряды — «очки/кооперация на конец раунда i» — считаются один
  // раз, чтобы перемотка (клик по ленте) была O(1), а не переигрыванием.
  const scoreAAt = new Float64Array(n);
  const scoreBAt = new Float64Array(n);
  const coopAAt = new Int32Array(n);
  const coopBAt = new Int32Array(n);
  {
    let sa = 0;
    let sb = 0;
    let ca = 0;
    let cb = 0;
    for (let i = 0; i < n; i++) {
      const [dA, dB] = score(match.movesA[i], match.movesB[i], payoff);
      sa += dA;
      sb += dB;
      if (match.intentA[i] === 'C') ca++;
      if (match.intentB[i] === 'C') cb++;
      scoreAAt[i] = sa;
      scoreBAt[i] = sb;
      coopAAt[i] = ca;
      coopBAt[i] = cb;
    }
  }

  let currentRound = -1; // -1 = матч ещё не начат

  function applyStep(round) {
    currentRound = round;
  }

  function reset() {
    currentRound = -1;
  }

  function getSnapshot() {
    if (currentRound < 0) {
      return { round: -1, scoreA: 0, scoreB: 0, coopRateA: 0, coopRateB: 0, moveA: null, moveB: null };
    }
    return {
      round: currentRound,
      scoreA: scoreAAt[currentRound],
      scoreB: scoreBAt[currentRound],
      coopRateA: coopAAt[currentRound] / (currentRound + 1),
      coopRateB: coopBAt[currentRound] / (currentRound + 1),
      moveA: match.movesA[currentRound],
      moveB: match.movesB[currentRound],
    };
  }

  function ribbonWindowStart() {
    return Math.max(0, currentRound - RIBBON_WINDOW + 1);
  }

  function drawHeader() {
    const ctx = screen.ctx;
    const label = t('gt.duel.round', { round: Math.max(0, currentRound + 1), total: n });
    text(ctx, label, 4, 4, { size: 'small', color: C.GRAY_LIGHT });
  }

  function drawBot(ctx, cx, move, alpha) {
    let spriteId;
    let frame;
    if (move === null) {
      spriteId = 'bot-idle';
      frame = reducedMotion ? 0 : Math.floor(alpha * 2) % 2;
    } else {
      spriteId = move === 'C' ? 'bot-cooperate' : 'bot-defect';
      frame = reducedMotion ? 0 : Math.floor(alpha * 2) % 2;
    }
    const size = spriteSize(spriteId);
    sprite(ctx, spriteId, Math.round(cx - size.w / 2), BOT_TOP_Y, { frame });

    const indicatorY = BOT_TOP_Y + BOT_SIZE + 4;
    if (move !== null) {
      text(ctx, `[ ${move} ]`, cx, indicatorY, {
        size: 'normal', align: 'center', color: move === 'C' ? ROLE.COOPERATE : ROLE.DEFECT,
      });
    }
  }

  function drawMatchup(ctx) {
    const midX = Math.round((BOT_A_CX + BOT_B_CX) / 2);
    text(ctx, nameA, midX, 22, { size: 'small', align: 'center', color: C.WHITE, maxWidth: 220 });
    text(ctx, '⟷', midX, 34, { size: 'small', align: 'center', color: C.GRAY_MID });
    text(ctx, nameB, midX, 46, { size: 'small', align: 'center', color: C.WHITE, maxWidth: 220 });
  }

  function drawStats(ctx) {
    const snap = getSnapshot();
    const rowY = BOT_TOP_Y + BOT_SIZE + 4 + 14;
    const scoreLabel = t('common.score');
    const coopLabel = t('gt.duel.coop');
    text(ctx, `${scoreLabel} ${Math.round(snap.scoreA)}`, BOT_A_CX, rowY, { size: 'small', align: 'center', color: C.WHITE });
    text(ctx, `${scoreLabel} ${Math.round(snap.scoreB)}`, BOT_B_CX, rowY, { size: 'small', align: 'center', color: C.WHITE });
    text(ctx, `${coopLabel} ${Math.round(snap.coopRateA * 100)} %`, BOT_A_CX, rowY + 11, {
      size: 'small', align: 'center', color: C.GRAY_LIGHT,
    });
    text(ctx, `${coopLabel} ${Math.round(snap.coopRateB * 100)} %`, BOT_B_CX, rowY + 11, {
      size: 'small', align: 'center', color: C.GRAY_LIGHT,
    });
  }

  function drawCoin(ctx, alpha) {
    if (reducedMotion || currentRound < 0 || alpha >= 1) return;
    const deltaA = currentRound > 0 ? scoreAAt[currentRound] - scoreAAt[currentRound - 1] : scoreAAt[0];
    const deltaB = currentRound > 0 ? scoreBAt[currentRound] - scoreBAt[currentRound - 1] : scoreBAt[0];
    const frame = Math.min(3, Math.floor(alpha * 4));
    const targetY = BOT_TOP_Y + BOT_SIZE + 4 + 14 - 4;
    if (deltaA > 0) {
      const startY = BOT_TOP_Y + BOT_SIZE / 2;
      sprite(ctx, 'coin', Math.round(BOT_A_CX - 4), Math.round(startY + (targetY - startY) * alpha), { frame });
    }
    if (deltaB > 0) {
      const startY = BOT_TOP_Y + BOT_SIZE / 2;
      sprite(ctx, 'coin', Math.round(BOT_B_CX - 4), Math.round(startY + (targetY - startY) * alpha), { frame });
    }
  }

  function drawRibbon(ctx) {
    const start = ribbonWindowStart();
    text(ctx, 'A:', RIBBON_X - 18, ROW_A_Y, { size: 'small', color: C.GRAY_MID });
    text(ctx, 'B:', RIBBON_X - 18, ROW_B_Y, { size: 'small', color: C.GRAY_MID });

    for (let round = start; round <= currentRound; round++) {
      const col = round - start;
      const x = RIBBON_X + col * CELL_W;
      const moveA = match.movesA[round];
      const moveB = match.movesB[round];
      rect(ctx, x, ROW_A_Y, CELL_W, CELL_H, moveA === 'C' ? ROLE.COOPERATE : ROLE.DEFECT);
      rect(ctx, x, ROW_B_Y, CELL_W, CELL_H, moveB === 'C' ? ROLE.COOPERATE : ROLE.DEFECT);
      if (match.noiseEvents?.includes(round)) {
        rect(ctx, x, ROW_A_Y - 3, CELL_W, 2, ROLE.CUTOFF);
      }
    }
    rectOutline(ctx, RIBBON_X - 1, ROW_A_Y - 1, RIBBON_WINDOW * CELL_W + 2, CELL_H * 2 + 3, C.GRAY_DARK);
  }

  function drawLegend(ctx) {
    const y = ROW_B_Y + CELL_H + 6;
    rect(ctx, RIBBON_X, y + 1, 6, 6, ROLE.COOPERATE);
    text(ctx, '= C', RIBBON_X + 10, y, { size: 'small', color: C.GRAY_LIGHT });
    rect(ctx, RIBBON_X + 44, y + 1, 6, 6, ROLE.DEFECT);
    text(ctx, '= D', RIBBON_X + 54, y, { size: 'small', color: C.GRAY_LIGHT });
    rect(ctx, RIBBON_X + 88, y + 1, 6, 2, ROLE.CUTOFF);
    text(ctx, `↑ ${t('gt.duel.noise-marker')}`, RIBBON_X + 98, y, { size: 'small', color: C.GRAY_LIGHT });
  }

  function drawCommentary(ctx, commentaryText) {
    if (!commentaryText) return;
    text(ctx, `▶ ${commentaryText}`, 4, ROW_B_Y + CELL_H + 22, {
      size: 'small', color: C.CYAN, maxWidth: screen.width - 8,
    });
  }

  function render(alpha, extra = {}) {
    const a = Math.max(0, Math.min(1, Number.isFinite(alpha) ? alpha : 0));
    const ctx = screen.ctx;
    screen.clear(C.BG_DEEP);

    drawHeader();
    drawMatchup(ctx);
    const snap = getSnapshot();
    drawBot(ctx, BOT_A_CX, snap.moveA, a);
    drawBot(ctx, BOT_B_CX, snap.moveB, a);
    drawCoin(ctx, a);
    drawStats(ctx);
    drawRibbon(ctx);
    drawLegend(ctx);
    drawCommentary(ctx, extra.commentaryText);
  }

  /** Клик по клетке ленты → номер раунда (только уже сыгранные, `null` иначе). */
  function hitTestRibbon(x, y) {
    const start = ribbonWindowStart();
    const width = RIBBON_WINDOW * CELL_W;
    if (x < RIBBON_X || x >= RIBBON_X + width) return null;
    if (y < ROW_A_Y || y >= ROW_B_Y + CELL_H) return null;
    const col = Math.floor((x - RIBBON_X) / CELL_W);
    const round = start + col;
    if (round < 0 || round > currentRound) return null;
    return round;
  }

  return {
    applyStep,
    render,
    reset,
    getSnapshot,
    hitTestRibbon,
  };
}
