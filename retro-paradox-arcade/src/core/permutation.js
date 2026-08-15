// Работает и в основном потоке, и в Web Worker: не обращается к document/window.
//
// ИНДЕКСАЦИЯ СТРОГО 0-BASED ВНУТРИ ЭТОГО МОДУЛЯ. 1-based номера — только при
// выводе в UI, единой точкой конверсии (там, где строится текст для экрана).
// Смешение баз — самый вероятный источник ошибок в проекте; не смешивать.

import { randInt } from './rng.js';

/**
 * Равномерно случайная перестановка (Фишер–Йейтс, обратный проход).
 * perm[box] = номер бумажки в этой коробке.
 * @param {number} n
 * @param {() => number} rng
 * @param {Int32Array} [out] переиспользуемый буфер длины n
 * @returns {Int32Array}
 */
export function randomPermutation(n, rng, out) {
  const perm = out || new Int32Array(n);
  for (let i = 0; i < n; i++) perm[i] = i;
  for (let i = n - 1; i >= 1; i--) {
    const j = randInt(rng, i + 1);
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  return perm;
}

/**
 * Полная декомпозиция на циклы, O(n).
 * @param {Int32Array} perm
 * @returns {{cycles: number[][], cycleIdOf: Int32Array, cycleLenOf: Int32Array, maxCycleLength: number}}
 */
export function decomposeCycles(perm) {
  const n = perm.length;
  const visited = new Uint8Array(n);
  const cycleIdOf = new Int32Array(n);
  const cycleLenOf = new Int32Array(n);
  const cycles = [];

  for (let s = 0; s < n; s++) {
    if (visited[s]) continue;
    const cycle = [];
    let c = s;
    while (!visited[c]) {
      visited[c] = 1;
      cycle.push(c);
      c = perm[c];
    }
    const cycleId = cycles.length;
    for (const idx of cycle) {
      cycleIdOf[idx] = cycleId;
      cycleLenOf[idx] = cycle.length;
    }
    cycles.push(cycle);
  }

  let maxCycleLength = 0;
  for (const cycle of cycles) {
    if (cycle.length > maxCycleLength) maxCycleLength = cycle.length;
  }

  return { cycles, cycleIdOf, cycleLenOf, maxCycleLength };
}

/**
 * Только длина максимального цикла — горячий путь Монте-Карло.
 * Без аллокаций: работает на переданном visitedBuffer, помеченном «эпохой»
 * вместо fill(0) между прогонами.
 * @param {Int32Array} perm
 * @param {Int32Array} visitedBuffer переиспользуемый, длины n
 * @param {number} epoch метка текущего прогона; ячейка посещена, если visitedBuffer[c] === epoch
 * @param {number} [earlyExitAbove] вернуть управление, как только maxL превысил порог
 * @returns {number}
 */
export function maxCycleLength(perm, visitedBuffer, epoch, earlyExitAbove) {
  const n = perm.length;
  let maxL = 0;

  for (let s = 0; s < n; s++) {
    if (visitedBuffer[s] === epoch) continue;
    let L = 0;
    let c = s;
    while (visitedBuffer[c] !== epoch) {
      visitedBuffer[c] = epoch;
      c = perm[c];
      L++;
    }
    if (L > maxL) maxL = L;
    if (earlyExitAbove !== undefined && maxL > earlyExitAbove) return maxL;
  }

  return maxL;
}

/**
 * @param {Int32Array} perm
 * @param {Int32Array} [out]
 * @returns {Int32Array} inv, где inv[perm[i]] === i
 */
export function inversePermutation(perm, out) {
  const n = perm.length;
  const inv = out || new Int32Array(n);
  for (let i = 0; i < n; i++) inv[perm[i]] = i;
  return inv;
}

/**
 * Композиция: (a ∘ b)[i] = a[b[i]]. out не должен совпадать с a или b.
 * @param {Int32Array} a
 * @param {Int32Array} b
 * @param {Int32Array} [out]
 * @returns {Int32Array}
 */
export function compose(a, b, out) {
  const n = a.length;
  const result = out || new Int32Array(n);
  for (let i = 0; i < n; i++) result[i] = a[b[i]];
  return result;
}

/**
 * Строковая сигнатура циклового типа для тестов: длины по убыванию, через запятую.
 * @param {Int32Array} perm
 * @returns {string} например '3,2,2,1'
 */
export function cycleTypeSignature(perm) {
  const { cycles } = decomposeCycles(perm);
  return cycles
    .map((c) => c.length)
    .sort((a, b) => b - a)
    .join(',');
}
