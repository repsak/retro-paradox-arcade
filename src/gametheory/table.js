// Сортируемая DOM-таблица стандингов турнира (docs/stages/STAGE_18.md §1).
// Рисует `<table class="pixel-table">`: клик по заголовку сортирует,
// повторный клик меняет направление, `sorted-asc`/`sorted-desc` на активном
// столбце рисуют ▲/▼ через CSS (styles/pixel-ui.css). Медали 1-2-3 места и
// сортировка по W-D-L/«добрая»/«прощающая» — тоже готовые классы оттуда.

import { getStrategy } from './strategies/index.js';
import { formatInt } from '../core/math-utils.js';

const COLUMNS = [
  {
    key: 'rank', labelKey: 'gt.table.col.rank', sortable: false, cls: 'gt-col-rank',
    value: (s) => s.rank,
  },
  {
    key: 'strategy',
    labelKey: 'gt.table.col.strategy',
    sortable: true,
    defaultDir: 'asc',
    cls: 'gt-col-strategy',
    value: (s, t) => t(getStrategy(s.id).nameKey),
  },
  {
    key: 'totalScore',
    labelKey: 'gt.table.col.score',
    sortable: true,
    cls: 'gt-col-score',
    value: (s) => s.totalScore,
    display: (s) => formatInt(s.totalScore),
  },
  {
    key: 'meanPerRound',
    labelKey: 'gt.table.col.mean',
    sortable: true,
    cls: 'gt-col-mean',
    value: (s) => s.meanPerRound,
    display: (s) => s.meanPerRound.toFixed(3),
  },
  {
    key: 'coopRate',
    labelKey: 'gt.table.col.coop',
    sortable: true,
    cls: 'gt-col-coop',
    value: (s) => s.coopRate,
    display: (s) => `${(s.coopRate * 100).toFixed(1)} %`,
  },
  {
    key: 'wdl',
    labelKey: 'gt.table.col.wdl',
    sortable: true,
    cls: 'gt-col-wdl gt-col-narrow-hide',
    value: (s) => s.wins,
    display: (s) => `${s.wins}-${s.draws}-${s.losses}`,
  },
  {
    key: 'nice',
    labelKey: 'gt.table.col.nice',
    sortable: true,
    cls: 'gt-col-nice gt-col-narrow-hide',
    value: (s) => (s.nice ? 1 : 0),
    display: (s) => (s.nice ? '✓' : '✗'),
  },
  {
    key: 'forgiving',
    labelKey: 'gt.table.col.forgiving',
    sortable: true,
    cls: 'gt-col-forgiving gt-col-narrow-hide',
    value: (s) => (s.forgiving ? 1 : 0),
    display: (s) => (s.forgiving ? '✓' : '✗'),
  },
];

function medalClass(rank) {
  if (rank === 1) return 'rank-1';
  if (rank === 2) return 'rank-2';
  if (rank === 3) return 'rank-3';
  return '';
}

function sortStandings(standings, t, sortKey, sortDir) {
  const col = COLUMNS.find((c) => c.key === sortKey) ?? COLUMNS[2];
  const dir = sortDir === 'asc' ? 1 : -1;
  return [...standings].sort((a, b) => {
    const va = col.value(a, t);
    const vb = col.value(b, t);
    if (va < vb) return -1 * dir;
    if (va > vb) return 1 * dir;
    return a.rank - b.rank;
  });
}

/**
 * @param {import('./tournament.js').TournamentResult} result
 * @param {(key: string, params?: Object) => string} t
 * @returns {string} TSV — заголовок + строки стандингов, для буфера обмена.
 */
export function standingsToTSV(result, t) {
  const header = COLUMNS.map((c) => t(c.labelKey));
  const rows = result.standings.map((s) => COLUMNS.map((c) => (c.display ? c.display(s) : String(c.value(s, t)))));
  return [header, ...rows].map((row) => row.join('\t')).join('\n');
}

/**
 * @param {HTMLElement} container
 * @param {{t: (key: string, params?: Object) => string, onRowClick?: (id: string) => void}} opts
 */
export function createStandingsTable(container, { t, onRowClick } = {}) {
  let sortKey = 'totalScore';
  let sortDir = 'desc';
  let currentResult = null;

  const el = document.createElement('div');
  el.className = 'gametheory-table';

  const scroll = document.createElement('div');
  scroll.className = 'gametheory-table__scroll';
  el.appendChild(scroll);

  const table = document.createElement('table');
  table.className = 'pixel-table gametheory-table__table';
  scroll.appendChild(table);

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  thead.appendChild(headerRow);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);

  container.appendChild(el);

  function setSort(key) {
    const col = COLUMNS.find((c) => c.key === key);
    if (!col?.sortable) return;
    if (sortKey === key) {
      sortDir = sortDir === 'desc' ? 'asc' : 'desc';
    } else {
      sortKey = key;
      sortDir = col.defaultDir ?? 'desc';
    }
    render();
  }

  const headerCells = COLUMNS.map((col) => {
    const th = document.createElement('th');
    th.textContent = t(col.labelKey);
    th.className = col.cls || '';
    th.setAttribute('scope', 'col');
    if (col.sortable) {
      th.tabIndex = 0;
      th.setAttribute('role', 'button');
      th.addEventListener('click', () => setSort(col.key));
      th.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setSort(col.key);
        }
      });
    }
    headerRow.appendChild(th);
    return { col, th };
  });

  function render() {
    headerCells.forEach(({ col, th }) => {
      th.classList.remove('sorted-asc', 'sorted-desc');
      if (col.key === sortKey) th.classList.add(sortDir === 'asc' ? 'sorted-asc' : 'sorted-desc');
    });

    tbody.innerHTML = '';
    if (!currentResult) return;

    const rows = sortStandings(currentResult.standings, t, sortKey, sortDir);
    for (const s of rows) {
      const strategy = getStrategy(s.id);
      const tr = document.createElement('tr');
      tr.className = [medalClass(s.rank), s.nice ? 'gt-row--nice' : 'gt-row--nasty'].filter(Boolean).join(' ');
      tr.tabIndex = 0;
      tr.addEventListener('click', () => onRowClick?.(s.id));
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') onRowClick?.(s.id);
      });

      const rankTd = document.createElement('td');
      rankTd.textContent = String(s.rank);
      rankTd.className = 'gt-col-rank';
      tr.appendChild(rankTd);

      const nameTd = document.createElement('td');
      nameTd.textContent = t(strategy.nameKey);
      nameTd.className = 'gt-col-strategy';
      tr.appendChild(nameTd);

      for (const col of COLUMNS.slice(2)) {
        const td = document.createElement('td');
        td.textContent = col.display(s);
        td.className = col.cls || '';
        tr.appendChild(td);
      }

      tbody.appendChild(tr);
    }
  }

  return {
    el,
    setResult(result) {
      currentResult = result;
      render();
    },
    clear() {
      currentResult = null;
      render();
    },
    refreshLabels() {
      headerCells.forEach(({ col, th }) => {
        th.textContent = t(col.labelKey);
      });
      render();
    },
    destroy() {
      el.remove();
    },
  };
}
