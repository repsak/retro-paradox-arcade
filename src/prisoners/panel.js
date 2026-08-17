// DOM-панель управления экрана «100 заключённых», режим «Один прогон»
// (docs/03_ui_ux_screens.md §2.1, §5.2). Панель самодостаточна: пишет
// изменения контролов в store и подписывается на store, чтобы отражать
// внешние изменения (хоткеи, сброс) — экран лишь читает store и не обязан
// знать о деталях виджетов.

import { createSlider, createSelect, createToggle, createSeedInput, createSegmented, createButton } from '../ui/controls.js';
import { STRATEGIES, getStrategy } from './strategies/index.js';
import { formatProbability, isExactFormula } from '../core/math-utils.js';

const N_MIN = 10;
const N_MAX = 200;
const N_STEP = 2;
const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4, 8, 16];
// Дефолт 10⁵ — docs/stages/STAGE_11.md, docs/03_ui_ux_screens.md §5.2.
const RUNS_OPTIONS = [
  { value: 1000, label: '10³' },
  { value: 10000, label: '10⁴' },
  { value: 100000, label: '10⁵' },
  { value: 1000000, label: '10⁶' },
];

// Четыре быстрых пресета «Дуэли» (docs/stages/STAGE_13.md). «Ловушка» —
// ключевой: он отвечает на самое частое неверное понимание решения
// («главное — идти по цепочке», а не начинать с правильного ящика).
const DUEL_PRESETS = [
  { key: 'classic', a: 'random-naive', b: 'cycle-following' },
  { key: 'equivalence', a: 'cycle-following', b: 'cycle-shared-sigma' },
  { key: 'trap', a: 'cycle-following', b: 'cycle-random-start' },
  { key: 'agreement', a: 'fixed-half', b: 'cycle-following' },
];

function clampK(k, n) {
  return Math.max(1, Math.min(n, k));
}

function randomSeed() {
  return Math.random().toString(36).slice(2, 10);
}

function selectEl(control) {
  return control.el.querySelector('select');
}

function updateSelectOptionLabels(control, labels) {
  const select = selectEl(control);
  const current = select.value;
  labels.forEach((label, i) => {
    if (select.options[i]) select.options[i].textContent = label;
  });
  select.value = current;
}

/**
 * @param {HTMLElement} container
 * @param {import('../ui/screen-base.js').AppContext} ctx
 */
export function createPanel(container, ctx) {
  const { store, i18n } = ctx;
  const t = (key, params) => i18n.t(key, params);

  const root = document.createElement('div');
  root.className = 'prisoners-panel';
  container.appendChild(root);

  function section(titleKey) {
    const box = document.createElement('div');
    box.className = 'pixel-panel prisoners-panel__section';
    if (titleKey) {
      const h = document.createElement('div');
      h.className = 'pixel-panel__title';
      h.textContent = t(titleKey);
      h.dataset.i18n = titleKey;
      box.appendChild(h);
    }
    root.appendChild(box);
    return box;
  }

  const modeSection = section('prisoners.panel.mode');
  const modeControl = createSelect(modeSection, {
    label: t('prisoners.panel.mode'),
    options: [
      { value: 'single', label: t('prisoners.panel.mode.single') },
      { value: 'montecarlo', label: t('prisoners.panel.mode.montecarlo') },
      { value: 'duel', label: t('prisoners.panel.mode.duel') },
    ],
    value: store.get('pMode'),
    onChange: (v) => store.set('pMode', v),
  });

  const strategySection = section('common.strategy');
  const strategyControl = createSelect(strategySection, {
    label: t('common.strategy'),
    options: STRATEGIES.map((s) => ({ value: s.id, label: t(s.nameKey) })),
    value: store.get('pStrategy'),
    onChange: (v) => store.set('pStrategy', v),
  });

  const descBox = document.createElement('div');
  descBox.className = 'prisoners-panel__desc';
  strategySection.appendChild(descBox);

  function updateDescription() {
    const strategy = getStrategy(store.get('pStrategy'));
    const n = store.get('pN');
    const k = store.get('pK');

    let probLine;
    if (strategy.probabilityKind === 'zero') {
      probLine = `P = ${formatProbability(0)} (${t('prisoners.desc.proven')})`;
    } else if (strategy.probabilityKind === 'empirical') {
      probLine = t('prisoners.desc.empirical');
    } else {
      const p = strategy.theoreticalProbability(n, k);
      const exact = strategy.reducibleToMaxCycle ? isExactFormula(n, k) : true;
      probLine = `P ≈ ${formatProbability(p)}${exact ? '' : ` — ${t('prisoners.desc.estimate')}`}`;
    }

    descBox.innerHTML = '';
    const desc = document.createElement('p');
    desc.textContent = t(strategy.descKey);
    const prob = document.createElement('p');
    prob.className = 'prisoners-panel__prob';
    prob.textContent = probLine;
    descBox.append(desc, prob);
  }

  // «Стратегия B» и пресеты — только для режима «Дуэль» (docs/stages/STAGE_13.md).
  const strategyBControl = createSelect(strategySection, {
    label: t('prisoners.duel.strategy-b'),
    options: STRATEGIES.map((s) => ({ value: s.id, label: t(s.nameKey) })),
    value: store.get('pStrategyB'),
    onChange: (v) => store.set('pStrategyB', v),
  });

  const presetsSection = section('prisoners.duel.presets');
  const presetButtons = DUEL_PRESETS.map((preset) => createButton(presetsSection, {
    label: t(`prisoners.duel.preset.${preset.key}`),
    onClick: () => {
      store.set('pStrategy', preset.a);
      store.set('pStrategyB', preset.b);
    },
  }));

  const paramsSection = section('prisoners.panel.params');

  const nControl = createSlider(paramsSection, {
    label: t('prisoners.panel.n'),
    min: N_MIN,
    max: N_MAX,
    step: N_STEP,
    value: store.get('pN'),
    onChange: (v) => {
      store.set('pN', v);
      if (store.get('pKAuto')) {
        store.set('pK', clampK(Math.round(v / 2), v));
      } else if (store.get('pK') > v) {
        store.set('pK', v);
      }
    },
  });

  const kAutoControl = createToggle(paramsSection, {
    label: t('prisoners.panel.k-auto'),
    value: store.get('pKAuto'),
    onChange: (v) => {
      store.set('pKAuto', v);
      if (v) store.set('pK', clampK(Math.round(store.get('pN') / 2), store.get('pN')));
    },
  });

  const kControl = createSlider(paramsSection, {
    label: t('prisoners.panel.k'),
    min: 1,
    max: store.get('pN'),
    step: 1,
    value: store.get('pK'),
    onChange: (v) => {
      if (store.get('pKAuto')) store.set('pKAuto', false);
      store.set('pK', v);
    },
  });

  const seedControl = createSeedInput(paramsSection, {
    value: store.get('pSeed'),
    onChange: (v) => store.set('pSeed', v),
    onRandomize: () => {
      const s = randomSeed();
      store.set('pSeed', s);
      return s;
    },
  });

  const speedControl = createSelect(paramsSection, {
    label: t('common.speed'),
    options: SPEED_OPTIONS.map((v) => ({ value: String(v), label: `×${v}` })),
    value: String(store.get('pSpeed')),
    onChange: (v) => store.set('pSpeed', Number(v)),
  });

  const displaySection = section('prisoners.panel.display');

  const cyclesControl = createToggle(displaySection, {
    label: t('common.show-cycles'),
    value: store.get('pShowCycles'),
    onChange: (v) => store.set('pShowCycles', v),
  });

  const numbersControl = createToggle(displaySection, {
    label: t('prisoners.panel.show-numbers'),
    value: store.get('pShowNumbers'),
    onChange: (v) => store.set('pShowNumbers', v),
  });

  const runsSection = section('common.runs');
  const runsControl = createSegmented(runsSection, {
    label: t('common.runs'),
    options: RUNS_OPTIONS.map((o) => ({ value: String(o.value), label: o.label })),
    value: String(store.get('pRuns')),
    onChange: (v) => store.set('pRuns', Number(v)),
  });

  // Скорость/тумблеры показа — для «Одного прогона» и «Дуэли» (обе играют
  // трассу во времени); «Прогонов» — только для Монте-Карло; описание
  // одной стратегии и B-селект/пресеты — по своим режимам
  // (docs/03_ui_ux_screens.md §2.1—2.3).
  function updateModeVisibility(mode) {
    const isSingle = mode === 'single';
    const isDuel = mode === 'duel';
    speedControl.el.style.display = isSingle || isDuel ? '' : 'none';
    displaySection.style.display = isSingle || isDuel ? '' : 'none';
    runsSection.style.display = mode === 'montecarlo' ? '' : 'none';
    descBox.style.display = isDuel ? 'none' : '';
    strategyBControl.el.style.display = isDuel ? '' : 'none';
    presetsSection.style.display = isDuel ? '' : 'none';
    strategyControl.refreshLabels(t(isDuel ? 'prisoners.duel.strategy-a' : 'common.strategy'));
  }

  const unsubs = [
    store.subscribe('pMode', (v) => { modeControl.setValue(v); updateModeVisibility(v); }),
    store.subscribe('pStrategy', (v) => { strategyControl.setValue(v); updateDescription(); }),
    store.subscribe('pStrategyB', (v) => strategyBControl.setValue(v)),
    store.subscribe('pN', (v) => { nControl.setValue(v); kControl.setRange(1, v); updateDescription(); }),
    store.subscribe('pK', (v) => { kControl.setValue(v); updateDescription(); }),
    store.subscribe('pKAuto', (v) => kAutoControl.setValue(v)),
    store.subscribe('pSeed', (v) => seedControl.setValue(v)),
    store.subscribe('pSpeed', (v) => speedControl.setValue(String(v))),
    store.subscribe('pShowCycles', (v) => cyclesControl.setValue(v)),
    store.subscribe('pShowNumbers', (v) => numbersControl.setValue(v)),
    store.subscribe('pRuns', (v) => runsControl.setValue(String(v))),
  ];

  updateDescription();
  updateModeVisibility(store.get('pMode'));

  return {
    setDisabled(disabled) {
      // Блокируются только параметры, требующие пересборки трассы — тумблеры
      // показа и режим применяются «на лету» (docs/03_ui_ux_screens.md §6).
      for (const c of [strategyControl, strategyBControl, nControl, kAutoControl, kControl, seedControl, runsControl]) {
        c.setDisabled(disabled);
      }
      for (const btn of presetButtons) btn.setDisabled(disabled);
    },
    refreshLabels() {
      root.querySelectorAll('[data-i18n]').forEach((el) => {
        el.textContent = t(el.dataset.i18n);
      });
      modeControl.refreshLabels(t('prisoners.panel.mode'));
      updateSelectOptionLabels(modeControl, [
        t('prisoners.panel.mode.single'), t('prisoners.panel.mode.montecarlo'), t('prisoners.panel.mode.duel'),
      ]);
      strategyControl.refreshLabels(t(store.get('pMode') === 'duel' ? 'prisoners.duel.strategy-a' : 'common.strategy'));
      updateSelectOptionLabels(strategyControl, STRATEGIES.map((s) => t(s.nameKey)));
      strategyBControl.refreshLabels(t('prisoners.duel.strategy-b'));
      updateSelectOptionLabels(strategyBControl, STRATEGIES.map((s) => t(s.nameKey)));
      DUEL_PRESETS.forEach((preset, i) => presetButtons[i].refreshLabels(t(`prisoners.duel.preset.${preset.key}`)));
      nControl.refreshLabels(t('prisoners.panel.n'));
      kAutoControl.refreshLabels(t('prisoners.panel.k-auto'));
      kControl.refreshLabels(t('prisoners.panel.k'));
      speedControl.refreshLabels(t('common.speed'));
      cyclesControl.refreshLabels(t('common.show-cycles'));
      numbersControl.refreshLabels(t('prisoners.panel.show-numbers'));
      runsControl.refreshLabels(t('common.runs'));
      updateDescription();
    },
    destroy() {
      unsubs.forEach((fn) => fn());
      root.remove();
    },
  };
}
