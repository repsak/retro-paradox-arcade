// Не обращается к DOM — работает и в основном потоке, и в Web Worker.
//
// docs/06_gametheory_domain.md §1.2.

export const DEFAULT_PAYOFF = { T: 5, R: 3, P: 1, S: 0 };

/**
 * @param {{T:number,R:number,P:number,S:number}} payoff
 * @returns {{valid: boolean, errors: string[]}}
 */
export function validatePayoff(payoff) {
  const { T, R, P, S } = payoff;
  const errors = [];

  if (!(T > R && R > P && P > S)) {
    errors.push('error.payoff.order');
  }
  if (!(2 * R > T + S)) {
    errors.push('error.payoff.convexity');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * @param {'C'|'D'} moveA
 * @param {'C'|'D'} moveB
 * @param {{T:number,R:number,P:number,S:number}} payoff
 * @returns {[number, number]}
 */
export function score(moveA, moveB, payoff) {
  if (moveA === 'C' && moveB === 'C') return [payoff.R, payoff.R];
  if (moveA === 'C' && moveB === 'D') return [payoff.S, payoff.T];
  if (moveA === 'D' && moveB === 'C') return [payoff.T, payoff.S];
  return [payoff.P, payoff.P];
}
