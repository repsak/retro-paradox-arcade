// docs/07_gametheory_strategies.md §9.
//
// Теоретически оптимальная щедрость при T/R/P/S = 5/3/1/0: g* = 1/3
// (09_math_gametheory.md, шаг 9.4). При g = 0 вырождается в TFT, при g = 1 — в ALLC.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'generous-tft',
  nameKey: 'gt.strategy.generous-tft.name',
  descKey: 'gt.strategy.generous-tft.desc',
  shortLabel: 'GTFT',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: false,
  stochastic: true,
  params: { generosity: 0.1 },

  play(ctx, st, params) {
    if (ctx.round === 0) return 'C';
    const their = ctx.opponent[ctx.opponent.length - 1];
    if (their === 'D') {
      return ctx.rng() < params.generosity ? 'C' : 'D';
    }
    return 'C';
  },
};
