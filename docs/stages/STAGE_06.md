# STAGE_06 — Домен: перестановки и циклы

## Цель
Математическое ядро задачи о заключённых: генерация перестановок, декомпозиция на циклы, быстрый подсчёт максимального цикла. Всё покрыто тестами.

## Зависимости
STAGE_03.

## Файлы

**Создать:**
```
src/core/permutation.js
src/prisoners/model.js
tests/permutation.test.js
```

## Техническое задание

Теория — [`04_prisoners_domain.md`](../04_prisoners_domain.md). Этот этап реализует её §4.

### `src/core/permutation.js`

```js
export function randomPermutation(n, rng, out?): Int32Array
export function decomposeCycles(perm): CycleDecomposition
export function maxCycleLength(perm, visitedBuffer, epoch, earlyExitAbove?): number
export function inversePermutation(perm, out?): Int32Array
export function compose(a, b, out?): Int32Array
export function cycleTypeSignature(perm): string      // для тестов: '3,2,2,1'
```

**Индексация: 0-based везде внутри.** 1-based — только при выводе в UI, единой точкой конверсии. Это правило зафиксировать комментарием в шапке файла.

#### `randomPermutation`
Фишер–Йейтс обратным проходом:
```
for i = n−1 downto 1:
    j = randInt(rng, i + 1)
    swap(perm[i], perm[j])
```
Параметр `out` — переиспользуемый буфер, чтобы Монте-Карло не аллоцировал 10⁶ массивов.

#### `decomposeCycles`
Возвращает:
```js
{
  cycles: number[][],        // массив циклов, каждый — список индексов
  cycleIdOf: Int32Array,     // cycleIdOf[box] = индекс цикла
  cycleLenOf: Int32Array,    // cycleLenOf[box] = длина его цикла
  maxCycleLength: number
}
```

#### `maxCycleLength` — горячий путь
- Без аллокаций: работает на переданном `visitedBuffer` (`Int32Array`).
- **Приём с эпохами:** вместо `fill(0)` между прогонами используется целочисленная метка `epoch`; ячейка считается посещённой при `visited[c] === epoch`. Экономит N операций на каждом из 10⁶ прогонов.
- **Ранний выход:** при `earlyExitAbove` возвращает управление, как только длина превысила порог. В ~69 % прогонов длинный цикл находится, и досчитывать остальные циклы не нужно.

### `src/prisoners/model.js`

```js
export function checkSuccess(perm, prisoner, openedBoxes, count): number
// → индекс успешного открытия или −1

export function cycleStrategySucceeds(decomposition, prisoner, k): boolean
// → decomposition.cycleLenOf[prisoner] <= k
```

## Публичный API
Все перечисленные экспорты. Фиксируются до конца проекта.

## Критерии приёмки

Тесты из [`11_testing_and_acceptance.md`, §2](../11_testing_and_acceptance.md#permutationtestjs):

- [ ] `randomPermutation` даёт биекцию: множество значений `= {0…N−1}` для N = 5, 10, 100
- [ ] **Равномерность:** 10⁶ генераций при N = 5 — все 120 перестановок встречаются, χ² ниже критического при p = 0.01
- [ ] Эталонный пример: `[3,0,6,1,7,5,2,4]` → длины циклов `[3,2,2,1]`, max = 3
- [ ] `Σ|cycle| === N` на 1000 случайных перестановках
- [ ] Каждый индекс ровно в одном цикле
- [ ] `maxCycleLength` совпадает с `decomposeCycles(...).maxCycleLength` на 1000 перестановок
- [ ] `maxCycleLength` с ранним выходом даёт тот же ответ при `результат ≤ порог`
- [ ] `inversePermutation`: `inv[perm[i]] === i`
- [ ] **Цикловой тип инверсии** совпадает с исходным (`cycleTypeSignature(perm) === cycleTypeSignature(inv)`) на 1000 перестановок
- [ ] **Сопряжение сохраняет цикловой тип:** `cycleTypeSignature(compose(compose(σ, π), σ⁻¹)) === cycleTypeSignature(π)` на 1000 пар
- [ ] `randomPermutation` с переданным `out` не аллоцирует новый массив
- [ ] Детерминизм: один seed → одна и та же перестановка
- [ ] Эпохи: два последовательных вызова `maxCycleLength` с разными `epoch` на одном буфере дают корректные результаты

Два теста в этом списке — не формальность, а страховка ключевых утверждений математики:
инвариантность циклового типа при **обращении** обосновывает стратегию `cycle-reverse`,
при **сопряжении** — стратегию `cycle-shared-sigma`
([`05_prisoners_strategies.md`, §5–6](../05_prisoners_strategies.md#5-cycle-reverse--обратная-циклическая)).

## Как проверить вручную
1. Открыть `tests/runner.html` — раздел `core/permutation` зелёный.
2. Включить медленные тесты — тест на равномутность (10⁶ прогонов) проходит.
3. В консоли собрать эталонную перестановку и глазами сверить циклы с примером из `04_prisoners_domain.md`, §3.3.

## Промпт для реализации

> Реализуй математическое ядро задачи о 100 заключённых.
> Прочитай `docs/04_prisoners_domain.md` — особенно §3 (циклы) и §4 (алгоритмы).
>
> Модули **не должны обращаться к DOM** — они будут работать внутри Web Worker.
>
> 1. `src/core/permutation.js`:
>    - `randomPermutation(n, rng, out?)` — Фишер–Йейтс обратным проходом,
>      с переиспользуемым буфером;
>    - `decomposeCycles(perm)` → `{cycles, cycleIdOf, cycleLenOf, maxCycleLength}`
>      за O(n);
>    - `maxCycleLength(perm, visitedBuffer, epoch, earlyExitAbove?)` —
>      горячий путь: **без аллокаций**, с приёмом «эпох» вместо очистки буфера
>      и с ранним выходом, когда длина превысила порог;
>    - `inversePermutation(perm, out?)`;
>    - `compose(a, b, out?)` — `(a∘b)[i] = a[b[i]]`;
>    - `cycleTypeSignature(perm)` — строка вида `'3,2,2,1'` для тестов.
>
>    **Индексация строго 0-based внутри модуля**, 1-based только в UI.
>    Зафиксируй это комментарием в шапке файла.
>
> 2. `src/prisoners/model.js` — `checkSuccess(perm, prisoner, openedBoxes,
>    count)` и `cycleStrategySucceeds(decomposition, prisoner, k)`.
>
> 3. `tests/permutation.test.js` — все проверки из
>    `docs/11_testing_and_acceptance.md`, раздел `permutation.test.js`.
>    Обязательно включи:
>    - тест на **равномерность** при N=5 (10⁶ генераций, все 120 перестановок,
>      χ²) — пометь как `it.slow`;
>    - эталонный пример `[3,0,6,1,7,5,2,4]` → длины циклов `[3,2,2,1]`;
>    - **цикловой тип инверсии совпадает с исходным** (это обоснование
>      стратегии `cycle-reverse`);
>    - **сопряжение `σ∘π∘σ⁻¹` сохраняет цикловой тип** (обоснование стратегии
>      `cycle-shared-sigma`).
>
> Критерий: все тесты зелёные, включая медленный тест на равномерность.
> Если он падает — почти наверняка в `randInt` используется остаток от деления
> вместо rejection sampling.
