/** @type {import('./index.js').PrisonerStrategy} */
export default {
  id: 'fixed-half',
  nameKey: 'prisoners.strategy.fixed-half.name',
  descKey: 'prisoners.strategy.fixed-half.desc',
  usesFeedback: false,
  reducibleToMaxCycle: false,
  probabilityKind: 'zero',

  theoreticalProbability(n, k) {
    return k >= n ? 1 : 0;
  },

  prepare() {
    return {};
  },

  begin() {
    // Все заключённые открывают одни и те же коробки 0, 1, …, K−1.
    let cursor = 0;
    return {
      next() {
        return cursor++;
      },
    };
  },
};
