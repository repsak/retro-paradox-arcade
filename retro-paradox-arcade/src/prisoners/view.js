// Отрисовка комнаты симуляции (docs/stages/STAGE_09.md, docs/03_ui_ux_screens.md §2.1).
//
// Два слоя: статический (offscreen) — фон, дверь, рамка сетки, номера ящиков;
// динамический — состояния ящиков, цепочка, заключённый, эффекты. Статический
// слой перерисовывается только при смене N/языка/тумблера номеров — без этого
// при N=200 отрисовка 200 подписей за кадр съедает весь бюджет 16 мс.
//
// render(alpha) вызывается на каждый rAF-кадр между двумя applyStep() и получает
// alpha ∈ [0,1] — прогресс внутри текущего шага трассы (фиксированный шаг логики,
// интерполируемый рендер). alpha используется только для выбора дискретного кадра
// спрайта (принцип «кадры, а не переходы», docs/02_art_style_8bit.md §1) — никогда
// для плавной интерполяции координат.

import { computeGrid, boxPosition, hitTestGrid, FIELD_SIZE } from './layout.js';
import { C, ROLE, CYCLE_PALETTE } from '../gfx/palette.js';
import { rect, rectOutline, hline, vline, text, sprite, dither } from '../gfx/draw.js';
import { spriteSize } from '../gfx/sprites.js';
import { LOGICAL_W, LOGICAL_H, ROOM_X, ROOM_Y } from '../gfx/layout-consts.js';

const ST_CLOSED = 0;
const ST_CURRENT = 1;
const ST_VISITED = 2;
const ST_FOUND = 3;

const CHAIN_LENGTH = 8;
const DOOR_W = 12;
const DOOR_H = Math.round((DOOR_W * 40) / 24);

function createOffscreen(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(w, h);
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function textColorFor(bgColorIndex) {
  return bgColorIndex === C.YELLOW || bgColorIndex === C.GREEN_LIGHT || bgColorIndex === C.TAN
    ? C.BLACK
    : C.WHITE;
}

/**
 * `region`/`fieldSize` параметризуются ради «Дуэли стратегий» (STAGE_13):
 * там на canvas одновременно живут два вида, каждый — в своей половине
 * (region) с уменьшенным полем. Дефолты воспроизводят ровно то, что было
 * до STAGE_13 — полноразмерная комната режима «Один прогон».
 * @param {import('../gfx/screen.js').Screen} screen
 * @param {ReturnType<typeof import('./simulation.js').runSingle>} trace
 * @param {{region?: {x:number,y:number,w:number,h:number}, fieldSize?: number,
 *          floorWidth?: number}} [options]
 */
export function createRoomView(screen, trace, options = {}) {
  const { n, k } = trace.config;
  const decomposition = trace.decomposition;
  const region = options.region ?? { x: 0, y: 0, w: LOGICAL_W, h: LOGICAL_H };
  const fieldSize = options.fieldSize ?? FIELD_SIZE;
  const roomX = region.x + ROOM_X;
  const roomY = region.y + ROOM_Y;
  // Ширина «пола» — тёмной подложки под комнату. У «Одного прогона» она
  // уже поля (справа остаётся светлый фон под HUD, который рисует hud.js).
  // У «Дуэли» под каждой панелью нужна строка статуса — там floorWidth
  // растягивается на весь region, и пол становится фоном всей панели.
  const floorWidth = options.floorWidth ?? (ROOM_X + fieldSize + 12);
  const grid = computeGrid(n, { fieldSize, originX: roomX, originY: roomY });
  const allIndices = Array.from({ length: n }, (_, i) => i);
  const reducedMotion = prefersReducedMotion();

  const doorX = region.x + 2;
  const doorY = roomY + Math.floor((fieldSize - DOOR_H) / 2);

  const staticCanvas = createOffscreen(LOGICAL_W, LOGICAL_H);
  const staticCtx = staticCanvas.getContext('2d');
  staticCtx.imageSmoothingEnabled = false;

  let showCycles = false;
  let showNumbers = true;
  let staticBuildCount = 0;

  function numbersVisible() {
    return showNumbers && grid.showNumbers;
  }

  function initialState() {
    return {
      currentPrisoner: -1,
      currentBox: -1,
      attempt: 0,
      openedThisTurn: new Set(),
      chain: [],
      survivedCount: 0,
      boxState: new Uint8Array(n),
      outcome: null,
      animTimer: 0,
      phase: 'idle', // idle | enter | opening | found | fail | leave
      justOpenedBox: -1,
    };
  }

  let state = initialState();

  function boxCenter(index) {
    const { x, y } = boxPosition(grid, index);
    return { x: x + grid.cell / 2, y: y + grid.cell / 2 };
  }

  function drawBoxNumber(ctx, index, x, y, bgColorIndex) {
    if (!numbersVisible()) return;
    text(ctx, String(index + 1), x + Math.floor(grid.cell / 2), y + Math.floor(grid.cell / 2) - 3, {
      color: textColorFor(bgColorIndex),
      size: 'small',
      align: 'center',
    });
  }

  function rebuildStatic() {
    staticCtx.clearRect(region.x, region.y, region.w, region.h);
    rect(staticCtx, region.x, region.y, region.w, region.h, C.BG_DEEP);
    rect(staticCtx, region.x, region.y, floorWidth, region.h, C.BG_DARK);
    dither(
      staticCtx, region.x, roomY - 4, floorWidth, fieldSize + 8,
      C.BROWN_DARK, C.BROWN, 12
    );
    sprite(staticCtx, 'door', doorX, doorY, { frame: 0, w: DOOR_W, h: DOOR_H });
    rectOutline(staticCtx, roomX - 2, roomY - 2, fieldSize + 4, fieldSize + 4, C.GRAY_DARK);

    for (const i of allIndices) {
      const { x, y } = boxPosition(grid, i);
      rect(staticCtx, x, y, grid.cell, grid.cell, ROLE.BOX_CLOSED);
      rectOutline(staticCtx, x, y, grid.cell, grid.cell, ROLE.BOX_CLOSED_EDGE);
      drawBoxNumber(staticCtx, i, x, y, ROLE.BOX_CLOSED);
    }

    staticBuildCount++;
  }

  rebuildStatic();

  function applyStep(step) {
    switch (step.type) {
      case 'enter':
        state.currentPrisoner = step.prisoner;
        state.currentBox = -1;
        state.attempt = 0;
        state.openedThisTurn.clear();
        state.chain = [];
        state.outcome = null;
        state.boxState.fill(ST_CLOSED);
        state.justOpenedBox = -1;
        state.phase = 'enter';
        break;

      case 'open':
        if (state.currentBox !== -1 && state.boxState[state.currentBox] !== ST_FOUND) {
          state.boxState[state.currentBox] = ST_VISITED;
        }
        state.currentBox = step.box;
        state.attempt = step.attempt;
        state.boxState[step.box] = ST_CURRENT;
        state.openedThisTurn.add(step.box);
        state.chain.push(step.box);
        if (state.chain.length > CHAIN_LENGTH) state.chain.shift();
        state.justOpenedBox = step.box;
        state.phase = 'opening';
        break;

      case 'found':
        if (state.currentBox !== -1) state.boxState[state.currentBox] = ST_FOUND;
        state.outcome = 'found';
        state.survivedCount++;
        state.phase = 'found';
        break;

      case 'fail':
        if (state.currentBox !== -1) state.boxState[state.currentBox] = ST_VISITED;
        state.outcome = 'fail';
        state.phase = 'fail';
        break;

      case 'leave':
        state.phase = 'leave';
        state.currentBox = -1;
        break;

      case 'end':
        state.phase = 'idle';
        break;

      default:
        break;
    }
  }

  function drawBox(ctx, index, alpha) {
    const { x, y } = boxPosition(grid, index);
    const cell = grid.cell;
    const st = state.boxState[index];

    let fill = ROLE.BOX_CLOSED;
    let border = ROLE.BOX_CLOSED_EDGE;

    if (showCycles) {
      const len = decomposition.cycleLenOf[index];
      fill = len > k ? C.RED : CYCLE_PALETTE[decomposition.cycleIdOf[index] % CYCLE_PALETTE.length];
      border = C.BLACK;
    } else if (state.phase === 'fail') {
      const blinkOn = reducedMotion ? true : Math.floor(alpha * 4) % 2 === 0;
      fill = blinkOn ? C.RED : ROLE.BOX_CLOSED;
      border = ROLE.BOX_CLOSED_EDGE;
    } else if (st === ST_CURRENT) {
      const opening = index === state.justOpenedBox && !reducedMotion
        ? Math.min(2, Math.floor(alpha * 3))
        : 2;
      fill = opening < 2 ? ROLE.BOX_CLOSED : ROLE.BOX_OPEN;
      border = reducedMotion || Math.floor(alpha * 2) % 2 === 0 ? C.YELLOW : ROLE.BOX_CLOSED_EDGE;
    } else if (st === ST_VISITED) {
      fill = ROLE.BOX_VISITED;
      border = C.CYAN_DARK;
    } else if (st === ST_FOUND) {
      const flashOn = reducedMotion || alpha < 0.85;
      fill = flashOn ? ROLE.BOX_TARGET : ROLE.BOX_VISITED;
      border = C.GREEN_DARK;
    }

    rect(ctx, x, y, cell, cell, fill);
    rectOutline(ctx, x, y, cell, cell, border);
    drawBoxNumber(ctx, index, x, y, fill);
  }

  function drawOrthogonalLine(ctx, fromIdx, toIdx, colorIndex) {
    const a = boxCenter(fromIdx);
    const b = boxCenter(toIdx);
    const ax = Math.round(a.x);
    const ay = Math.round(a.y);
    const bx = Math.round(b.x);
    const by = Math.round(b.y);
    hline(ctx, Math.min(ax, bx), ay, Math.abs(bx - ax) + 1, colorIndex);
    vline(ctx, bx, Math.min(ay, by), Math.abs(by - ay) + 1, colorIndex);
  }

  function drawChain(ctx) {
    const chain = state.chain;
    for (let i = 1; i < chain.length; i++) {
      const isNewest = i === chain.length - 1;
      const colorIndex = showCycles
        ? CYCLE_PALETTE[decomposition.cycleIdOf[chain[i]] % CYCLE_PALETTE.length]
        : (isNewest ? C.CYAN : C.CYAN_DARK);
      drawOrthogonalLine(ctx, chain[i - 1], chain[i], colorIndex);
    }
  }

  function drawPrisoner(ctx, alpha) {
    if (state.phase === 'idle') return;

    let spriteId;
    let frame = 0;
    let anchorX;
    let anchorY;

    if (state.phase === 'enter' || state.phase === 'leave') {
      anchorX = doorX + DOOR_W / 2;
      anchorY = doorY + DOOR_H - 4;
      spriteId = reducedMotion ? 'prisoner-idle' : 'prisoner-walk';
      frame = reducedMotion ? 0 : Math.floor(alpha * 4) % 4;
    } else if (state.currentBox !== -1) {
      const { x, y } = boxPosition(grid, state.currentBox);
      anchorX = x + grid.cell / 2;
      anchorY = y + grid.cell + 2;

      if (state.phase === 'found') {
        spriteId = 'prisoner-happy';
        frame = reducedMotion ? 0 : Math.floor(alpha * 2) % 2;
      } else if (state.phase === 'fail') {
        spriteId = 'prisoner-sad';
      } else if (state.currentBox === state.justOpenedBox && !reducedMotion && alpha < 0.4) {
        spriteId = 'prisoner-walk';
        frame = Math.floor(alpha * 10) % 4;
      } else {
        spriteId = 'prisoner-idle';
        frame = reducedMotion ? 0 : Math.floor(alpha * 2) % 2;
      }
    } else {
      return;
    }

    const size = spriteSize(spriteId);
    sprite(ctx, spriteId, Math.round(anchorX - size.w / 2), Math.round(anchorY - size.h), { frame });
  }

  function drawFoundEffect(ctx, alpha) {
    if (reducedMotion || state.phase !== 'found' || state.currentBox === -1) return;
    const center = boxCenter(state.currentBox);
    const frame = Math.min(3, Math.floor(alpha * 4));
    const offsets = [[-10, -12], [10, -12], [-10, 6], [10, 6]];
    offsets.forEach(([dx, dy], i) => {
      sprite(ctx, 'star', Math.round(center.x + dx) - 4, Math.round(center.y + dy) - 4, { frame: (frame + i) % 4 });
    });
  }

  function render(alpha) {
    const a = Math.max(0, Math.min(1, alpha));
    state.animTimer = a;
    const ctx = screen.ctx;

    ctx.drawImage(staticCanvas, 0, 0);

    const boxesToDraw = showCycles || state.phase === 'fail' ? allIndices : state.openedThisTurn;
    for (const index of boxesToDraw) drawBox(ctx, index, a);

    drawChain(ctx);
    drawPrisoner(ctx, a);
    drawFoundEffect(ctx, a);
  }

  return {
    applyStep,
    render,
    setShowCycles(value) {
      showCycles = !!value;
    },
    setShowNumbers(value) {
      showNumbers = !!value;
      rebuildStatic();
    },
    rebuildStatic,
    hitTest(x, y) {
      return hitTestGrid(grid, n, x, y);
    },
    reset() {
      state = initialState();
    },
    getStaticBuildCount() {
      return staticBuildCount;
    },
    getSnapshot() {
      return {
        currentPrisoner: state.currentPrisoner,
        currentBox: state.currentBox,
        attempt: state.attempt,
        chainLength: state.chain.length,
        survivedCount: state.survivedCount,
        outcome: state.outcome,
        phase: state.phase,
      };
    },
  };
}
