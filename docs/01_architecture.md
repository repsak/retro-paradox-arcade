# 01 — Архитектура

Документ описывает слои приложения, правила их взаимодействия и полные сигнатуры публичных API. Реализация любого этапа должна соответствовать контрактам отсюда.

---

## 1. Слоистая модель

```
┌───────────────────────────────────────────────────────────────┐
│  СЛОЙ 4 — ЭКРАНЫ         src/*/screen.js, src/theory/          │
│  Сборка UI, реакция на пользователя, оркестрация               │
├───────────────────────────────────────────────────────────────┤
│  СЛОЙ 3 — ПРЕДСТАВЛЕНИЕ  src/gfx/, src/ui/                     │
│  Canvas-отрисовка, DOM-контролы, графики. Не знает о домене    │
├───────────────────────────────────────────────────────────────┤
│  СЛОЙ 2 — ДОМЕН          src/prisoners/, src/gametheory/       │
│  Чистая логика симуляций. НЕ ЗНАЕТ о DOM и Canvas              │
├───────────────────────────────────────────────────────────────┤
│  СЛОЙ 1 — ЯДРО           src/core/                             │
│  RNG, перестановки, шина событий, стор, планировщик, i18n      │
└───────────────────────────────────────────────────────────────┘
```

### Железное правило изоляции

**Слои 1 и 2 не имеют права обращаться к `document`, `window`, `navigator`, `canvas`, `localStorage`.**

Причины:
- эти модули исполняются внутри Web Worker, где `document` не существует;
- их можно тестировать без браузерного окружения;
- логика остаётся детерминированной и воспроизводимой.

Исключения из `core/`: `storage.js` (обёртка над `localStorage`) и `audio.js` (Web Audio) — оба помечены в шапке файла комментарием `// BROWSER-ONLY: не импортировать в воркерах`.

---

## 2. Поток данных

### 2.1 Пошаговая симуляция заключённых

```
пользователь двигает контрол
        │
        ▼
   ui/controls.js  ──emit──►  core/store.js
                                   │ подписка
                                   ▼
                          prisoners/screen.js
                                   │
                    runSingle(config) — чистая функция
                                   │
                                   ▼
                             RunTrace  (весь прогон посчитан заранее)
                                   │
                                   ▼
                          core/scheduler.js
                          проигрывает steps[] по одному за тик
                                   │  onStep(step, index)
                                   ▼
                          prisoners/view.js
                          рисует кадр по состоянию воспроизведения
                                   │
                                   ▼
                             gfx/screen.js → canvas
```

**Ключевое решение: прогон вычисляется целиком заранее, анимация — это воспроизведение готовой трассы.**

Что это даёт:
- перемотка вперёд/назад и «пропустить до конца» — тривиальны;
- пауза не влияет на результат;
- изменение скорости не влияет на результат;
- логику можно тестировать без единого кадра отрисовки;
- отсутствует класс багов «результат зависит от FPS».

Что это стоит: память под трассу. Оценка худшего случая: N = 200, K = 200, наивная стратегия → 200 × 200 = 40 000 шагов × ~40 байт ≈ 1.6 МБ. Приемлемо.

### 2.2 Монте-Карло

```
prisoners/screen.js
        │ postMessage({config, runs})
        ▼
core/worker-pool.js ──► prisoners/montecarlo.worker.js
                                │  runSilent() × runs, чанками по 2000
                                │  postMessage({type:'progress', done, successes})
                                ▼
                        MonteCarloResult
                                │
                                ▼
                     gfx/charts.js → canvas
```

`runSilent()` не строит трассу и не аллоцирует объекты в горячем цикле — только типизированные массивы, переиспользуемые между прогонами.

### 2.3 Турнир

```
gametheory/screen.js
        │ postMessage({ids, opts})
        ▼
gametheory/tournament.worker.js
        │  для каждой пары × repeats: playMatch()
        │  прогресс после каждой пары
        ▼
TournamentResult ──► gametheory/table.js (DOM-таблица + heatmap на canvas)
                └──► gametheory/evolution.js (по запросу)
```

Матчи для визуализации дуэли (FR-G-07) считаются **в основном потоке**, потому что нужны пошаговые ходы и это дёшево (200 раундов).

---

## 3. Ядро — `src/core/`

### 3.1 `rng.js`

Детерминированный ГПСЧ. Реализация — mulberry32: 32-битный, быстрый, достаточного качества для симуляции, помещается в 6 строк.

```js
/**
 * Превращает произвольную строку в 32-битное зерно (xmur3).
 * @param {string} str
 * @returns {number} uint32
 */
export function hashSeed(str)

/**
 * @param {string|number} seed
 * @returns {Rng} функция () => [0,1) с методом .state()
 */
export function makeRng(seed)

/**
 * Целое в [0, maxExclusive) без модульного смещения.
 * @param {Rng} rng
 * @param {number} maxExclusive
 */
export function randInt(rng, maxExclusive)

/**
 * Выбор m различных индексов из [0, n) — алгоритм частичного Фишера–Йейтса.
 * Используется наивной стратегией. Не аллоцирует при переданном буфере.
 * @param {Rng} rng
 * @param {number} n
 * @param {number} m
 * @param {Int32Array} [out]
 * @returns {Int32Array}
 */
export function sampleWithoutReplacement(rng, n, m, out)
```

Требования:
- `makeRng('abc')()` даёт одну и ту же последовательность в любом браузере и в воркере;
- `randInt` использует отбрасывание (rejection), а не `% max` — иначе смещение искажает статистику при больших N.

**Правило порождения потоков случайности.** Разные подсистемы одного прогона получают **производные** seed'ы, а не общий RNG:

```
seed_permutation = hashSeed(seed + ':perm')
seed_strategy    = hashSeed(seed + ':strat')
seed_noise       = hashSeed(seed + ':noise')
```

Это критично для режима «Дуэль стратегий»: две стратегии обязаны получить идентичную перестановку, но независимые собственные потоки случайности.

### 3.2 `permutation.js`

```js
/**
 * Равномерно случайная перестановка: boxes[i] = номер бумажки в ящике i.
 * Фишер–Йейтс с обратным проходом.
 * @param {number} n
 * @param {Rng} rng
 * @param {Int32Array} [out] переиспользуемый буфер
 * @returns {Permutation}
 */
export function randomPermutation(n, rng, out)

/**
 * Полная декомпозиция на циклы за O(n).
 * @param {Permutation} perm
 * @returns {CycleDecomposition}
 */
export function decomposeCycles(perm)

/**
 * Только длина максимального цикла — O(n), без аллокаций.
 * Горячий путь Монте-Карло.
 * @param {Permutation} perm
 * @param {Uint8Array} visitedBuffer переиспользуемый
 * @returns {number}
 */
export function maxCycleLength(perm, visitedBuffer)

/** @returns {Permutation} */
export function inversePermutation(perm, out)

/**
 * Композиция: (a ∘ b)[i] = a[b[i]].
 * Нужна стратегии «циклическая с общей перестановкой σ».
 */
export function compose(a, b, out)
```

### 3.3 `math-utils.js`

```js
/** Гармоническое число H_n. Для n ≤ 10⁴ — прямая сумма (точность достаточна). */
export function harmonic(n)

/** 1 − (H_n − H_k). Корректно только при k ≥ n/2; иначе оценка сверху. */
export function prisonersSuccessProbability(n, k)

/** (k/n)^n — наивная стратегия. */
export function naiveSuccessProbability(n, k)

/** Асимптотика 1 + ln(k/n) при k/n ∈ [0.5, 1]. */
export function asymptoticSuccessProbability(alpha)

/** Порог дисконта δ ≥ (T−R)/(T−P). */
export function cooperationThreshold(payoff)

/**
 * Человекочитаемая вероятность.
 * 0.311827 → «31.183 %»;  7.88e-31 → «7.89 · 10⁻³¹».
 * Порог перехода на научную нотацию: 1e-4.
 */
export function formatProbability(p, digits = 3)

/** Разделение разрядов: 1234567 → «1 234 567». */
export function formatInt(x)
```

### 3.4 `eventbus.js`

```js
export function createEventBus()
// → { on(type, fn): unsubscribe, once(type, fn), emit(type, payload), clear() }
```

Используется для кросс-экранной связи (например, кнопка «проверить симуляцией» в разделе «Теория» эмитит `theory:apply-params`).

### 3.5 `store.js`

Минимальный реактивный стор без магии: плоский объект + подписки на ключи.

```js
export function createStore(initialState)
// → {
//     get(key), set(key, value), patch(partialObject),
//     subscribe(key, fn): unsubscribe,
//     subscribeAll(fn): unsubscribe,
//     snapshot(): object
//   }
```

Правила:
- `set` с тем же значением не вызывает подписчиков (сравнение `Object.is`);
- стор хранит **только состояние UI и параметров**, не результаты симуляции (они большие и передаются напрямую).

Схема состояния:

```js
{
  lang: 'ru' | 'en',
  sound: boolean,
  screen: 'hub' | 'prisoners' | 'gametheory' | 'theory',

  // заключённые
  pN: 100, pK: 50, pKAuto: true,
  pStrategy: 'cycle-following',
  pStrategyB: 'random-naive',        // для дуэли
  pSeed: '1337',
  pSpeed: 1,
  pMode: 'single' | 'montecarlo' | 'duel',
  pRuns: 10000,
  pShowCycles: false,

  // теория игр
  gPayoff: {T:5, R:3, P:1, S:0},
  gRounds: 200,
  gRandomLength: false,
  gNoise: 0,
  gRepeats: 5,
  gSelfPlay: true,
  gParticipants: string[],
  gSeed: '1337',
  gTab: 'tournament' | 'duel' | 'evolution',
  gDuelA: 'tit-for-tat',
  gDuelB: 'always-defect',
  gGenerations: 100
}
```

### 3.6 `scheduler.js`

Разделяет игровое время и время отрисовки.

```js
export class Scheduler {
  constructor({ onStep, onFrame })

  load(totalSteps: number): void   // задаёт длину трассы
  play(): void
  pause(): void
  toggle(): void
  stepOnce(): void                 // ровно один шаг, работает и на паузе
  seek(index: number): void        // перемотка (шаги проигрываются без анимации)
  skipToEnd(): void
  reset(): void
  setSpeed(multiplier: number): void   // 0.25 … 16
  setStepDuration(ms: number): void    // базовая длительность одного шага

  get index(): number
  get playing(): boolean
  get finished(): boolean
}
```

Внутреннее устройство: `requestAnimationFrame` копит `accumulator += dt * speed`; пока `accumulator >= stepDuration`, вызывается `onStep`. Затем один вызов `onFrame(interpolationAlpha)`. Ограничение: не более 2000 шагов за кадр (защита от «спирали смерти» при большой скорости).

При `prefers-reduced-motion` `stepDuration` устанавливается в 0 и трасса проигрывается мгновенно.

### 3.7 `worker-pool.js`

```js
export function createWorkerTask(workerUrl, { onProgress, onDone, onError })
// → { start(payload), cancel(), get running(): boolean }
```

Обязателен фолбэк: если `new Worker(url, {type:'module'})` бросает исключение, задача исполняется в основном потоке чанками через `setTimeout(…, 0)` с той же схемой прогресса. Пользователь видит только более медленную работу, но не поломку.

### 3.8 `audio.js` — BROWSER-ONLY

```js
export function createAudio()
// → { unlock(), setMuted(bool), play(soundId), get muted(): boolean }
```

Синтез: `OscillatorNode` (square / triangle) + `GainNode` с резкой ADSR-огибающей + шум через `AudioBufferSourceNode` с процедурно заполненным буфером. Таблица звуков — в [`02_art_style_8bit.md`](02_art_style_8bit.md#7-звук).

`AudioContext` создаётся **лениво, при первом клике пользователя** (политика автоплея). До этого `play()` — no-op.

### 3.9 `i18n.js`

```js
export function createI18n(dicts, initialLang)
// → { t(key, params?), setLang(lang), get lang(): string, onChange(fn) }
```

`t('prisoners.hud.opened', {k: 12, K: 50})` → `«Открыто: 12 / 50»`.
Отсутствующий ключ в production возвращает сам ключ, в dev — бросает предупреждение в консоль. Подробности — [`10_i18n.md`](10_i18n.md).

### 3.10 `storage.js` — BROWSER-ONLY

```js
export function loadSettings()   // с валидацией и дефолтами
export function saveSettings(partial)
```

Ключ: `retro-paradox-arcade:v1`. Любые повреждённые данные молча заменяются дефолтами.

---

## 4. Слой представления

### 4.1 `gfx/screen.js`

```js
export class Screen {
  constructor(canvasEl, logicalWidth = 480, logicalHeight = 270)

  get ctx()            // 2D-контекст с отключённым сглаживанием
  get width()          // логическая ширина
  get height()
  get scale()          // текущий целочисленный масштаб

  clear(colorIndex)
  present()            // при необходимости — flush из внутреннего буфера
  resize()             // пересчитать масштаб под размер контейнера
  toLogical(clientX, clientY)   // координаты мыши → логические пиксели
}
```

Масштаб = `max(1, min(4, floor(containerWidth / 480), floor(containerHeight / 270)))`. Canvas центрируется, поля заливаются `BG_DEEP`. Учитывается `devicePixelRatio`: backing store = логический размер × масштаб × dpr, CSS-размер = логический × масштаб.

### 4.2 `gfx/draw.js`

Все примитивы работают в **логических пикселях** и принимают **индекс палитры**, а не цвет.

```js
export function rect(ctx, x, y, w, h, colorIndex)
export function rectOutline(ctx, x, y, w, h, colorIndex)
export function frame(ctx, x, y, w, h, {light, dark, fill})   // пиксельная фаска
export function hline(ctx, x, y, len, colorIndex)
export function vline(ctx, x, y, len, colorIndex)
export function dither(ctx, x, y, w, h, colorA, colorB, pattern)  // 4 паттерна 50/25/12/75 %
export function sprite(ctx, spriteId, x, y, {flipX, frame})
export function text(ctx, str, x, y, {color, size, align, maxWidth})
export function progressBar(ctx, x, y, w, h, ratio, {fg, bg, border})
export function scanlines(ctx, x, y, w, h, alphaColorIndex)      // опциональный CRT-эффект
```

### 4.3 `gfx/charts.js`

Собственные 8-бит графики. Никакого antialiasing, оси — пиксельными линиями, подписи — растровым шрифтом.

```js
export function barChart(ctx, box, {labels, values, colors, maxValue, valueFormatter})
export function lineChart(ctx, box, {series, xRange, yRange, referenceLines})
export function histogram(ctx, box, {counts, binLabels, cutoffIndex, colorLeft, colorRight})
export function heatmap(ctx, box, {matrix, size, labels, colorScale})
export function stackedArea(ctx, box, {series, labels, colors})
```

`referenceLines` в `lineChart` — механизм отображения теоретического значения поверх эмпирической кривой (FR-P-09).

### 4.4 `ui/controls.js`

Контролы — обычный DOM (доступность, клавиатура, скринридеры), стилизованный под 8-бит через CSS.

```js
export function createSlider(container, {labelKey, min, max, step, value, onChange, format})
export function createSelect(container, {labelKey, options, value, onChange})
export function createToggle(container, {labelKey, value, onChange})
export function createButton(container, {labelKey, onClick, variant, hotkey})
export function createSeedInput(container, {value, onChange, onRandomize})
export function createCheckList(container, {items, values, onChange})
export function createNumberField(container, {labelKey, min, max, value, onChange})
```

Каждый контрол возвращает `{el, setValue, setDisabled, destroy, refreshLabels}`. `refreshLabels()` вызывается при смене языка.

### 4.5 `ui/screen-base.js`

Контракт экрана. Все четыре экрана его реализуют.

```js
/**
 * @typedef {Object} ScreenModule
 * @property {string} id
 * @property {function(HTMLElement, AppContext): void} mount
 * @property {function(): void} unmount     обязан снять все подписки и таймеры
 * @property {function(): void} onResize
 * @property {function(): void} onLangChange
 * @property {function(Object): void} [applyParams]  для FR-T-05
 */
```

`AppContext = {store, i18n, bus, audio, settings}`.

### 4.6 `ui/router.js`

```js
export function createRouter({container, screens, store, defaultScreen})
// → { go(id, params?), get current(): string }
```

Синхронизирован с `location.hash`. При переходе: `unmount()` старого → очистка контейнера → `mount()` нового. Ошибка в `mount` не должна оставлять приложение в сломанном состоянии — оборачивается в `try/catch` с откатом на хаб.

---

## 5. Домен «100 заключённых»

### 5.1 `prisoners/model.js`

```js
/**
 * Проверяет, найдёт ли заключённый свой номер, следуя списку открытий.
 * @param {Permutation} perm
 * @param {number} prisoner
 * @param {Int32Array} openedBoxes
 * @returns {number} индекс успешного открытия или −1
 */
export function checkSuccess(perm, prisoner, openedBoxes)

/**
 * Успех циклической стратегии для заключённого i эквивалентен
 * cycleLenOf[i] <= k. Используется для быстрой проверки.
 */
export function cycleStrategySucceeds(decomposition, prisoner, k)
```

### 5.2 `prisoners/strategies/`

Единый интерфейс:

```js
/**
 * @typedef {Object} PrisonerStrategy
 * @property {string} id
 * @property {string} nameKey
 * @property {string} descKey
 * @property {boolean} usesFeedback  зависит ли выбор следующего ящика от увиденного
 * @property {'exact'|'asymptotic'|'empirical'} probabilityKind
 * @property {function(number, number): number|null} theoreticalProbability  (n, k) → P или null
 * @property {function(number, Rng, Object): StrategyRun} begin
 */

/**
 * @typedef {Object} StrategyRun
 * @property {function(number|null): number} next
 *   Принимает номер, найденный в предыдущем открытом ящике (null на первом шаге),
 *   возвращает индекс следующего ящика.
 */
```

`begin(prisoner, rng, shared)` — `shared` содержит общие для всех заключённых данные, согласованные «до входа в комнату» (например, перестановка σ). Это моделирует единственное разрешённое обсуждение стратегии.

Реализация каждой стратегии — [`05_prisoners_strategies.md`](05_prisoners_strategies.md).

### 5.3 `prisoners/simulation.js`

```js
/**
 * Полный прогон с трассой. Чистая функция от config.
 * @param {PrisonerConfig} config
 * @returns {RunTrace}
 */
export function runSingle(config)

/**
 * Быстрый прогон без трассы. Для Монте-Карло.
 * Использует переданные буферы, ничего не аллоцирует.
 * @param {Object} ctx {n, k, strategy, permBuffer, visitedBuffer, sampleBuffer, shared}
 * @param {Rng} rng
 * @returns {boolean} выжили ли все
 */
export function runSilent(ctx, rng)

/**
 * Оптимизация: для стратегий, чей успех эквивалентен ограничению на
 * длину максимального цикла, прогон сводится к maxCycleLength(perm) <= k.
 * Флаг стратегии `reducibleToMaxCycle: true`.
 */
```

Ускорение для циклической стратегии критично: вместо N × K шагов — один проход O(N). Именно это позволяет уложиться в NFR-02.

---

## 6. Домен «Теория игр»

### 6.1 `gametheory/payoff.js`

```js
export const DEFAULT_PAYOFF = {T: 5, R: 3, P: 1, S: 0}

/**
 * @returns {{valid: boolean, errors: string[]}}
 * Проверяет T > R > P > S и 2R > T + S.
 */
export function validatePayoff(payoff)

/**
 * @param {Move} a
 * @param {Move} b
 * @returns {[number, number]} очки [A, B]
 */
export function score(a, b, payoff)
```

### 6.2 `gametheory/match.js`

```js
/**
 * @param {StrategyDescriptor} a
 * @param {StrategyDescriptor} b
 * @param {Object} opts {rounds, noise, payoff, rng, recordMoves}
 * @returns {MatchResult}
 */
export function playMatch(a, b, opts)
```

Порядок раунда:
1. Обе стратегии одновременно вычисляют намерение по своим контекстам (никто не видит текущий ход соперника).
2. С вероятностью `noise` намерение инвертируется — это **реализованный** ход.
3. Очки начисляются по реализованным ходам.
4. В историю соперника пишется **реализованный** ход, в собственную историю — **намеренный**. Это моделирует ситуацию «я знаю, что хотел сделать, но соперник видел ошибку», и именно она ломает чистый TFT.

Порядок вызова стратегий не должен влиять на результат — обе получают состояние до раунда.

### 6.3 `gametheory/tournament.js`

```js
/**
 * @param {string[]} ids
 * @param {Object} opts {rounds, repeats, noise, payoff, seed, selfPlay, randomLength, onProgress}
 * @returns {TournamentResult}
 */
export function runTournament(ids, opts)
```

Каждый матч получает свой производный seed: `hashSeed(`${seed}:${i}:${j}:${rep}`)`. Это делает результат независимым от порядка перебора пар и позволяет распараллеливать в будущем.

### 6.4 `gametheory/evolution.js`

```js
/**
 * Дискретная репликаторная динамика.
 * x_i(t+1) = x_i(t) · π_i(t) / π̄(t),  π_i(t) = Σ_j x_j(t) · A[i][j]
 * @param {TournamentResult} tournament   источник матрицы средних выплат
 * @param {Object} opts {generations, initialShares, extinctionThreshold}
 * @returns {EvolutionResult}
 */
export function runEvolution(tournament, opts)
```

`extinctionThreshold` (по умолчанию 0.001): доля ниже порога обнуляется, остальные нормируются. Без этого стратегии «вымирают» бесконечно долго и график становится нечитаемым.

---

## 7. Раздел «Теория»

### 7.1 `theory/formula.js`

Рендер математики без библиотек. Ограниченный, но достаточный набор конструкций.

```js
export function frac(numerator, denominator)      // → HTMLElement
export function sum(from, to, body)
export function pow(base, exponent)
export function sub(base, index)
export function sqrt(body)
export function paren(body)
export function op(symbol)                        // =, ≥, →, ⟹, ·, −
export function num(valueOrBinding)               // живое число, обновляется
export function formula(...nodes)                 // контейнер-строка
export function block({id, titleKey, bodyKey, formulaNodes, controls})
```

Живые числа: `num(() => 1 - (harmonic(N) - harmonic(K)))` — функция пересчитывается при изменении привязанных ползунков и обновляет только текстовый узел, без перестройки DOM.

CSS-реализация дроби: flex-колонка, между числителем и знаменателем — `border-top: 2px solid`. Сумма: grid 3×1 с пределами сверху и снизу от символа `∑`, размер шрифта пределов — 0.7em.

### 7.2 `theory/prisoners-theory.js` и `theory/gametheory-theory.js`

Каждый экспортирует массив блоков в порядке чтения. Содержание — построчный перенос [`08_math_prisoners.md`](08_math_prisoners.md) и [`09_math_gametheory.md`](09_math_gametheory.md).

---

## 8. Правила производительности

| Правило | Причина |
|---|---|
| В горячих циклах — только `Int32Array` / `Uint8Array` / `Float64Array` | Избежать аллокаций и GC-пауз |
| Буферы создаются один раз перед циклом и переиспользуются | 10⁶ прогонов × N=200 → иначе 200 МБ мусора |
| `visited`-массив не пересоздаётся, а помечается «эпохой» (int-меткой прогона) | Экономит `fill(0)` на каждом прогоне |
| Циклическая стратегия сводится к `maxCycleLength ≤ k` | O(N) вместо O(N·K) |
| Прогресс из воркера — не чаще 20 раз в секунду | Иначе `postMessage` сам становится узким местом |
| Отрисовка перерисовывает только изменившиеся области, если профиль показывает провал FPS | Оптимизация по факту, не преждевременно |
| Статические элементы (сетка ящиков, фон) рендерятся в offscreen-слой один раз | Экономит десятки тысяч операций за кадр |

---

## 9. Обработка ошибок

- Невалидные пользовательские параметры блокируются на уровне контролов (диапазоны в слайдерах), а не бросаются в домен.
- Матрица выплат — единственный ввод, требующий явной валидации с сообщением (FR-G-02).
- Ошибка воркера → `onError` → сообщение в UI + автоматический фолбэк на синхронный расчёт.
- Ошибка в `mount()` экрана → лог в консоль + возврат на хаб + баннер «экран не загрузился».
- `try/catch` вокруг `localStorage` — приватный режим Safari бросает `QuotaExceededError` даже на чтение.

---

## 10. Порядок инициализации (`main.js`)

```
1. loadSettings()                     — язык, звук, последние параметры
2. createI18n(dicts, settings.lang)
3. createStore(defaults ⊕ settings)
4. createEventBus()
5. createAudio()                      — без AudioContext, лениво
6. подписка store → saveSettings (debounce 300 мс)
7. регистрация экранов в router
8. router.go(hash || 'hub')
9. подписка на resize → screens.onResize (throttle через rAF)
10. глобальные горячие клавиши
```
