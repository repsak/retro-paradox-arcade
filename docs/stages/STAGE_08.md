# STAGE_08 — Движок симуляции и трасса прогона

## Цель
Чистая функция `runSingle(config) → RunTrace` и быстрый `runSilent()` для Монте-Карло. Никакой графики — только данные.

## Зависимости
STAGE_07.

## Файлы

**Создать:**
```
src/prisoners/simulation.js
tests/prisoners-simulation.test.js
```

## Техническое задание

Обоснование архитектуры — [`01_architecture.md`, §2.1](../01_architecture.md#21-пошаговая-симуляция-заключённых) и [`04_prisoners_domain.md`, §5](../04_prisoners_domain.md#5-структура-трассы-прогона).

### Ключевое решение

**Прогон вычисляется целиком заранее. Анимация — это воспроизведение готовой трассы.**

Что это даёт: перемотка и «до конца» тривиальны; пауза и скорость не влияют на результат; логика тестируема без единого кадра отрисовки; исчезает целый класс багов «результат зависит от FPS».

### `runSingle(config): RunTrace`

```js
/**
 * @param {PrisonerConfig} config  {n, k, strategyId, seed}
 * @returns {RunTrace}
 */
export function runSingle(config)
```

Возвращает:
```js
{
  config,
  permutation,        // Int32Array
  decomposition,      // CycleDecomposition
  steps,              // TraceStep[]
  survived,           // Uint8Array
  allSurvived,        // boolean
  survivorCount,      // number
  theoreticalP,       // number | null
  theoreticalExact    // boolean — false при k < n/2
}
```

Структура шагов:
```
enter(prisoner)
  open(prisoner, box, paper, attempt=1)
  open(prisoner, box, paper, attempt=2)
  …
found(prisoner) | fail(prisoner)
leave(prisoner)
… следующий заключённый …
end
```

`TraceStep` — простой объект `{type, prisoner, box?, paper?, attempt?}`, сериализуемый через `structuredClone`.

Порядок генерации потоков случайности:
```
rngPerm  = makeRng(hashSeed(seed + ':perm'))
rngStrat = makeRng(hashSeed(seed + ':strat'))
```
Раздельные потоки обязательны для режима «Дуэль стратегий» (STAGE_13): две стратегии должны получить **одну и ту же** перестановку и **независимую** собственную случайность.

### `runSilent(ctx, rng): boolean`

Быстрый путь без трассы, для Монте-Карло.

```js
export function createSilentContext(n, k, strategy): Object
// предвыделяет все буферы: permBuffer, visitedBuffer, sampleBuffer, openedBuffer

export function runSilent(ctx, rng): boolean
```

**Оптимизация для `reducibleToMaxCycle`.** Для `cycle-following`, `cycle-reverse`, `cycle-shared-sigma` весь прогон эквивалентен одной проверке:

```
успех ⟺ maxCycleLength(perm) ≤ k
```

Вместо N × K шагов — один проход O(N) с ранним выходом. Это то, что делает NFR-02 достижимым: 10⁶ прогонов за секунды вместо минут.

**Правила горячего пути:**
- ноль аллокаций внутри цикла — только предвыделенные типизированные массивы;
- `visitedBuffer` использует эпохи вместо `fill(0)`;
- ранний выход при превышении K.

### Оценка размера трассы

| Сценарий | Шагов | Память |
|---|---:|---:|
| N=100, K=50, циклическая | ~5 700 | ~230 КБ |
| N=100, K=50, наивная | ~10 000 | ~400 КБ |
| N=200, K=200, наивная (предел) | 40 000 | ~1.6 МБ |

Приемлемо. Если профиль покажет проблему, трасса переводится на структуру массивов (`Int32Array` на поле) — но преждевременно этого делать не нужно.

## Публичный API
`runSingle`, `runSilent`, `createSilentContext`, тип `RunTrace` — фиксируются.

## Критерии приёмки

Тесты из [`11_testing_and_acceptance.md`, §3](../11_testing_and_acceptance.md#prisoners-simulationtestjs):

- [ ] Структура трассы: `enter → open* → (found|fail) → leave` на каждого, затем `end`
- [ ] Ровно N шагов типа `enter`
- [ ] `survivorCount` совпадает с числом шагов `found`
- [ ] `allSurvived ⟺ survivorCount === n`
- [ ] Каждый `open` содержит корректные `box` и `paper === perm[box]`
- [ ] Ни один заключённый не превышает K открытий
- [ ] **Быстрый путь = полный путь:** для `reducibleToMaxCycle` результат `runSilent` совпадает с `runSingle().allSurvived` на 10 000 прогонов
- [ ] Для `cycle-following`: `allSurvived === (maxCycleLength ≤ k)` на 1000 прогонов
- [ ] Крайний случай `k = n`: `allSurvived === true` для всех стратегий кроме `fixed-half`
- [ ] Крайний случай `k = 1`: успех только при тождественной перестановке
- [ ] Детерминизм: один seed → идентичный массив `steps` (глубокое сравнение)
- [ ] `theoreticalExact === false` при `k < n/2`
- [ ] `runSilent` не аллоцирует в горячем цикле (проверить профилем: 10⁵ прогонов без GC-пауз)

Тест «быстрый путь = полный путь» — самый важный в этом этапе. Он гарантирует, что оптимизация не разошлась с честной симуляцией.

## Как проверить вручную
1. `tests/runner.html` — раздел `prisoners/simulation` зелёный.
2. В консоли: `runSingle({n: 8, k: 4, strategyId: 'cycle-following', seed: 'test'})` — распечатать `steps` и сверить с ручным разбором эталонного примера из `04_prisoners_domain.md`, §3.3.
3. Замерить: `runSilent` × 100 000 при N=100, `cycle-following` — должно уложиться в 3 секунды даже без воркера.

## Промпт для реализации

> Реализуй движок симуляции задачи о заключённых.
> Прочитай `docs/04_prisoners_domain.md` §5–7 и `docs/01_architecture.md` §2.1, §5.3.
>
> Модуль **не обращается к DOM** — он будет работать и в Web Worker.
>
> Ключевое архитектурное решение: **прогон вычисляется целиком заранее**,
> анимация — это воспроизведение готовой трассы. Так перемотка становится
> тривиальной, скорость не влияет на результат, а логика тестируется без графики.
>
> 1. `runSingle(config)` → `RunTrace` — чистая функция от
>    `{n, k, strategyId, seed}`. Возвращает `{config, permutation,
>    decomposition, steps, survived, allSurvived, survivorCount,
>    theoreticalP, theoreticalExact}`.
>    Трасса — плоский массив шагов
>    `{type: 'enter'|'open'|'found'|'fail'|'leave'|'end', prisoner, box?,
>    paper?, attempt?}`, сериализуемый через `structuredClone`.
>    Потоки случайности **раздельные**:
>    `makeRng(hashSeed(seed + ':perm'))` для перестановки и
>    `makeRng(hashSeed(seed + ':strat'))` для решений стратегии — это нужно,
>    чтобы в будущем режиме «Дуэль стратегий» две стратегии получили одну
>    перестановку и независимую собственную случайность.
>    `theoreticalExact = false` при `k < n/2` (формула перестаёт быть точной).
>
> 2. `createSilentContext(n, k, strategy)` и `runSilent(ctx, rng)` — быстрый
>    путь без трассы для Монте-Карло.
>    **Ноль аллокаций в горячем цикле**: все буферы предвыделены,
>    `visitedBuffer` использует приём «эпох» вместо `fill(0)`.
>    Для стратегий с флагом `reducibleToMaxCycle` весь прогон сводится к
>    проверке `maxCycleLength(perm) ≤ k` с ранним выходом — вместо N×K шагов
>    один проход O(N). Без этого не выполняется требование NFR-02.
>
> 3. `tests/prisoners-simulation.test.js` — проверки из
>    `docs/11_testing_and_acceptance.md`.
>    Обязательно включи тест **«быстрый путь = полный путь»**: для каждой
>    стратегии с `reducibleToMaxCycle` результат `runSilent` должен совпадать
>    с `runSingle().allSurvived` на 10 000 прогонов. Это гарантия того, что
>    оптимизация не разошлась с честной симуляцией.
>
> Критерий: все тесты зелёные; 100 000 прогонов `runSilent` при N=100 и
> `cycle-following` укладываются в 3 секунды.
