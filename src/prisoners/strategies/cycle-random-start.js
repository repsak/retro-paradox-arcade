import { randInt } from '../../core/rng.js';

/** @type {import('./index.js').PrisonerStrategy} */
export default {
  id: 'cycle-random-start',
  nameKey: 'prisoners.strategy.cycle-random-start.name',
  descKey: 'prisoners.strategy.cycle-random-start.desc',
  usesFeedback: true,
  reducibleToMaxCycle: false,
  probabilityKind: 'empirical',

  // Замкнутой формулы нет — значение меряется только Монте-Карло.
  theoreticalProbability() {
    return null;
  },

  prepare(rng, n) {
    return { n };
  },

  begin(prisoner, rng, shared) {
    const n = shared.n;
    const opened = new Set();
    let current = randInt(rng, n);

    return {
      next(lastPaper) {
        if (lastPaper !== null) current = lastPaper;
        // Цепочка замкнулась раньше лимита — прыжок на случайную
        // неоткрытую коробку (rejection sampling; n ≤ 200, стоимость мала).
        while (opened.has(current)) {
          current = randInt(rng, n);
        }
        opened.add(current);
        return current;
      },
    };
  },
};
