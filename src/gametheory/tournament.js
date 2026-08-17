// Не обращается к DOM — работает и в основном потоке, и в Web Worker.
//
// docs/06_gametheory_domain.md §4, docs/01_architecture.md §6.3.
//
// Производный seed на КАЖДЫЙ матч (а не общий rng на весь турнир) —
// центральное архитектурное решение: `hashSeed(`${seed}:${i}:${j}:${rep}`)`
// зависит только от идентичности пары и номера повтора, а не от того, в
// каком порядке движок перебирает пары. Отсюда сразу три свойства:
// результат не зависит от порядка перебора, турнир можно прервать и
// досчитать оставшиеся пары, а в будущем — распараллелить без изменения
// итоговой таблицы.
//
// При `randomLength` длина матча генерируется один раз НА ПАРУ (отдельным
// производным потоком со суффиксом `:length`, не пересекающимся с `:${rep}`,
// т.к. rep — всегда число) и используется одинаковой для всех её повторов —
// иначе сравнение стратегий в паре было бы нечестным.

import { DEFAULT_PAYOFF } from './payoff.js';
import { playMatch, generateGeometricRounds } from './match.js';
import { getStrategy } from './strategies/index.js';
import { hashSeed, makeRng } from '../core/rng.js';

const WIN = 0;
const DRAW = 1;
const LOSS = 2;

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function buildPairIndices(n, selfPlay) {
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = selfPlay ? i : i + 1; j < n; j++) pairs.push([i, j]);
  }
  return pairs;
}

/** Единственная верная точка сравнения пары — суммарные очки за все повторы. */
function verdict(scoreSelf, scoreOpponent) {
  if (scoreSelf > scoreOpponent) return WIN;
  if (scoreSelf < scoreOpponent) return LOSS;
  return DRAW;
}

function mirrorVerdict(v) {
  return LOSS - v + WIN; // WIN<->LOSS, DRAW остаётся DRAW
}

function playPair(strategyA, strategyB, i, j, cfg) {
  const { seed, repeats, noise, payoff, randomLength, delta, knowLength, rounds } = cfg;

  const matchRounds = randomLength
    ? generateGeometricRounds(makeRng(hashSeed(`${seed}:${i}:${j}:length`)), delta)
    : rounds;

  let sumScoreA = 0;
  let sumScoreB = 0;
  let sumCoopA = 0;
  let sumCoopB = 0;

  for (let rep = 1; rep <= repeats; rep++) {
    const seedMatch = hashSeed(`${seed}:${i}:${j}:${rep}`);
    const result = playMatch(strategyA, strategyB, {
      rounds: matchRounds,
      noise,
      payoff,
      rng: makeRng(seedMatch),
      recordMoves: false,
      knowLength,
    });
    sumScoreA += result.scoreA;
    sumScoreB += result.scoreB;
    sumCoopA += result.coopRateA * result.rounds;
    sumCoopB += result.coopRateB * result.rounds;
  }

  return {
    totalRoundsPlayed: repeats * matchRounds,
    sumScoreA,
    sumScoreB,
    sumCoopA,
    sumCoopB,
  };
}

/**
 * Пошаговое ядро турнира: генератор, yield-ящий прогресс после каждой пары.
 * `runTournament` — синхронный дренаж этого генератора; `tournament.worker.js`
 * дренирует его чанками через setTimeout(0), что даёт кооперативную отмену
 * между парами и не блокирует поток (см. NFR-03b).
 * @param {string[]} ids
 * @param {Object} opts
 * @yields {{donePairs: number, totalPairs: number, elapsedMs: number}}
 * @returns {TournamentResult}
 */
export function* iterateTournament(ids, opts = {}) {
  const {
    rounds,
    repeats = 1,
    noise = 0,
    payoff = DEFAULT_PAYOFF,
    seed = '',
    selfPlay = true,
    randomLength = false,
    delta,
    knowLength = false,
  } = opts;

  const n = ids.length;
  const strategies = ids.map((id) => getStrategy(id));
  const pairs = buildPairIndices(n, selfPlay);
  const totalPairs = pairs.length;
  const cfg = { seed, repeats, noise, payoff, randomLength, delta, knowLength, rounds };

  const pairMeanScore = new Float64Array(n * n);
  const pairCoopRate = new Float64Array(n * n);
  const pairWDL = new Int32Array(n * n * 3);

  // Накопители для standings: только "своя" сторона каждой пары (для i<j —
  // сторона A досталась i, сторона B — j; для диагонали i===j считается
  // только сторона A, иначе самоигра весила бы вдвое больше обычного матча).
  const totalScore = new Float64Array(n);
  const totalRoundsForMean = new Float64Array(n);
  const totalCoopRounds = new Float64Array(n);
  const wins = new Int32Array(n);
  const draws = new Int32Array(n);
  const losses = new Int32Array(n);

  const startedAt = now();

  for (let p = 0; p < pairs.length; p++) {
    const [i, j] = pairs[p];
    const { totalRoundsPlayed, sumScoreA, sumScoreB, sumCoopA, sumCoopB } = playPair(
      strategies[i],
      strategies[j],
      i,
      j,
      cfg,
    );

    pairMeanScore[i * n + j] = sumScoreA / totalRoundsPlayed;
    pairCoopRate[i * n + j] = sumCoopA / totalRoundsPlayed;

    const v = verdict(sumScoreA, sumScoreB);
    pairWDL[(i * n + j) * 3 + v]++;

    totalScore[i] += sumScoreA;
    totalRoundsForMean[i] += totalRoundsPlayed;
    totalCoopRounds[i] += sumCoopA;
    if (v === WIN) wins[i]++;
    else if (v === DRAW) draws[i]++;
    else losses[i]++;

    if (j !== i) {
      pairMeanScore[j * n + i] = sumScoreB / totalRoundsPlayed;
      pairCoopRate[j * n + i] = sumCoopB / totalRoundsPlayed;

      const vB = mirrorVerdict(v);
      pairWDL[(j * n + i) * 3 + vB]++;

      totalScore[j] += sumScoreB;
      totalRoundsForMean[j] += totalRoundsPlayed;
      totalCoopRounds[j] += sumCoopB;
      if (vB === WIN) wins[j]++;
      else if (vB === DRAW) draws[j]++;
      else losses[j]++;
    }

    yield { donePairs: p + 1, totalPairs, elapsedMs: now() - startedAt };
  }

  const standings = ids
    .map((id, i) => {
      const descriptor = strategies[i];
      const denom = totalRoundsForMean[i];
      return {
        id,
        totalScore: totalScore[i],
        meanPerRound: denom > 0 ? totalScore[i] / denom : 0,
        coopRate: denom > 0 ? totalCoopRounds[i] / denom : 0,
        wins: wins[i],
        draws: draws[i],
        losses: losses[i],
        nice: descriptor.nice,
        forgiving: descriptor.forgiving,
        retaliatory: descriptor.retaliatory,
        clear: descriptor.clear,
      };
    })
    .sort((a, b) => b.meanPerRound - a.meanPerRound)
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  return {
    participants: ids.slice(),
    pairMeanScore,
    pairCoopRate,
    pairWDL,
    standings,
    config: { rounds, repeats, noise, payoff, seed, selfPlay, randomLength, delta, knowLength },
    elapsedMs: now() - startedAt,
    cancelled: false,
  };
}

/**
 * @param {string[]} ids
 * @param {{rounds?: number, repeats?: number, noise?: number,
 *   payoff?: {T:number,R:number,P:number,S:number}, seed?: string,
 *   selfPlay?: boolean, randomLength?: boolean, delta?: number,
 *   knowLength?: boolean, onProgress?: (p: Object) => void}} opts
 * @returns {TournamentResult}
 */
export function runTournament(ids, opts = {}) {
  const gen = iterateTournament(ids, opts);
  let step = gen.next();
  while (!step.done) {
    opts.onProgress?.(step.value);
    step = gen.next();
  }
  return step.value;
}
