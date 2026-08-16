// docs/07_gametheory_strategies.md §14.
//
// За n-е предательство соперника отвечает n предательствами подряд, затем
// двумя раундами явной кооперации как сигналом «инцидент исчерпан». Вариант
// Beaufils/Delahaye/Mathieu (1996); проверяется поведенчески, не по счёту.

/** @type {import('./index.js').StrategyDescriptor} */
export default {
  id: 'gradual',
  nameKey: 'gt.strategy.gradual.name',
  descKey: 'gt.strategy.gradual.desc',
  shortLabel: 'GRAD',
  nice: true,
  retaliatory: true,
  forgiving: true,
  clear: false,
  stochastic: false,

  init() {
    return { defections: 0, punishLeft: 0, calmLeft: 0 };
  },

  play(ctx, st) {
    if (st.punishLeft > 0) {
      st.punishLeft--;
      return 'D';
    }
    if (st.calmLeft > 0) {
      st.calmLeft--;
      return 'C';
    }
    if (ctx.round > 0 && ctx.opponent[ctx.opponent.length - 1] === 'D') {
      st.defections++;
      st.punishLeft = st.defections - 1;
      st.calmLeft = 2;
      return 'D';
    }
    return 'C';
  },
};
