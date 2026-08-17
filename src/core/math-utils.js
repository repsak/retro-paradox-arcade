// Работает и в основном потоке, и в Web Worker: не обращается к document/window.

const SUPERSCRIPT_DIGITS = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³',
  '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

function toSuperscript(n) {
  return String(n).split('').map((ch) => SUPERSCRIPT_DIGITS[ch] ?? ch).join('');
}

function formatNumber(x, digits, locale) {
  if (locale) {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(x);
  }
  return x.toFixed(digits);
}

/** Гармоническое число H_n. Для n ≤ 10⁴ — прямая сумма (точность достаточна). */
export function harmonic(n) {
  let sum = 0;
  for (let i = 1; i <= n; i++) sum += 1 / i;
  return sum;
}

/**
 * P(успех, циклическая стратегия) = 1 − Σ_{l=K+1}^{N} 1/l.
 * Реализовано через прямую сумму хвоста, а не разность H_N − H_K:
 * на два порядка точнее (см. docs/11_testing_and_acceptance.md §2)
 * и требует N−K операций вместо 2N.
 */
export function prisonersSuccessProbability(n, k) {
  let tail = 0;
  for (let l = k + 1; l <= n; l++) tail += 1 / l;
  return 1 - tail;
}

/** Формула точна только при k ≥ n/2; иначе она даёт оценку сверху — UI обязан это показать. */
export function isExactFormula(n, k) {
  return k >= n / 2;
}

/** (k/n)^n — наивная стратегия. */
export function naiveSuccessProbability(n, k) {
  return Math.pow(k / n, n);
}

/** Асимптотика 1 + ln(alpha) при alpha = k/n ∈ [0.5, 1]. */
export function asymptoticSuccessProbability(alpha) {
  return 1 + Math.log(alpha);
}

/** Порог дисконта для GRIM: δ ≥ (T−R)/(T−P). */
export function cooperationThreshold({ T, R, P }) {
  return (T - R) / (T - P);
}

/** Мантисса × 10^показатель. 1.3e30 → «1.3 · 10³⁰». Для x = 0 вернёт «0 · 10⁰». */
export function formatScientific(x, digits = 1, locale) {
  const exponent = x === 0 ? 0 : Math.floor(Math.log10(Math.abs(x)));
  const mantissa = x === 0 ? 0 : x / Math.pow(10, exponent);
  return `${formatNumber(mantissa, digits, locale)} · 10${toSuperscript(exponent)}`;
}

/**
 * Человекочитаемая вероятность.
 * 0.311828 → «31.183 %»; 7.89e-31 → «7.89 · 10⁻³¹» (порог научной нотации — 1e-4).
 * `locale` не задан — разделитель «.»; иначе форматирование через Intl.NumberFormat.
 */
export function formatProbability(p, digits = 3, locale) {
  if (p !== 0 && Math.abs(p) < 1e-4) {
    return formatScientific(p, Math.max(digits - 1, 0), locale);
  }
  return `${formatNumber(p * 100, digits, locale)} %`;
}

/** Разделение разрядов: 1234567 → «1 234 567» (без locale — обычный пробел). */
export function formatInt(x, locale) {
  if (locale) {
    return new Intl.NumberFormat(locale).format(x);
  }
  return Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** √(p(1−p)/m) — стандартное отклонение доли по m испытаниям, для допусков Монте-Карло. */
export function binomialSigma(p, m) {
  return Math.sqrt((p * (1 - p)) / m);
}
