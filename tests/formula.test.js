import { describe, it, expect } from './runner.js';
import { frac, sum, pow, sub, sqrt, paren, op, txt, num, formula, block, refreshNums } from '../src/theory/formula.js';

describe('theory/formula: конструкции', () => {
  it('frac() даёт числитель и знаменатель как отдельные узлы', () => {
    const f = frac('1', '2');
    expect(f.querySelector('.thf-frac__num').textContent).toBe('1');
    expect(f.querySelector('.thf-frac__den').textContent).toBe('2');
  });

  it('sum() содержит верхний/нижний пределы, символ и тело', () => {
    const s = sum('l=1', 'N', frac('1', 'l'));
    expect(s.querySelectorAll('.thf-sum__limit')).toHaveLength(2);
    expect(s.querySelector('.thf-sum__symbol').textContent).toBe('∑');
    expect(s.querySelector('.thf-sum__body .thf-frac__num').textContent).toBe('1');
  });

  it('pow() кладёт степень в <sup>', () => {
    const p = pow('2', '10');
    const supEl = p.querySelector('sup');
    expect(supEl.textContent).toBe('10');
    expect(supEl.tagName).toBe('SUP');
  });

  it('sub() кладёт индекс в <sub>', () => {
    const s = sub('H', 'N');
    const subEl = s.querySelector('sub');
    expect(subEl.textContent).toBe('N');
    expect(subEl.tagName).toBe('SUB');
  });

  it('sqrt() содержит знак и тело', () => {
    const r = sqrt('x');
    expect(r.querySelector('.thf-sqrt__sign').textContent).toBe('√');
    expect(r.querySelector('.thf-sqrt__body').textContent).toBe('x');
  });

  it('paren() оборачивает тело открывающей/закрывающей скобкой', () => {
    const p = paren('x+1');
    expect(p.querySelector('.thf-paren__open').textContent).toBe('(');
    expect(p.querySelector('.thf-paren__close').textContent).toBe(')');
    expect(p.querySelector('.thf-paren__body').textContent).toBe('x+1');
  });

  it('op() транслирует символьные алиасы в математические глифы', () => {
    expect(op('>=').textContent).toBe('≥');
    expect(op('->').textContent).toBe('→');
    expect(op('.').textContent).toBe('·');
  });

  it('formula() собирает несколько узлов в одну строку по порядку', () => {
    const f = formula(txt('P'), op('='), '1');
    expect(f.children.length).toBe(2); // txt-span + op-span; '1' — текстовый узел, не элемент
    expect(f.textContent).toBe('P=1');
  });
});

describe('theory/formula: num()/refreshNums — без пересборки DOM', () => {
  it('num() отображает текущее значение через format', () => {
    const n = num(() => 0.3118278206898048, (v) => v.toFixed(3));
    expect(n.textContent).toBe('0.312');
  });

  it('refreshNums() обновляет только текст, узел num() не пересоздаётся', () => {
    let value = 1;
    const n = num(() => value, (v) => String(v));
    const host = document.createElement('div');
    host.appendChild(n);
    const before = host.querySelector('.thf-num');
    value = 42;
    refreshNums(host);
    const after = host.querySelector('.thf-num');
    expect(before).toBe(after); // тот же DOM-узел
    expect(after.textContent).toBe('42');
  });

  it('refreshNums() обновляет несколько num() внутри вложенных формул', () => {
    let a = 1;
    let b = 2;
    const host = document.createElement('div');
    host.appendChild(formula(frac(num(() => a), num(() => b))));
    a = 10;
    b = 20;
    refreshNums(host);
    const nums = host.querySelectorAll('.thf-num');
    expect(nums[0].textContent).toBe('10');
    expect(nums[1].textContent).toBe('20');
  });
});

const dict = {
  'section.label': 'ТЕСТ',
  'demo.1.title': 'Заголовок',
  'demo.1.body': 'Первый абзац.\n\nВторой абзац.',
  't.title': 'T',
};
const tRu = (key) => dict[key] ?? key;
const dictEn = { ...dict, 'demo.1.title': 'Title', 'demo.1.body': 'First.\n\nSecond.' };
const tEn = (key) => dictEn[key] ?? key;

describe('theory/formula: block()', () => {
  it('создаёт заголовок, прогресс и разбивает body на абзацы по \\n\\n', () => {
    const b = block({
      id: 'demo-1', sectionLabelKey: 'section.label', stepIndex: 1, stepTotal: 3, t: tRu,
      titleKey: 'demo.1.title', bodyKey: 'demo.1.body',
    });
    expect(b.el.id).toBe('block-demo-1');
    expect(b.el.querySelector('.theory-block__title').textContent).toBe('Заголовок');
    expect(b.el.querySelector('.theory-block__progress').textContent).toBe('ТЕСТ · 1 / 3');
    expect(b.el.querySelectorAll('.theory-block__para')).toHaveLength(2);
  });

  it('refreshLabels(t) перерисовывает текст на другом языке без пересоздания controlsHost', () => {
    const b = block({
      id: 'demo-1b', sectionLabelKey: 'section.label', stepIndex: 1, stepTotal: 3, t: tRu,
      titleKey: 'demo.1.title', bodyKey: 'demo.1.body',
    });
    const controlsHostBefore = b.controlsHost;
    b.refreshLabels(tEn);
    expect(b.el.querySelector('.theory-block__title').textContent).toBe('Title');
    expect(b.el.querySelectorAll('.theory-block__para')).toHaveLength(2);
    expect(b.controlsHost).toBe(controlsHostBefore);
  });

  it('nodes попадают в область формулы', () => {
    const b = block({
      id: 'demo-2', sectionLabelKey: 'section.label', stepIndex: 2, stepTotal: 3, t: tRu,
      titleKey: 't.title', nodes: [formula(txt('x'))],
    });
    expect(b.el.querySelector('.theory-block__formula-area').textContent).toBe('x');
  });

  it('setNote(text) показывает примечание, setNote(null) скрывает', () => {
    const b = block({ id: 'demo-3', sectionLabelKey: 'section.label', stepIndex: 3, stepTotal: 3, t: tRu, titleKey: 't.title' });
    expect(b.noteEl.hidden).toBe(true);
    b.setNote('Осторожно');
    expect(b.noteEl.hidden).toBe(false);
    expect(b.noteEl.textContent).toBe('Осторожно');
    b.setNote(null);
    expect(b.noteEl.hidden).toBe(true);
  });

  it('controlsHost скрыт по умолчанию — блоки без интерактива его не показывают', () => {
    const b = block({ id: 'demo-4', sectionLabelKey: 'section.label', stepIndex: 1, stepTotal: 1, t: tRu, titleKey: 't.title' });
    expect(b.controlsHost.hidden).toBe(true);
  });
});
