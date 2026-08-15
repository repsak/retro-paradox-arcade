# RETRO PARADOX ARCADE

Запуск:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

Проект использует ES-модули, поэтому открывать `index.html` двойным кликом
нельзя — браузер блокирует `import` по протоколу `file://`. Нужен статический
сервер, как указано выше.

Тесты: `http://localhost:8000/tests/runner.html`.
Дизайн-система: `http://localhost:8000/dev/styleguide.html`.
Витрина шрифта: `http://localhost:8000/dev/font-preview.html`.
Прослушивание звуков: `http://localhost:8000/dev/audio-lab.html`.
Витрина спрайтов: `http://localhost:8000/dev/sprite-preview.html`.
Демо графиков: `http://localhost:8000/dev/charts-demo.html`.

## Структура

```
index.html
styles/
  reset.css
  palette.css     32 цвета как CSS-переменные
  pixel-ui.css    пиксельные компоненты (кнопки, слайдер, таблица, …)
  layout.css
src/
  main.js         bootstrap: settings → i18n → store → bus → audio, шапка
  gfx/            рендеринг, экран, спрайты
    palette.js       32 цвета, роли, палитра циклов
    layout-consts.js константы сетки компоновки
    draw.js          примитивы canvas (rect, frame, dither, text, sprite, …)
    glyphs.js         134 глифа: 5×7 и 7×7, таблица алиасов кириллицы
    bitmap-font.js    измерение/отрисовка/перенос текста, атлас-кэш (LRU 32)
    sprite-data.js    18 спрайтов (37 кадров), символ = индекс палитры
    sprites.js        компиляция спрайтов в offscreen-canvas, drawSprite
    charts.js         5 типов 8-бит графиков (bar/line/histogram/heatmap/area)
  core/           ядро — работает и в основном потоке, и в Web Worker
    rng.js           mulberry32 + xmur3, randInt без смещения (rejection)
    math-utils.js    harmonic, prisonersSuccessProbability, форматирование
    eventbus.js      on/once/emit/clear
    store.js         реактивный стор, set с Object.is
    i18n.js          createI18n, словари RU/EN
    storage.js       BROWSER-ONLY: localStorage, повреждённые данные → дефолты
    audio.js         BROWSER-ONLY: синтез 11 звуков, ленивый AudioContext
    scheduler.js     BROWSER-ONLY: play/pause/step/seek/speed, rAF-цикл
    worker-pool.js   BROWSER-ONLY: createWorkerTask с фолбэком на основной поток
    permutation.js   randomPermutation, decomposeCycles, maxCycleLength, compose
  ui/             переиспользуемые UI-компоненты
    controls.js      фабрики контролов (слайдер, селект, чекбокс, …)
    panel.js         фабрика панели с фаской
    screen-base.js   контракт ScreenModule, assertScreenModule
    router.js        createRouter: hash-роутинг, откат на хаб при ошибке mount()
    hotkeys.js        глобальные горячие клавиши, игнорируют поля ввода
    help-overlay.js   оверлей справки по «?», закрытие по Esc/клику вне
    stub-screen.js    фабрика экрана-заглушки «СКОРО»
  hub/             экран-хаб (полностью на canvas)
    screen.js
  prisoners/       домен и экраны «100 заключённых» (пока заглушка)
    model.js         checkSuccess, cycleStrategySucceeds
    simulation.js    runSingle (полная трасса), runSilent (быстрый Монте-Карло путь)
    strategies/      6 стратегий (random-naive, fixed-half, cycle-*), index.js
  gametheory/      домен и экраны «Теория игр» (пока заглушка)
    strategies/
  theory/          раздел «Теория» с формулами (пока заглушка)
  data/            статические данные
    strings.ru.js, strings.en.js — словари i18n (common.*, hub.*, error.*)
dev/
  styleguide.html      демо-галерея дизайн-системы (не входит в прод)
  font-preview.html    таблица всех глифов + панграммы (не входит в прод)
  audio-lab.html       кнопка на каждый из 11 звуков (не входит в прод)
  sprite-preview.html  все спрайты, все кадры, ×1 и ×4 (не входит в прод)
  charts-demo.html     все 5 типов графиков на тестовых данных (не входит в прод)
tests/
  runner.js            собственный тест-раннер (поддерживает async-тесты, it.slow)
  runner.html          страница запуска тестов, кнопка «ВКЛЮЧИТЬ МЕДЛЕННЫЕ»
  palette.test.js      сверка JS-палитры и CSS-переменных
  bitmap-font.test.js  измерение, перенос текста, атлас-кэш
  rng.test.js          детерминизм, распределение, паритет с Web Worker
  math-utils.test.js   эталоны из docs/11 §2, форматирование
  store.test.js        реактивность, Object.is, подписки
  i18n.test.js         полнота словарей, плейсхолдеры, createI18n
  scheduler.test.js    play/pause/step/seek/speed, независимость от скорости
  permutation.test.js  биекция, χ² равномерности, циклы, инверсия, сопряжение
  prisoners-strategies.test.js  все 6 стратегий: лимиты, вероятности, χ²
  prisoners-simulation.test.js  структура трассы, быстрый путь = полный путь, NFR-02
```

Полная документация — в `../docs/` и `../tech_spec.md`.

## Статус этапов

- [x] STAGE_00 — каркас проекта
- [x] STAGE_01 — 8-бит дизайн-система
- [x] STAGE_02 — растровый шрифт
- [x] STAGE_03 — ядро приложения
- [x] STAGE_04 — рендер-слой и планировщик
- [x] STAGE_05 — хаб и роутер
- [x] STAGE_06 — домен: перестановки и циклы
- [x] STAGE_07 — стратегии заключённых
- [x] STAGE_08 — движок симуляции и трасса прогона
- [ ] STAGE_09…22 — см. `../docs/roadmap.md`
