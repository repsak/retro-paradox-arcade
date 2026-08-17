// Работает и в основном потоке, и в Web Worker: не обращается к document/window.
// Индексация 0-based (см. src/core/permutation.js).

/**
 * @param {Int32Array} perm
 * @param {number} prisoner
 * @param {Int32Array|number[]} openedBoxes
 * @param {number} count сколько первых элементов openedBoxes учитывать
 * @returns {number} индекс t в openedBoxes, на котором найден номер, или -1
 */
export function checkSuccess(perm, prisoner, openedBoxes, count) {
  for (let t = 0; t < count; t++) {
    if (perm[openedBoxes[t]] === prisoner) return t;
  }
  return -1;
}

/**
 * @param {{cycleLenOf: Int32Array}} decomposition
 * @param {number} prisoner
 * @param {number} k
 * @returns {boolean}
 */
export function cycleStrategySucceeds(decomposition, prisoner, k) {
  return decomposition.cycleLenOf[prisoner] <= k;
}
