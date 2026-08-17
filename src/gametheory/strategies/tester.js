// docs/07_gametheory_strategies.md §12.
//
// Раунд 0 — пробное предательство. Раунд 1 — извинение и фиксация того,
// был ли ответный удар. Раунд 2 — ещё один кооперативный раунд. Далее:
// если соперник ударил в ответ, играем как TFT; если нет — доим
// чередованием D/C.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'tester',
  nameKey: 'gt.strategy.tester.name',
  descKey: 'gt.strategy.tester.desc',
  shortLabel: 'TEST',
  nice: false,
  retaliatory: true,
  forgiving: true,
  clear: false,
  stochastic: false,

  init() {
    return { retaliated: null };
  },

  play(ctx, st) {
    if (ctx.round === 0) return 'D';
    if (ctx.round === 1) {
      st.retaliated = ctx.opponent[0] === 'D';
      return 'C';
    }
    if (ctx.round === 2) return 'C';
    if (st.retaliated) return ctx.opponent[ctx.opponent.length - 1];
    return (ctx.round - 3) % 2 === 0 ? 'D' : 'C';
  },
};
