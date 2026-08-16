// Рендер математических формул на HTML + CSS — MathJax и KaTeX запрещены
// (docs/stages/STAGE_21.md). Ограниченный, но достаточный набор конструкций:
// дробь, сумма с пределами, степень, индекс, корень, масштабируемые скобки,
// оператор, текст, «живое» число и блок шага.
//
// «Живое» число (num()) не пересобирает DOM при пересчёте — обновляется
// только textContent через refreshNums(root). Пересборка DOM формулы при
// каждом движении ползунка вызывала бы видимое мигание.

function el(tag, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function appendContent(container, content) {
  if (content === undefined || content === null) return;
  if (Array.isArray(content)) {
    content.forEach((item) => appendContent(container, item));
    return;
  }
  if (content instanceof Node) {
    container.appendChild(content);
    return;
  }
  container.appendChild(document.createTextNode(String(content)));
}

/** Дробь: flex-колонка, между числителем и знаменателем — border-top. */
export function frac(numerator, denominator) {
  const wrap = el('span', 'thf-frac');
  const num = el('span', 'thf-frac__num');
  appendContent(num, numerator);
  const den = el('span', 'thf-frac__den');
  appendContent(den, denominator);
  wrap.append(num, den);
  return wrap;
}

/** Сумма Σ с верхним и нижним пределами; body — выражение под знаком суммы. */
export function sum(from, to, body) {
  const wrap = el('span', 'thf-sum');
  const core = el('span', 'thf-sum__core');
  const top = el('span', 'thf-sum__limit');
  appendContent(top, to);
  const sym = el('span', 'thf-sum__symbol');
  sym.textContent = '∑';
  const bottom = el('span', 'thf-sum__limit');
  appendContent(bottom, from);
  core.append(top, sym, bottom);
  const bodyEl = el('span', 'thf-sum__body');
  appendContent(bodyEl, body);
  wrap.append(core, bodyEl);
  return wrap;
}

/** Степень: base с надстрочным exponent. */
export function pow(base, exponent) {
  const wrap = el('span', 'thf-pow');
  appendContent(wrap, base);
  const sup = el('sup', 'thf-pow__exp');
  appendContent(sup, exponent);
  wrap.appendChild(sup);
  return wrap;
}

/** Индекс: base с подстрочным index. */
export function sub(base, index) {
  const wrap = el('span', 'thf-sub');
  appendContent(wrap, base);
  const subEl = el('sub', 'thf-sub__idx');
  appendContent(subEl, index);
  wrap.appendChild(subEl);
  return wrap;
}

/** Корень: знак √ + тело с border-top сверху. */
export function sqrt(body) {
  const wrap = el('span', 'thf-sqrt');
  const sign = el('span', 'thf-sqrt__sign');
  sign.textContent = '√';
  const bodyEl = el('span', 'thf-sqrt__body');
  appendContent(bodyEl, body);
  wrap.append(sign, bodyEl);
  return wrap;
}

/**
 * Скобки, масштабируемые по высоте содержимого. Высота известна только
 * после того как элемент попал в раскладку — вызовите scaleParens(root)
 * один раз после того, как блок вставлен в документ.
 */
export function paren(body) {
  const wrap = el('span', 'thf-paren');
  const open = el('span', 'thf-paren__side thf-paren__open');
  open.textContent = '(';
  const bodyEl = el('span', 'thf-paren__body');
  appendContent(bodyEl, body);
  const close = el('span', 'thf-paren__side thf-paren__close');
  close.textContent = ')';
  wrap.append(open, bodyEl, close);
  return wrap;
}

/** Измеряет тело каждой .thf-paren внутри root и растягивает скобки по высоте. */
export function scaleParens(root) {
  const PAREN_BASELINE_PX = 18; // высота строчного текста формулы без надстроек
  root.querySelectorAll('.thf-paren').forEach((wrap) => {
    const body = wrap.querySelector('.thf-paren__body');
    if (!body) return;
    const h = body.getBoundingClientRect().height;
    const scale = Math.max(1, h / PAREN_BASELINE_PX);
    wrap.querySelectorAll('.thf-paren__side').forEach((side) => {
      side.style.transform = `scaleY(${scale.toFixed(2)})`;
    });
  });
}

const OP_SYMBOLS = {
  '=': '=', '>=': '≥', '≥': '≥', '<=': '≤', '≤': '≤',
  '->': '→', '→': '→', '=>': '⟹', '⟹': '⟹',
  '.': '·', '·': '·', '-': '−', '−': '−',
  '+': '+', 'x': '×', '×': '×', '<': '<', '>': '>',
};

/** Оператор/отношение: = ≥ ≤ → ⟹ · − + ×, отрисованный как единый глиф. */
export function op(symbol) {
  const span = el('span', 'thf-op');
  span.textContent = OP_SYMBOLS[symbol] ?? symbol;
  return span;
}

/** Обычный текстовый фрагмент внутри формулы (напр. "если", "иначе"). */
export function txt(str) {
  const span = el('span', 'thf-txt');
  span.textContent = str;
  return span;
}

/**
 * «Живое» число: значение пересчитывается по требованию (refreshNums), но
 * DOM-узел переиспользуется — меняется только textContent.
 * @param {number|(() => number)} valueOrGetter
 * @param {(v: number) => string} [format]
 */
export function num(valueOrGetter, format = (v) => String(v)) {
  const span = el('span', 'thf-num');
  const get = typeof valueOrGetter === 'function' ? valueOrGetter : () => valueOrGetter;
  span._get = get;
  span._format = format;
  span.textContent = format(get());
  return span;
}

/** Пересчитывает все num()-узлы под root. Только текст — DOM формулы не трогается. */
export function refreshNums(root) {
  root.querySelectorAll('.thf-num').forEach((span) => {
    span.textContent = span._format(span._get());
  });
}

/** Собирает узлы (op/txt/frac/…) в одну строку формулы. */
export function formula(...nodes) {
  const wrap = el('div', 'thf-formula');
  appendContent(wrap, nodes);
  return wrap;
}

/**
 * Блок шага математического документа. Заголовок/раздел/тело хранятся как
 * i18n-ключи, а не готовый текст: refreshLabels(t) на смене языка
 * перерисовывает только текст, не трогая значения ползунков в controlsHost —
 * это и есть требование «смена языка сохраняет значения ползунков».
 *
 * controlsHost/noteEl/footerHost — заполняет вызывающий код
 * (prisoners-theory.js / gametheory-theory.js), т.к. только он знает, какие
 * ползунки и какая логика пересчёта нужны конкретному шагу.
 *
 * @param {{id: string, sectionLabelKey: string, stepIndex: number, stepTotal: number,
 *          t: (key: string, params?: Object) => string, titleKey: string,
 *          bodyKey?: string, nodes?: (Node|Node[])}} opts
 * @returns {{el: HTMLElement, controlsHost: HTMLElement, noteEl: HTMLElement,
 *            footerHost: HTMLElement, setNote: (text: string|null) => void,
 *            refreshLabels: (t: (key: string, params?: Object) => string) => void}}
 */
export function block({ id, sectionLabelKey, stepIndex, stepTotal, t, titleKey, bodyKey, nodes }) {
  const root = el('article', 'theory-block');
  root.id = `block-${id}`;
  root.dataset.blockId = id;

  const progress = el('div', 'theory-block__progress');
  root.appendChild(progress);

  const h = el('h2', 'theory-block__title');
  root.appendChild(h);

  const bodyHost = el('div', 'theory-block__body');
  root.appendChild(bodyHost);

  function renderText(tf) {
    progress.textContent = `${tf(sectionLabelKey)} · ${stepIndex} / ${stepTotal}`;
    h.textContent = tf(titleKey);
    bodyHost.innerHTML = '';
    const bodyStr = bodyKey ? tf(bodyKey) : '';
    for (const para of bodyStr.split('\n\n')) {
      if (!para.trim()) continue;
      const p = el('p', 'theory-block__para');
      p.textContent = para.trim();
      bodyHost.appendChild(p);
    }
  }
  renderText(t);

  if (nodes) {
    const formulaHost = el('div', 'theory-block__formula-area');
    appendContent(formulaHost, nodes);
    root.appendChild(formulaHost);
  }

  const controlsHost = el('div', 'theory-block__controls');
  controlsHost.hidden = true;
  root.appendChild(controlsHost);

  const noteEl = el('div', 'theory-block__note');
  noteEl.hidden = true;
  root.appendChild(noteEl);

  const footerHost = el('div', 'theory-block__footer');
  root.appendChild(footerHost);

  function setNote(text) {
    if (!text) {
      noteEl.hidden = true;
      noteEl.textContent = '';
      return;
    }
    noteEl.hidden = false;
    noteEl.textContent = text;
  }

  return { el: root, controlsHost, noteEl, footerHost, setNote, refreshLabels: renderText };
}
