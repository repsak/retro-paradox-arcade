// Работает и в основном потоке, и в Web Worker: не обращается к document/window.
//
// docs/07_gametheory_strategies.md.

/**
 * @typedef {Object} StrategyDescriptor
 * @property {string}  id
 * @property {string}  nameKey        ключ i18n, напр. 'gt.strategy.tit-for-tat.name'
 * @property {string}  descKey
 * @property {string}  shortLabel     3–5 символов для тепловой карты: 'TFT', 'ALLD'
 * @property {boolean} nice           никогда не предаёт первой
 * @property {boolean} retaliatory    отвечает на предательство
 * @property {boolean} forgiving      возвращается к кооперации
 * @property {boolean} clear          поведение легко распознаётся соперником
 * @property {boolean} stochastic     использует rng
 * @property {Object}  [params]       настраиваемые параметры со значениями по умолчанию
 * @property {function(): Object} [init]
 * @property {function(import('../match.js').MoveContext, Object, Object=): ('C'|'D')} play
 */

import alwaysCooperate from './always-cooperate.js';
import alwaysDefect from './always-defect.js';
import titForTat from './tit-for-tat.js';
import suspiciousTft from './suspicious-tft.js';
import titForTwoTats from './tit-for-two-tats.js';
import twoTitsForTat from './two-tits-for-tat.js';
import grimTrigger from './grim-trigger.js';
import pavlov from './pavlov.js';
import generousTft from './generous-tft.js';
import random from './random.js';
import joss from './joss.js';
import tester from './tester.js';
import prober from './prober.js';
import gradual from './gradual.js';
import softMajority from './soft-majority.js';
import hardMajority from './hard-majority.js';

// Порядок — как в docs/07_gametheory_strategies.md §17.
export const STRATEGIES = [
  alwaysCooperate,
  alwaysDefect,
  titForTat,
  suspiciousTft,
  titForTwoTats,
  twoTitsForTat,
  grimTrigger,
  pavlov,
  generousTft,
  random,
  joss,
  tester,
  prober,
  gradual,
  softMajority,
  hardMajority,
];

export function getStrategy(id) {
  const found = STRATEGIES.find((s) => s.id === id);
  if (!found) throw new Error(`Неизвестная стратегия теории игр: ${id}`);
  return found;
}

// Кнопка «только классика» — участники первого турнира Аксельрода (§18).
export const CLASSIC_SET = [
  'always-cooperate',
  'always-defect',
  'tit-for-tat',
  'grim-trigger',
  'random',
  'joss',
];

export const DEFAULT_PARTICIPANTS = STRATEGIES.map((s) => s.id);

// Снимок «родных» 16 стратегий ДО регистрации любых пользовательских —
// используется распознаванием эквивалентности в custom-strategy.js, чтобы
// пользовательский автомат никогда не сравнивался с другим пользовательским.
export const BUILTIN_STRATEGIES = STRATEGIES.slice();

// Пользовательские стратегии (STAGE_20) регистрируются мутацией STRATEGIES:
// все места, читающие STRATEGIES внутри mount()/при построении списков
// (турнир, дуэль, эволюция), подхватывают их без единой правки в этих файлах.
const customStrategies = [];

export function registerCustomStrategy(descriptor) {
  unregisterCustomStrategy(descriptor.id);
  customStrategies.push(descriptor);
  STRATEGIES.push(descriptor);
}

export function unregisterCustomStrategy(id) {
  const idx = STRATEGIES.findIndex((s) => s.id === id && s.custom);
  if (idx !== -1) STRATEGIES.splice(idx, 1);
  const cidx = customStrategies.findIndex((s) => s.id === id);
  if (cidx !== -1) customStrategies.splice(cidx, 1);
}

export function getCustomStrategies() {
  return customStrategies.slice();
}
