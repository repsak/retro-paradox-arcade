// docs/07_gametheory_strategies.md §11.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'joss',
  nameKey: 'gt.strategy.joss.name',
  descKey: 'gt.strategy.joss.desc',
  shortLabel: 'JOSS',
  nice: false,
  retaliatory: true,
  forgiving: true,
  clear: false,
  stochastic: true,
  params: { sneakiness: 0.1 },

  play(ctx, st, params) {
    const m = ctx.round === 0 ? 'C' : ctx.opponent[ctx.opponent.length - 1];
    if (m === 'C' && ctx.rng() < params.sneakiness) return 'D';
    return m;
  },
};
