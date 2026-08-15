# STAGE_01 — 8-бит дизайн-система

## Цель
Зафиксировать палитру и собрать библиотеку пиксельных UI-компонентов (CSS + DOM), чтобы все последующие экраны собирались из готовых блоков.

## Зависимости
STAGE_00.

## Файлы

**Создать:**
```
src/gfx/palette.js
src/gfx/layout-consts.js
src/gfx/draw.js
src/ui/controls.js
src/ui/panel.js
styles/palette.css
styles/pixel-ui.css
tests/palette.test.js
dev/styleguide.html          демо-галерея компонентов (не входит в прод, но остаётся в репо)
```

**Изменить:** `src/gfx/screen.js` (`clear` принимает индекс палитры), `styles/layout.css`.

## Техническое задание

### `src/gfx/palette.js`
32 цвета из [`02_art_style_8bit.md`, §3](../02_art_style_8bit.md#3-палитра). Экспортировать:

```js
export const PALETTE = ['#0b0b13', '#1a1a2e', …];   // 32 HEX
export const C = { BG_DEEP: 0, BG_DARK: 1, …, BLACK: 31 };
export const ROLE = { BOX_CLOSED: C.BLUE, … };       // семантические алиасы
export const CYCLE_PALETTE = [C.CYAN, C.PURPLE, C.PINK, C.TEAL,
                              C.YELLOW, C.ORANGE, C.GREEN, C.BLUE_LIGHT];
export function hex(colorIndex): string
```

### `styles/palette.css`
Те же 32 цвета как CSS-переменные `--c-bg-deep`, `--c-blue`, … Имена — kebab-case от ключей `C`.

### `tests/palette.test.js`
Тест, сверяющий `PALETTE[i]` с соответствующей CSS-переменной (через `getComputedStyle` на `:root`). Это защита от рассинхронизации двух источников правды.

### `src/gfx/layout-consts.js`
```js
export const LOGICAL_W = 480, LOGICAL_H = 270;
export const GRID = 8;                       // базовая сетка
export const BOX_SIZE = 20, BOX_STEP = 24;   // сетка ящиков при N = 100
export const HUD_X = 260, HUD_W = 220;
export const ROOM_X = 16, ROOM_Y = 32;
```

### `src/gfx/draw.js`
Примитивы, работающие в логических пикселях и принимающие **индекс палитры**:

```js
rect, rectOutline, frame, hline, vline, dither, progressBar, scanlines
```

- `frame(ctx, x, y, w, h, {light, dark, fill})` — пиксельная фаска: верх/лево цветом `light`, низ/право — `dark`, толщина 1–2 px, углы обработаны корректно.
- `dither(ctx, x, y, w, h, colorA, colorB, pattern)` — 4 паттерна: `'12'`, `'25'`, `'50'`, `'75'`. Реализация через предрендеренные 4×4 паттерны в `createPattern`, а не попиксельно.

### `styles/pixel-ui.css`
Классы согласно [`02_art_style_8bit.md`, §6](../02_art_style_8bit.md#6-dom-хром-панели-вне-canvas):

| Класс | Назначение |
|---|---|
| `.pixel-panel` | Панель с фаской |
| `.pixel-btn`, `.pixel-btn:active`, `.pixel-btn[disabled]` | Кнопка (нажатие меняет блик/тень местами) |
| `.pixel-btn--primary`, `.pixel-btn--danger` | Варианты |
| `.pixel-slider` | Полностью стилизованный `input[type=range]` (`::-webkit-slider-thumb`, `::-moz-range-thumb`) |
| `.pixel-select` | Стилизованный `select` с `appearance: none` и своей стрелкой `▼` |
| `.pixel-check`, `.pixel-radio` | Кастомные чекбокс и радио на `::before` |
| `.pixel-field` | Текстовое поле |
| `.pixel-table` | Таблица: 2 px разделители, зебра, места 1/2/3 подсвечены |
| `.pixel-tabs` | Вкладки |
| `.dither-12/25/50/75` | Дизеринговые фоны |
| `.focus-ring` | Видимый фокус: 2 px рамка `YELLOW`, без blur |

**Запрещено:** `border-radius`, blur в `box-shadow`, плавные градиенты, `transition` > 0 мс на цвет/трансформацию.

### `src/ui/controls.js`
Фабрики из [`01_architecture.md`, §4.4](../01_architecture.md#44-uicontrolsjs). Каждая возвращает
`{el, setValue, getValue, setDisabled, destroy, refreshLabels}`.

Требования к каждому контролу:
- обёрнут в `<label>` или связан через `aria-labelledby`;
- управляется с клавиатуры (стрелки для слайдера, Space для чекбокса);
- имеет видимый фокус;
- `onChange` вызывается только при **фактическом** изменении значения.

### `dev/styleguide.html`
Страница-галерея: все цвета палитры с именами и HEX, все компоненты во всех состояниях (обычное / hover / active / disabled / focus), все дизеринговые паттерны, таблица контраста из [`02_art_style_8bit.md`, §3.3](../02_art_style_8bit.md#33-контраст-проверено-wcag-aa--451). Служит эталоном при визуальной приёмке.

## Публичный API
`PALETTE`, `C`, `ROLE`, `CYCLE_PALETTE`, `hex()` — не меняются до конца проекта.
Фабрики `controls.js` — не меняются, только дополняются.

## Критерии приёмки
- [ ] `dev/styleguide.html` показывает все 32 цвета с именами и HEX
- [ ] Все компоненты отрисованы во всех состояниях и выглядят «пиксельно»: нет скруглений, нет размытых теней
- [ ] Кнопка визуально «вдавливается» при нажатии
- [ ] Слайдер и селект стилизованы полностью — системный вид нигде не проглядывает (проверить в Chrome, Firefox, Safari)
- [ ] Все контролы доступны с клавиатуры, фокус видим
- [ ] `tests/palette.test.js` зелёный: JS-палитра совпадает с CSS-переменными
- [ ] `grep -rn '#[0-9a-fA-F]\{6\}' src/ --include=*.js` находит совпадения **только** в `palette.js`
- [ ] Контрастность пар из таблицы §3.3 соблюдена

## Как проверить вручную
1. Открыть `dev/styleguide.html` в трёх браузерах.
2. Пройти Tab по всем контролам — фокус должен быть виден на каждом.
3. Подвигать слайдер стрелками, переключить чекбоксы пробелом.
4. Увеличить масштаб браузера до 200 % — фаски не должны размываться.
5. Проверить disabled-состояния: кликабельности нет, вид отличается.

## Промпт для реализации

> Собери 8-бит дизайн-систему для проекта `retro-paradox-arcade`.
> Прочитай `docs/02_art_style_8bit.md` целиком — это визуальный контракт,
> отклонения от него считаются дефектом.
>
> **Никаких библиотек и внешних ресурсов.**
>
> Сделай:
> 1. `src/gfx/palette.js` — ровно 32 цвета из §3 документа, экспорт `PALETTE`
>    (массив HEX), `C` (именованные индексы), `ROLE` (семантические алиасы
>    из §3.1), `CYCLE_PALETTE` (§3.2), `hex(index)`.
> 2. `styles/palette.css` — те же цвета как CSS-переменные.
> 3. `tests/palette.test.js` — тест на совпадение JS-палитры и CSS-переменных
>    через `getComputedStyle(document.documentElement)`.
> 4. `src/gfx/layout-consts.js` — константы компоновки из §10 документа.
> 5. `src/gfx/draw.js` — примитивы `rect`, `rectOutline`, `frame`, `hline`,
>    `vline`, `dither`, `progressBar`, `scanlines`. Все принимают **индекс
>    палитры**, не HEX, и работают в логических пикселях.
>    `dither` использует предрендеренные 4×4 паттерны через `createPattern`.
> 6. `styles/pixel-ui.css` — классы из §6: панель с фаской через `box-shadow`
>    с **нулевым blur**, кнопка (нажатие меняет блик и тень местами), полностью
>    стилизованные `input[type=range]`, `select`, чекбокс, радио, текстовое поле,
>    таблица, вкладки, дизеринговые фоны, видимый фокус.
>    Запрещены `border-radius`, blur в тенях, плавные градиенты и `transition`.
> 7. `src/ui/controls.js` — фабрики `createSlider`, `createSelect`,
>    `createToggle`, `createButton`, `createSeedInput`, `createCheckList`,
>    `createNumberField`. Каждая возвращает объект
>    `{el, setValue, getValue, setDisabled, destroy, refreshLabels}`,
>    контрол доступен с клавиатуры и имеет видимый фокус.
> 8. `dev/styleguide.html` — галерея: все цвета с именами и HEX, все компоненты
>    во всех состояниях, все дизеринговые паттерны.
>
> Обнови `src/gfx/screen.js`: `clear()` теперь принимает индекс палитры.
>
> Критерий: styleguide одинаково корректно выглядит в Chrome, Firefox и Safari;
> системный вид контролов нигде не проглядывает; `grep` по `src/` находит HEX-цвета
> только в `palette.js`.
