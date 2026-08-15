import { randomPermutation, inversePermutation } from '../../core/permutation.js';
import { prisonersSuccessProbability } from '../../core/math-utils.js';

/** @type {import('./index.js').PrisonerStrategy} */
export default {
  id: 'cycle-shared-sigma',
  nameKey: 'prisoners.strategy.cycle-shared-sigma.name',
  descKey: 'prisoners.strategy.cycle-shared-sigma.desc',
  usesFeedback: true,
  reducibleToMaxCycle: true,
  probabilityKind: 'exact',

  theoreticalProbability(n, k) {
    // Эквивалентна циклической на σ∘π∘σ⁻¹ — сопряжение сохраняет цикловой
    // тип (STAGE_06, тест «сопряжение сохраняет цикловой тип»).
    return prisonersSuccessProbability(n, k);
  },

  prepare(rng, n) {
    const sigma = randomPermutation(n, rng);
    const sigmaInv = inversePermutation(sigma);
    return { sigma, sigmaInv };
  },

  begin(prisoner, rng, shared) {
    return {
      // Первая коробка — σ(i); дальше — σ(найденный номер).
      next(lastPaper) {
        return lastPaper === null ? shared.sigma[prisoner] : shared.sigma[lastPaper];
      },
    };
  },
};
