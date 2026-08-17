// Работает и в основном потоке, и в Web Worker: не обращается к document/window.
//
// Соглашение о производных потоках случайности одного прогона —
// разные подсистемы получают derived seed, а не общий RNG:
//   hashSeed(seed + ':perm')    перестановка
//   hashSeed(seed + ':strat')   решения стратегии
//   hashSeed(seed + ':noise')   шум в дилемме
// Это гарантирует, что в режиме «Дуэль» обе стратегии видят одну и ту же
// перестановку, но собственную независимую случайность.

/**
 * xmur3: произвольная строка → 32-битное зерно.
 * @param {string} str
 * @returns {number} uint32
 */
export function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * mulberry32: быстрый 32-битный ГПСЧ.
 * @param {string|number} seed
 * @returns {() => number} функция () => [0,1), с .state()
 */
export function makeRng(seed) {
  let a = typeof seed === 'string' ? hashSeed(seed) : (seed >>> 0);

  function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  rng.state = () => a >>> 0;
  return rng;
}

/**
 * Целое в [0, maxExclusive) методом отбрасывания — без модульного смещения.
 * @param {() => number} rng
 * @param {number} maxExclusive
 */
export function randInt(rng, maxExclusive) {
  const range = maxExclusive >>> 0;
  const limit = Math.floor(0x100000000 / range) * range;
  let x;
  do {
    x = Math.floor(rng() * 0x100000000);
  } while (x >= limit);
  return x % range;
}

/**
 * Частичный Фишер–Йейтс: m различных индексов из [0, n).
 * @param {() => number} rng
 * @param {number} n
 * @param {number} m
 * @param {Int32Array} [out] переиспользуемый буфер длины m
 * @returns {Int32Array}
 */
export function sampleWithoutReplacement(rng, n, m, out) {
  const result = out || new Int32Array(m);
  const pool = new Int32Array(n);
  for (let i = 0; i < n; i++) pool[i] = i;

  for (let i = 0; i < m; i++) {
    const j = i + randInt(rng, n - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
    result[i] = pool[i];
  }
  return result;
}
