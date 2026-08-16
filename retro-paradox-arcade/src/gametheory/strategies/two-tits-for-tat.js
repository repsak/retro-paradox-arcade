// docs/07_gametheory_strategies.md §6.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'two-tits-for-tat',
  nameKey: 'gt.strategy.two-tits-for-tat.name',
  descKey: 'gt.strategy.two-tits-for-tat.desc',
  shortLabel: 'TTFT',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: true,
  stochastic: false,

  init() {
    return { punish: 0 };
  },

  play(ctx, st) {
    if (ctx.round > 0 && ctx.opponent[ctx.opponent.length - 1] === 'D') {
      st.punish = 2;
    }
    if (st.punish > 0) {
      st.punish--;
      return 'D';
    }
    return 'C';
  },
};
