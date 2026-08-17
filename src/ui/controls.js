let uid = 0;
const nextId = (prefix) => `${prefix}-${++uid}`;

function makeLabel(text, forId) {
  const label = document.createElement('label');
  label.className = 'control-label';
  label.textContent = text || '';
  label.htmlFor = forId;
  return label;
}

/**
 * @param {HTMLElement} container
 * @param {{label?: string, min: number, max: number, step?: number, value: number,
 *          onChange?: (v: number) => void, format?: (v: number) => string}} opts
 */
export function createSlider(container, { label, min, max, step = 1, value, onChange, format } = {}) {
  const id = nextId('slider');
  const wrap = document.createElement('div');
  wrap.className = 'control control--slider';

  const labelEl = makeLabel(label, id);

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'pixel-slider';
  input.id = id;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  const valueEl = document.createElement('span');
  valueEl.className = 'control-value';
  const fmt = format || ((v) => String(v));
  valueEl.textContent = fmt(value);

  let last = value;
  input.addEventListener('input', () => {
    const v = Number(input.value);
    valueEl.textContent = fmt(v);
    if (v !== last) {
      last = v;
      onChange?.(v);
    }
  });

  wrap.append(labelEl, input, valueEl);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      input.value = String(v);
      valueEl.textContent = fmt(v);
      last = v;
    },
    getValue() {
      return Number(input.value);
    },
    setDisabled(disabled) {
      input.disabled = disabled;
    },
    /** Меняет диапазон уже созданного слайдера (напр. K зависит от текущего N). */
    setRange(newMin, newMax) {
      input.min = String(newMin);
      input.max = String(newMax);
      const clamped = Math.max(newMin, Math.min(newMax, Number(input.value)));
      if (clamped !== Number(input.value)) {
        input.value = String(clamped);
        valueEl.textContent = fmt(clamped);
        last = clamped;
      }
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) labelEl.textContent = text;
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{label?: string, options: Array<{value: string, label: string}|string>,
 *          value: string, onChange?: (v: string) => void}} opts
 */
export function createSelect(container, { label, options, value, onChange } = {}) {
  const id = nextId('select');
  const wrap = document.createElement('div');
  wrap.className = 'control control--select';

  const labelEl = makeLabel(label, id);

  const selectWrap = document.createElement('div');
  selectWrap.className = 'pixel-select-wrap';

  const select = document.createElement('select');
  select.className = 'pixel-select';
  select.id = id;

  const normalized = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  for (const opt of normalized) {
    const optionEl = document.createElement('option');
    optionEl.value = opt.value;
    optionEl.textContent = opt.label;
    select.appendChild(optionEl);
  }
  select.value = value;

  let last = value;
  select.addEventListener('change', () => {
    if (select.value !== last) {
      last = select.value;
      onChange?.(select.value);
    }
  });

  selectWrap.appendChild(select);
  wrap.append(labelEl, selectWrap);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      select.value = v;
      last = v;
    },
    getValue() {
      return select.value;
    },
    setDisabled(disabled) {
      select.disabled = disabled;
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) labelEl.textContent = text;
    },
  };
}

/**
 * Ряд кнопок-вкладок, из которых активна ровно одна (`Скорость`, `Прогонов`
 * и т. п. — docs/03_ui_ux_screens.md §5.2). Стрелки ←/→ переключают фокус
 * и значение одновременно (паттерн ARIA `radiogroup`).
 * @param {HTMLElement} container
 * @param {{label?: string, options: Array<{value: string, label: string}|string>,
 *          value: string, onChange?: (v: string) => void}} opts
 */
export function createSegmented(container, { label, options, value, onChange } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'control control--segmented';

  const normalized = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  let current = value;
  const buttons = [];

  const group = document.createElement('div');
  group.className = 'pixel-tabs';
  group.setAttribute('role', 'radiogroup');
  if (label) group.setAttribute('aria-label', label);

  function applyActive() {
    buttons.forEach((btn, i) => {
      const active = normalized[i].value === current;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-checked', String(active));
      btn.tabIndex = active ? 0 : -1;
    });
  }

  function selectByIndex(i) {
    const opt = normalized[i];
    if (opt.value === current) return;
    current = opt.value;
    applyActive();
    onChange?.(current);
  }

  normalized.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pixel-tab';
    btn.textContent = opt.label;
    btn.setAttribute('role', 'radio');
    btn.addEventListener('click', () => selectByIndex(i));
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = (i + dir + normalized.length) % normalized.length;
      selectByIndex(nextIndex);
      buttons[nextIndex].focus();
    });
    group.appendChild(btn);
    buttons.push(btn);
  });
  applyActive();

  const labelEl = label ? makeLabel(label) : null;
  if (labelEl) {
    labelEl.removeAttribute('for');
    wrap.appendChild(labelEl);
  }
  wrap.appendChild(group);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      current = v;
      applyActive();
    },
    getValue() {
      return current;
    },
    setDisabled(disabled) {
      buttons.forEach((btn) => {
        btn.disabled = disabled;
      });
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text, optionLabels) {
      if (text !== undefined && labelEl) labelEl.textContent = text;
      if (optionLabels) {
        buttons.forEach((btn, i) => {
          if (optionLabels[i] !== undefined) btn.textContent = optionLabels[i];
        });
      }
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{label?: string, value: boolean, onChange?: (v: boolean) => void}} opts
 */
export function createToggle(container, { label, value = false, onChange } = {}) {
  const id = nextId('toggle');
  const wrap = document.createElement('label');
  wrap.className = 'pixel-check control control--toggle';
  wrap.htmlFor = id;

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = value;

  const box = document.createElement('span');
  box.className = 'box';

  const textEl = document.createElement('span');
  textEl.className = 'control-label';
  textEl.textContent = label || '';

  let last = value;
  input.addEventListener('change', () => {
    if (input.checked !== last) {
      last = input.checked;
      onChange?.(input.checked);
    }
  });

  wrap.append(input, box, textEl);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      input.checked = v;
      last = v;
    },
    getValue() {
      return input.checked;
    },
    setDisabled(disabled) {
      input.disabled = disabled;
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) textEl.textContent = text;
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{label: string, onClick?: () => void, variant?: 'primary'|'danger', hotkey?: string}} opts
 */
export function createButton(container, { label, onClick, variant, hotkey } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = variant ? `pixel-btn pixel-btn--${variant}` : 'pixel-btn';
  btn.textContent = label || '';
  if (hotkey) {
    btn.title = `${label} (${hotkey.toUpperCase()})`;
  }

  btn.addEventListener('click', () => onClick?.());

  const onKeydown = hotkey
    ? (e) => {
        if (e.key.toLowerCase() === hotkey.toLowerCase() && !btn.disabled) {
          onClick?.();
        }
      }
    : null;
  if (onKeydown) window.addEventListener('keydown', onKeydown);

  container.appendChild(btn);

  return {
    el: btn,
    setValue() {},
    getValue() {
      return undefined;
    },
    setDisabled(disabled) {
      btn.disabled = disabled;
    },
    destroy() {
      if (onKeydown) window.removeEventListener('keydown', onKeydown);
      btn.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) {
        btn.textContent = text;
        label = text;
      }
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{value: string, onChange?: (v: string) => void, onRandomize?: () => string}} opts
 */
export function createSeedInput(container, { value = '', onChange, onRandomize } = {}) {
  const id = nextId('seed');
  const wrap = document.createElement('div');
  wrap.className = 'control control--seed';

  const labelEl = makeLabel('Seed', id);

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'pixel-field';
  input.id = id;
  input.value = value;

  const randomBtn = document.createElement('button');
  randomBtn.type = 'button';
  randomBtn.className = 'pixel-btn';
  randomBtn.textContent = 'RND';

  let last = value;
  input.addEventListener('change', () => {
    if (input.value !== last) {
      last = input.value;
      onChange?.(input.value);
    }
  });

  randomBtn.addEventListener('click', () => {
    const newSeed = onRandomize?.();
    if (newSeed !== undefined) {
      input.value = newSeed;
      last = newSeed;
      onChange?.(newSeed);
    }
  });

  wrap.append(labelEl, input, randomBtn);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      input.value = v;
      last = v;
    },
    getValue() {
      return input.value;
    },
    setDisabled(disabled) {
      input.disabled = disabled;
      randomBtn.disabled = disabled;
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) labelEl.textContent = text;
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{label?: string, value?: string, maxLength?: number, onChange?: (v: string) => void}} opts
 */
export function createTextField(container, { label, value = '', maxLength, onChange } = {}) {
  const id = nextId('text');
  const wrap = document.createElement('div');
  wrap.className = 'control control--text';

  const labelEl = makeLabel(label, id);

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'pixel-field';
  input.id = id;
  input.value = value;
  if (maxLength !== undefined) input.maxLength = maxLength;

  let last = value;
  input.addEventListener('change', () => {
    if (input.value !== last) {
      last = input.value;
      onChange?.(input.value);
    }
  });

  wrap.append(labelEl, input);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      input.value = v;
      last = v;
    },
    getValue() {
      return input.value;
    },
    setDisabled(disabled) {
      input.disabled = disabled;
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) labelEl.textContent = text;
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{items: Array<{id: string, label: string}>, values: Record<string, boolean>,
 *          onChange?: (values: Record<string, boolean>) => void}} opts
 */
export function createCheckList(container, { items, values = {}, onChange } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'control control--checklist';

  const state = { ...values };
  const rows = [];

  for (const item of items) {
    const id = nextId('check');
    const row = document.createElement('label');
    row.className = 'pixel-check';
    row.htmlFor = id;

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.checked = !!state[item.id];

    const box = document.createElement('span');
    box.className = 'box';

    const textEl = document.createElement('span');
    textEl.className = 'control-label';
    textEl.textContent = item.label;

    input.addEventListener('change', () => {
      state[item.id] = input.checked;
      onChange?.({ ...state });
    });

    row.append(input, box, textEl);
    wrap.appendChild(row);
    rows.push({ id: item.id, input, textEl });
  }

  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(newValues) {
      Object.assign(state, newValues);
      for (const row of rows) {
        row.input.checked = !!state[row.id];
      }
    },
    getValue() {
      return { ...state };
    },
    setDisabled(disabled) {
      for (const row of rows) row.input.disabled = disabled;
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(labelsById) {
      if (!labelsById) return;
      for (const row of rows) {
        if (labelsById[row.id] !== undefined) row.textEl.textContent = labelsById[row.id];
      }
    },
  };
}

/**
 * @param {HTMLElement} container
 * @param {{label?: string, min?: number, max?: number, value: number,
 *          onChange?: (v: number) => void}} opts
 */
export function createNumberField(container, { label, min, max, value, onChange } = {}) {
  const id = nextId('number');
  const wrap = document.createElement('div');
  wrap.className = 'control control--number';

  const labelEl = makeLabel(label, id);

  const input = document.createElement('input');
  input.type = 'number';
  input.className = 'pixel-field';
  input.id = id;
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  input.value = String(value);

  function clamp(v) {
    let n = Number(v);
    if (Number.isNaN(n)) n = value;
    if (min !== undefined) n = Math.max(min, n);
    if (max !== undefined) n = Math.min(max, n);
    return n;
  }

  let last = value;
  input.addEventListener('change', () => {
    const v = clamp(input.value);
    input.value = String(v);
    if (v !== last) {
      last = v;
      onChange?.(v);
    }
  });

  wrap.append(labelEl, input);
  container.appendChild(wrap);

  return {
    el: wrap,
    setValue(v) {
      input.value = String(v);
      last = v;
    },
    getValue() {
      return Number(input.value);
    },
    setDisabled(disabled) {
      input.disabled = disabled;
    },
    destroy() {
      wrap.remove();
    },
    refreshLabels(text) {
      if (text !== undefined) labelEl.textContent = text;
    },
  };
}
