// docs/07_gametheory_strategies.md §16.
//
// Первый ход: история пуста, 0 >= 0 → D (презумпция виновности). Зеркало
// soft-majority — отличие ровно в направлении неравенства.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'hard-majority',
  nameKey: 'gt.strategy.hard-majority.name',
  descKey: 'gt.strategy.hard-majority.desc',
  shortLabel: 'HMAJ',
  nice: false,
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
    return d >= c ? 'D' : 'C';
  },
};
