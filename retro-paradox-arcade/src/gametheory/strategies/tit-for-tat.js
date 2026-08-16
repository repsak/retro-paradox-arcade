// docs/07_gametheory_strategies.md §3.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'tit-for-tat',
  nameKey: 'gt.strategy.tit-for-tat.name',
  descKey: 'gt.strategy.tit-for-tat.desc',
  shortLabel: 'TFT',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: true,
  stochastic: false,

  play(ctx) {
    if (ctx.round === 0) return 'C';
    return ctx.opponent[ctx.opponent.length - 1];
  },
};
