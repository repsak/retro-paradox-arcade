import { describe, it, expect } from './runner.js';
import { DEFAULT_PAYOFF, validatePayoff, score } from '../src/gametheory/payoff.js';
import { playMatch } from '../src/gametheory/match.js';
import { makeRng } from '../src/core/rng.js';

// Минимальные тестовые стратегии — библиотека из docs/07_gametheory_strategies.md
// появляется в STAGE_15, здесь нужны только детерминированные образцы для
// проверки движка матча.
const ALLC = { id: 'ALLC', play: () => 'C' };
const ALLD = { id: 'ALLD', play: () => 'D' };
const TFT = {
  id: 'TFT',
  play: (ctx) => (ctx.round === 0 ? 'C' : ctx.opponent[ctx.opponent.length - 1]),
};

function makeTotalRoundsSpy(id) {
  let seen = null;
  return {
    strategy: {
      id,
      play: (ctx) => {
        if (seen === null) seen = ctx.totalRounds;
        return 'C';
      },
    },
    get seenTotalRounds() {
      return seen;
    },
  };
}

describe('gametheory/payoff: validatePayoff', () => {
  it('дефолтная матрица выплат валидна', () => {
    expect(validatePayoff(DEFAULT_PAYOFF)).toEqual({ valid: true, errors: [] });
  });

  it('нарушение T > R > P > S даёт error.payoff.order', () => {
    const result = validatePayoff({ T: 1, R: 3, P: 5, S: 0 });
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(['error.payoff.order']);
  });

  it('нарушение 2R > T + S даёт error.payoff.convexity', () => {
    const result = validatePayoff({ T: 5, R: 2, P: 1, S: 0 });
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(['error.payoff.convexity']);
  });
});

describe('gametheory/payoff: score', () => {
  it('все четыре комбинации ходов', () => {
    expect(score('C', 'C', DEFAULT_PAYOFF)).toEqual([3, 3]);
    expect(score('C', 'D', DEFAULT_PAYOFF)).toEqual([0, 5]);
    expect(score('D', 'C', DEFAULT_PAYOFF)).toEqual([5, 0]);
    expect(score('D', 'D', DEFAULT_PAYOFF)).toEqual([1, 1]);
  });
});

describe('gametheory/match: длина матча', () => {
  it('фиксированная длина: movesA/movesB/rounds совпадают с opts.rounds', () => {
    const result = playMatch(TFT, ALLD, { rounds: 37, rng: makeRng('len-fixed') });
    expect(result.rounds).toBe(37);
    expect(result.movesA).toHaveLength(37);
    expect(result.movesB).toHaveLength(37);
  });

  it('knowLength: false (по умолчанию) даёт ctx.totalRounds === -1', () => {
    const spy = makeTotalRoundsSpy('spy');
    playMatch(spy.strategy, ALLC, { rounds: 5, rng: makeRng('know-off') });
    expect(spy.seenTotalRounds).toBe(-1);
  });

  it('knowLength: true передаёт стратегиям реальное число раундов', () => {
    const spy = makeTotalRoundsSpy('spy');
    playMatch(spy.strategy, ALLC, { rounds: 5, rng: makeRng('know-on'), knowLength: true });
    expect(spy.seenTotalRounds).toBe(5);
  });

  it.slow('геометрическая длина: E[M] ≈ 1/(1-δ) на 10 000 матчей (±3σ)', () => {
    const delta = 0.9;
    const trials = 10000;
    let sum = 0;
    for (let i = 0; i < trials; i++) {
      const result = playMatch(ALLC, ALLC, { delta, rng: makeRng(`geo:${i}`) });
      sum += result.rounds;
    }
    const mean = sum / trials;
    const expected = 1 / (1 - delta);
    const variance = delta / ((1 - delta) * (1 - delta));
    const sigmaOfMean = Math.sqrt(variance / trials);
    expect(mean).toBeWithin(expected - 3 * sigmaOfMean, expected + 3 * sigmaOfMean);
  });
});

describe('gametheory/match: инвариант одновременности', () => {
  it('порядок аргументов (a, b) vs (b, a) при одном seed даёт зеркальный результат', () => {
    const seed = 'order-invariance';
    const r1 = playMatch(TFT, ALLD, { rounds: 30, rng: makeRng(seed) });
    const r2 = playMatch(ALLD, TFT, { rounds: 30, rng: makeRng(seed) });

    expect(r1.scoreA).toBe(r2.scoreB);
    expect(r1.scoreB).toBe(r2.scoreA);
    expect(r1.movesA).toEqual(r2.movesB);
    expect(r1.movesB).toEqual(r2.movesA);
    expect(r1.intentA).toEqual(r2.intentB);
    expect(r1.intentB).toEqual(r2.intentA);
  });
});

describe('gametheory/match: замороженная история', () => {
  it('попытка стратегии изменить переданную историю бросает исключение', () => {
    const cheat = {
      id: 'cheat',
      play: (ctx) => {
        ctx.own.push('D');
        return 'C';
      },
    };
    expect(() => playMatch(cheat, ALLC, { rounds: 5, rng: makeRng('cheat') })).toThrow();
  });
});

describe('gametheory/match: очки и намерения', () => {
  it('пересчёт очков по movesA/movesB совпадает с scoreA/scoreB', () => {
    const result = playMatch(TFT, ALLD, {
      rounds: 25,
      noise: 0.1,
      rng: makeRng('score-recount'),
    });
    let sumA = 0;
    let sumB = 0;
    for (let i = 0; i < result.rounds; i++) {
      const [sA, sB] = score(result.movesA[i], result.movesB[i], DEFAULT_PAYOFF);
      sumA += sA;
      sumB += sB;
    }
    expect(sumA).toBe(result.scoreA);
    expect(sumB).toBe(result.scoreB);
  });

  it('при ε = 0 намерения совпадают с реализованными ходами', () => {
    const result = playMatch(ALLC, ALLD, { rounds: 20, noise: 0, rng: makeRng('noise-zero') });
    expect(result.intentA).toEqual(result.movesA);
    expect(result.intentB).toEqual(result.movesB);
  });

  it('при ε > 0 noiseEvents содержит индексы всех расхождений intent/moves', () => {
    const result = playMatch(ALLC, ALLC, { rounds: 200, noise: 0.3, rng: makeRng('noise-events') });
    const expectedEvents = [];
    for (let i = 0; i < result.rounds; i++) {
      if (result.intentA[i] !== result.movesA[i] || result.intentB[i] !== result.movesB[i]) {
        expectedEvents.push(i);
      }
    }
    expect(result.noiseEvents).toEqual(expectedEvents);
  });

  it.slow('при ε = 0.5 доля искажений ≈ 0.5 на 10 000 раундов (±3σ)', () => {
    const result = playMatch(ALLC, ALLC, { rounds: 10000, noise: 0.5, rng: makeRng('noise-half-3') });
    let distorted = 0;
    for (let i = 0; i < result.rounds; i++) {
      if (result.intentA[i] !== result.movesA[i]) distorted++;
    }
    const fraction = distorted / result.rounds;
    const sigma = Math.sqrt(0.5 * 0.5 / result.rounds);
    expect(fraction).toBeWithin(0.5 - 3 * sigma, 0.5 + 3 * sigma);
  });
});

describe('gametheory/match: детерминизм и recordMoves', () => {
  it('один seed → идентичный MatchResult', () => {
    const opts = { rounds: 50, noise: 0.05, rng: makeRng('determinism') };
    const r1 = playMatch(TFT, ALLD, { ...opts, rng: makeRng('determinism') });
    const r2 = playMatch(TFT, ALLD, { ...opts, rng: makeRng('determinism') });
    expect(r1).toEqual(r2);
  });

  it('recordMoves: false отключает массивы ходов, но сохраняет суммарные метрики', () => {
    const withMoves = playMatch(TFT, ALLD, { rounds: 40, rng: makeRng('record-cmp') });
    const withoutMoves = playMatch(TFT, ALLD, { rounds: 40, rng: makeRng('record-cmp'), recordMoves: false });

    expect(withoutMoves.movesA).toBe(null);
    expect(withoutMoves.movesB).toBe(null);
    expect(withoutMoves.intentA).toBe(null);
    expect(withoutMoves.intentB).toBe(null);
    expect(withoutMoves.scoreA).toBe(withMoves.scoreA);
    expect(withoutMoves.scoreB).toBe(withMoves.scoreB);
    expect(withoutMoves.rounds).toBe(withMoves.rounds);
  });
});
