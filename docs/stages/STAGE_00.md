# STAGE_00 — Каркас проекта

## Цель
Создать структуру проекта, `index.html` и минимальный `main.js`, чтобы страница открывалась и canvas рисовал кадр. Зафиксировать способ запуска.

## Зависимости
Нет. Первый этап.

## Файлы

**Создать:**
```
index.html
README.md
styles/reset.css
styles/layout.css
src/main.js
src/gfx/screen.js          (минимальная версия)
tests/runner.html          (заглушка «нет тестов»)
tests/runner.js            (describe/it/expect/run)
```

**Создать пустые директории с `.gitkeep`:**
```
src/core/  src/gfx/  src/ui/  src/prisoners/strategies/
src/gametheory/strategies/  src/theory/  src/data/
```

## Техническое задание

### `index.html`
- `<!doctype html>`, `lang="ru"`, `<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1">`.
- Шапка: заголовок `RETRO PARADOX ARCADE`, пустой блок навигации `#nav`, блок настроек `#settings`.
- `<main id="app"></main>` — контейнер экранов.
- Подвал с текстом запуска: `python3 -m http.server 8000`.
- Единственный скрипт: `<script type="module" src="src/main.js"></script>`.
- Никаких внешних ссылок: ни шрифтов, ни CDN, ни фавиконки-URL.

### `src/gfx/screen.js` (минимум)
```js
export class Screen {
  constructor(canvasEl, logicalWidth = 480, logicalHeight = 270)
  get ctx()
  get width()   get height()   get scale()
  clear(cssColor)      // на этом этапе принимает цвет строкой; палитра появится в STAGE_01
  resize()
}
```
- Расчёт масштаба: `clamp(1, 4, min(⌊containerW/480⌋, ⌊containerH/270⌋))`.
- Учёт `devicePixelRatio`: backing store `480·scale·dpr × 270·scale·dpr`, CSS-размер `480·scale × 270·scale`.
- `ctx.imageSmoothingEnabled = false`, CSS `image-rendering: pixelated`.
- Обработчик `resize` через `requestAnimationFrame`-throttle.

### `src/main.js`
Создаёт canvas, экземпляр `Screen`, заливает фон и рисует три тестовых прямоугольника разного цвета в углах и центре — визуальная проверка, что масштабирование не размывает пиксели.

### `tests/runner.js`
Полноценный раннер сразу, он понадобится со STAGE_03:
```js
export function describe(name, fn)
export function it(name, fn)
it.slow = function(name, fn)      // помечает медленный тест
export function expect(actual)
// toBe, toEqual, toBeCloseTo(expected, digits), toBeWithin(min, max),
// toThrow, toHaveLength
export function run({includeSlow = false})
```
Вывод — в DOM, моноширинным шрифтом, зелёный/красный. Никаких библиотек.

### `README.md`
Первая строка после заголовка — как запустить. Далее: структура папок, состав документации, статус этапов.

## Публичный API
`Screen` (см. выше) — сигнатура не меняется до конца проекта, кроме замены `clear(cssColor)` на `clear(colorIndex)` в STAGE_01.

## Критерии приёмки
- [ ] `python3 -m http.server 8000` → `http://localhost:8000` открывается без ошибок в консоли
- [ ] Canvas отрисован, прямоугольники видны, края **чёткие** (не размыты) при любом размере окна
- [ ] Изменение размера окна пересчитывает масштаб; canvas остаётся центрированным
- [ ] На HiDPI-экране пиксели чёткие, не «мыльные»
- [ ] `tests/runner.html` открывается и выводит «0 тестов»
- [ ] DevTools → Network: ни одного внешнего запроса
- [ ] `du -sh` проекта < 50 КБ

## Как проверить вручную
1. `cd retro-paradox-arcade && python3 -m http.server 8000`
2. Открыть `http://localhost:8000`, убедиться в отсутствии ошибок в консоли.
3. Растянуть окно от 400 px до максимума — проследить, что масштаб меняется скачками (×1, ×2, ×3, ×4), а не плавно.
4. Увеличить масштаб браузера до 200 % — пиксели должны остаться квадратными.
5. Открыть `http://localhost:8000/tests/runner.html`.

## Промпт для реализации

> Создай каркас браузерного проекта `retro-paradox-arcade` — 8-бит симулятора,
> который будет содержать две интерактивные задачи. Стек: чистые HTML + CSS +
> JavaScript (ES-модули). **Никаких библиотек, фреймворков, сборщиков, CDN,
> внешних шрифтов и изображений** — это жёсткое требование.
>
> Прочитай `tech_spec.md` (разделы 2, 3, 8) и `docs/01_architecture.md`.
>
> Сделай:
> 1. `index.html` с шапкой, `<main id="app">`, подвалом и единственным
>    `<script type="module" src="src/main.js">`.
> 2. Структуру папок из `tech_spec.md` §3 (пустые — с `.gitkeep`).
> 3. `src/gfx/screen.js` — класс `Screen` с логическим разрешением 480×270,
>    **только целочисленным** масштабированием ×1…×4, учётом `devicePixelRatio`,
>    `imageSmoothingEnabled = false` и CSS `image-rendering: pixelated`.
>    Пересчёт масштаба на `resize` через rAF-throttle.
> 4. `src/main.js`, который создаёт `Screen` и рисует тестовые прямоугольники
>    в углах и центре — чтобы визуально проверить чёткость пикселей.
> 5. `styles/reset.css` и `styles/layout.css` — минимум для центрирования canvas
>    и тёмного фона.
> 6. `tests/runner.html` + `tests/runner.js` — собственный тест-раннер без
>    библиотек: `describe`, `it`, `it.slow`, `expect` с матчерами
>    `toBe/toEqual/toBeCloseTo/toBeWithin/toThrow/toHaveLength`, функция `run`,
>    вывод отчёта в DOM.
> 7. `README.md`, в котором **первым делом** написано: проект использует
>    ES-модули, поэтому открывать `index.html` двойным кликом нельзя, нужен
>    статический сервер — `python3 -m http.server 8000`.
>
> Критерий готовности: страница открывается без ошибок, прямоугольники чёткие
> при любом размере окна и на HiDPI, раннер открывается и показывает «0 тестов»,
> во вкладке Network нет ни одного внешнего запроса.
