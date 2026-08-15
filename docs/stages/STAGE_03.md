# STAGE_03 — Ядро приложения

## Цель
Собрать инфраструктуру: детерминированный ГПСЧ, шину событий, реактивный стор, i18n RU/EN, сохранение настроек, chiptune-звук, математические утилиты.

## Зависимости
STAGE_00.

## Файлы

**Создать:**
```
src/core/rng.js
src/core/eventbus.js
src/core/store.js
src/core/i18n.js
src/core/storage.js
src/core/audio.js
src/core/math-utils.js
src/data/strings.ru.js
src/data/strings.en.js
tests/rng.test.js
tests/math-utils.test.js
tests/store.test.js
tests/i18n.test.js
dev/audio-lab.html          прослушивание всех звуков
```

**Изменить:** `src/main.js` (bootstrap-последовательность), `index.html` (переключатели языка и звука в шапке).

## Техническое задание

### `src/core/rng.js`

Mulberry32 + xmur3-хеш строки. Полные требования — [`01_architecture.md`, §3.1](../01_architecture.md#31-rngjs).

```js
export function hashSeed(str): number          // uint32, xmur3
export function makeRng(seed): Rng             // mulberry32
export function randInt(rng, maxExclusive): number
export function sampleWithoutReplacement(rng, n, m, out?): Int32Array
```

**Критично:** `randInt` использует **отбрасывание** (rejection sampling), а не `% max`. Смещение модуля искажает распределение длин циклов настолько, что эмпирика перестаёт сходиться к 31.18 %, и найти этот баг потом крайне трудно.

**Производные потоки.** Документировать и использовать соглашение:
```
hashSeed(seed + ':perm')      перестановка
hashSeed(seed + ':strat')     решения стратегии
hashSeed(seed + ':noise')     шум в дилемме
```
Это делает режим «Дуэль стратегий» корректным: одна перестановка, независимая случайность стратегий.

### `src/core/math-utils.js`

```js
export function harmonic(n): number
export function prisonersSuccessProbability(n, k): number
export function naiveSuccessProbability(n, k): number
export function asymptoticSuccessProbability(alpha): number
export function cooperationThreshold(payoff): number
export function formatProbability(p, digits = 3, locale): string
export function formatInt(x, locale): string
export function binomialSigma(p, m): number     // √(p(1−p)/m) — для допусков
```

`prisonersSuccessProbability` считает **прямую сумму хвоста** `1 − Σ_{l=k+1}^{n} 1/l`, а не разность `H_n − H_k` — точнее и дешевле (обоснование в [`11_testing_and_acceptance.md`, §2](../11_testing_and_acceptance.md#mathutilstestjs)).

При `k < n/2` функция возвращает значение с флагом: вернуть объект `{value, exact: boolean}` либо экспортировать отдельный `isExactFormula(n, k)`. UI обязан показывать пометку «оценка».

### `src/core/eventbus.js`, `src/core/store.js`
Сигнатуры — [`01_architecture.md`, §3.4–3.5](../01_architecture.md#34-eventbusjs). Схема состояния стора — там же, §3.5.

`store.set` с равным значением (`Object.is`) **не** уведомляет подписчиков — иначе слайдеры зациклятся.

### `src/core/i18n.js` + словари
Схема — [`10_i18n.md`](../10_i18n.md). На этом этапе заполняется только область `common.*` (~45 ключей) и `error.*`; остальные добавляются по мере появления экранов.

Форматирование чисел — через `Intl.NumberFormat` с локалью. Исключение: в математическом разделе десятичный разделитель — точка в обоих языках.

### `src/core/storage.js`
Ключ `retro-paradox-arcade:v1`. Читает/пишет `{lang, sound, crt, hints, ...последние параметры}`. Любая ошибка парсинга или `QuotaExceededError` (приватный Safari) молча заменяется дефолтами — обёрнуто в `try/catch`.

### `src/core/audio.js`
Синтез по таблице [`02_art_style_8bit.md`, §7](../02_art_style_8bit.md#7-звук). 11 звуков: `blip`, `blip-hi`, `found`, `fail`, `victory`, `defeat`, `select`, `move`, `coop`, `defect`, `tick`.

- `AudioContext` создаётся **лениво, при первом клике** (политика автоплея).
- Мастер-громкость 0.25.
- Не более 4 одновременных голосов.
- Шум — процедурно заполненный `AudioBuffer`, не файл.
- `dev/audio-lab.html` — кнопка на каждый звук для прослушивания.

### `src/main.js` — bootstrap
Порядок из [`01_architecture.md`, §10](../01_architecture.md#10-порядок-инициализации-mainjs). Сохранение настроек — с debounce 300 мс.

## Публичный API
Все перечисленные экспорты. Сигнатуры фиксируются до конца проекта.

## Критерии приёмки
- [ ] `makeRng('abc')` даёт одинаковую последовательность при повторных вызовах и в воркере
- [ ] 10⁶ вызовов `randInt(rng, 3)`: каждое из трёх значений в доле `[0.3323, 0.3343]`
- [ ] `randInt` никогда не возвращает `maxExclusive`
- [ ] Все эталоны `math-utils` из [`11`, §2](../11_testing_and_acceptance.md#mathutilstestjs) сходятся с точностью 10⁻⁹
- [ ] `prisonersSuccessProbability(100, 50) === 0.3118278206898048` (до 9 знаков)
- [ ] `store.set` с тем же значением не вызывает подписчиков
- [ ] Переключение языка в шапке меняет подписи; выбор переживает перезагрузку
- [ ] Словари RU и EN имеют идентичный набор ключей и плейсхолдеров (тест)
- [ ] Звук выключен по умолчанию; включается по клику; `AudioContext` не создаётся до первого клика
- [ ] `dev/audio-lab.html` проигрывает все 11 звуков
- [ ] Порча `localStorage` вручную не ломает загрузку

## Как проверить вручную
1. В консоли: `makeRng('x')` дважды — сравнить первые 10 значений.
2. Переключить язык, перезагрузить страницу — язык сохранился.
3. Открыть `dev/audio-lab.html`, прослушать все звуки.
4. В DevTools → Application → Local Storage записать в ключ мусор, перезагрузить — страница открывается на дефолтах.
5. Открыть `tests/runner.html` — все тесты ядра зелёные.

## Промпт для реализации

> Собери ядро приложения `retro-paradox-arcade`. Прочитай
> `docs/01_architecture.md` (§3, §10), `docs/10_i18n.md` и
> `docs/02_art_style_8bit.md` §7.
>
> **Никаких библиотек.** Модули `rng.js`, `store.js`, `eventbus.js`,
> `math-utils.js`, `i18n.js` **не должны обращаться к `document` и `window`** —
> они будут исполняться внутри Web Worker. Модули `storage.js` и `audio.js` —
> browser-only, пометь их комментарием в шапке.
>
> Сделай:
> 1. `src/core/rng.js` — xmur3-хеш строки в uint32 + mulberry32.
>    `randInt(rng, max)` обязан использовать **rejection sampling**,
>    а не остаток от деления: модульное смещение искажает распределение
>    длин циклов и ломает всю статистику проекта.
>    Плюс `sampleWithoutReplacement` (частичный Фишер–Йейтс) с
>    переиспользуемым буфером.
>    Задокументируй соглашение о производных seed:
>    `hashSeed(seed + ':perm' | ':strat' | ':noise')`.
> 2. `src/core/math-utils.js` — `harmonic`, `prisonersSuccessProbability`
>    (через **прямую сумму хвоста** `1 − Σ_{l=k+1}^{n} 1/l`, не через разность
>    гармонических чисел), `naiveSuccessProbability`,
>    `asymptoticSuccessProbability`, `cooperationThreshold`,
>    `formatProbability`, `formatInt`, `binomialSigma`.
>    При `k < n/2` формула перестаёт быть точной — верни это признаком,
>    UI обязан показать пометку «оценка».
> 3. `src/core/eventbus.js` — `on/once/emit/clear` с отпиской.
> 4. `src/core/store.js` — плоский реактивный стор
>    (`get/set/patch/subscribe/subscribeAll/snapshot`).
>    `set` с равным значением (`Object.is`) не уведомляет подписчиков.
>    Схему состояния возьми из `docs/01_architecture.md` §3.5.
> 5. `src/core/i18n.js` + `src/data/strings.ru.js` / `strings.en.js`.
>    На этом этапе заполни только `common.*` и `error.*`.
>    Форматирование чисел — через `Intl.NumberFormat`.
> 6. `src/core/storage.js` — `localStorage` под ключом
>    `retro-paradox-arcade:v1`, всё в `try/catch`, повреждённые данные молча
>    заменяются дефолтами.
> 7. `src/core/audio.js` — 11 звуков из §7 арт-документа, синтез
>    осцилляторами и процедурным шумовым буфером, **без единого аудиофайла**.
>    `AudioContext` создаётся лениво при первом клике. Мастер-громкость 0.25,
>    максимум 4 голоса. Плюс `dev/audio-lab.html` для прослушивания.
> 8. Обнови `src/main.js` — порядок инициализации из §10 архитектуры,
>    сохранение настроек с debounce 300 мс, переключатели языка и звука в шапке.
> 9. Тесты: `rng.test.js`, `math-utils.test.js`, `store.test.js`,
>    `i18n.test.js`. Эталонные числа возьми из
>    `docs/11_testing_and_acceptance.md` §2 — они должны сходиться до 9 знаков.
>
> Критерий: все тесты зелёные; язык и звук переживают перезагрузку;
> `prisonersSuccessProbability(100, 50)` даёт `0.3118278206898048`.
