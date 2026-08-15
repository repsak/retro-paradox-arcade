# STAGE_15 — Библиотека из 16 стратегий

## Цель
Все 16 ботов с классификацией Аксельрода, описаниями и поведенческими тестами.

## Зависимости
STAGE_14.

## Файлы

**Создать:**
```
src/gametheory/strategies/index.js
src/gametheory/strategies/always-cooperate.js
src/gametheory/strategies/always-defect.js
src/gametheory/strategies/tit-for-tat.js
src/gametheory/strategies/suspicious-tft.js
src/gametheory/strategies/tit-for-two-tats.js
src/gametheory/strategies/two-tits-for-tat.js
src/gametheory/strategies/grim-trigger.js
src/gametheory/strategies/pavlov.js
src/gametheory/strategies/generous-tft.js
src/gametheory/strategies/random.js
src/gametheory/strategies/joss.js
src/gametheory/strategies/tester.js
src/gametheory/strategies/prober.js
src/gametheory/strategies/gradual.js
src/gametheory/strategies/soft-majority.js
src/gametheory/strategies/hard-majority.js
tests/gametheory-strategies.test.js
```

**Изменить:** `src/data/strings.*.js` (ключи `gt.strategy.*`).

Заложить ~2 сеанса: 16 стратегий плюс описания плюс тесты.

## Техническое задание

Полное описание каждой стратегии, включая псевдокод и педагогический смысл — [`07_gametheory_strategies.md`](../07_gametheory_strategies.md).

### Интерфейс

```js
/**
 * @typedef {Object} StrategyDescriptor
 * @property {string}  id
 * @property {string}  nameKey, descKey
 * @property {string}  shortLabel      3–5 символов для тепловой карты
 * @property {boolean} nice            никогда не предаёт первой
 * @property {boolean} retaliatory
 * @property {boolean} forgiving
 * @property {boolean} clear
 * @property {boolean} stochastic
 * @property {Object}  [params]        настраиваемые параметры с дефолтами
 * @property {function(): Object} init
 * @property {function(MoveContext, Object, Object): Move} play   (ctx, state, params)
 */
```

### Сводка

| # | ID | Метка | Добр. | Отзыв. | Прощ. | Понят. | Стох. | Параметры |
|---:|---|---|:---:|:---:|:---:|:---:|:---:|---|
| 1 | `always-cooperate` | ALLC | ✓ | ✗ | ✓ | ✓ | ✗ | — |
| 2 | `always-defect` | ALLD | ✗ | ✓ | ✗ | ✓ | ✗ | — |
| 3 | `tit-for-tat` | TFT | ✓ | ✓ | ✓ | ✓ | ✗ | — |
| 4 | `suspicious-tft` | STFT | ✗ | ✓ | ✓ | ✓ | ✗ | — |
| 5 | `tit-for-two-tats` | TF2T | ✓ | ✓ | ✓ | ✓ | ✗ | — |
| 6 | `two-tits-for-tat` | TTFT | ✓ | ✓ | ✓ | ✓ | ✗ | — |
| 7 | `grim-trigger` | GRIM | ✓ | ✓ | ✗ | ✓ | ✗ | — |
| 8 | `pavlov` | PAV | ✓ | ✓ | ✓ | ✗ | ✗ | — |
| 9 | `generous-tft` | GTFT | ✓ | ✓ | ✓ | ✗ | ✓ | `generosity: 0.1` |
| 10 | `random` | RND | ✗ | ✗ | ✗ | ✗ | ✓ | `pCooperate: 0.5` |
| 11 | `joss` | JOSS | ✗ | ✓ | ✓ | ✗ | ✓ | `sneakiness: 0.1` |
| 12 | `tester` | TEST | ✗ | ✓ | ✓ | ✗ | ✗ | — |
| 13 | `prober` | PROB | ✗ | ✓ | ✗ | ✗ | ✗ | — |
| 14 | `gradual` | GRAD | ✓ | ✓ | ✓ | ✗ | ✗ | — |
| 15 | `soft-majority` | SMAJ | ✓ | ✓ | ✓ | ✓ | ✗ | — |
| 16 | `hard-majority` | HMAJ | ✗ | ✓ | ✓ | ✓ | ✗ | — |

Псевдокод каждой — в `07_gametheory_strategies.md`, разделы 1–16.

### Тонкие места реализации

**`generous-tft`.** Параметр `generosity` по умолчанию 0.1; в UI ползунок 0…0.5 с отметкой на теоретическом оптимуме `g* = 1/3` (вывод — [`09_math_gametheory.md`, шаг 9.4](../09_math_gametheory.md)). При `g = 0` вырождается в TFT, при `g = 1` — в ALLC.

**`pavlov`.** Смотрит **на свою выплату**, а не на ход соперника: повторяет свой прошлый ход при выплате из `{T, R}`, меняет при `{P, S}`. Проверка идёт по фактической выплате, вычисленной через `score()`, а не по захардкоженным парам ходов — иначе стратегия сломается при пользовательской матрице выплат.

**`tester` и `prober`.** У обеих в литературе есть варианты. Реализовать ровно те, что описаны в `07_gametheory_strategies.md`, §12–13, и **проверять поведенчески**, а не по итоговому счёту.

**`gradual`.** Аналогично: вариантов несколько (Beaufils, Delahaye, Mathieu, 1996). Реализовать описанный: за `n`-е предательство соперника — `n` предательств подряд, затем **ровно два** раунда кооперации. Тест — поведенческий.

**`soft-majority` / `hard-majority`.** Отличаются только направлением неравенства при равенстве голосов. Первый ход: SMAJ → C (`0 >= 0`), HMAJ → D (`0 >= 0`). Это самая чистая пара для изоляции эффекта «доброты», и она обязана быть реализована именно так.

**Все стратегии** обязаны работать при произвольной матрице выплат, а не только при 5/3/1/0.

### `index.js`

```js
export const STRATEGIES: StrategyDescriptor[]   // в порядке таблицы выше
export function getStrategy(id): StrategyDescriptor
export const CLASSIC_SET = ['always-cooperate','always-defect','tit-for-tat',
                            'grim-trigger','random','joss'];   // кнопка «только классика»
export const DEFAULT_PARTICIPANTS = /* все 16 */;
```

### Карточки-описания

На каждую стратегию в словарях: `name`, `desc` (3–5 строк), плюс `lesson` — одна фраза про то, что стратегия демонстрирует. Тексты брать из соответствующих разделов `07_gametheory_strategies.md` (блоки «Урок»).

## Публичный API
`STRATEGIES`, `getStrategy`, `StrategyDescriptor` — фиксируются.

## Критерии приёмки

Точные значения при `M = 200`, `ε = 0`, T/R/P/S = 5/3/1/0 — проверяются **точным равенством**:

- [ ] TFT vs TFT = `600 : 600`
- [ ] ALLC vs ALLC = `600 : 600`
- [ ] PAVLOV vs PAVLOV = `600 : 600`
- [ ] TFT vs ALLC = `600 : 600`
- [ ] ALLD vs ALLD = `200 : 200`
- [ ] STFT vs STFT = `200 : 200`
- [ ] ALLC vs ALLD = `0 : 1000`
- [ ] TFT vs ALLD = `199 : 204`
- [ ] GRIM vs ALLD = `199 : 204`
- [ ] TTFT vs ALLD = `199 : 204`
- [ ] SOFT MAJORITY vs ALLD = `199 : 204`
- [ ] TF2T vs ALLD = `198 : 208`
- [ ] PAVLOV vs ALLD = `100 : 600`
- [ ] STFT vs TFT = `500 : 500`
- [ ] HARD MAJORITY vs TFT = `500 : 500`

Поведенческие тесты:

- [ ] GRIM: после первого D соперника все последующие ходы = D
- [ ] TF2T: одиночный D **не** вызывает ответа; два подряд — вызывают
- [ ] TTFT: один D соперника → ровно два D в ответ
- [ ] PAVLOV: после `(C,C)`→C, `(C,D)`→D, `(D,D)`→C, `(D,C)`→D
- [ ] GRADUAL: после первого D соперника — ровно один D, затем ровно два C
- [ ] SMAJ первый ход C, HMAJ первый ход D
- [ ] ALLD: ни одного C за 1000 раундов
- [ ] TESTER: при отсутствии ответного D переходит к эксплуатации; при наличии — извиняется и играет TFT
- [ ] PROBER: против ALLC переходит в режим постоянного D
- [ ] Стохастические стратегии воспроизводимы при фиксированном seed
- [ ] Ни одна стратегия не мутирует переданную историю
- [ ] Все стратегии работают при матрице `{T:10, R:6, P:2, S:1}` без падений
- [ ] У каждой стратегии есть `name`, `desc`, `lesson` в обоих словарях

## Как проверить вручную
1. `tests/runner.html` — раздел `gametheory/strategies` зелёный (32 теста).
2. В консоли прогнать `playMatch(PAVLOV, ALLD, {rounds: 20, noise: 0})` и распечатать ходы — должно быть чёткое чередование `C, D, C, D, …`.
3. Прогнать `playMatch(TFT, STFT, {rounds: 20})` — противофазное чередование.

## Промпт для реализации

> Реализуй библиотеку из 16 стратегий для повторяющейся дилеммы заключённого.
> Прочитай `docs/07_gametheory_strategies.md` целиком — там псевдокод,
> классификация и педагогический смысл каждой стратегии.
>
> Интерфейс `StrategyDescriptor` из §0 документа: `id`, `nameKey`, `descKey`,
> `shortLabel`, флаги `nice/retaliatory/forgiving/clear/stochastic`,
> опциональные `params`, `init()`, `play(ctx, state, params)`.
>
> Реализуй все 16: ALLC, ALLD, TFT, STFT, TF2T, TTFT, GRIM, PAVLOV, GTFT,
> RANDOM, JOSS, TESTER, PROBER, GRADUAL, SOFT MAJORITY, HARD MAJORITY.
>
> Тонкие места:
> - **PAVLOV** смотрит на свою **выплату**, а не на ход соперника: повторяет
>   прошлый ход при выплате из `{T, R}`, меняет при `{P, S}`. Проверяй через
>   `score()`, а не по захардкоженным парам ходов — иначе стратегия сломается
>   при пользовательской матрице выплат.
> - **GTFT**: параметр `generosity` (дефолт 0.1), теоретический оптимум
>   `g* = 1/3` при T/R/P/S = 5/3/1/0.
> - **SOFT / HARD MAJORITY** отличаются только направлением неравенства при
>   равенстве голосов: SMAJ первый ход C, HMAJ первый ход D. Это самая чистая
>   пара для изоляции эффекта «доброты» — реализуй строго так.
> - **TESTER, PROBER, GRADUAL** имеют варианты в литературе. Реализуй те, что
>   описаны в документе, и проверяй **поведенчески**, а не по итоговому счёту.
> - **Все стратегии обязаны работать при произвольной матрице выплат**,
>   а не только при 5/3/1/0.
>
> `index.js`: `STRATEGIES` в порядке таблицы, `getStrategy(id)`,
> `CLASSIC_SET` (6 стратегий для кнопки «только классика»),
> `DEFAULT_PARTICIPANTS` (все 16).
>
> В словари добавь на каждую стратегию `name`, `desc` (3–5 строк) и `lesson` —
> одну фразу о том, что она демонстрирует. Тексты бери из блоков «Урок»
> документа.
>
> `tests/gametheory-strategies.test.js`: **15 пар с точными значениями**
> из §17 документа (проверять точным равенством, не приближённо) плюс
> поведенческие тесты из `docs/11_testing_and_acceptance.md`.
>
> Критерий: все 15 точных пар сходятся; TFT vs ALLD даёт ровно `199:204`;
> PAVLOV vs ALLD даёт ровно `100:600`.
