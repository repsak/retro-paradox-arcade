// Не обращается к DOM — чистая функция от уже сыгранного MatchResult.
//
// docs/stages/STAGE_17.md, docs/06_gametheory_domain.md §5.
//
// Паттерны проверяются по РЕАЛИЗОВАННЫМ ходам (movesA/movesB) — это то, что
// видно на арене — кроме «помехи», которая по определению сравнивает
// намерение с реализацией. «Эхо» намеренно не проверяет, что серия начата
// именно одиночной помехой (это нарративная, а не вычислимая деталь) —
// достаточно самого факта ≥4 раундов подряд взаимного D.

const ECHO_LEN = 4;
const EXPLOITATION_LEN = 10;
const STABLE_COOP_LEN = 20;
const ANTIPHASE_LEN = 6;

// От самых редких/значимых — к самым частым. При одновременном срабатывании
// нескольких паттернов на одном раунде побеждает первый подходящий отсюда
// (эхо и противофаза важнее «ответного наказания» — STAGE_17).
const PRIORITY = [
  'grimTriggered',
  'echo',
  'antiphase',
  'firstDefect',
  'exploitation',
  'stableCoop',
  'recovery',
  'retaliation',
  'noise',
];

function streak(A, B, round, len, predicate) {
  const start = round - len + 1;
  if (start < 0) return false;
  for (let i = start; i <= round; i++) {
    if (!predicate(A[i], B[i])) return false;
  }
  return true;
}

function isFirstDefect(A, B, round) {
  if (A[round] !== 'D' && B[round] !== 'D') return false;
  for (let i = 0; i < round; i++) {
    if (A[i] === 'D' || B[i] === 'D') return false;
  }
  return true;
}

function isRetaliation(A, B, round) {
  if (round === 0) return false;
  return (A[round] === 'D' && B[round - 1] === 'D') || (B[round] === 'D' && A[round - 1] === 'D');
}

function isEcho(A, B, round) {
  return streak(A, B, round, ECHO_LEN, (a, b) => a === 'D' && b === 'D');
}

function isStableCoop(A, B, round) {
  return streak(A, B, round, STABLE_COOP_LEN, (a, b) => a === 'C' && b === 'C');
}

function exploitationDirection(A, B, round) {
  if (streak(A, B, round, EXPLOITATION_LEN, (a, b) => a === 'D' && b === 'C')) return 'a';
  if (streak(A, B, round, EXPLOITATION_LEN, (a, b) => a === 'C' && b === 'D')) return 'b';
  return null;
}

function isAntiphase(A, B, round) {
  const start = round - ANTIPHASE_LEN + 1;
  if (start < 0) return false;
  for (let i = start; i <= round; i++) {
    if (A[i] === B[i]) return false; // ровно один D в раунде
  }
  for (let i = start + 1; i <= round; i++) {
    if ((A[i] === 'D') === (A[i - 1] === 'D')) return false; // предатель обязан меняться каждый раунд
  }
  return true;
}

function isRecovery(A, B, round) {
  if (round === 0) return false;
  const now = A[round] === 'C' && B[round] === 'C';
  const before = A[round - 1] === 'C' && B[round - 1] === 'C';
  return now && !before;
}

/** Сторона, чей GRIM именно на этом раунде впервые перешёл на D (или null). */
function grimFlipSide(match, round) {
  if (match.aId === 'grim-trigger' && match.intentA[round] === 'D'
    && (round === 0 || match.intentA[round - 1] === 'C')) return 'a';
  if (match.bId === 'grim-trigger' && match.intentB[round] === 'D'
    && (round === 0 || match.intentB[round - 1] === 'C')) return 'b';
  return null;
}

/**
 * @param {import('./match.js').MatchResult} match — обязателен `recordMoves: true`
 * @param {number} round 0-based индекс последнего сыгранного раунда
 * @returns {string[]} активные на этом раунде ключи паттернов, от самого важного к менее важному
 */
export function detectPatterns(match, round) {
  const A = match.movesA;
  const B = match.movesB;
  if (!A || !B || round < 0 || round >= A.length) return [];

  const active = new Set();
  if (grimFlipSide(match, round)) active.add('grimTriggered');
  if (isEcho(A, B, round)) active.add('echo');
  if (isAntiphase(A, B, round)) active.add('antiphase');
  if (isFirstDefect(A, B, round)) active.add('firstDefect');
  if (exploitationDirection(A, B, round)) active.add('exploitation');
  if (isStableCoop(A, B, round)) active.add('stableCoop');
  if (isRecovery(A, B, round)) active.add('recovery');
  if (isRetaliation(A, B, round)) active.add('retaliation');
  if (match.noiseEvents?.includes(round)) active.add('noise');

  return PRIORITY.filter((key) => active.has(key));
}

/**
 * Сторона, к которой относится именной паттерн ('firstDefect', 'retaliation',
 * 'exploitation', 'grimTriggered' — «доит» сторона возвращается как actor).
 * @returns {'a'|'b'|null}
 */
export function patternActor(key, match, round) {
  const A = match.movesA;
  const B = match.movesB;
  switch (key) {
    case 'firstDefect':
      return A[round] === 'D' ? 'a' : 'b';
    case 'retaliation':
      return A[round] === 'D' && B[round - 1] === 'D' ? 'a' : 'b';
    case 'exploitation':
      return exploitationDirection(A, B, round);
    case 'grimTriggered':
      return grimFlipSide(match, round);
    default:
      return null;
  }
}
