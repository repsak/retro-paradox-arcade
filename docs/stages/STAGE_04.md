# STAGE_04 — Рендер-слой и планировщик

## Цель
Спрайты, полный набор примитивов отрисовки, 8-бит графики и планировщик воспроизведения с паузой, шагом и скоростью ×0.25 … ×16.

## Зависимости
STAGE_01, STAGE_02, STAGE_03.

## Файлы

**Создать:**
```
src/gfx/sprites.js
src/gfx/sprite-data.js       определения спрайтов
src/gfx/charts.js
src/core/scheduler.js
src/core/worker-pool.js
tests/scheduler.test.js
dev/sprite-preview.html
dev/charts-demo.html
```

**Изменить:** `src/gfx/draw.js` (добавить `sprite()`).

## Техническое задание

### `src/gfx/sprite-data.js`

Спрайты — массивы строк, где символ = индекс палитры (`0–9`, `A–V` для 10–31, `.` = прозрачность).

```js
export const SPRITES = {
  'box-closed': {
    w: 24, h: 24, frames: 1,
    data: [[
      '........................',
      '.KKKKKKKKKKKKKKKKKKKKKK.',
      …
    ]]
  },
  …
};
```

Каталог из 18 спрайтов — [`02_art_style_8bit.md`, §5.1](../02_art_style_8bit.md#51-каталог). На этом этапе обязательны:
`box-closed`, `box-open`, `box-opening` (3 кадра), `box-current` (2 кадра), `box-visited`, `prisoner-idle` (2), `prisoner-walk` (4), `prisoner-happy` (2), `prisoner-sad`, `paper`, `door` (2), `skull`, `star` (4), `cursor`.
Спрайты ботов (`bot-*`, `coin`) можно отложить до STAGE_17, но лучше сделать сразу.

**Стилевые правила** (§5.2): обводка `BLACK` 1 px по контуру, не более 4 цветов + прозрачность на спрайт (боты — до 6), источник света сверху слева.

### `src/gfx/sprites.js`

```js
export function initSprites()                       // компиляция в offscreen-canvas
export function drawSprite(ctx, id, x, y, opts)     // opts: {frame, flipX, flipY}
export function spriteSize(id): {w, h, frames}
```

Компиляция: каждый кадр рендерится в offscreen-canvas один раз при старте, дальше — `drawImage`. Фолбэк с `OffscreenCanvas` на `document.createElement('canvas')`.

### `src/gfx/charts.js`

8-бит графики, всё рисуется примитивами и растровым шрифтом. Никакого antialiasing.

```js
export function barChart(ctx, box, opts)
export function lineChart(ctx, box, opts)
export function histogram(ctx, box, opts)
export function heatmap(ctx, box, opts)
export function stackedArea(ctx, box, opts)
```

`box = {x, y, w, h}` в логических пикселях.

| Функция | Ключевые опции |
|---|---|
| `barChart` | `{labels, values, colors, maxValue, valueFormatter, horizontal}` |
| `lineChart` | `{series, xRange, yRange, referenceLines, logX, gridStep}` |
| `histogram` | `{counts, binLabels, cutoffIndex, colorLeft, colorRight}` |
| `heatmap` | `{matrix, size, labels, colorScale, highlightCell}` |
| `stackedArea` | `{series, labels, colors, xRange}` |

**`referenceLines`** в `lineChart` — горизонтальные пунктирные линии с подписью. Через них рисуется теоретическое значение поверх эмпирической кривой (FR-P-09). Без этой опции ключевой график проекта не собрать.

**`cutoffIndex`** в `histogram` — вертикальная линия `ORANGE` на отсечке K; столбцы левее окрашиваются `colorLeft` (успех), правее — `colorRight` (провал).

**`logX`** в `lineChart` — логарифмическая ось X, нужна для графика сходимости (10² … 10⁶).

### `src/core/scheduler.js`

Полный API — [`01_architecture.md`, §3.6](../01_architecture.md#36-schedulerjs).

Устройство: `requestAnimationFrame` копит `accumulator += dt * speed`; пока `accumulator >= stepDuration`, вызывается `onStep(index)`. Затем один `onFrame(alpha)`.

**Обязательные защиты:**
- не более 2000 шагов за кадр (иначе при ×16 и большой задержке случается «спираль смерти»);
- `dt` ограничен сверху 100 мс (переключение вкладки не должно проглатывать полтрассы);
- при `prefers-reduced-motion` `stepDuration = 0` и трасса проигрывается мгновенно;
- `seek(index)` проигрывает шаги без вызова `onFrame` — только обновление состояния;
- `stepOnce()` работает и на паузе.

### `src/core/worker-pool.js`

```js
export function createWorkerTask(workerUrl, {onProgress, onDone, onError})
// → {start(payload), cancel(), get running()}
```

**Обязательный фолбэк:** если `new Worker(url, {type: 'module'})` бросает (старый Firefox), задача исполняется в основном потоке чанками через `setTimeout(…, 0)` с той же схемой прогресса. Пользователь видит только замедление.

## Публичный API
`drawSprite`, `spriteSize`, все функции `charts.js`, `Scheduler`, `createWorkerTask` — фиксируются.

## Критерии приёмки
- [ ] `dev/sprite-preview.html` показывает все спрайты, все кадры, в ×1 и ×4
- [ ] Спрайты чёткие, обводка на месте, лимит цветов соблюдён
- [ ] `dev/charts-demo.html` показывает все 5 типов графиков на тестовых данных
- [ ] `lineChart` с `referenceLines` рисует горизонталь с подписью
- [ ] `histogram` с `cutoffIndex` разделяет столбцы на два цвета и рисует отсечку
- [ ] `lineChart` с `logX` корректно размечает ось 10² … 10⁶
- [ ] Планировщик: play/pause/step/seek/skipToEnd работают на тестовой трассе из 1000 шагов
- [ ] Скорость ×0.25 … ×16 меняет темп; результат прогона от скорости не зависит
- [ ] Переключение вкладки на 10 с и возврат не «проматывает» трассу
- [ ] При `prefers-reduced-motion` трасса завершается мгновенно
- [ ] `createWorkerTask` с несуществующим URL уходит в фолбэк без падения
- [ ] 60 FPS при отрисовке 100 спрайтов за кадр

## Как проверить вручную
1. Открыть `dev/sprite-preview.html`, проверить все кадры анимаций.
2. Открыть `dev/charts-demo.html`, проверить все пять графиков.
3. На демо-трассе прогнать все кнопки управления, включая ×16 и «до конца».
4. Переключиться на другую вкладку на 10 секунд, вернуться — трасса не «прыгнула».
5. Включить `prefers-reduced-motion` в DevTools → Rendering — трасса завершается сразу.
6. Профилировать 10 секунд анимации — нет кадров дольше 16 мс.

## Промпт для реализации

> Сделай рендер-слой и планировщик для `retro-paradox-arcade`.
> Прочитай `docs/02_art_style_8bit.md` (§5, §8) и
> `docs/01_architecture.md` (§3.6, §3.7, §4.2, §4.3).
>
> **Никаких библиотек и внешних ассетов.**
>
> 1. `src/gfx/sprite-data.js` — спрайты как массивы строк, где символ =
>    индекс палитры (`0–9`, `A–V` для 10–31, `.` = прозрачность).
>    Нарисуй: `box-closed`, `box-open`, `box-opening` (3 кадра),
>    `box-current` (2), `box-visited`, `prisoner-idle` (2),
>    `prisoner-walk` (4), `prisoner-happy` (2), `prisoner-sad`, `paper`,
>    `door` (2), `skull`, `star` (4), `cursor`, `bot-idle` (2),
>    `bot-cooperate` (2), `bot-defect` (2), `coin` (4).
>    Правила: обводка `BLACK` 1 px по контуру, максимум 4 цвета +
>    прозрачность на спрайт (боты — до 6), свет сверху слева.
>
> 2. `src/gfx/sprites.js` — `initSprites()` компилирует каждый кадр в
>    offscreen-canvas один раз (фолбэк на обычный canvas),
>    `drawSprite(ctx, id, x, y, {frame, flipX, flipY})`, `spriteSize(id)`.
>
> 3. `src/gfx/charts.js` — пять 8-бит графиков: `barChart`, `lineChart`,
>    `histogram`, `heatmap`, `stackedArea`. Всё рисуется примитивами из
>    `draw.js` и растровым шрифтом, никакого сглаживания.
>    Обязательно поддержи:
>    - `lineChart({referenceLines})` — горизонтальные пунктирные линии
>      с подписью (нужно, чтобы наложить теоретическое значение на эмпирику);
>    - `lineChart({logX})` — логарифмическая ось X для диапазона 10²…10⁶;
>    - `histogram({cutoffIndex, colorLeft, colorRight})` — вертикальная отсечка
>      и двухцветная раскраска столбцов слева/справа от неё.
>
> 4. `src/core/scheduler.js` — класс `Scheduler` с
>    `load/play/pause/toggle/stepOnce/seek/skipToEnd/reset/setSpeed/setStepDuration`
>    и геттерами `index/playing/finished`.
>    Устройство: rAF копит `accumulator += dt * speed`, пока
>    `accumulator >= stepDuration` — вызывает `onStep`, затем один `onFrame`.
>    Защиты: не более 2000 шагов за кадр; `dt` ограничен 100 мс;
>    при `prefers-reduced-motion` шаг = 0 и трасса проигрывается мгновенно;
>    `seek` не вызывает `onFrame`; `stepOnce` работает на паузе.
>
> 5. `src/core/worker-pool.js` — `createWorkerTask(url, {onProgress, onDone,
>    onError})` с методами `start/cancel`. **Обязателен фолбэк**: если
>    модульный Worker недоступен, задача считается в основном потоке чанками
>    через `setTimeout(…, 0)` с той же схемой прогресса.
>
> 6. Демо-страницы `dev/sprite-preview.html` и `dev/charts-demo.html`,
>    тест `tests/scheduler.test.js`.
>
> Критерий: спрайты чёткие в ×1 и ×4; все пять графиков корректны;
> результат прогона трассы не зависит от выбранной скорости;
> переключение вкладки не «проматывает» трассу; 60 FPS при 100 спрайтах в кадре.
