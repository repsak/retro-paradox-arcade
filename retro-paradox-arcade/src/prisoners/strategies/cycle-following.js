import { prisonersSuccessProbability } from '../../core/math-utils.js';

/** @type {import('./index.js').PrisonerStrategy} */
export default {
  id: 'cycle-following',
  nameKey: 'prisoners.strategy.cycle-following.name',
  descKey: 'prisoners.strategy.cycle-following.desc',
  usesFeedback: true,
  reducibleToMaxCycle: true,
  probabilityKind: 'exact',

  theoreticalProbability(n, k) {
    return prisonersSuccessProbability(n, k);
  },

  prepare() {
    return {};
  },

  begin(prisoner) {
    return {
      // Первая коробка — со своим номером; дальше — по найденному номеру.
      next(lastPaper) {
        return lastPaper === null ? prisoner : lastPaper;
      },
    };
  },
};
