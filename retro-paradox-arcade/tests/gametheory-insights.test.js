import { describe, it, expect } from './runner.js';
import { computeInsights } from '../src/gametheory/insights.js';

function standing(id, rank, overrides = {}) {
  return {
    id,
    rank,
    totalScore: 0,
    meanPerRound: 2,
    coopRate: 0.5,
    wins: 0,
    draws: 0,
    losses: 0,
    nice: false,
    forgiving: false,
    retaliatory: false,
    clear: false,
    ...overrides,
  };
}

function result(standings, config = {}) {
  return {
    participants: standings.map((s) => s.id),
    standings,
    config: { noise: 0, ...config },
  };
}

describe('gametheory/insights: пустой и вырожденный турнир', () => {
  it('пустой результат — пустой список выводов', () => {
    expect(computeInsights(result([]))).toEqual([]);
    expect(computeInsights(null)).toEqual([]);
  });
});

describe('gametheory/insights: доброта как предиктор места', () => {
  it('4 участника, верх добрый — статистика и предиктор присутствуют', () => {
    const standings = [
      standing('a', 1, { nice: true }),
      standing('b', 2, { nice: true }),
      standing('c', 3, { nice: false }),
      standing('d', 4, { nice: false }),
    ];
    const insights = computeInsights(result(standings));
    const stats = insights.find((i) => i.key === 'kindness-stats');
    expect(stats.params).toEqual({ topTotal: 2, topGood: 2, bottomTotal: 2, bottomGood: 0 });
    expect(insights.some((i) => i.key === 'kindness-predictor')).toBe(true);
  });

  it('верх и низ одинаково добрые — предиктор не заявляется', () => {
    const standings = [
      standing('a', 1, { nice: true }),
      standing('b', 2, { nice: false }),
      standing('c', 3, { nice: true }),
      standing('d', 4, { nice: false }),
    ];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'kindness-predictor')).toBe(false);
  });
});

describe('gametheory/insights: победитель без побед', () => {
  it('победитель с нулём побед всё равно попадает в вывод', () => {
    const standings = [
      standing('a', 1, { wins: 0, draws: 8, losses: 0 }),
      standing('b', 2),
    ];
    const insights = computeInsights(result(standings));
    const winner = insights.find((i) => i.key === 'winner-duels');
    expect(winner.params).toEqual({ winnerId: 'a', wins: 0, total: 8 });
  });

  it('нет сыгранных дуэлей у победителя — вывод не появляется', () => {
    const standings = [standing('a', 1, { wins: 0, draws: 0, losses: 0 })];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'winner-duels')).toBe(false);
  });
});

describe('gametheory/insights: ALLD не проигрывает', () => {
  it('ALLD без поражений и на последнем месте — вывод появляется', () => {
    const standings = [
      standing('tit-for-tat', 1),
      standing('always-defect', 2, { losses: 0 }),
    ];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'alld-no-losses')).toBe(true);
  });

  it('ALLD без поражений, но не на последнем месте (экзотическая матрица) — вывод не появляется', () => {
    const standings = [
      standing('always-defect', 1, { losses: 0 }),
      standing('tit-for-tat', 2),
    ];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'alld-no-losses')).toBe(false);
  });

  it('у ALLD есть поражения — вывод не появляется', () => {
    const standings = [
      standing('tit-for-tat', 1),
      standing('always-defect', 2, { losses: 1 }),
    ];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'alld-no-losses')).toBe(false);
  });

  it('ALLD не участвует в турнире — вывод не появляется', () => {
    const standings = [standing('tit-for-tat', 1), standing('pavlov', 2)];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'alld-no-losses')).toBe(false);
  });
});

describe('gametheory/insights: цена недоверия (TFT vs STFT)', () => {
  it('TFT впереди STFT и по очкам, и по месту — вывод появляется с верными числами', () => {
    const standings = [
      standing('tit-for-tat', 1, { meanPerRound: 2.623 }),
      standing('other', 2),
      standing('suspicious-tft', 3, { meanPerRound: 2.087 }),
    ];
    const insights = computeInsights(result(standings));
    const d = insights.find((i) => i.key === 'distrust-cost');
    expect(d.params.p).toBe(2);
    expect(d.params.d).toBe('0.54');
  });

  it('STFT не хуже TFT — вывод не появляется', () => {
    const standings = [
      standing('suspicious-tft', 1, { meanPerRound: 3 }),
      standing('tit-for-tat', 2, { meanPerRound: 2 }),
    ];
    const insights = computeInsights(result(standings));
    expect(insights.some((i) => i.key === 'distrust-cost')).toBe(false);
  });
});

describe('gametheory/insights: выводы про шум требуют ε>0 и baseline', () => {
  const noisyStandings = [
    standing('grim-trigger', 5, { meanPerRound: 2 }),
    standing('tit-for-tat', 1, { meanPerRound: 2.6 }),
  ];
  const baselineStandings = [
    standing('grim-trigger', 2, { meanPerRound: 2.7 }),
    standing('tit-for-tat', 1, { meanPerRound: 2.8 }),
  ];

  it('без baseline выводы про шум отсутствуют, даже если ε>0', () => {
    const insights = computeInsights(result(noisyStandings, { noise: 0.05 }), null);
    expect(insights.some((i) => i.key === 'grim-noise-cost')).toBe(false);
    expect(insights.some((i) => i.key === 'noise-effect')).toBe(false);
  });

  it('при ε=0 выводы про шум отсутствуют, даже если baseline передан', () => {
    const insights = computeInsights(
      result(noisyStandings, { noise: 0 }),
      result(baselineStandings, { noise: 0 })
    );
    expect(insights.some((i) => i.key === 'grim-noise-cost')).toBe(false);
    expect(insights.some((i) => i.key === 'noise-effect')).toBe(false);
  });

  it('ε>0 и baseline показывают падение GRIM и средней выплаты', () => {
    const insights = computeInsights(
      result(noisyStandings, { noise: 0.05 }),
      result(baselineStandings, { noise: 0 })
    );
    const grim = insights.find((i) => i.key === 'grim-noise-cost');
    expect(grim.params).toEqual({ p: 3, eps: 5 });
    const noiseEffect = insights.find((i) => i.key === 'noise-effect');
    expect(noiseEffect.params.eps).toBe(5);
  });

  it('GRIM не упал (или его нет) — вывод про GRIM не появляется', () => {
    const stable = [
      standing('grim-trigger', 1, { meanPerRound: 2.8 }),
      standing('tit-for-tat', 2, { meanPerRound: 2.7 }),
    ];
    const insights = computeInsights(
      result(stable, { noise: 0.05 }),
      result(baselineStandings, { noise: 0 })
    );
    expect(insights.some((i) => i.key === 'grim-noise-cost')).toBe(false);
  });
});
