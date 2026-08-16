// docs/07_gametheory_strategies.md §4.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'suspicious-tft',
  nameKey: 'gt.strategy.suspicious-tft.name',
  descKey: 'gt.strategy.suspicious-tft.desc',
  shortLabel: 'STFT',
  nice: false,
  retaliatory: true,
  forgiving: true,
  clear: true,
  stochastic: false,

  play(ctx) {
    if (ctx.round === 0) return 'D';
    return ctx.opponent[ctx.opponent.length - 1];
  },
};
