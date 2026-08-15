import { randomPermutation } from '../../core/permutation.js';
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
    // Группа успевает ⟺ maxCycleLength(perm ∘ σ) ≤ k (perm ∘ σ = compose(perm, σ),
    // т.е. (perm∘σ)[i] = perm[σ[i]] — именно так строится реальная
    // последовательность открытий ниже). σ равномерна и не зависит от perm,
    // поэтому perm∘σ — САМА ПО СЕБЕ свежая равномерно случайная перестановка
    // (умножение независимой равномерной σ переводит любое фиксированное perm
    // в равномерно распределённый результат). Значит maxCycleLength(perm∘σ)
    // имеет то же распределение, что и maxCycleLength(perm) — та же вероятность,
    // хотя циклы perm∘σ, вообще говоря, НЕ совпадают с циклами perm
    // (это не сопряжение, а независимая композиция).
    return prisonersSuccessProbability(n, k);
  },

  prepare(rng, n) {
    return { sigma: randomPermutation(n, rng) };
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
