// Формулирует выводы Аксельрода из фактических чисел прогона турнира
// (docs/stages/STAGE_18.md §3). Каждый вывод — производная величина от
// `TournamentResult`, а не заготовленный текст: если условие вывода не
// выполняется (например, ALLD не последний при нестандартной матрице
// выплат), вывод просто не попадает в список.
//
// Не обращается к DOM/i18n напрямую: `params` содержит только числа и id
// стратегий, перевод в текст делает вызывающий код через `t(key, params)`.

function standingById(result, id) {
  return result.standings.find((s) => s.id === id) ?? null;
}

function averageMeanPerRound(result) {
  const list = result.standings;
  if (list.length === 0) return 0;
  return list.reduce((sum, s) => sum + s.meanPerRound, 0) / list.length;
}

function niceCount(standings) {
  return standings.filter((s) => s.nice).length;
}

function pushKindnessInsights(result, insights) {
  const n = result.standings.length;
  const half = Math.floor(n / 2);
  if (half === 0) return;

  const top = result.standings.slice(0, half);
  const bottom = result.standings.slice(n - half);
  const topGood = niceCount(top);
  const bottomGood = niceCount(bottom);

  insights.push({
    key: 'kindness-stats',
    params: { topTotal: half, topGood, bottomTotal: half, bottomGood },
    importance: 'high',
  });

  // Заявление «доброта — лучший предиктор» имеет смысл только если верхняя
  // половина действительно добрее нижней в ЭТОМ прогоне.
  if (topGood > bottomGood) {
    insights.push({ key: 'kindness-predictor', params: {}, importance: 'high' });
  }
}

function pushWinnerInsight(result, insights) {
  const winner = result.standings.find((s) => s.rank === 1);
  if (!winner) return;
  const total = winner.wins + winner.draws + winner.losses;
  if (total === 0) return;
  insights.push({
    key: 'winner-duels',
    params: { winnerId: winner.id, wins: winner.wins, total },
    importance: 'high',
  });
}

function pushAlldInsight(result, insights) {
  const alld = standingById(result, 'always-defect');
  if (!alld) return;
  const n = result.standings.length;
  if (alld.losses === 0 && alld.rank === n) {
    insights.push({ key: 'alld-no-losses', params: {}, importance: 'high' });
  }
}

function pushDistrustCostInsight(result, insights) {
  const tft = standingById(result, 'tit-for-tat');
  const stft = standingById(result, 'suspicious-tft');
  if (!tft || !stft) return;

  const d = tft.meanPerRound - stft.meanPerRound;
  const p = stft.rank - tft.rank;
  if (d > 0 && p > 0) {
    insights.push({
      key: 'distrust-cost',
      params: { d: d.toFixed(2), p },
      importance: 'medium',
    });
  }
}

function pushGrimNoiseInsight(result, baseline, insights) {
  const noise = result.config?.noise ?? 0;
  if (noise <= 0 || !baseline) return;

  const grim = standingById(result, 'grim-trigger');
  const grimBase = standingById(baseline, 'grim-trigger');
  if (!grim || !grimBase) return;

  const p = grim.rank - grimBase.rank;
  if (p > 0) {
    insights.push({
      key: 'grim-noise-cost',
      params: { p, eps: Math.round(noise * 100) },
      importance: 'medium',
    });
  }
}

function pushNoiseEffectInsight(result, baseline, insights) {
  const noise = result.config?.noise ?? 0;
  if (noise <= 0 || !baseline) return;

  const a = averageMeanPerRound(baseline);
  const b = averageMeanPerRound(result);
  if (b < a) {
    insights.push({
      key: 'noise-effect',
      params: { eps: Math.round(noise * 100), a: a.toFixed(2), b: b.toFixed(2) },
      importance: 'low',
    });
  }
}

/**
 * @param {import('./tournament.js').TournamentResult} result
 * @param {import('./tournament.js').TournamentResult|null} [baseline] — тот же
 *   турнир при ε=0 (те же участники); нужен только для выводов про шум
 *   (GRIM, средняя выплата). Без baseline эти два вывода просто не появятся.
 * @returns {Array<{key: string, params: Object, importance: 'high'|'medium'|'low'}>}
 */
export function computeInsights(result, baseline = null) {
  if (!result || result.standings.length === 0) return [];

  const insights = [];
  pushKindnessInsights(result, insights);
  pushWinnerInsight(result, insights);
  pushAlldInsight(result, insights);
  pushDistrustCostInsight(result, insights);
  pushGrimNoiseInsight(result, baseline, insights);
  pushNoiseEffectInsight(result, baseline, insights);
  return insights;
}
