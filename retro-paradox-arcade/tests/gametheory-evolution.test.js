import { describe, it, expect } from './runner.js';
import { runEvolution, detectStoryPhase, DEFAULT_EXTINCTION_THRESHOLD } from '../src/gametheory/evolution.js';
import { runTournament } from '../src/gametheory/tournament.js';
import { getStrategy, DEFAULT_PARTICIPANTS } from '../src/gametheory/strategies/index.js';

function isNice(id) {
  return getStrategy(id).nice;
}

describe('gametheory/evolution: сохранение нормы популяции', () => {
  it('Σ x_i = 1 ± 1e-9 на каждом из 200 поколений', () => {
    const tournament = runTournament(DEFAULT_PARTICIPANTS, {
      rounds: 200, repeats: 1, noise: 0, selfPlay: true, seed: 'evo-norm',
    });
    const result = runEvolution(tournament, { generations: 200 });

    expect(result.generations.length).toBe(201);
    for (const shares of result.generations) {
      let sum = 0;
      for (let i = 0; i < shares.length; i++) sum += shares[i];
      expect(Math.abs(sum - 1) < 1e-9).toBe(true);
    }
  });
});

describe('gametheory/evolution: π̄ = 0 — понятная ошибка, а не NaN', () => {
  it('бросает Error, а не распространяет NaN по популяции', () => {
    const degenerate = {
      participants: ['a', 'b'],
      pairMeanScore: new Float64Array(4), // всё нули → любая приспособленность нулевая
    };
    expect(() => runEvolution(degenerate, { generations: 5 })).toThrow();
  });
});

describe('gametheory/evolution: порог вымирания', () => {
  it('доля ниже порога обнуляется, остальные нормируются, поколение вымирания записано', () => {
    // Матрица построена так, что стратегия 1 всегда получает меньше среднего
    // и обязана вымереть; стратегия 0 доминирует.
    const tournament = {
      participants: ['dominant', 'weak'],
      pairMeanScore: Float64Array.from([
        3, 3, // dominant против dominant/weak
        0, 1, // weak против dominant/weak
      ]),
    };
    const result = runEvolution(tournament, { generations: 100, extinctionThreshold: 0.01 });

    expect(result.extinctions.weak !== undefined).toBe(true);
    const gen = result.extinctions.weak;
    expect(gen > 0 && gen <= 100).toBe(true);

    const finalShares = result.generations[result.generations.length - 1];
    expect(finalShares[1]).toBe(0);
    expect(finalShares[0]).toBeCloseTo(1, 9);
  });

  it('без вымираний extinctions остаётся пустым (равные, взаимно нейтральные стратегии)', () => {
    const tournament = {
      participants: ['a', 'b'],
      pairMeanScore: Float64Array.from([2, 2, 2, 2]),
    };
    const result = runEvolution(tournament, { generations: 50 });
    expect(Object.keys(result.extinctions)).toEqual([]);
  });
});

describe('gametheory/evolution: эталонный сценарий Аксельрода (равные доли, ε=0)', () => {
  const tournament = runTournament(DEFAULT_PARTICIPANTS, {
    rounds: 200, repeats: 1, noise: 0, selfPlay: true, seed: 'evo-axelrod',
  });
  const result = runEvolution(tournament, { generations: 200 });

  it('ALWAYS DEFECT вымирает раньше 20-го поколения', () => {
    const gen = result.extinctions['always-defect'];
    expect(gen !== undefined).toBe(true);
    expect(gen < 20).toBe(true);
  });

  it('ALWAYS DEFECT вымирает первой среди всех вымерших', () => {
    const alldGen = result.extinctions['always-defect'];
    for (const [id, gen] of Object.entries(result.extinctions)) {
      if (id === 'always-defect') continue;
      expect(gen >= alldGen).toBe(true);
    }
  });

  it('в финале доли выше 1% имеют только добрые стратегии', () => {
    for (const [id, share] of Object.entries(result.finalShares)) {
      if (share > 0.01) expect(isNice(id)).toBe(true);
    }
  });

  it('fixedPointAt либо -1, либо указывает на поколение со сходимостью < 1e-6', () => {
    expect(result.fixedPointAt === -1 || result.fixedPointAt > 0).toBe(true);
    if (result.fixedPointAt !== -1) {
      const prev = result.generations[result.fixedPointAt - 1];
      const cur = result.generations[result.fixedPointAt];
      let maxDiff = 0;
      for (let i = 0; i < cur.length; i++) maxDiff = Math.max(maxDiff, Math.abs(cur[i] - prev[i]));
      expect(maxDiff < 1e-6).toBe(true);
    }
  });
});

describe('gametheory/evolution: детерминизм', () => {
  it('один seed турнира → идентичный EvolutionResult', () => {
    const opts = { rounds: 100, repeats: 2, noise: 0.02, selfPlay: true, seed: 'evo-determinism' };
    const ids = ['tit-for-tat', 'always-defect', 'pavlov', 'grim-trigger'];
    const t1 = runTournament(ids, opts);
    const t2 = runTournament(ids, opts);
    const r1 = runEvolution(t1, { generations: 60 });
    const r2 = runEvolution(t2, { generations: 60 });

    expect(r1.extinctions).toEqual(r2.extinctions);
    expect(r1.fixedPointAt).toBe(r2.fixedPointAt);
    for (let g = 0; g < r1.generations.length; g++) {
      expect(Array.from(r1.generations[g])).toEqual(Array.from(r2.generations[g]));
    }
  });
});

describe('gametheory/evolution: сценарий «95 % ALLC + 5 % ALLD»', () => {
  it('приводит к истреблению кооператоров', () => {
    const tournament = runTournament(['always-cooperate', 'always-defect'], {
      rounds: 200, repeats: 1, noise: 0, selfPlay: true, seed: 'evo-predator',
    });
    const result = runEvolution(tournament, {
      generations: 200,
      initialShares: [0.95, 0.05],
      extinctionThreshold: DEFAULT_EXTINCTION_THRESHOLD,
    });

    expect(result.extinctions['always-cooperate'] !== undefined).toBe(true);
    const finalAlld = result.finalShares['always-defect'];
    expect(finalAlld > 0.99).toBe(true);
  });
});

describe('gametheory/evolution: detectStoryPhase', () => {
  it('распознаёт стабилизацию после fixedPointAt', () => {
    const result = {
      participants: ['a', 'b'],
      generations: [Float64Array.from([0.5, 0.5]), Float64Array.from([0.5, 0.5])],
      extinctions: {},
      fixedPointAt: 1,
      finalShares: { a: 0.5, b: 0.5 },
      dominant: 'a',
    };
    expect(detectStoryPhase(result, 1, isNice).phase).toBe('stabilized');
  });

  it('распознаёт вымирание ALLD как только текущее поколение его достигло', () => {
    const result = {
      participants: ['always-cooperate', 'always-defect'],
      generations: [
        Float64Array.from([0.5, 0.5]),
        Float64Array.from([0.4, 0.6]),
        Float64Array.from([1, 0]),
      ],
      extinctions: { 'always-defect': 2 },
      fixedPointAt: -1,
      finalShares: { 'always-cooperate': 1, 'always-defect': 0 },
      dominant: 'always-cooperate',
    };
    expect(detectStoryPhase(result, 2, isNice).phase).toBe('extinct');
    expect(detectStoryPhase(result, 1, isNice).phase).toBe('peak');
  });
});
