// docs/07_gametheory_strategies.md §15.
//
// Первый ход: история пуста, 0 >= 0 → C (презумпция невиновности).

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'soft-majority',
  nameKey: 'gt.strategy.soft-majority.name',
  descKey: 'gt.strategy.soft-majority.desc',
  shortLabel: 'SMAJ',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: true,
  stochastic: false,

  play(ctx) {
    let c = 0;
    let d = 0;
    for (const move of ctx.opponent) {
      if (move === 'C') c++;
      else d++;
    }
    return c >= d ? 'C' : 'D';
  },
};
