# TECH SPEC — «RETRO PARADOX ARCADE»

Две интерактивные 8-бит симуляции в браузере: **«100 заключённых»** и **«Теория игр»**.

| Поле | Значение |
|---|---|
| Версия документа | 1.0 |
| Дата | 2026-08-15 |
| Статус | Утверждён к реализации |
| Кодовое имя проекта | `retro-paradox-arcade` |
| Исходные требования | [`intro.md`](intro.md), [`details.md`](details.md), [`goal.md`](goal.md) |
| Дорожная карта | [`docs/roadmap.md`](docs/roadmap.md) |

---

## 1. Назначение и границы

### 1.1 Что делаем

Одностраничное браузерное приложение в эстетике 8-бит консоли, содержащее четыре экрана:

1. **Хаб** — стартовое меню-«картридж».
2. **«100 заключённых»** — визуальная симуляция задачи о 100 узниках с выбором стратегии, пошаговой анимацией, массовым режимом Монте-Карло и режимом прямого сравнения двух стратегий.
3. **«Теория игр»** — турнир стратегий в повторяющейся дилемме заключённого: библиотека ботов, движок round-robin, таблица очков, тепловая карта, эволюционный режим.
4. **«Теория»** — раздел с полным математическим обоснованием обеих задач: последовательные формулы с выводом, каждая подкреплена живым интерактивным пересчётом.

### 1.2 Главная сверхзадача

Из `goal.md`: симуляция должна **не просто воспроизводить задачу, а доводить пользователя до её лучшего решения**.

Это означает конкретное требование к продукту: пользователь обязан иметь возможность **выбрать стратегию и увидеть разницу**, а не получить готовый ответ. Для заключённых — минимум две стратегии (наивная против циклической), чтобы разрыв в шансах (10⁻³⁰ против 31 %) бросался в глаза. Для теории игр — набор ботов, где сильная стратегия всплывает сама в турнире.

Раздел «Теория» замыкает цикл: пользователь **сначала видит** эффект, **потом понимает**, почему число именно такое.

### 1.3 Что вне скоупа

- Никакого бэкенда, серверного API, аккаунтов, синхронизации между устройствами.
- Никакой сборки: нет npm, webpack, vite, TypeScript, транспиляции, минификации.
- Никаких внешних библиотек, CDN, веб-шрифтов, картинок, аудиофайлов, иконочных наборов.
- Никакого мультиплеера, лидербордов, сетевых запросов вообще.
- Никаких аналитических счётчиков и трекеров.
- Не поддерживаем IE и legacy-браузеры.

### 1.4 Целевая аудитория

Любопытствующий читатель/зритель Veritasium без обязательного математического бэкграунда, но с готовностью прочитать вывод формулы, если его провести за руку. Отсюда — двойная подача: интуиция через анимацию, строгость через раздел «Теория».

---

## 2. Стек и технические ограничения

### 2.1 Стек

| Слой | Технология |
|---|---|
| Разметка | HTML5, один `index.html` |
| Стили | CSS3 (кастомные свойства, grid, flex). Без препроцессоров |
| Логика | JavaScript ES2022, `<script type="module">` |
| Визуализация | Canvas 2D API |
| Тяжёлые вычисления | Web Worker (модульные воркеры, `type: 'module'`) |
| Звук | Web Audio API (синтез осцилляторами, без сэмплов) |
| Хранение настроек | `localStorage` |
| Тесты | Самописный раннер `tests/runner.html`, без библиотек |

**Зависимостей — ноль.** Это жёсткое требование заказчика, а не рекомендация. Ни одна строка кода не должна подгружать что-либо из сети.

### 2.2 Запуск

ES-модули не грузятся по протоколу `file://` (CORS). Проект запускается через любой статический сервер:

```bash
cd retro-paradox-arcade
python3 -m http.server 8000
# → http://localhost:8000
```

Альтернативы (равнозначны): `npx serve`, `php -S localhost:8000`, расширение «Live Server» в VS Code.

Это должно быть первой строкой `README.md`. Частая ошибка при приёмке — попытка открыть `index.html` двойным кликом и вывод «проект не работает».

### 2.3 Публикация (деплой)

Проект — **статический сайт без сборки**. Публикуется как есть: содержимое репозитория выкладывается на любой статический хостинг, никаких шагов сборки, установки зависимостей и серверной части.

| Хостинг | Что нужно |
|---|---|
| GitHub Pages | Settings → Pages → Deploy from branch, корень репозитория. Без Actions и без Jekyll |
| Netlify / Vercel / Cloudflare Pages | Build command — **пустой**, publish directory — корень |
| Любой nginx / Apache / S3 | Скопировать файлы, отдавать как статику |

**Требования к хостингу — четыре, и все обязательны:**

1. **MIME-тип `text/javascript` для `.js`.** Иначе браузер откажется исполнять ES-модули. Все перечисленные хостинги это делают из коробки; на самописном сервере проверить в первую очередь.
2. **Отдача по HTTPS или с `localhost`.** Web Worker и `localStorage` требуют защищённого контекста.
3. **Сохранение регистра в путях.** Локальная macOS-файловая система регистронезависима, боевой Linux-хостинг — нет. Классическая поломка: `import './Screen.js'` при файле `screen.js` работает локально и падает после публикации. Проверяется на STAGE_22.
4. **Отсутствие обязательного base-path.** Все пути в проекте — относительные (`src/…`, `styles/…`), без ведущего слэша. Это позволяет размещать сайт как в корне домена, так и в подкаталоге вида `user.github.io/retro-paradox-arcade/` без правок.

**Пункт 4 — проектное ограничение, а не рекомендация.** Абсолютные пути (`/src/main.js`) сломают публикацию в подкаталоге, что является дефолтным сценарием GitHub Pages. Правило: в коде и разметке **нет путей, начинающихся со слэша**. Проверяется grep'ом на STAGE_22.

Файл `dev/` (styleguide, превью шрифта, спрайтов, графиков) публикуется вместе с проектом — он безвреден и полезен при приёмке. Исключать его не нужно.

Проверка после публикации — тот же чек-лист, что и локально ([`docs/11_testing_and_acceptance.md`, §7](docs/11_testing_and_acceptance.md#7-ручной-чек-лист-приёмки)), плюс `tests/runner.html`, который тоже доступен по адресу опубликованного сайта.

### 2.4 Поддержка браузеров

Актуальные версии Chrome / Edge, Firefox, Safari (desktop и mobile). Используемые API и их минимальные версии:

| API | Chrome | Firefox | Safari |
|---|---|---|---|
| ES-модули в Worker (`type: 'module'`) | 80 | 114 | 15 |
| `OffscreenCanvas` | 69 | 105 | 16.4 |
| `structuredClone` | 98 | 94 | 15.4 |
| `Array.prototype.at` | 92 | 90 | 15.4 |

`OffscreenCanvas` используется только для предрендера спрайтов — обязателен фолбэк на обычный `document.createElement('canvas')`, потому что это единственный API из списка с реальным риском отсутствия.

### 2.5 Стиль кода

- Модули ES, один экспортируемый концепт на файл, именованные экспорты.
- Типы документируются JSDoc-комментариями (`@typedef`, `@param`, `@returns`). Это заменяет TypeScript для читаемости, ничего не компилируя.
- Никаких классов там, где достаточно фабричной функции и замыкания. Классы — только для сущностей с длительным жизненным циклом (`Screen`, `Scheduler`, `WorkerPool`).
- Строгая изоляция: **модули логики (`core/`, `prisoners/model|simulation|strategies`, `gametheory/*`) не имеют права трогать `document`, `window` и Canvas.** Это гарантирует их тестируемость и запуск внутри воркера.
- Никаких магических чисел в коде отрисовки — все размеры/цвета/тайминги в `gfx/palette.js` и `gfx/layout-consts.js`.
- Названия файлов — `kebab-case.js`, функции и переменные — `camelCase`, константы — `SCREAMING_SNAKE`.

---

## 3. Файловая структура проекта

```
retro-paradox-arcade/
├── index.html
├── README.md
├── styles/
│   ├── reset.css              минимальный сброс
│   ├── palette.css            CSS-переменные палитры (зеркало gfx/palette.js)
│   ├── pixel-ui.css           пиксельные кнопки, панели, слайдеры, таблицы
│   ├── layout.css             сетка страницы, экраны, адаптив
│   └── screens.css            частные стили экранов
├── src/
│   ├── main.js                bootstrap: сборка store, i18n, router, регистрация экранов
│   ├── core/
│   │   ├── rng.js
│   │   ├── permutation.js
│   │   ├── eventbus.js
│   │   ├── store.js
│   │   ├── scheduler.js
│   │   ├── worker-pool.js
│   │   ├── audio.js
│   │   ├── i18n.js
│   │   ├── storage.js
│   │   └── math-utils.js      гармонические числа, биномы, форматирование чисел
│   ├── gfx/
│   │   ├── screen.js          canvas-обёртка, integer scaling
│   │   ├── palette.js
│   │   ├── layout-consts.js
│   │   ├── bitmap-font.js     глифы + рендер текста
│   │   ├── sprites.js
│   │   ├── draw.js            примитивы отрисовки
│   │   └── charts.js          bar / line / histogram / heatmap на canvas
│   ├── ui/
│   │   ├── router.js
│   │   ├── controls.js        select, slider, toggle, button, seed-input
│   │   ├── panel.js
│   │   └── screen-base.js     контракт экрана: mount/unmount/update/resize
│   ├── prisoners/
│   │   ├── model.js
│   │   ├── simulation.js
│   │   ├── strategies/
│   │   │   ├── index.js
│   │   │   ├── random-naive.js
│   │   │   ├── fixed-half.js
│   │   │   ├── cycle-following.js
│   │   │   ├── cycle-random-start.js
│   │   │   ├── cycle-shared-sigma.js
│   │   │   └── cycle-reverse.js
│   │   ├── montecarlo.worker.js
│   │   ├── view.js
│   │   ├── duel.js
│   │   └── screen.js
│   ├── gametheory/
│   │   ├── payoff.js
│   │   ├── match.js
│   │   ├── strategies/
│   │   │   ├── index.js
│   │   │   └── … (16 файлов)
│   │   ├── tournament.js
│   │   ├── tournament.worker.js
│   │   ├── evolution.js
│   │   ├── view.js
│   │   ├── table.js
│   │   └── screen.js
│   ├── theory/
│   │   ├── screen.js
│   │   ├── formula.js         рендер формул на HTML+CSS
│   │   ├── prisoners-theory.js
│   │   └── gametheory-theory.js
│   └── data/
│       ├── strings.ru.js
│       └── strings.en.js
└── tests/
    ├── runner.html
    ├── runner.js
    ├── rng.test.js
    ├── permutation.test.js
    ├── prisoners-strategies.test.js
    ├── prisoners-simulation.test.js
    ├── gametheory-strategies.test.js
    ├── gametheory-tournament.test.js
    └── math-utils.test.js
```

Подробное описание слоёв и потоков данных — [`docs/01_architecture.md`](docs/01_architecture.md).

---

## 4. Функциональные требования

Идентификаторы: `FR-C-*` — общие, `FR-P-*` — заключённые, `FR-G-*` — теория игр, `FR-T-*` — раздел «Теория».

### 4.1 Общие (FR-C)

| ID | Требование | Критерий приёмки |
|---|---|---|
| FR-C-01 | Единая страница с хаб-меню и четырьмя экранами | Переход между экранами не перезагружает страницу; текущий экран отражён в `location.hash` |
| FR-C-02 | Прямая ссылка на экран | Открытие `#/prisoners` сразу показывает нужный экран |
| FR-C-03 | Двуязычный интерфейс RU/EN | Переключатель в шапке меняет **все** видимые строки без перезагрузки; выбор сохраняется в `localStorage` |
| FR-C-04 | Детерминизм по seed | Один и тот же seed + одни и те же параметры → побитово идентичный результат прогона, включая порядок открытий |
| FR-C-05 | Seed виден и редактируем | Поле seed на обоих экранах симуляций; кнопка «случайный seed»; текущий seed можно скопировать |
| FR-C-06 | Звук 8-бит с тумблером | Звук синтезируется в рантайме; mute сохраняется; по умолчанию звук **выключен** (автоплей-политика браузеров) |
| FR-C-07 | Управление с клавиатуры | Space — play/pause, `→` — шаг, `R` — сброс, `1`…`4` — экраны, Tab-навигация по всем контролам с видимым фокусом |
| FR-C-08 | Уважение `prefers-reduced-motion` | При включённой настройке анимации мгновенные, мигание отключено, результат отображается сразу |
| FR-C-09 | Адаптивность | Работоспособно от ширины 360 px: панели складываются под canvas, canvas масштабируется целочисленно |
| FR-C-10 | Отсутствие сетевых запросов | В DevTools → Network после загрузки нет ни одного внешнего запроса |

### 4.2 «100 заключённых» (FR-P)

| ID | Требование | Критерий приёмки |
|---|---|---|
| FR-P-01 | Настраиваемые N и K | N ∈ [10, 200] (чётное), K ∈ [1, N], по умолчанию N = 100, K = 50; K автоматически = N/2 при изменении N, пока пользователь не задал K вручную |
| FR-P-02 | Выбор стратегии из 6 | Список стратегий из §6 [`docs/05_prisoners_strategies.md`](docs/05_prisoners_strategies.md), у каждой описание в панели |
| FR-P-03 | Режим «Один прогон» с анимацией | Заключённые заходят по очереди; открытие каждого ящика анимировано; видна цепочка переходов |
| FR-P-04 | Управление воспроизведением | Играть / Пауза / Шаг вперёд / Сброс; скорость ×0.25 … ×16; «пропустить до конца» |
| FR-P-05 | Пропуск заключённого | Кнопка «следующий заключённый» доигрывает текущего мгновенно |
| FR-P-06 | Живой HUD | Номер текущего заключённого, счётчик открытий `k/K`, длина пройденной цепочки, число уже спасшихся, длина максимального цикла (после раскрытия) |
| FR-P-07 | Визуализация циклов | По кнопке «показать циклы» перестановка раскрашивается по циклам; циклы длиннее K подсвечиваются как фатальные |
| FR-P-08 | Режим Монте-Карло | 10³ … 10⁶ прогонов в Web Worker, прогресс-бар, кнопка «Стоп», UI не подвисает |
| FR-P-09 | Сходимость к теории | График эмпирической частоты успеха с горизонталью теоретического значения; расхождение показано числом |
| FR-P-10 | Гистограмма максимальных циклов | Распределение длины максимального цикла с вертикальной отсечкой на K; левее — успех, правее — провал |
| FR-P-11 | Сравнение стратегий | Столбчатая диаграмма долей успеха по всем 6 стратегиям на одном числе прогонов |
| FR-P-12 | Режим «Дуэль стратегий» | Две стратегии на **одной и той же** перестановке и seed, синхронный пошаговый прогон бок о бок |
| FR-P-13 | Честность наивной стратегии | Наивная стратегия реально открывает K случайных **различных** ящиков, а не имитирует результат броском монеты |
| FR-P-14 | Теоретическое значение в UI | Для текущих N и K показано точное `1 − (H_N − H_K)` и `(K/N)^N` рядом с эмпирикой |

### 4.3 «Теория игр» (FR-G)

| ID | Требование | Критерий приёмки |
|---|---|---|
| FR-G-01 | Библиотека из 16 стратегий | Полный список из [`docs/07_gametheory_strategies.md`](docs/07_gametheory_strategies.md), каждая с карточкой-описанием |
| FR-G-02 | Настраиваемая матрица выплат | Поля T/R/P/S с валидацией `T > R > P > S` и `2R > T + S`; при нарушении — понятная ошибка и блокировка запуска |
| FR-G-03 | Параметры матча | Число раундов 10…1000 (по умолчанию 200), опция «случайная длина» (геометрическая, δ), шум ε ∈ [0, 0.2] |
| FR-G-04 | Турнир round-robin | Выбор участников чек-боксами, опция self-play, число повторов 1…50 |
| FR-G-05 | Таблица результатов | Столбцы: место, стратегия, сумма очков, среднее за раунд, доля кооперации, побед/ничьих/поражений по парам. Сортировка кликом по заголовку |
| FR-G-06 | Тепловая карта | Матрица «каждый против каждого» со средним очком за раунд, цвет по 8-бит палитре, tooltip с числом |
| FR-G-07 | Визуализация дуэли | Просмотр отдельной пары: два 8-бит бота на арене, лента ходов C/D, бегущий счёт, анимация раунда |
| FR-G-08 | Эволюционный режим | Экологический турнир: доли популяции по поколениям, стековый график, до 200 поколений |
| FR-G-09 | Турнир в воркере | Полный турнир 16×16×200×10 не блокирует UI, есть прогресс и отмена |
| FR-G-10 | Аналитическая сверка | Для выбранной пары рядом с эмпирикой показана аналитически предсказанная выплата (при ε = 0) |
| FR-G-11 | Итоги Аксельрода | После турнира выводится классификация лидеров (добрая / отзывчивая / прощающая / понятная) и краткий вывод |
| FR-G-12 | Детерминизм | Тот же seed → тот же турнир, включая стохастические стратегии и шум |

### 4.4 Раздел «Теория» (FR-T)

| ID | Требование | Критерий приёмки |
|---|---|---|
| FR-T-01 | Два подраздела с оглавлением | «100 заключённых» и «Дилемма заключённого», якорные ссылки |
| FR-T-02 | Последовательный вывод формул | Каждый шаг — отдельный блок: формулировка → формула → пояснение. Ни один переход не «падает с неба» |
| FR-T-03 | Рендер формул без библиотек | Дроби, суммы с пределами, индексы, степени — собственный HTML+CSS компонент |
| FR-T-04 | Живой пересчёт | Ползунки N, K, α, δ, T/R/P/S пересчитывают числа в формулах в реальном времени |
| FR-T-05 | Связь с симуляцией | Из каждой формулы кнопка «проверить симуляцией», переносящая параметры на соответствующий экран |
| FR-T-06 | Численная точность | Значения совпадают с эталонами §7.3 до 6 знаков после запятой |

---

## 5. Нефункциональные требования

| ID | Требование | Как проверяем |
|---|---|---|
| NFR-01 | 60 FPS при анимации N = 100 | DevTools Performance, отсутствие long tasks > 16 мс в кадре |
| NFR-02 | 100 000 прогонов Монте-Карло (N = 100, циклическая) < 3 с | Замер `performance.now()` в воркере, вывод в UI |
| NFR-03 | UI не блокируется тяжёлыми расчётами | Прогресс-бар обновляется, кнопка «Стоп» реагирует < 100 мс |
| NFR-04 | Первая отрисовка < 500 мс на среднем ноутбуке | Lighthouse / ручной замер |
| NFR-05 | Суммарный вес проекта < 500 КБ | `du -sh` |
| NFR-06 | Ноль внешних запросов | DevTools → Network |
| NFR-07 | Работа от 360 px ширины | Ручная проверка в device toolbar |
| NFR-08 | Контраст текста ≥ 4.5:1 | Проверка пар палитры, таблица в [`docs/02_art_style_8bit.md`](docs/02_art_style_8bit.md) |
| NFR-09 | Все интерактивные элементы достижимы с клавиатуры | Проход Tab по экрану, видимый фокус |
| NFR-10 | Отсутствие утечек памяти при смене экранов | 20 переключений подряд, heap snapshot стабилен |

---

## 6. Модель данных

Контракты в JSDoc. Все структуры — простые объекты, сериализуемые через `structuredClone` (обязательно для передачи в Worker).

### 6.1 Общие

```js
/**
 * @typedef {Object} RngState
 * @property {number} a  внутреннее 32-битное состояние mulberry32
 */

/**
 * @typedef {(function(): number) & {state: function(): RngState}} Rng
 * Возвращает число в [0, 1). Детерминирован по seed.
 */
```

### 6.2 «100 заключённых»

```js
/**
 * Перестановка: boxes[i] = номер бумажки в ящике i.
 * Индексация СКВОЗНАЯ 0-based внутри, 1-based только при выводе в UI.
 * @typedef {Int32Array} Permutation
 */

/**
 * @typedef {Object} CycleDecomposition
 * @property {number[][]} cycles          массив циклов, каждый — список индексов ящиков
 * @property {Int32Array} cycleIdOf       cycleIdOf[box] = индекс цикла
 * @property {Int32Array} cycleLenOf      cycleLenOf[box] = длина цикла, содержащего box
 * @property {number}     maxCycleLength
 */

/**
 * @typedef {Object} PrisonerConfig
 * @property {number} n          число заключённых и ящиков
 * @property {number} k          лимит открытий
 * @property {string} strategyId
 * @property {string} seed
 */

/**
 * Один атомарный шаг трассы. Трасса — плоский массив шагов,
 * scheduler проигрывает её по одному шагу на тик.
 * @typedef {Object} TraceStep
 * @property {'enter'|'open'|'found'|'fail'|'leave'|'end'} type
 * @property {number} prisoner   0-based номер заключённого
 * @property {number} [box]      какой ящик открыт (для 'open')
 * @property {number} [paper]    что внутри (для 'open')
 * @property {number} [attempt]  порядковый номер открытия, 1-based
 */

/**
 * @typedef {Object} RunTrace
 * @property {PrisonerConfig}      config
 * @property {Permutation}         permutation
 * @property {CycleDecomposition}  decomposition
 * @property {TraceStep[]}         steps
 * @property {Uint8Array}          survived   survived[i] = 1|0
 * @property {boolean}             allSurvived
 * @property {number}              survivorCount
 */

/**
 * @typedef {Object} MonteCarloResult
 * @property {string}       strategyId
 * @property {number}       runs
 * @property {number}       successes
 * @property {number}       empiricalP
 * @property {number}       theoreticalP
 * @property {Int32Array}   maxCycleHistogram  индекс = длина максимального цикла
 * @property {number[]}     convergence        доля успеха на контрольных точках
 * @property {number[]}     convergenceAt      номера прогонов контрольных точек
 * @property {number}       elapsedMs
 */
```

### 6.3 «Теория игр»

```js
/** @typedef {'C'|'D'} Move */

/**
 * @typedef {Object} PayoffMatrix
 * @property {number} T  Temptation — предал, партнёр сотрудничал   (5)
 * @property {number} R  Reward      — оба сотрудничали             (3)
 * @property {number} P  Punishment  — оба предали                  (1)
 * @property {number} S  Sucker      — сотрудничал, партнёр предал  (0)
 */

/**
 * Контекст, передаваемый стратегии на каждом ходу.
 * История НЕ мутируется стратегией — передаётся замороженное представление.
 * @typedef {Object} MoveContext
 * @property {Move[]}  own        собственные ходы (то, что было ЗАДУМАНО, до шума)
 * @property {Move[]}  opponent   наблюдаемые ходы соперника (уже с шумом)
 * @property {number}  round      номер текущего раунда, 0-based
 * @property {number}  totalRounds  −1, если длина неизвестна стратегии
 * @property {Rng}     rng        для стохастических стратегий
 * @property {PayoffMatrix} payoff
 */

/**
 * @typedef {Object} StrategyDescriptor
 * @property {string}   id
 * @property {string}   nameKey        ключ i18n
 * @property {string}   descKey        ключ i18n
 * @property {boolean}  nice           никогда не предаёт первой
 * @property {boolean}  forgiving
 * @property {boolean}  retaliatory
 * @property {boolean}  stochastic
 * @property {function(): Object} init создаёт приватное состояние бота
 * @property {function(MoveContext, Object): Move} play
 */

/**
 * @typedef {Object} MatchResult
 * @property {string} aId
 * @property {string} bId
 * @property {Move[]} movesA     наблюдаемые (после шума) ходы A
 * @property {Move[]} movesB
 * @property {number} scoreA
 * @property {number} scoreB
 * @property {number} rounds
 * @property {number} coopRateA
 * @property {number} coopRateB
 */

/**
 * @typedef {Object} TournamentResult
 * @property {string[]}   participants
 * @property {Float64Array} pairMeanScore  матрица N×N, [i*N+j] = среднее очко i против j
 * @property {Float64Array} pairCoopRate
 * @property {Object[]}   standings        отсортированная таблица
 * @property {Object}     config
 * @property {number}     elapsedMs
 */

/**
 * @typedef {Object} EvolutionResult
 * @property {string[]}       participants
 * @property {Float64Array[]} generations  доли популяции по поколениям
 * @property {number}         fixedPointAt −1, если не сошлось
 */
```

---

## 7. Публичные API модулей

Полные сигнатуры — в [`docs/01_architecture.md`](docs/01_architecture.md). Здесь — ключевые контракты, которые не должны меняться между этапами.

```js
// core/rng.js
export function hashSeed(str: string): number
export function makeRng(seed: string | number): Rng

// core/permutation.js
export function randomPermutation(n: number, rng: Rng): Permutation
export function decomposeCycles(perm: Permutation): CycleDecomposition
export function inversePermutation(perm: Permutation): Permutation

// core/math-utils.js
export function harmonic(n: number): number
export function prisonersSuccessProbability(n: number, k: number): number   // 1 − (H_n − H_k)
export function naiveSuccessProbability(n: number, k: number): number       // (k/n)^n
export function formatProbability(p: number): string                        // «31.18 %» / «7.89·10⁻³¹»

// prisoners/simulation.js
export function runSingle(config: PrisonerConfig): RunTrace
export function runSilent(config: PrisonerConfig, rng: Rng): boolean   // без трассы, для Монте-Карло

// prisoners/strategies/index.js
export const STRATEGIES: StrategyDescriptor[]
export function getStrategy(id: string): PrisonerStrategy

// gametheory/match.js
export function playMatch(a, b, opts: {rounds, noise, payoff, rng}): MatchResult

// gametheory/tournament.js
export function runTournament(ids: string[], opts): TournamentResult

// gametheory/evolution.js
export function runEvolution(tournament: TournamentResult, opts): EvolutionResult

// gfx/screen.js
export class Screen {
  constructor(canvasEl, logicalWidth, logicalHeight)
  get ctx(): CanvasRenderingContext2D
  clear(colorIndex: number): void
  present(): void
  resize(): void          // пересчёт целочисленного масштаба
}
```

---

## 8. 8-бит визуальный контракт

Полное руководство — [`docs/02_art_style_8bit.md`](docs/02_art_style_8bit.md). Обязательный минимум:

- **Логическое разрешение canvas: 480 × 270.** Все координаты в коде — в логических пикселях.
- **Масштабирование только целочисленное** (×1 … ×4), выбирается по доступной ширине. Остаток пространства — «леттербокс» цветом `BG_DEEP`.
- `ctx.imageSmoothingEnabled = false`, `canvas { image-rendering: pixelated }`.
- **Палитра из 32 фиксированных цветов.** В коде отрисовки нельзя использовать произвольные HEX — только константы из `gfx/palette.js`.
- **Весь текст внутри canvas рисуется собственным растровым шрифтом** (`gfx/bitmap-font.js`), не `ctx.fillText`. Кегли 6×8 и 8×8, поддержка латиницы и кириллицы.
- **Текст вне canvas** (таблицы, раздел «Теория», описания стратегий) — обычный HTML стековым моноширинным шрифтом. Читаемость длинных текстов важнее пиксельности.
- Никаких `border-radius`, теней с размытием и градиентов с плавным переходом. Объём — только через пиксельные фаски `box-shadow` с нулевым blur.
- Анимации — дискретными кадрами, а не CSS-переходами с easing.

---

## 9. Матрица трассируемости «требование → этап»

| Этап | Закрывает требования |
|---|---|
| STAGE_00 | инфраструктура, NFR-05, NFR-06 |
| STAGE_01 | 8-бит контракт §8, NFR-07, NFR-08 |
| STAGE_02 | §8 (шрифт), FR-C-03 (кириллица) |
| STAGE_03 | FR-C-03, FR-C-04, FR-C-06 |
| STAGE_04 | NFR-01, FR-P-04 (основа) |
| STAGE_05 | FR-C-01, FR-C-02, FR-C-07 |
| STAGE_06 | FR-P-14 (основа), FR-C-04 |
| STAGE_07 | FR-P-02, FR-P-13 |
| STAGE_08 | FR-P-03 (модель), FR-C-04 |
| STAGE_09 | FR-P-03, FR-P-07, FR-C-08 |
| STAGE_10 | FR-P-01, FR-P-04, FR-P-05, FR-P-06, FR-C-05 |
| STAGE_11 | FR-P-08, NFR-02, NFR-03 |
| STAGE_12 | FR-P-09, FR-P-10, FR-P-11, FR-P-14 |
| STAGE_13 | FR-P-12 |
| STAGE_14 | FR-G-02, FR-G-03, FR-G-12 |
| STAGE_15 | FR-G-01 |
| STAGE_16 | FR-G-04, FR-G-09 |
| STAGE_17 | FR-G-07, FR-G-10 |
| STAGE_18 | FR-G-05, FR-G-06, FR-G-11 |
| STAGE_19 | FR-G-08 |
| STAGE_20 | stretch (пользовательская стратегия) |
| STAGE_21 | FR-T-01 … FR-T-06, FR-P-14 |
| STAGE_22 | NFR-01, NFR-03, NFR-04, NFR-09, NFR-10, FR-C-07 … FR-C-10 |

---

## 10. Ключевые числа проекта

Эти значения — эталон. Любое расхождение реализации с ними считается дефектом.

| Величина | Значение |
|---|---|
| `H₁₀₀ − H₅₀` | `0.6881721793101953` |
| `P(успех, циклическая, N=100, K=50)` | `0.3118278206898048` ≈ **31.18 %** |
| `P(успех, наивная, N=100, K=50)` = `2⁻¹⁰⁰` | `7.888609052210118·10⁻³¹` |
| Отношение | `≈ 3.95·10²⁹` |
| Асимптотика `1 − ln 2` | `0.3068528194400547` |
| `P(успех, фиксированная половина)` | `0` (строго) |
| Порог кооперации при T=5, R=3, P=1 | `δ ≥ (T−R)/(T−P) = 0.5` |
| TFT vs TFT, 200 раундов, ε=0 | `600 : 600` |
| ALLD vs ALLD, 200 раундов | `200 : 200` |
| TFT vs ALLD, 200 раундов | `199 : 204` |

Вывод — [`docs/08_math_prisoners.md`](docs/08_math_prisoners.md) и [`docs/09_math_gametheory.md`](docs/09_math_gametheory.md).

---

## 11. Риски и решения

| Риск | Влияние | Решение |
|---|---|---|
| Кириллица в растровом шрифте — трудоёмко (~66 глифов вручную) | Задержка на 1 этап | Выделено в отдельный `STAGE_02`. Fallback: длинные тексты вне canvas, в canvas — только короткие подписи |
| ES-модули не работают по `file://` | Проект «не запускается» у проверяющего | Первая строка README, дублирование в хабе как подсказка |
| Модульные воркеры в старом Firefox (< 114) | Монте-Карло не работает | Feature-detect: при отсутствии — синхронный расчёт чанками через `setTimeout` с уступкой потока |
| Наивная стратегия при N = 200 требует 200 прогонов подряд с шансом 2⁻²⁰⁰ | Пользователь никогда не увидит успеха | Это не баг, а суть демонстрации. В UI явная подпись: «ожидаемое число прогонов до успеха ≈ 10³⁰» |
| Монте-Карло 10⁶ × N = 200 может занять > 10 с | Ощущение зависания | Прогресс-бар с ETA, кнопка «Стоп», оценка времени до запуска |
| `OffscreenCanvas` отсутствует в старом Safari | Спрайты не рендерятся | Фолбэк на `document.createElement('canvas')` |
| Формулы без MathJax могут выглядеть криво | Слабый раздел «Теория» | Ограниченный набор конструкций (дробь, сумма, индекс, степень, корень), каждая отлажена отдельно в STAGE_21 |
| Расползание скоупа теории игр | Срыв сроков | STAGE_20 помечен как stretch и может быть выброшен без потери целостности |

---

## 12. Определение готовности проекта

Проект считается сданным, когда одновременно выполнено:

1. Все `FR-C`, `FR-P`, `FR-G`, `FR-T` закрыты, кроме явно помеченных stretch.
2. Все `NFR` подтверждены замерами.
3. `tests/runner.html` — 100 % зелёных тестов.
4. Монте-Карло 100 000 прогонов при N=100, K=50, циклическая → доля успеха в `[0.308, 0.316]`.
5. Наивная стратегия при 10⁶ прогонов → 0 успехов.
6. Турнир 16 стратегий воспроизводит аналитические выплаты §10 при ε = 0.
7. В Network нет внешних запросов.
8. `README.md` описывает запуск, управление и структуру.

---

## 13. Навигация по документации

| Документ | Содержание |
|---|---|
| [`docs/roadmap.md`](docs/roadmap.md) | Карта 23 этапов, зависимости, порядок |
| [`docs/01_architecture.md`](docs/01_architecture.md) | Слои, модули, потоки данных, полные API |
| [`docs/02_art_style_8bit.md`](docs/02_art_style_8bit.md) | Палитра, шрифт, спрайты, тайминги, звук |
| [`docs/03_ui_ux_screens.md`](docs/03_ui_ux_screens.md) | Макеты экранов, контролы, состояния |
| [`docs/04_prisoners_domain.md`](docs/04_prisoners_domain.md) | Модель задачи о заключённых |
| [`docs/05_prisoners_strategies.md`](docs/05_prisoners_strategies.md) | 6 стратегий: алгоритмы, вероятности |
| [`docs/06_gametheory_domain.md`](docs/06_gametheory_domain.md) | Дилемма, матч, турнир, шум |
| [`docs/07_gametheory_strategies.md`](docs/07_gametheory_strategies.md) | 16 стратегий: карточки, псевдокод |
| [`docs/08_math_prisoners.md`](docs/08_math_prisoners.md) | Полный вывод 31.18 % |
| [`docs/09_math_gametheory.md`](docs/09_math_gametheory.md) | Нэш, обратная индукция, δ, folk theorem, ESS |
| [`docs/10_i18n.md`](docs/10_i18n.md) | Схема локализации, ключи, правила |
| [`docs/11_testing_and_acceptance.md`](docs/11_testing_and_acceptance.md) | Тесты, статистическая приёмка, чек-листы |
| [`docs/12_glossary.md`](docs/12_glossary.md) | Термины RU/EN |
| [`docs/stages/`](docs/stages/) | 23 файла с ТЗ и готовыми промптами |
