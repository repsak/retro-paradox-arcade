import { sampleWithoutReplacement } from '../../core/rng.js';

/** @type {import('./index.js').PrisonerStrategy} */
export default {
  id: 'random-naive',
  nameKey: 'prisoners.strategy.random-naive.name',
  descKey: 'prisoners.strategy.random-naive.desc',
  usesFeedback: false,
  reducibleToMaxCycle: false,
  probabilityKind: 'exact',

  theoreticalProbability(n, k) {
    return Math.pow(k / n, n);
  },

  prepare(rng, n) {
    return { n };
  },

  begin(prisoner, rng, shared, k) {
    // Честный выбор K различных случайных коробок (FR-P-13) — не бросок
    // монеты с вероятностью K/N. Эмпирика обязана сходиться к теории сама.
    const boxes = sampleWithoutReplacement(rng, shared.n, k);
    let cursor = 0;
    return {
      next() {
        return boxes[cursor++];
      },
    };
  },
};
