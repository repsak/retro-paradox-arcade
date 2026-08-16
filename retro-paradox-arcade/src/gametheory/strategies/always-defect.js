// docs/07_gametheory_strategies.md §2.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'always-defect',
  nameKey: 'gt.strategy.always-defect.name',
  descKey: 'gt.strategy.always-defect.desc',
  shortLabel: 'ALLD',
  nice: false,
  retaliatory: true,
  forgiving: false,
  clear: true,
  stochastic: false,

  play() {
    return 'D';
  },
};
