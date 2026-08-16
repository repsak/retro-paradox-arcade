// docs/07_gametheory_strategies.md §1.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'always-cooperate',
  nameKey: 'gt.strategy.always-cooperate.name',
  descKey: 'gt.strategy.always-cooperate.desc',
  shortLabel: 'ALLC',
  nice: true,
  retaliatory: false,
  forgiving: true,
  clear: true,
  stochastic: false,

  play() {
    return 'C';
  },
};
