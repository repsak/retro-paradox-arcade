import { describe, it, expect } from './runner.js';
import { playMatch } from '../src/gametheory/match.js';
import { DEFAULT_PAYOFF } from '../src/gametheory/payoff.js';
import { makeRng } from '../src/core/rng.js';
import { STRATEGIES, getStrategy, CLASSIC_SET, DEFAULT_PARTICIPANTS } from '../src/gametheory/strategies/index.js';
import EN from '../src/data/strings.en.js';
import RU from '../src/data/strings.ru.js';

const CUSTOM_PAYOFF = { T: 10, R: 6, P: 2, S: 1 };

function play(idA, idB, opts = {}) {
  return playMatch(getStrategy(idA), getStrategy(idB), {
    rounds: 200,
    noise: 0,
    payoff: DEFAULT_PAYOFF,
    rng: makeRng(`exact:${idA}:${idB}`),
    ...opts,
  });
}

describe('gametheory/strategies: точные значения при M=200, ε=0', () => {
  it('TFT vs TFT = 600:600', () => {
    const r = play('tit-for-tat', 'tit-for-tat');
    expect(r.scoreA).toBe(600);
    expect(r.scoreB).toBe(600);
  });

  it('ALLC vs ALLC = 600:600', () => {
    const r = play('always-cooperate', 'always-cooperate');
    expect(r.scoreA).toBe(600);
    expect(r.scoreB).toBe(600);
  });

  it('PAVLOV vs PAVLOV = 600:600', () => {
    const r = play('pavlov', 'pavlov');
    expect(r.scoreA).toBe(600);
    expect(r.scoreB).toBe(600);
  });

  it('TFT vs ALLC = 600:600', () => {
    const r = play('tit-for-tat', 'always-cooperate');
    expect(r.scoreA).toBe(600);
    expect(r.scoreB).toBe(600);
  });

  it('ALLD vs ALLD = 200:200', () => {
    const r = play('always-defect', 'always-defect');
    expect(r.scoreA).toBe(200);
    expect(r.scoreB).toBe(200);
  });

  it('STFT vs STFT = 200:200', () => {
    const r = play('suspicious-tft', 'suspicious-tft');
    expect(r.scoreA).toBe(200);
    expect(r.scoreB).toBe(200);
  });

  it('ALLC vs ALLD = 0:1000', () => {
    const r = play('always-cooperate', 'always-defect');
    expect(r.scoreA).toBe(0);
    expect(r.scoreB).toBe(1000);
  });

  it('TFT vs ALLD = 199:204', () => {
    const r = play('tit-for-tat', 'always-defect');
    expect(r.scoreA).toBe(199);
    expect(r.scoreB).toBe(204);
  });

  it('GRIM vs ALLD = 199:204', () => {
    const r = play('grim-trigger', 'always-defect');
    expect(r.scoreA).toBe(199);
    expect(r.scoreB).toBe(204);
  });

  it('TTFT vs ALLD = 199:204', () => {
    const r = play('two-tits-for-tat', 'always-defect');
    expect(r.scoreA).toBe(199);
    expect(r.scoreB).toBe(204);
  });

  it('SOFT MAJORITY vs ALLD = 199:204', () => {
    const r = play('soft-majority', 'always-defect');
    expect(r.scoreA).toBe(199);
    expect(r.scoreB).toBe(204);
  });

  it('TF2T vs ALLD = 198:208', () => {
    const r = play('tit-for-two-tats', 'always-defect');
    expect(r.scoreA).toBe(198);
    expect(r.scoreB).toBe(208);
  });

  it('PAVLOV vs ALLD = 100:600', () => {
    const r = play('pavlov', 'always-defect');
    expect(r.scoreA).toBe(100);
    expect(r.scoreB).toBe(600);
  });

  it('STFT vs TFT = 500:500', () => {
    const r = play('suspicious-tft', 'tit-for-tat');
    expect(r.scoreA).toBe(500);
    expect(r.scoreB).toBe(500);
  });

  it('HARD MAJORITY vs TFT = 500:500', () => {
    const r = play('hard-majority', 'tit-for-tat');
    expect(r.scoreA).toBe(500);
    expect(r.scoreB).toBe(500);
  });
});

describe('gametheory/strategies: поведенческие тесты', () => {
  it('GRIM: после первого D соперника все последующие ходы = D', () => {
    const traitor = { id: 'traitor', play: (ctx) => (ctx.round === 3 ? 'D' : 'C') };
    const result = playMatch(getStrategy('grim-trigger'), traitor, { rounds: 10, noise: 0, rng: makeRng('grim-behavior') });
    expect(result.movesA.slice(4)).toEqual(new Array(6).fill('D'));
  });

  it('TF2T: одиночный D не вызывает ответа; два подряд — вызывают', () => {
    const single = { id: 'single', play: (ctx) => (ctx.round === 2 ? 'D' : 'C') };
    const r1 = playMatch(getStrategy('tit-for-two-tats'), single, { rounds: 6, noise: 0, rng: makeRng('tf2t-single') });
    expect(r1.movesA[3]).toBe('C');

    const double = { id: 'double', play: (ctx) => (ctx.round === 2 || ctx.round === 3 ? 'D' : 'C') };
    const r2 = playMatch(getStrategy('tit-for-two-tats'), double, { rounds: 6, noise: 0, rng: makeRng('tf2t-double') });
    expect(r2.movesA[4]).toBe('D');
  });

  it('TTFT: один D соперника → ровно два D в ответ', () => {
    const single = { id: 'single', play: (ctx) => (ctx.round === 2 ? 'D' : 'C') };
    const r = playMatch(getStrategy('two-tits-for-tat'), single, { rounds: 8, noise: 0, rng: makeRng('ttft-single') });
    expect(r.movesA.slice(3, 5)).toEqual(['D', 'D']);
    expect(r.movesA[5]).toBe('C');
  });

  it('PAVLOV: (C,C)→C, (C,D)→D, (D,D)→C, (D,C)→D', () => {
    const scripted = { id: 'scripted', play: (ctx) => ['C', 'D', 'D', 'C'][ctx.round] ?? 'C' };
    const r = playMatch(getStrategy('pavlov'), scripted, { rounds: 5, noise: 0, rng: makeRng('pavlov-behavior') });
    // round0: (C,C)->win, round1 стратегия повторяет C
    expect(r.movesA[1]).toBe('C');
    // round1: (C,D)->проигрыш(S), round2 инвертирует C->D
    expect(r.movesA[2]).toBe('D');
    // round2: (D,D)->выигрыш(P входит в {P,S}? нет P — проигрыш), round3 инвертирует D->C
    expect(r.movesA[3]).toBe('C');
    // round3: (C,C)->выигрыш(R), round4 повторяет C
    expect(r.movesA[4]).toBe('C');
  });

  it('GRADUAL: после первого D — ровно один D, затем ровно два C', () => {
    const r = playMatch(getStrategy('gradual'), getStrategy('always-defect'), {
      rounds: 10,
      noise: 0,
      rng: makeRng('gradual-behavior'),
    });
    expect(r.movesA.join('')).toBe('CDCCDDCCDD');
  });

  it('SMAJ первый ход C, HMAJ первый ход D', () => {
    const r = playMatch(getStrategy('soft-majority'), getStrategy('hard-majority'), {
      rounds: 1,
      noise: 0,
      rng: makeRng('majority-first'),
    });
    expect(r.movesA[0]).toBe('C');
    expect(r.movesB[0]).toBe('D');
  });

  it('ALLD: ни одного C за 1000 раундов', () => {
    const r = playMatch(getStrategy('always-defect'), getStrategy('always-cooperate'), {
      rounds: 1000,
      noise: 0,
      rng: makeRng('alld-1000'),
    });
    expect(r.movesA.includes('C')).toBe(false);
  });

  it('TESTER: без ответного D переходит к эксплуатации', () => {
    const r = playMatch(getStrategy('tester'), getStrategy('always-cooperate'), {
      rounds: 200,
      noise: 0,
      rng: makeRng('tester-exploit'),
    });
    expect(r.scoreA).toBe(800);
    expect(r.scoreB).toBe(300);
  });

  it('TESTER: с ответным D извиняется и играет TFT', () => {
    const r = playMatch(getStrategy('tester'), getStrategy('tit-for-tat'), {
      rounds: 200,
      noise: 0,
      rng: makeRng('tester-apology'),
    });
    // Раунды 1 и 2 — явное извинение кооперацией после пробного D.
    expect(r.movesA[1]).toBe('C');
    expect(r.movesA[2]).toBe('C');
    // Далее ведёт себя как TFT: повторяет последний ход соперника.
    for (let i = 4; i < 20; i++) {
      expect(r.movesA[i]).toBe(r.movesB[i - 1]);
    }
  });

  it('PROBER: против ALLC переходит в режим постоянного D', () => {
    const r = playMatch(getStrategy('prober'), getStrategy('always-cooperate'), {
      rounds: 20,
      noise: 0,
      rng: makeRng('prober-exploit'),
    });
    expect(r.movesA.slice(4)).toEqual(new Array(16).fill('D'));
  });

  it('Стохастические стратегии воспроизводимы при фиксированном seed', () => {
    for (const id of ['random', 'joss', 'generous-tft']) {
      const opts = { rounds: 100, noise: 0, rng: makeRng(`repro:${id}`) };
      const opponent = getStrategy(id === 'generous-tft' ? 'always-defect' : 'tit-for-tat');
      const r1 = playMatch(getStrategy(id), opponent, { ...opts, rng: makeRng(`repro:${id}`) });
      const r2 = playMatch(getStrategy(id), opponent, { ...opts, rng: makeRng(`repro:${id}`) });
      expect(r1).toEqual(r2);
    }
  });

  it('Ни одна стратегия не мутирует переданную историю', () => {
    // match.js передаёт замороженные (Object.freeze) снимки own/opponent —
    // любая попытка мутации бросила бы исключение и уронила бы этот прогон.
    for (const strat of STRATEGIES) {
      const result = playMatch(strat, getStrategy('tit-for-tat'), {
        rounds: 20,
        noise: 0.1,
        rng: makeRng(`no-mutate:${strat.id}`),
      });
      expect(result.movesA.length).toBe(20);
    }
  });

  it('Все стратегии работают при матрице {T:10,R:6,P:2,S:1} без падений', () => {
    for (const a of STRATEGIES) {
      for (const b of STRATEGIES) {
        const result = playMatch(a, b, {
          rounds: 30,
          noise: 0.02,
          payoff: CUSTOM_PAYOFF,
          rng: makeRng(`custom-payoff:${a.id}:${b.id}`),
        });
        expect(result.rounds).toBe(30);
      }
    }
  });
});

describe('gametheory/strategies: словари и реестр', () => {
  it('у каждой стратегии есть name, desc, lesson в обоих словарях', () => {
    for (const strat of STRATEGIES) {
      const nameKey = `gt.strategy.${strat.id}.name`;
      const descKey = `gt.strategy.${strat.id}.desc`;
      const lessonKey = `gt.strategy.${strat.id}.lesson`;
      expect(typeof EN[nameKey]).toBe('string');
      expect(typeof EN[descKey]).toBe('string');
      expect(typeof EN[lessonKey]).toBe('string');
      expect(typeof RU[nameKey]).toBe('string');
      expect(typeof RU[descKey]).toBe('string');
      expect(typeof RU[lessonKey]).toBe('string');
    }
  });

  it('STRATEGIES содержит 16 стратегий с уникальными id', () => {
    expect(STRATEGIES.length).toBe(16);
    expect(new Set(STRATEGIES.map((s) => s.id)).size).toBe(16);
  });

  it('CLASSIC_SET содержит 6 участников первого турнира Аксельрода', () => {
    expect(CLASSIC_SET.length).toBe(6);
    for (const id of CLASSIC_SET) {
      expect(getStrategy(id).id).toBe(id);
    }
  });

  it('DEFAULT_PARTICIPANTS включает всех 16', () => {
    expect(DEFAULT_PARTICIPANTS.length).toBe(16);
  });

  it('getStrategy бросает на неизвестном id', () => {
    expect(() => getStrategy('no-such-strategy')).toThrow();
  });
});
