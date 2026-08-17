import { inversePermutation } from '../../core/permutation.js';
import { prisonersSuccessProbability } from '../../core/math-utils.js';

/** @type {import('./index.js').PrisonerStrategy} */
export default {
  id: 'cycle-reverse',
  nameKey: 'prisoners.strategy.cycle-reverse.name',
  descKey: 'prisoners.strategy.cycle-reverse.desc',
  usesFeedback: true,
  reducibleToMaxCycle: true,
  probabilityKind: 'exact',

  theoreticalProbability(n, k) {
    // Обращение перестановки не меняет мультимножество длин циклов —
    // вероятность та же, что и у cycle-following (см. STAGE_06, тест
    // «цикловой тип инверсии совпадает с исходным»).
    return prisonersSuccessProbability(n, k);
  },

  prepare(rng, n, k, perm) {
    return { inv: inversePermutation(perm) };
  },

  begin(prisoner, rng, shared) {
    const inv = shared.inv;
    // Стартовая коробка — inv[inv[prisoner]], а не inv[prisoner].
    //
    // inv[prisoner] — это коробка с бумажкой «prisoner», т.е. цель поиска:
    // начать оттуда значило бы найти номер за 1 шаг всегда, независимо от
    // длины цикла, что не воспроизводит вероятность цикл-следования.
    // Обход должен покрыть весь цикл и прийти к цели последним шагом —
    // ровно как это делает прямая цепочка, только в обратном порядке.
    // Это достигается стартом на 2 шага «назад» от prisoner: inv[inv[prisoner]].
    let current = inv[inv[prisoner]];
    return {
      next() {
        const box = current;
        current = inv[current];
        return box;
      },
    };
  },
};
