// Экран «Теория» (docs/stages/STAGE_21.md, docs/03_ui_ux_screens.md §4).
// Липкое оглавление слева (сворачивается в выпадающий список на узких
// экранах) + непрерывная прокручиваемая лента блоков. Оглавление
// подсвечивает текущий блок через IntersectionObserver, привязанный к
// самому скролл-контейнеру (`.theory-screen`), а не к window — контент
// раздела не является страницей целиком, `#app` рендерит только один экран.

import { buildPrisonersBlocks } from './prisoners-theory.js';
import { buildGametheoryBlocks } from './gametheory-theory.js';
import { scaleParens } from './formula.js';
import { createButton } from '../ui/controls.js';
import { createMonteCarloRunner } from '../prisoners/montecarlo.js';

export const id = 'theory';

const SECTION_KEY_P = 'hub.card.prisoners.title';
const SECTION_KEY_G = 'hub.card.gametheory.title';

let ctxRef = null;
let wrap = null;
let tocEl = null;
let tocSelectEl = null;
let contentEl = null;
let blocks = []; // {..., navBtns: {prevBtn, nextBtn}}
let pCount = 0;
let tocLinks = []; // {a, blockId}
let sectionTitleEls = [];
let observer = null;

function t(key, params) {
  return ctxRef?.i18n?.t(key, params) ?? key;
}

// rAF-отложенный вызов: на свежей загрузке (прямой переход по
// `#/theory?block=...`) applyParams() срабатывает сразу после mount(),
// раньше, чем стабилизируется раскладка контейнера — scrollIntoView в этот
// момент промахивается мимо цели. Один кадр задержки чинит это, не будучи
// заметным при обычном клике по оглавлению.
function scrollToBlockId(blockId) {
  requestAnimationFrame(() => {
    document.getElementById(`block-${blockId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

function checkSimulationPrisoners(params) {
  ctxRef.bus.emit('nav:go', { id: 'prisoners', params });
}

function checkDuel({ a, b }) {
  ctxRef.bus.emit('nav:go', { id: 'gametheory', params: { tab: 'duel', duelA: a, duelB: b } });
}

function blockTitleText(blk) {
  return blk.el.querySelector('.theory-block__title').textContent;
}

function buildTocSection(sectionKey, sectionBlocks) {
  const title = document.createElement('div');
  title.className = 'theory-toc__section-title';
  title.textContent = t(sectionKey);
  tocEl.appendChild(title);
  sectionTitleEls.push({ el: title, key: sectionKey });

  const list = document.createElement('div');
  list.className = 'theory-toc__list';
  tocEl.appendChild(list);

  const optgroup = document.createElement('optgroup');
  optgroup.label = t(sectionKey);
  tocSelectEl.appendChild(optgroup);

  sectionBlocks.forEach((blk, i) => {
    const a = document.createElement('a');
    a.className = 'theory-toc__link';
    a.href = `#/theory?block=${blk.id}`;
    a.textContent = `${i + 1}. ${blockTitleText(blk)}`;
    list.appendChild(a);
    tocLinks.push({ a, blockId: blk.id, index: i, sectionKey });

    const option = document.createElement('option');
    option.value = blk.id;
    option.textContent = `${i + 1}. ${blockTitleText(blk)}`;
    optgroup.appendChild(option);
  });
}

function setActiveToc(blockId) {
  for (const { a, blockId: id } of tocLinks) a.classList.toggle('active', id === blockId);
  if (tocSelectEl.value !== blockId) tocSelectEl.value = blockId;
}

function setupScrollSpy() {
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) setActiveToc(entry.target.dataset.blockId);
    }
  }, { root: wrap, rootMargin: '0px 0px -70% 0px', threshold: 0 });
  blocks.forEach((blk) => observer.observe(blk.el));
}

function wireFooterNav(blk, i) {
  const isFirstInSection = i === 0 || i === pCount;
  const isLastInSection = i === pCount - 1 || i === blocks.length - 1;

  const prevBtn = createButton(blk.footerHost, {
    label: t('theory.prev'), onClick: () => scrollToBlockId(blocks[i - 1].id),
  });
  prevBtn.setDisabled(isFirstInSection);

  const nextBtn = createButton(blk.footerHost, {
    label: t('theory.next'), onClick: () => scrollToBlockId(blocks[i + 1].id),
  });
  nextBtn.setDisabled(isLastInSection);

  if (blk.simCheckBtn) blk.footerHost.appendChild(blk.simCheckBtn);

  return { prevBtn, nextBtn };
}

export function mount(container, ctx) {
  ctxRef = ctx;

  wrap = document.createElement('div');
  wrap.className = 'theory-screen';
  container.appendChild(wrap);

  tocSelectEl = document.createElement('select');
  tocSelectEl.className = 'theory-toc__select pixel-select';
  tocSelectEl.addEventListener('change', () => scrollToBlockId(tocSelectEl.value));
  wrap.appendChild(tocSelectEl);

  tocEl = document.createElement('nav');
  tocEl.className = 'theory-toc';
  wrap.appendChild(tocEl);

  contentEl = document.createElement('div');
  contentEl.className = 'theory-content';
  wrap.appendChild(contentEl);

  const pBlocks = buildPrisonersBlocks({
    t, checkSimulation: checkSimulationPrisoners, createMonteCarloRunner,
  });
  const gBlocks = buildGametheoryBlocks({ t, checkDuel });
  blocks = [...pBlocks, ...gBlocks];
  pCount = pBlocks.length;

  tocLinks = [];
  sectionTitleEls = [];
  buildTocSection(SECTION_KEY_P, pBlocks);
  buildTocSection(SECTION_KEY_G, gBlocks);

  blocks.forEach((blk, i) => {
    contentEl.appendChild(blk.el);
    blk.navBtns = wireFooterNav(blk, i);
  });

  scaleParens(contentEl);
  setupScrollSpy();
}

export function unmount() {
  observer?.disconnect();
  observer = null;

  blocks.forEach((blk) => blk.destroy?.());
  blocks = [];
  pCount = 0;
  tocLinks = [];
  sectionTitleEls = [];

  wrap?.remove();
  wrap = null;
  tocEl = null;
  tocSelectEl = null;
  contentEl = null;
  ctxRef = null;
}

export function onResize() {
  // Формулы — фиксированные inline-flex конструкции, канвасы блоков — статичного
  // размера: пересчёт раскладки при resize окна не требуется.
}

export function onLangChange() {
  blocks.forEach((blk) => blk.refreshLabels(t));

  for (const { el, key } of sectionTitleEls) el.textContent = t(key);

  // tocLinks[i] и options[i] построены в том же порядке, что и blocks[i]
  // (сначала pBlocks, затем gBlocks) — см. buildTocSection().
  const options = tocSelectEl.querySelectorAll('option');
  blocks.forEach((blk, i) => {
    const label = `${tocLinks[i].index + 1}. ${blockTitleText(blk)}`;
    tocLinks[i].a.textContent = label;
    if (options[i]) options[i].textContent = label;
  });

  blocks.forEach((blk) => {
    blk.navBtns?.prevBtn.refreshLabels(t('theory.prev'));
    blk.navBtns?.nextBtn.refreshLabels(t('theory.next'));
  });

  scaleParens(contentEl);
}

/**
 * Контракт ScreenModule.applyParams (STAGE_05) — якорные ссылки вида
 * `#/theory?block=prisoners-8` прокручивают к нужному блоку без ремонта
 * экрана (см. изменения в ui/router.js).
 * @param {{block?: string}} params
 */
export function applyParams(params = {}) {
  if (params.block) scrollToBlockId(params.block);
}

export default { id, mount, unmount, onResize, onLangChange, applyParams };
