import { describe, it, expect } from './runner.js';
import { runTournament, iterateTournament } from '../src/gametheory/tournament.js';
import { generateGeometricRounds, playMatch } from '../src/gametheory/match.js';
import { hashSeed, makeRng } from '../src/core/rng.js';
import { getStrategy, DEFAULT_PARTICIPANTS } from '../src/gametheory/strategies/index.js';

describe('gametheory/tournament: число матчей', () => {
  it('self-play: число пар равно n(n+1)/2', () => {
    const ids = DEFAULT_PARTICIPANTS.slice(0, 4);
    const progress = [];
    runTournament(ids, { rounds: 5, repeats: 1, seed: 'count', selfPlay: true, onProgress: (p) => progress.push(p) });
    expect(progress.length).toBe((4 * 5) / 2);
    expect(progress[progress.length - 1].totalPairs).toBe((4 * 5) / 2);
  });

  it('без самоигры: число пар равно n(n-1)/2', () => {
    const ids = DEFAULT_PARTICIPANTS.slice(0, 4);
    const progress = [];
    runTournament(ids, { rounds: 5, repeats: 1, seed: 'count', selfPlay: false, onProgress: (p) => progress.push(p) });
    expect(progress.length).toBe((4 * 3) / 2);
  });
});

describe('gametheory/tournament: симметрия и корректность агрегации', () => {
  it('pairMeanScore обеих сторон совпадает с ручным пересчётом через playMatch по тому же производному seed', () => {
    const seed = 'manual-check';
    const rounds = 10;
    const repeats = 3;
    const noise = 0.1;
    const result = runTournament(['tit-for-tat', 'always-defect'], { rounds, repeats, noise, seed, selfPlay: false });

    let sumA = 0;
    let sumB = 0;
    for (let rep = 1; rep <= repeats; rep++) {
      const seedMatch = hashSeed(`${seed}:0:1:${rep}`);
      const r = playMatch(getStrategy('tit-for-tat'), getStrategy('always-defect'), {
        rounds,
        noise,
        rng: makeRng(seedMatch),
        recordMoves: false,
      });
      sumA += r.scoreA;
      sumB += r.scoreB;
    }

    const n = result.participants.length;
    expect(result.pairMeanScore[0 * n + 1]).toBeCloseTo(sumA / (repeats * rounds), 10);
    expect(result.pairMeanScore[1 * n + 0]).toBeCloseTo(sumB / (repeats * rounds), 10);
  });
});

describe('gametheory/tournament: независимость от порядка/состава перебора', () => {
  it('значение пары не зависит от того, какие ещё пары считаются рядом', () => {
    const seed = 'order-independence';
    const opts = { rounds: 50, repeats: 4, seed, selfPlay: false };
    const small = runTournament(['tit-for-tat', 'always-defect'], opts);
    const large = runTournament(['tit-for-tat', 'always-defect', 'pavlov', 'grim-trigger', 'random'], opts);

    const nS = small.participants.length;
    const nL = large.participants.length;
    expect(small.pairMeanScore[0 * nS + 1]).toBe(large.pairMeanScore[0 * nL + 1]);
    expect(small.pairMeanScore[1 * nS + 0]).toBe(large.pairMeanScore[1 * nL + 0]);
  });
});

describe('gametheory/tournament: детерминизм', () => {
  it('один seed даёт идентичный TournamentResult', () => {
    const opts = { rounds: 50, repeats: 3, noise: 0.1, seed: 'determinism', selfPlay: true };
    const ids = ['tit-for-tat', 'always-defect', 'pavlov'];
    // elapsedMs — время работы, не часть детерминированного результата.
    const { elapsedMs: _t1, ...r1 } = runTournament(ids, opts);
    const { elapsedMs: _t2, ...r2 } = runTournament(ids, opts);
    expect(r1).toEqual(r2);
  });
});

describe('gametheory/tournament: randomLength — одна длина на пару для всех повторов', () => {
  it('очки за раунд совпадают с точным рациональным значением, вычисленным для единственной длины пары', () => {
    const seed = 'rl-exact-0';
    const delta = 0.85;
    const repeats = 7;
    const L = generateGeometricRounds(makeRng(hashSeed(`${seed}:0:1:length`)), delta);

    const result = runTournament(['tit-for-tat', 'always-defect'], {
      randomLength: true,
      delta,
      repeats,
      seed,
      selfPlay: false,
      noise: 0,
    });
    const n = result.participants.length;

    // TFT: S за раунд 0 (сопернику D), P за все последующие — итог (L-1)/L за раунд.
    // ALLD: T за раунд 0, P за все последующие — итог (L+4)/L за раунд.
    expect(result.pairMeanScore[0 * n + 1]).toBeCloseTo((L - 1) / L, 10);
    expect(result.pairMeanScore[1 * n + 0]).toBeCloseTo((L + 4) / L, 10);
  });
});

describe('gametheory/tournament: структурный тест (Аксельрод 1980)', () => {
  const result = runTournament(DEFAULT_PARTICIPANTS, {
    rounds: 200,
    repeats: 1,
    noise: 0,
    selfPlay: true,
    seed: 'axelrod-1980',
  });
  const byRank = [...result.standings].sort((a, b) => a.rank - b.rank);

  it('16 стратегий, все места заняты 1..16', () => {
    expect(byRank.map((s) => s.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  });

  it('все 9 добрых стратегий занимают места 1–9', () => {
    expect(byRank.slice(0, 9).every((s) => s.nice)).toBe(true);
  });

  it('места 10–16 занимают недобрые стратегии', () => {
    expect(byRank.slice(9).every((s) => !s.nice)).toBe(true);
  });

  it('ALLD — последнее место', () => {
    expect(byRank[15].id).toBe('always-defect');
  });

  it('TFT входит в первую пятёрку', () => {
    const tft = result.standings.find((s) => s.id === 'tit-for-tat');
    expect(tft.rank <= 5).toBe(true);
  });

  it('ALLD не проигрывает ни одной дуэли: ∀j pairMeanScore[ALLD][j] ≥ pairMeanScore[j][ALLD]', () => {
    const n = result.participants.length;
    const iAlld = result.participants.indexOf('always-defect');
    let neverLoses = true;
    for (let j = 0; j < n; j++) {
      if (result.pairMeanScore[iAlld * n + j] < result.pairMeanScore[j * n + iAlld]) neverLoses = false;
    }
    expect(neverLoses).toBe(true);
  });

  it('ALLD: ноль поражений по W-D-L среди standings', () => {
    const alld = result.standings.find((s) => s.id === 'always-defect');
    expect(alld.losses).toBe(0);
  });
});

describe('gametheory/tournament: влияние шума', () => {
  it('при ε = 0.05 средний балл GRIM строго ниже, чем при ε = 0', () => {
    const base = { rounds: 200, repeats: 3, selfPlay: true, seed: 'noise-effect' };
    const clean = runTournament(DEFAULT_PARTICIPANTS, { ...base, noise: 0 });
    const noisy = runTournament(DEFAULT_PARTICIPANTS, { ...base, noise: 0.05 });

    const grimClean = clean.standings.find((s) => s.id === 'grim-trigger').meanPerRound;
    const grimNoisy = noisy.standings.find((s) => s.id === 'grim-trigger').meanPerRound;
    expect(grimNoisy < grimClean).toBe(true);
  });
});

describe('gametheory/tournament: iterateTournament — кооперативная отмена между парами', () => {
  it('можно прервать досрочно: donePairs монотонно растёт, генератор не бросает исключение', () => {
    const gen = iterateTournament(DEFAULT_PARTICIPANTS, { rounds: 20, repeats: 1, seed: 'cancel', selfPlay: true });
    let prevDone = 0;
    for (let k = 0; k < 5; k++) {
      const step = gen.next();
      expect(step.done).toBe(false);
      expect(step.value.donePairs > prevDone).toBe(true);
      prevDone = step.value.donePairs;
    }
    // Генератор просто перестаёт вызываться дальше — никакого побочного состояния наружу не течёт.
  });
});

describe('gametheory/tournament: производительность (NFR-03b)', () => {
  it.slow('16 стратегий, 200 раундов, 10 повторов (self-play) укладываются в 5 секунд', () => {
    const started = performance.now();
    runTournament(DEFAULT_PARTICIPANTS, { rounds: 200, repeats: 10, noise: 0, selfPlay: true, seed: 'perf-1360' });
    expect(performance.now() - started < 5000).toBe(true);
  });

  it.slow('16 стратегий, 1000 раундов, 50 повторов (self-play) укладываются в 30 секунд', () => {
    const started = performance.now();
    runTournament(DEFAULT_PARTICIPANTS, { rounds: 1000, repeats: 50, noise: 0, selfPlay: true, seed: 'perf-6800' });
    expect(performance.now() - started < 30000).toBe(true);
  });
});
