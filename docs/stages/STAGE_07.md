# STAGE_07 — Стратегии заключённых

## Цель
Шесть стратегий с единым интерфейсом, каждая с описанием и теоретической вероятностью.

## Зависимости
STAGE_06.

## Файлы

**Создать:**
```
src/prisoners/strategies/index.js
src/prisoners/strategies/random-naive.js
src/prisoners/strategies/fixed-half.js
src/prisoners/strategies/cycle-following.js
src/prisoners/strategies/cycle-reverse.js
src/prisoners/strategies/cycle-shared-sigma.js
src/prisoners/strategies/cycle-random-start.js
tests/prisoners-strategies.test.js
```

**Изменить:** `src/data/strings.*.js` (ключи `prisoners.strategy.*`).

## Техническое задание

Полное описание каждой стратегии — [`05_prisoners_strategies.md`](../05_prisoners_strategies.md).

### Интерфейс

```js
/**
 * @typedef {Object} PrisonerStrategy
 * @property {string}  id
 * @property {string}  nameKey
 * @property {string}  descKey
 * @property {boolean} usesFeedback
 * @property {boolean} reducibleToMaxCycle
 * @property {'exact'|'zero'|'empirical'} probabilityKind
 * @property {function(number, number): (number|null)} theoreticalProbability
 * @property {function(Rng, number, Permutation): Object} prepare
 * @property {function(number, Rng, Object): StrategyRun} begin
 */

/**
 * @typedef {Object} StrategyRun
 * @property {function(number|null): number} next
 *   lastPaper — номер из предыдущей коробки (null на первом вызове)
 *   → индекс следующей коробки
 */
```

**`prepare()` моделирует единственное разрешённое обсуждение** — то, о чём заключённые договариваются до входа в комнату. Всё общее (перестановка σ, обратная перестановка) создаётся здесь. Ничего, зависящего от увиденного другими, здесь появиться не может — это соответствовало бы запрещённому общению. Разделение `prepare` / `begin` делает правила задачи явными в коде.

### Сводка реализации

| ID | `usesFeedback` | `reducibleToMaxCycle` | `probabilityKind` | `prepare` |
|---|:---:|:---:|---|---|
| `random-naive` | ✗ | ✗ | `exact` → `(k/n)^n` | — |
| `fixed-half` | ✗ | ✗ | `zero` → `0` | — |
| `cycle-following` | ✓ | ✓ | `exact` → `1 − Σ 1/l` | — |
| `cycle-reverse` | ✓ | ✓ | `exact` | `{inv: π⁻¹}` |
| `cycle-shared-sigma` | ✓ | ✓ | `exact` | `{sigma, sigmaInv}` |
| `cycle-random-start` | ✓ | ✗ | `empirical` → `null` | — |

### Отдельные требования

**`random-naive` (FR-P-13).** Обязана **честно** выбирать `K` различных случайных коробок через `sampleWithoutReplacement`, а не имитировать результат броском монеты с вероятностью `K/N`. Причины: пользователь видит анимацию бессистемного метания; эмпирика должна сходиться к теории сама, а не быть в неё вписана; иначе тест «эмпирика ≈ теория» проверяет тавтологию.

**`fixed-half`.** Все открывают коробки `0…K−1`. `theoreticalProbability` возвращает ровно `0` при `k < n`, `1` при `k = n`. UI показывает это без запуска Монте-Карло.

**`cycle-random-start`.** Стартует со случайной коробки и следует по цепочке. Если цепочка замкнулась раньше лимита — прыгает на случайную **неоткрытую** коробку и продолжает. `theoreticalProbability` возвращает `null` — замкнутой формулы нет.

**Общее для всех:** заключённый прекращает открывать коробки, как только нашёл свой номер.

### `index.js`

```js
export const STRATEGIES = [ /* в драматургическом порядке */ ];
export function getStrategy(id): PrisonerStrategy
export const DEFAULT_STRATEGY_ID = 'random-naive';
```

**Порядок в списке — драматургический, не алфавитный**
([`05_prisoners_strategies.md`, §9](../05_prisoners_strategies.md#9-порядок-в-списке-ui)):
`random-naive` → `fixed-half` → `cycle-following` → `cycle-reverse` → `cycle-shared-sigma` → `cycle-random-start`.

**Дефолт — `random-naive`**, чтобы пользователь сначала увидел провал, а не получил готовый ответ. Это требование `goal.md`: симуляция должна **доводить** до решения.

### Строки локализации
На каждую стратегию — `name` и `desc`. Тексты описаний взять из соответствующих разделов `05_prisoners_strategies.md` (блоки «Что показать пользователю»), сократив до 3–5 строк.

## Публичный API
`STRATEGIES`, `getStrategy`, `PrisonerStrategy`, `StrategyRun` — фиксируются.

## Критерии приёмки
- [ ] Все 6 стратегий реализованы и экспортированы
- [ ] Ни один заключённый не открывает больше K коробок (N = 10…50, все стратегии)
- [ ] Ни одна коробка не открывается дважды одним заключённым
- [ ] Заключённый прекращает открытия после находки
- [ ] `random-naive` реально использует `sampleWithoutReplacement`, а не бросок монеты
- [ ] `fixed-half`: `allSurvived === false` в 1000 из 1000 прогонов при K < N
- [ ] `cycle-following`: индекс находки `=== cycleLenOf[prisoner]` для каждого заключённого
- [ ] `theoreticalProbability(100, 50)` для циклических = `0.3118278206898048`
- [ ] `theoreticalProbability(100, 50)` для `random-naive` = `7.888609052210118e-31`
- [ ] `theoreticalProbability` для `cycle-random-start` возвращает `null`
- [ ] Детерминизм: один seed → одна и та же последовательность открытий
- [ ] Каждая стратегия имеет `name` и `desc` в обоих словарях
- [ ] Порядок в `STRATEGIES` — драматургический, дефолт — `random-naive`

## Как проверить вручную
1. `tests/runner.html` — раздел `prisoners/strategies` зелёный.
2. В консоли прогнать `cycle-following` на эталонной перестановке из `04_prisoners_domain.md` §3.3 и сверить последовательность открытий вручную.
3. Проверить, что `getStrategy('fixed-half').theoreticalProbability(100, 50) === 0`.

## Промпт для реализации

> Реализуй шесть стратегий заключённых.
> Прочитай `docs/05_prisoners_strategies.md` целиком — там алгоритм, вероятность
> и педагогический смысл каждой.
>
> Единый интерфейс `PrisonerStrategy` из §1 документа. Обрати внимание на
> разделение `prepare()` / `begin()`: `prepare()` моделирует единственное
> разрешённое правилами обсуждение до входа в комнату (общая перестановка σ,
> обратная перестановка). Ничего, зависящего от увиденного другими,
> в `prepare()` попасть не может.
>
> Реализуй:
> 1. `random-naive` — K различных случайных коробок.
>    **Обязательно честно выбирай коробки** через `sampleWithoutReplacement`,
>    а не имитируй результат броском монеты: пользователь видит анимацию,
>    и эмпирика должна сходиться к теории сама.
>    `theoreticalProbability(n,k) = (k/n)^n`.
> 2. `fixed-half` — все открывают коробки `0…K−1`.
>    `theoreticalProbability` возвращает ровно `0` при `k < n`.
> 3. `cycle-following` — старт с коробки со своим номером, дальше по найденному.
>    `reducibleToMaxCycle: true`. `theoreticalProbability` — из `math-utils`.
> 4. `cycle-reverse` — то же по обратной перестановке, `prepare` возвращает `π⁻¹`.
> 5. `cycle-shared-sigma` — старт с `σ(i)`, дальше по `σ(найденный номер)`;
>    `prepare` создаёт случайную σ. Та же вероятность (сопряжение сохраняет
>    цикловой тип).
> 6. `cycle-random-start` — старт со случайной коробки, дальше по цепочке;
>    при замыкании цепочки прыжок на случайную **неоткрытую** коробку.
>    `probabilityKind: 'empirical'`, `theoreticalProbability` возвращает `null`.
>
> Общее для всех: заключённый прекращает открывать коробки, как только нашёл
> свой номер; ни одна коробка не открывается дважды.
>
> `index.js`: `STRATEGIES` в **драматургическом** порядке
> (`random-naive`, `fixed-half`, `cycle-following`, `cycle-reverse`,
> `cycle-shared-sigma`, `cycle-random-start`), `getStrategy(id)`,
> `DEFAULT_STRATEGY_ID = 'random-naive'` — пользователь должен сначала увидеть
> провал наивной стратегии, а не получить готовый ответ.
>
> Добавь ключи `prisoners.strategy.<id>.name` и `.desc` в оба словаря;
> тексты описаний возьми из блоков «Что показать пользователю» документа.
>
> Тесты — из `docs/11_testing_and_acceptance.md`, раздел
> `prisoners-strategies.test.js`.
