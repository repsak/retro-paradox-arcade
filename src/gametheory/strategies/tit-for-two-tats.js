// docs/07_gametheory_strategies.md §5.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'tit-for-two-tats',
  nameKey: 'gt.strategy.tit-for-two-tats.name',
  descKey: 'gt.strategy.tit-for-two-tats.desc',
  shortLabel: 'TF2T',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: true,
  stochastic: false,

  play(ctx) {
    if (ctx.round < 2) return 'C';
    const opp = ctx.opponent;
    const last = opp[opp.length - 1];
    const prev = opp[opp.length - 2];
    if (last === 'D' && prev === 'D') return 'D';
    return 'C';
  },
};
