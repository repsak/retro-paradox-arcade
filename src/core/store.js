// Работает и в основном потоке, и в Web Worker: не обращается к document/window.
//
// Стор хранит только состояние UI и параметров, не результаты симуляции —
// те большие и передаются напрямую между воркером и экраном.

import { DEFAULT_PARTICIPANTS } from '../gametheory/strategies/index.js';

/** Схема из docs/01_architecture.md §3.5; экраны заключённых/теории игр дополняют по мере появления. */
export const DEFAULT_STATE = {
  lang: 'ru',
  sound: false,
  screen: 'hub',

  // заключённые
  pN: 100,
  pK: 50,
  pKAuto: true,
  // Дефолт — наивная: пользователь должен сначала увидеть провал наивного
  // подхода, а не готовый ответ (docs/stages/STAGE_10.md, goal.md).
  pStrategy: 'random-naive',
  pStrategyB: 'random-naive',
  pSeed: '1337',
  pSpeed: 1,
  pMode: 'single',
  // Дефолт 10⁵ — docs/stages/STAGE_11.md, docs/03_ui_ux_screens.md §5.2.
  pRuns: 100000,
  pShowCycles: false,
  pShowNumbers: true,

  // теория игр
  gPayoff: { T: 5, R: 3, P: 1, S: 0 },
  gRounds: 200,
  gRandomLength: false,
  gNoise: 0,
  gRepeats: 5,
  gSelfPlay: true,
  gParticipants: DEFAULT_PARTICIPANTS.slice(),
  gSeed: '1337',
  gTab: 'tournament',
  gDuelA: 'tit-for-tat',
  gDuelB: 'always-defect',
  // Эволюционный режим (STAGE_19): дефолт 200 поколений — docs/stages/STAGE_19.md.
  gGenerations: 200,
  gExtinctionThreshold: 0.001,
  gEvoSharesMode: 'equal', // 'equal' | 'manual'
};

export function createStore(initialState) {
  const state = { ...initialState };
  const keyListeners = new Map(); // key -> Set<fn>
  const allListeners = new Set();

  function get(key) {
    return state[key];
  }

  function set(key, value) {
    if (Object.is(state[key], value)) return;
    state[key] = value;
    keyListeners.get(key)?.forEach((fn) => fn(value, key));
    allListeners.forEach((fn) => fn(state, key));
  }

  function patch(partial) {
    for (const [key, value] of Object.entries(partial)) set(key, value);
  }

  function subscribe(key, fn) {
    if (!keyListeners.has(key)) keyListeners.set(key, new Set());
    keyListeners.get(key).add(fn);
    return () => keyListeners.get(key)?.delete(fn);
  }

  function subscribeAll(fn) {
    allListeners.add(fn);
    return () => allListeners.delete(fn);
  }

  function snapshot() {
    return { ...state };
  }

  return { get, set, patch, subscribe, subscribeAll, snapshot };
}
