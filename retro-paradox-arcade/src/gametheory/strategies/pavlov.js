// docs/07_gametheory_strategies.md §8.
//
// Смотрит на СВОЮ выплату, а не на ход соперника — вычисляется через
// score() с переданной матрицей выплат, а не по захардкоженным парам
// ходов, иначе стратегия сломается при пользовательской матрице.

import { score } from '../payoff.js';

function invert(move) {
  return move === 'C' ? 'D' : 'C';
}

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'pavlov',
  nameKey: 'gt.strategy.pavlov.name',
  descKey: 'gt.strategy.pavlov.desc',
  shortLabel: 'PAV',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: false,
  stochastic: false,

  play(ctx) {
    if (ctx.round === 0) return 'C';
    const my = ctx.own[ctx.own.length - 1];
    const their = ctx.opponent[ctx.opponent.length - 1];
    const [payoff] = score(my, their, ctx.payoff);
    const won = payoff === ctx.payoff.T || payoff === ctx.payoff.R;
    return won ? my : invert(my);
  },
};
