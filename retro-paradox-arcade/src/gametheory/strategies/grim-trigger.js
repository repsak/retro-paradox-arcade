// docs/07_gametheory_strategies.md §7.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'grim-trigger',
  nameKey: 'gt.strategy.grim-trigger.name',
  descKey: 'gt.strategy.grim-trigger.desc',
  shortLabel: 'GRIM',
  nice: true,
  retaliatory: true,
  forgiving: false,
  clear: true,
  stochastic: false,

  init() {
    return { triggered: false };
  },

  play(ctx, st) {
    if (ctx.round > 0 && ctx.opponent[ctx.opponent.length - 1] === 'D') {
      st.triggered = true;
    }
    return st.triggered ? 'D' : 'C';
  },
};
