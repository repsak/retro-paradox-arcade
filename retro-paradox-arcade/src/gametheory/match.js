// Не обращается к DOM — работает и в основном потоке, и в Web Worker.
//
// docs/06_gametheory_domain.md §2.
//
// Асимметрия «намерение / наблюдение» — не деталь реализации, а суть
// моделирования шума: в собственную историю пишется НАМЕРЕНИЕ, в историю
// соперника — РЕАЛИЗОВАННЫЙ (возможно, инвертированный шумом) ход. Именно
// поэтому TFT после чужой помехи «помнит», что сам сотрудничал, но видит
// от соперника предательство, и отвечает ударом.
//
// Инвариант одновременности обеспечивается тем, что A и B получают
// независимые потоки случайности (rngA, rngB) и независимый поток шума
// (rngNoise), выделенные из общего rng ДО начала раундов. Ни один из этих
// потоков не завязан на порядок, в котором движок вызывает play() для
// A и B внутри раунда — поэтому результат не зависит от этого порядка.
//
// Длина матча (opts.rounds vs opts.delta) — расширение относительно
// буквальной сигнатуры из docs/stages/STAGE_14.md: спецификация описывает
// два режима длины («Как задаётся»), но приведённая там сигнатура
// перечисляет только `rounds`. Геометрический режим нуждается в отдельном
// параметре δ, поэтому добавлено опциональное поле `delta`: если оно
// задано, `rounds` игнорируется и длина матча — геометрическая случайная
// величина с `E[M] = 1/(1-delta)`.

import { DEFAULT_PAYOFF, score } from './payoff.js';
import { makeRng } from '../core/rng.js';

const COOPERATE = 'C';
const DEFECT = 'D';

function invert(move) {
  return move === COOPERATE ? DEFECT : COOPERATE;
}

// Заимствует одно число из общего потока, чтобы детерминированно засеять
// независимый под-поток — порядок таких заимствований фиксирован (rngA,
// затем rngB, затем rngNoise) и не зависит от порядка вызова play().
function deriveRng(rng) {
  return makeRng(Math.floor(rng() * 0x100000000) >>> 0);
}

function frozenSnapshot(history) {
  return Object.freeze(history.slice());
}

// Экспортируется отдельно, чтобы tournament.js мог сгенерировать длину матча
// один раз на пару (а не на повтор) и передать playMatch готовое число раундов.
export function generateGeometricRounds(rng, delta) {
  let rounds = 1;
  while (rng() < delta) rounds++;
  return rounds;
}

/**
 * @typedef {Object} Player
 * @property {string} [id]
 * @property {function(): Object} [init] создаёт приватное состояние стратегии
 * @property {function(MoveContext, Object, Object=): ('C'|'D')} play
 * @property {Object} [params]
 */

/**
 * @typedef {Object} MoveContext
 * @property {ReadonlyArray<'C'|'D'>} own замороженные СОБСТВЕННЫЕ намерения
 * @property {ReadonlyArray<'C'|'D'>} opponent замороженные НАБЛЮДАЕМЫЕ ходы соперника
 * @property {number} round 0-based
 * @property {number} totalRounds -1, если стратегиям не сообщается
 * @property {() => number} rng
 * @property {{T:number,R:number,P:number,S:number}} payoff
 */

/**
 * @typedef {Object} MatchResult
 * @property {string|null} aId
 * @property {string|null} bId
 * @property {Array<'C'|'D'>|null} movesA реализованные ходы
 * @property {Array<'C'|'D'>|null} movesB
 * @property {Array<'C'|'D'>|null} intentA намерения
 * @property {Array<'C'|'D'>|null} intentB
 * @property {number} scoreA
 * @property {number} scoreB
 * @property {number} rounds
 * @property {number} coopRateA
 * @property {number} coopRateB
 * @property {number[]} noiseEvents индексы раундов, где сработал шум хотя бы у одной из сторон
 */

/**
 * Разыгрывает одну повторяющуюся дилемму заключённого между A и B.
 * @param {Player} a
 * @param {Player} b
 * @param {{rounds?: number, delta?: number, noise?: number,
 *   payoff?: {T:number,R:number,P:number,S:number}, rng: () => number,
 *   recordMoves?: boolean, knowLength?: boolean}} opts
 * @returns {MatchResult}
 */
export function playMatch(a, b, opts) {
  const {
    rounds,
    delta,
    noise = 0,
    payoff = DEFAULT_PAYOFF,
    rng,
    recordMoves = true,
    knowLength = false,
  } = opts;

  const rngA = deriveRng(rng);
  const rngB = deriveRng(rng);
  const rngNoise = deriveRng(rng);

  const totalRoundsPlanned = typeof delta === 'number'
    ? generateGeometricRounds(rng, delta)
    : rounds;
  const disclosedRounds = knowLength ? totalRoundsPlanned : -1;

  const stateA = a.init ? a.init() : undefined;
  const stateB = b.init ? b.init() : undefined;

  // ownX  — намерения X (= intentX в результате)
  // obsX  — реализованные ходы X, как их видит соперник (= movesX в результате)
  const ownA = [];
  const obsA = [];
  const ownB = [];
  const obsB = [];

  const noiseEvents = [];
  let scoreA = 0;
  let scoreB = 0;
  let coopIntentA = 0;
  let coopIntentB = 0;

  for (let round = 0; round < totalRoundsPlanned; round++) {
    const ctxA = {
      own: frozenSnapshot(ownA),
      opponent: frozenSnapshot(obsB),
      round,
      totalRounds: disclosedRounds,
      rng: rngA,
      payoff,
    };
    const ctxB = {
      own: frozenSnapshot(ownB),
      opponent: frozenSnapshot(obsA),
      round,
      totalRounds: disclosedRounds,
      rng: rngB,
      payoff,
    };

    const intentA = a.play(ctxA, stateA, a.params);
    const intentB = b.play(ctxB, stateB, b.params);

    const noisedA = rngNoise() < noise;
    const noisedB = rngNoise() < noise;
    const realA = noisedA ? invert(intentA) : intentA;
    const realB = noisedB ? invert(intentB) : intentB;
    if (noisedA || noisedB) noiseEvents.push(round);

    const [sA, sB] = score(realA, realB, payoff);
    scoreA += sA;
    scoreB += sB;
    if (intentA === COOPERATE) coopIntentA++;
    if (intentB === COOPERATE) coopIntentB++;

    ownA.push(intentA);
    obsA.push(realA);
    ownB.push(intentB);
    obsB.push(realB);
  }

  return {
    aId: a.id ?? null,
    bId: b.id ?? null,
    movesA: recordMoves ? obsA : null,
    movesB: recordMoves ? obsB : null,
    intentA: recordMoves ? ownA : null,
    intentB: recordMoves ? ownB : null,
    scoreA,
    scoreB,
    rounds: totalRoundsPlanned,
    coopRateA: totalRoundsPlanned > 0 ? coopIntentA / totalRoundsPlanned : 0,
    coopRateB: totalRoundsPlanned > 0 ? coopIntentB / totalRoundsPlanned : 0,
    noiseEvents,
  };
}
