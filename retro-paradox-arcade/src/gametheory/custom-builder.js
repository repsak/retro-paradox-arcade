// Вкладка «Конструктор» экрана «Теория игр» (docs/stages/STAGE_20.md, stretch).
// Смонтирована не напрямую роутером, а экраном-обёрткой `gametheory/screen.js`
// в контейнер активной вкладки — как duel-screen.js/tournament-screen.js.
//
// Стартовое состояние UI фиксировано на S0 (упрощение относительно общей
// модели custom-strategy.js, где старт — произвольный индекс): все пресеты
// и мокап STAGE_20.md используют start=0, отдельный селектор старта не
// добавляет пользе конструктора, только сложность.

import { Screen } from '../gfx/screen.js';
import { rect, rectOutline, text as drawText } from '../gfx/draw.js';
import { C, ROLE, hex } from '../gfx/palette.js';
import {
  validateAutomaton, validateName, computeFlags, findUnreachableStates,
  recognizeMatch, customStrategyToDescriptor, PRESETS, MIN_STATES, MAX_STATES, MAX_NAME_LENGTH,
} from './custom-strategy.js';
import { registerCustomStrategy, unregisterCustomStrategy, getStrategy } from './strategies/index.js';
import { loadCustomStrategies, saveCustomStrategies, MAX_CUSTOM_STRATEGIES } from '../core/storage.js';
import {
  createTextField, createSegmented, createSelect, createButton,
} from '../ui/controls.js';

export const id = 'gametheory-custom';

const DRAFT_ID = 'custom:draft';
const PRESET_ORDER = ['ALLC', 'ALLD', 'TFT', 'GRIM', 'TF2T', 'PAVLOV'];

let ctxRef = null;
let wrap = null;

let titleEl = null;
let nameField = null;
let countControl = null;
let presetsLabel = null;
let presetButtons = [];
let statesHost = null;
let stateEditors = []; // { wrap, moveCtl, cSelect, dSelect, titleEl, moveLabelEl, cLabelEl, dLabelEl }

let diagramTitleEl = null;
let diagramCanvas = null;
let diagramScreen = null;

let flagsEl = null;
let equivalenceEl = null;
let pavlovNoteEl = null;
let warningEl = null;
let nameErrorEl = null;

let testDuelBtn = null;
let addTournamentBtn = null;
let saveBtn = null;
let newBtn = null;

let savedTitleEl = null;
let savedListEl = null;

let editingId = null; // id сохранённой стратегии, если сейчас редактируем её; иначе null
let draft = null; // { name, states: [...], start: 0 }
let savedList = []; // [{id, name, definition}]

function t(key, params) {
  return ctxRef?.i18n?.t(key, params) ?? key;
}

// ---------------------------------------------------------------------------
// Черновик
// ---------------------------------------------------------------------------

function clampTransition(v, n) {
  return Math.max(0, Math.min(n - 1, v));
}

function makeDefaultDraft() {
  return { name: '', states: PRESETS.TFT.states.map((s) => ({ ...s })), start: 0 };
}

function currentDefinition() {
  return { states: draft.states, start: draft.start };
}

function existingNames() {
  return savedList.filter((s) => s.id !== editingId).map((s) => s.name);
}

// ---------------------------------------------------------------------------
// Диаграмма автомата
// ---------------------------------------------------------------------------

function pixelLine(ctx, x0, y0, x1, y1, colorIndex) {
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
  for (;;) {
    ctx.fillRect(x, y, 1, 1);
    if (x === ex && y === ey) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function pixelArrowhead(ctx, x, y, dirX, dirY, colorIndex, size = 5) {
  const nx = -dirY;
  const ny = dirX;
  const backX = x - dirX * size;
  const backY = y - dirY * size;
  ctx.fillStyle = hex(colorIndex);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(backX + (nx * size) / 2, backY + (ny * size) / 2);
  ctx.lineTo(backX - (nx * size) / 2, backY - (ny * size) / 2);
  ctx.closePath();
  ctx.fill();
}

const NODE_R = 11;

function drawSelfLoop(ctx, cx, cy, colorIndex, above) {
  const nearY = above ? cy - NODE_R : cy + NODE_R;
  const farY = above ? nearY - 9 : nearY + 9;
  pixelLine(ctx, cx - 7, nearY, cx - 7, farY, colorIndex);
  pixelLine(ctx, cx - 7, farY, cx + 7, farY, colorIndex);
  pixelLine(ctx, cx + 7, farY, cx + 7, nearY, colorIndex);
  pixelArrowhead(ctx, cx + 7, nearY, 0, above ? 1 : -1, colorIndex, 5);
}

function drawEdge(ctx, xs, rowY, fromIdx, toIdx, colorIndex, lane) {
  if (fromIdx === toIdx) {
    drawSelfLoop(ctx, xs[fromIdx], rowY, colorIndex, lane < 0);
    return;
  }
  const y = rowY + lane;
  const dir = xs[toIdx] > xs[fromIdx] ? 1 : -1;
  const startX = xs[fromIdx] + dir * (NODE_R + 1);
  const endX = xs[toIdx] - dir * (NODE_R + 1);
  pixelLine(ctx, startX, y, endX, y, colorIndex);
  pixelArrowhead(ctx, endX, y, dir, 0, colorIndex, 5);
}

function drawDiagram() {
  if (!diagramScreen) return;
  const screen = diagramScreen;
  screen.clear(C.BG_DARK);

  const n = draft.states.length;
  const margin = 34;
  const rowY = Math.round(screen.height / 2) + 4;
  const step = n > 1 ? (screen.width - 2 * margin) / (n - 1) : 0;
  const xs = Array.from({ length: n }, (_, i) => Math.round(margin + i * step));

  for (let i = 0; i < n; i++) {
    const s = draft.states[i];
    drawEdge(screen.ctx, xs, rowY, i, s.onC, ROLE.COOPERATE, -6);
    drawEdge(screen.ctx, xs, rowY, i, s.onD, ROLE.DEFECT, 6);
  }

  for (let i = 0; i < n; i++) {
    const x = xs[i];
    const s = draft.states[i];
    const isStart = i === draft.start;
    rect(screen.ctx, x - NODE_R, rowY - NODE_R, NODE_R * 2, NODE_R * 2, C.BG_PANEL_HI);
    rectOutline(screen.ctx, x - NODE_R, rowY - NODE_R, NODE_R * 2, NODE_R * 2, isStart ? C.YELLOW : C.GRAY_LIGHT);
    drawText(screen.ctx, s.move, x, rowY - 4, {
      size: 'small', align: 'center', color: s.move === 'C' ? ROLE.COOPERATE : ROLE.DEFECT,
    });
    drawText(screen.ctx, `S${i}`, x, rowY - NODE_R - 21, { size: 'small', align: 'center', color: C.GRAY_LIGHT });
    if (isStart) {
      drawText(screen.ctx, t('gt.custom.start-badge'), x, rowY + NODE_R + 16, {
        size: 'small', align: 'center', color: C.YELLOW,
      });
    }
  }
}

// ---------------------------------------------------------------------------
// Пересчёт производных величин (флаги, эквивалентность, предупреждения)
// ---------------------------------------------------------------------------

function refreshComputed() {
  const def = currentDefinition();
  const automatonValidity = validateAutomaton(def);

  drawDiagram();

  if (flagsEl) {
    if (automatonValidity.valid) {
      const flags = computeFlags(def);
      flagsEl.innerHTML = '';
      for (const [flag, key] of [
        ['nice', 'gt.custom.flag.nice'], ['retaliatory', 'gt.custom.flag.retaliatory'],
        ['forgiving', 'gt.custom.flag.forgiving'], ['clear', 'gt.custom.flag.clear'],
      ]) {
        const span = document.createElement('span');
        span.className = flags[flag] ? 'gametheory-custom__flag-ok' : 'gametheory-custom__flag-bad';
        span.textContent = `${flags[flag] ? '✓' : '✗'} ${t(key)}`;
        flagsEl.appendChild(span);
      }
    } else {
      flagsEl.innerHTML = '';
    }
  }

  if (equivalenceEl) {
    const matchId = automatonValidity.valid ? recognizeMatch(def) : null;
    if (matchId) {
      equivalenceEl.hidden = false;
      equivalenceEl.textContent = t('gt.custom.equivalence', { name: t(getStrategy(matchId).nameKey) });
    } else {
      equivalenceEl.hidden = true;
    }
  }

  if (warningEl) {
    const unreachable = automatonValidity.valid ? findUnreachableStates(def) : [];
    if (unreachable.length > 0) {
      warningEl.hidden = false;
      warningEl.textContent = t('gt.custom.unreachable-warning', { states: unreachable.map((i) => `S${i}`).join(', ') });
    } else {
      warningEl.hidden = true;
    }
  }

  for (const editor of stateEditors) {
    editor.wrap.classList.toggle(
      'gametheory-custom__state--unreachable',
      automatonValidity.valid && findUnreachableStates(def).includes(editor.index),
    );
  }

  const nameValidity = validateName(draft.name, existingNames());
  const canAct = automatonValidity.valid && nameValidity.valid;
  testDuelBtn?.setDisabled(!canAct);
  addTournamentBtn?.setDisabled(!canAct);
  saveBtn?.setDisabled(!canAct || (!editingId && savedList.length >= MAX_CUSTOM_STRATEGIES));

  if (nameErrorEl) {
    if (draft.name.trim().length === 0) {
      nameErrorEl.hidden = true;
    } else if (!nameValidity.valid) {
      nameErrorEl.hidden = false;
      nameErrorEl.textContent = t(nameValidity.errors[0]);
    } else {
      nameErrorEl.hidden = true;
    }
  }
}

// ---------------------------------------------------------------------------
// Редактор состояний
// ---------------------------------------------------------------------------

function stateLabelOptions() {
  return draft.states.map((_, i) => ({ value: String(i), label: `S${i}` }));
}

function rebuildStateEditors() {
  statesHost.innerHTML = '';
  stateEditors = [];

  draft.states.forEach((s, i) => {
    const card = document.createElement('div');
    card.className = 'pixel-panel gametheory-custom__state';
    statesHost.appendChild(card);

    const head = document.createElement('div');
    head.className = 'pixel-panel__title gametheory-custom__state-title';
    head.textContent = i === draft.start ? `S${i} (${t('gt.custom.start-badge')})` : `S${i}`;
    card.appendChild(head);

    const moveCtl = createSegmented(card, {
      label: t('gt.custom.move-label'),
      options: [{ value: 'C', label: 'C' }, { value: 'D', label: 'D' }],
      value: s.move,
      onChange: (v) => { draft.states[i].move = v; refreshComputed(); },
    });

    const cSelect = createSelect(card, {
      label: t('gt.custom.on-c'),
      options: stateLabelOptions(),
      value: String(s.onC),
      onChange: (v) => { draft.states[i].onC = Number(v); refreshComputed(); },
    });

    const dSelect = createSelect(card, {
      label: t('gt.custom.on-d'),
      options: stateLabelOptions(),
      value: String(s.onD),
      onChange: (v) => { draft.states[i].onD = Number(v); refreshComputed(); },
    });

    stateEditors.push({ index: i, wrap: card, titleEl: head, moveCtl, cSelect, dSelect });
  });

  refreshComputed();
}

function setStatesCount(n) {
  const prev = draft.states;
  const next = [];
  for (let i = 0; i < n; i++) {
    next.push(prev[i] ? { ...prev[i] } : { move: 'C', onC: i, onD: i });
  }
  for (const s of next) {
    s.onC = clampTransition(s.onC, n);
    s.onD = clampTransition(s.onD, n);
  }
  draft.states = next;
  draft.start = clampTransition(draft.start, n);
  rebuildStateEditors();
}

function loadDefinitionIntoDraft(name, definition, loadedId) {
  editingId = loadedId ?? null;
  draft = { name, states: definition.states.map((s) => ({ ...s })), start: definition.start };
  nameField.setValue(name);
  countControl.setValue(String(draft.states.length));
  rebuildStateEditors();
}

function loadPreset(presetKey) {
  loadDefinitionIntoDraft(draft.name, PRESETS[presetKey], editingId);
}

// ---------------------------------------------------------------------------
// Сохранённые стратегии
// ---------------------------------------------------------------------------

function persistSavedList() {
  saveCustomStrategies(savedList);
}

function renderSavedList() {
  savedListEl.innerHTML = '';
  if (savedList.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'gametheory-custom__saved-empty';
    empty.textContent = t('gt.custom.empty-saved');
    savedListEl.appendChild(empty);
    return;
  }

  for (const s of savedList) {
    const row = document.createElement('div');
    row.className = 'gametheory-custom__saved-row';

    const nameEl = document.createElement('span');
    nameEl.className = 'gametheory-custom__saved-name';
    nameEl.textContent = s.name;
    row.appendChild(nameEl);

    createButton(row, { label: t('gt.custom.load'), onClick: () => loadDefinitionIntoDraft(s.name, s.definition, s.id) });
    createButton(row, {
      label: t('gt.custom.delete'),
      variant: 'danger',
      onClick: () => {
        unregisterCustomStrategy(s.id);
        savedList = savedList.filter((x) => x.id !== s.id);
        persistSavedList();
        if (editingId === s.id) {
          editingId = null;
        }
        renderSavedList();
        refreshComputed();
      },
    });

    savedListEl.appendChild(row);
  }
}

function generateId() {
  return `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function saveDraft() {
  const def = currentDefinition();
  if (!validateAutomaton(def).valid || !validateName(draft.name, existingNames()).valid) return;

  const saveId = editingId ?? generateId();
  const entry = { id: saveId, name: draft.name.trim(), definition: def };

  savedList = savedList.filter((s) => s.id !== saveId);
  savedList.push(entry);
  persistSavedList();

  const descriptor = customStrategyToDescriptor(def, { id: saveId, name: entry.name });
  registerCustomStrategy(descriptor);
  ctxRef.i18n.setKey(descriptor.nameKey, entry.name);

  editingId = saveId;
  renderSavedList();
  refreshComputed();
}

// Если черновик уже сохранён (editingId задан), переиспользует тот же id —
// иначе тест в дуэли/турнире плодил бы дубль рядом с сохранённой стратегией
// под отдельным id 'custom:draft'.
function registerDraftProbe() {
  const def = currentDefinition();
  const name = draft.name.trim() || t('gt.custom.default-name');
  const descriptor = customStrategyToDescriptor(def, { id: editingId ?? DRAFT_ID, name });
  registerCustomStrategy(descriptor);
  ctxRef.i18n.setKey(descriptor.nameKey, name);
  return descriptor;
}

function testInDuel() {
  const descriptor = registerDraftProbe();
  const currentA = ctxRef.store.get('gDuelA');
  ctxRef.store.set('gDuelA', descriptor.id);
  if (ctxRef.store.get('gDuelB') === descriptor.id || currentA === descriptor.id) {
    ctxRef.store.set('gDuelB', 'always-defect');
  }
  ctxRef.store.set('gTab', 'duel');
}

function addToTournament() {
  const descriptor = registerDraftProbe();
  const participants = ctxRef.store.get('gParticipants');
  if (!participants.includes(descriptor.id)) {
    ctxRef.store.set('gParticipants', [...participants, descriptor.id]);
  }
  ctxRef.store.set('gTab', 'tournament');
}

// ---------------------------------------------------------------------------
// ScreenModule
// ---------------------------------------------------------------------------

export function mount(container, ctx) {
  ctxRef = ctx;
  editingId = null;
  draft = makeDefaultDraft();
  savedList = loadCustomStrategies();

  wrap = document.createElement('div');
  wrap.className = 'gametheory-custom';
  container.appendChild(wrap);

  const editorPanel = document.createElement('div');
  editorPanel.className = 'pixel-panel gametheory-custom__editor';
  wrap.appendChild(editorPanel);

  titleEl = document.createElement('div');
  titleEl.className = 'pixel-panel__title';
  titleEl.textContent = t('gt.custom.title');
  editorPanel.appendChild(titleEl);

  const headRow = document.createElement('div');
  headRow.className = 'gametheory-custom__head-row';
  editorPanel.appendChild(headRow);

  nameField = createTextField(headRow, {
    label: t('gt.custom.name-label'), value: draft.name, maxLength: MAX_NAME_LENGTH,
    onChange: (v) => { draft.name = v; refreshComputed(); },
  });
  nameErrorEl = document.createElement('div');
  nameErrorEl.className = 'gametheory-custom__name-error';
  nameErrorEl.hidden = true;
  headRow.appendChild(nameErrorEl);

  countControl = createSegmented(headRow, {
    label: t('gt.custom.states-count'),
    options: Array.from({ length: MAX_STATES - MIN_STATES + 1 }, (_, i) => String(MIN_STATES + i)),
    value: String(draft.states.length),
    onChange: (v) => setStatesCount(Number(v)),
  });

  presetsLabel = document.createElement('div');
  presetsLabel.className = 'gametheory-custom__presets-label';
  presetsLabel.textContent = t('gt.custom.presets');
  editorPanel.appendChild(presetsLabel);

  const presetsRow = document.createElement('div');
  presetsRow.className = 'gametheory-custom__presets';
  editorPanel.appendChild(presetsRow);
  presetButtons = PRESET_ORDER.map((key) => ({
    key,
    btn: createButton(presetsRow, { label: key, onClick: () => loadPreset(key) }),
  }));

  statesHost = document.createElement('div');
  statesHost.className = 'gametheory-custom__states';
  editorPanel.appendChild(statesHost);
  rebuildStateEditors();

  const diagramPanel = document.createElement('div');
  diagramPanel.className = 'pixel-panel gametheory-custom__diagram-panel';
  wrap.appendChild(diagramPanel);
  diagramTitleEl = document.createElement('div');
  diagramTitleEl.className = 'pixel-panel__title';
  diagramTitleEl.textContent = t('gt.custom.diagram-title');
  diagramPanel.appendChild(diagramTitleEl);

  const diagramWrap = document.createElement('div');
  diagramWrap.className = 'gametheory-custom__diagram-wrap';
  diagramPanel.appendChild(diagramWrap);
  diagramCanvas = document.createElement('canvas');
  diagramWrap.appendChild(diagramCanvas);
  diagramScreen = new Screen(diagramCanvas, 280, 140);

  flagsEl = document.createElement('div');
  flagsEl.className = 'gametheory-custom__flags';
  diagramPanel.appendChild(flagsEl);

  equivalenceEl = document.createElement('div');
  equivalenceEl.className = 'gametheory-custom__equivalence';
  equivalenceEl.hidden = true;
  diagramPanel.appendChild(equivalenceEl);

  warningEl = document.createElement('div');
  warningEl.className = 'gametheory-custom__warning';
  warningEl.hidden = true;
  diagramPanel.appendChild(warningEl);

  pavlovNoteEl = document.createElement('div');
  pavlovNoteEl.className = 'gametheory-custom__pavlov-note';
  pavlovNoteEl.textContent = t('gt.custom.pavlov-note');
  diagramPanel.appendChild(pavlovNoteEl);

  const actionsRow = document.createElement('div');
  actionsRow.className = 'gametheory-custom__actions';
  diagramPanel.appendChild(actionsRow);
  testDuelBtn = createButton(actionsRow, { label: t('gt.custom.test-duel'), onClick: testInDuel });
  addTournamentBtn = createButton(actionsRow, { label: t('gt.custom.add-tournament'), onClick: addToTournament });
  saveBtn = createButton(actionsRow, { label: t('gt.custom.save'), variant: 'primary', onClick: saveDraft });
  newBtn = createButton(actionsRow, {
    label: t('gt.custom.new'),
    onClick: () => { editingId = null; loadDefinitionIntoDraft('', PRESETS.TFT, null); },
  });

  const savedPanel = document.createElement('div');
  savedPanel.className = 'pixel-panel gametheory-custom__saved-panel';
  wrap.appendChild(savedPanel);
  savedTitleEl = document.createElement('div');
  savedTitleEl.className = 'pixel-panel__title';
  savedTitleEl.textContent = t('gt.custom.saved-title');
  savedPanel.appendChild(savedTitleEl);
  savedListEl = document.createElement('div');
  savedListEl.className = 'gametheory-custom__saved-list';
  savedPanel.appendChild(savedListEl);
  renderSavedList();

  refreshComputed();
}

export function unmount() {
  diagramScreen?.destroy();
  diagramScreen = null;
  diagramCanvas = null;

  wrap?.remove();
  wrap = null;

  ctxRef = null;
  titleEl = null;
  nameField = null;
  countControl = null;
  presetsLabel = null;
  presetButtons = [];
  statesHost = null;
  stateEditors = [];
  diagramTitleEl = null;
  flagsEl = null;
  equivalenceEl = null;
  pavlovNoteEl = null;
  warningEl = null;
  nameErrorEl = null;
  testDuelBtn = null;
  addTournamentBtn = null;
  saveBtn = null;
  newBtn = null;
  savedTitleEl = null;
  savedListEl = null;
}

export function onResize() {
  diagramScreen?.resize();
  drawDiagram();
}

export function onLangChange() {
  if (!ctxRef) return;
  if (titleEl) titleEl.textContent = t('gt.custom.title');
  nameField?.refreshLabels(t('gt.custom.name-label'));
  countControl?.refreshLabels(t('gt.custom.states-count'));
  if (presetsLabel) presetsLabel.textContent = t('gt.custom.presets');
  if (diagramTitleEl) diagramTitleEl.textContent = t('gt.custom.diagram-title');
  if (pavlovNoteEl) pavlovNoteEl.textContent = t('gt.custom.pavlov-note');
  if (savedTitleEl) savedTitleEl.textContent = t('gt.custom.saved-title');
  testDuelBtn?.refreshLabels(t('gt.custom.test-duel'));
  addTournamentBtn?.refreshLabels(t('gt.custom.add-tournament'));
  saveBtn?.refreshLabels(t('gt.custom.save'));
  newBtn?.refreshLabels(t('gt.custom.new'));

  for (const editor of stateEditors) {
    editor.titleEl.textContent = editor.index === draft.start
      ? `S${editor.index} (${t('gt.custom.start-badge')})`
      : `S${editor.index}`;
    editor.moveCtl.refreshLabels(t('gt.custom.move-label'));
    editor.cSelect.refreshLabels(t('gt.custom.on-c'));
    editor.dSelect.refreshLabels(t('gt.custom.on-d'));
  }

  renderSavedList();
  refreshComputed();
}

export default { id, mount, unmount, onResize, onLangChange };
