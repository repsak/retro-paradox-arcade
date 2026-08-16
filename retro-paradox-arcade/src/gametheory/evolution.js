// Экологический (эволюционный) режим — дискретная репликаторная динамика
// на матрице средних выплат турнира (docs/06_gametheory_domain.md §6,
// docs/stages/STAGE_19.md). Не обращается к DOM.
//
// Ключевое отличие от турнира: турнир отвечает «кто наберёт больше очков
// в этой конкретной компании», эволюция — «какая стратегия захватит
// популяцию, если успешные размножаются». Вход — уже посчитанный
// TournamentResult (нужна только `pairMeanScore`, среднее очко за раунд —
// именно поэтому STAGE_16 обязан хранить матрицу в этом формате).

export const DEFAULT_EXTINCTION_THRESHOLD = 0.001;
const FIXED_POINT_EPSILON = 1e-6;

function equalShares(n) {
  const shares = new Float64Array(n);
  shares.fill(1 / n);
  return shares;
}

/** Нормирует на месте так, чтобы Σ = 1; массив из нулей оставляет как есть. */
function normalize(shares) {
  let sum = 0;
  for (let i = 0; i < shares.length; i++) sum += shares[i];
  if (sum === 0) return;
  for (let i = 0; i < shares.length; i++) shares[i] /= sum;
}

/**
 * @param {import('./tournament.js').TournamentResult} tournament
 * @param {{generations?: number, initialShares?: number[]|Float64Array,
 *          extinctionThreshold?: number}} [opts]
 * @returns {{participants: string[], generations: Float64Array[],
 *            extinctions: Record<string, number>, finalShares: Record<string, number>,
 *            fixedPointAt: number, dominant: string|null}}
 */
export function runEvolution(tournament, opts = {}) {
  const { participants, pairMeanScore } = tournament;
  const n = participants.length;
  if (n === 0) throw new Error('runEvolution: пустой список участников');

  const {
    generations = 200,
    initialShares,
    extinctionThreshold = DEFAULT_EXTINCTION_THRESHOLD,
  } = opts;

  let x = initialShares ? Float64Array.from(initialShares) : equalShares(n);
  normalize(x);

  const A = pairMeanScore;
  const trace = [x.slice()];
  const extinctions = {};
  let fixedPointAt = -1;

  for (let gen = 0; gen < generations; gen++) {
    const fitness = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < n; j++) sum += x[j] * A[i * n + j];
      fitness[i] = sum;
    }

    let meanFitness = 0;
    for (let i = 0; i < n; i++) meanFitness += x[i] * fitness[i];

    if (meanFitness === 0) {
      throw new Error(
        'runEvolution: средняя приспособленность популяции равна нулю — репликаторная ' +
        'динамика не определена (проверьте матрицу выплат)'
      );
    }

    const next = new Float64Array(n);
    for (let i = 0; i < n; i++) next[i] = (x[i] * fitness[i]) / meanFitness;

    const nextGenNumber = gen + 1;
    for (let i = 0; i < n; i++) {
      if (next[i] > 0 && next[i] < extinctionThreshold) {
        next[i] = 0;
        if (!(participants[i] in extinctions)) extinctions[participants[i]] = nextGenNumber;
      }
    }
    normalize(next);

    if (fixedPointAt === -1) {
      let maxDiff = 0;
      for (let i = 0; i < n; i++) maxDiff = Math.max(maxDiff, Math.abs(next[i] - x[i]));
      if (maxDiff < FIXED_POINT_EPSILON) fixedPointAt = nextGenNumber;
    }

    x = next;
    trace.push(x.slice());
  }

  const finalShares = {};
  let dominant = null;
  let maxShare = -1;
  for (let i = 0; i < n; i++) {
    finalShares[participants[i]] = x[i];
    if (x[i] > maxShare) {
      maxShare = x[i];
      dominant = participants[i];
    }
  }

  return {
    participants: participants.slice(),
    generations: trace,
    extinctions,
    finalShares,
    fixedPointAt,
    dominant,
  };
}

// ---------------------------------------------------------------------------
// Строка сюжета (docs/stages/STAGE_19.md «Строка сюжета») — распознаёт фазу
// по уже посчитанной траектории. «ALLD»/«хищник» здесь — не метафора для
// красоты: коллапс и вымирание в тексте явно говорят про always-defect,
// а не про любую недобрую стратегию, поэтому у них отдельная проверка.
// ---------------------------------------------------------------------------

function nastyShareSeries(result, isNice) {
  const nasty = result.participants.map((id) => !isNice(id));
  return result.generations.map((shares) => {
    let sum = 0;
    for (let i = 0; i < shares.length; i++) {
      if (nasty[i]) sum += shares[i];
    }
    return sum;
  });
}

/**
 * @param {ReturnType<typeof runEvolution>} result
 * @param {number} gen — текущее (уже показанное) поколение
 * @param {(id: string) => boolean} isNice — предикат «стратегия добрая»
 * @returns {{phase: string, params: Object}|null}
 */
export function detectStoryPhase(result, gen, isNice) {
  const g = Math.max(0, Math.min(gen, result.generations.length - 1));

  if (result.fixedPointAt !== -1 && g >= result.fixedPointAt) {
    return { phase: 'stabilized', params: {} };
  }

  const alldExtinctGen = result.extinctions['always-defect'];
  if (alldExtinctGen !== undefined && g >= alldExtinctGen) {
    return { phase: 'extinct', params: { gen: alldExtinctGen } };
  }

  const alldIndex = result.participants.indexOf('always-defect');
  if (alldIndex !== -1) {
    let peakGen = 0;
    for (let i = 1; i <= g; i++) {
      if (result.generations[i][alldIndex] > result.generations[peakGen][alldIndex]) peakGen = i;
    }
    if (peakGen > 0 && g > peakGen) return { phase: 'collapse', params: {} };
    if (peakGen > 0 && g === peakGen) return { phase: 'peak', params: {} };
  }

  if (g > 0) {
    const nasty = nastyShareSeries(result, isNice);
    if (nasty[g] > nasty[g - 1]) return { phase: 'growth', params: {} };
  }

  return null;
}
