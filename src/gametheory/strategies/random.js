// docs/07_gametheory_strategies.md §10.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'random',
  nameKey: 'gt.strategy.random.name',
  descKey: 'gt.strategy.random.desc',
  shortLabel: 'RND',
  nice: false,
  retaliatory: false,
  forgiving: false,
  clear: false,
  stochastic: true,
  params: { pCooperate: 0.5 },

  play(ctx, st, params) {
    return ctx.rng() < params.pCooperate ? 'C' : 'D';
  },
};
