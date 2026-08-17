// docs/07_gametheory_strategies.md §13.
//
// Разведка боем: D, C, C. Если соперник простил оба мирных раунда после
// провокации (не ударил в ответ ни разу), считаем его безответным и
// переходим в постоянное D. Иначе играем TFT.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'prober',
  nameKey: 'gt.strategy.prober.name',
  descKey: 'gt.strategy.prober.desc',
  shortLabel: 'PROB',
  nice: false,
  retaliatory: true,
  forgiving: false,
  clear: false,
  stochastic: false,

  init() {
    return { exploit: null };
  },

  play(ctx, st) {
    if (ctx.round === 0) return 'D';
    if (ctx.round === 1) return 'C';
    if (ctx.round === 2) return 'C';
    if (ctx.round === 3) {
      st.exploit = ctx.opponent[1] === 'C' && ctx.opponent[2] === 'C';
    }
    return st.exploit ? 'D' : ctx.opponent[ctx.opponent.length - 1];
  },
};
