import {
  BASIC_COLORS, colorFromRgb, normalizeColor, readNamedColors, readPreference,
  rememberColors, rgbFromColor, writePreference
} from './color-preferences.js';

const FAVORITES_KEY = 'mdeditor.favorite-colors';

export function colorElement(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

function action(label, run) {
  const button = colorElement('button', { type: 'button', textContent: label });
  button.addEventListener('click', run);
  return button;
}

function labeled(text, input) {
  return colorElement('label', {}, text, input);
}

export function openColorDialog({
  title, fields, initial, defaults = {}, createPreview, preview, commit, cancel, restoreFocus,
  savedKey, builtIns = [], preserveOnLoad = [], initialId = '', setup, canClear = false
}) {
  if (document.querySelector('.color-dialog[open]')) return;
  const dialog = colorElement('dialog', { className: 'color-dialog', ariaLabel: title });
  const heading = colorElement('h2', { textContent: title });
  const choice = colorElement('select', { ariaLabel: '颜色项目' }, ...Object.entries(fields)
    .map(([key, label]) => colorElement('option', { value: key, textContent: label })));
  const picker = colorElement('input', { type: 'color', ariaLabel: '自由选择颜色' });
  const hex = colorElement('input', {
    type: 'text', ariaLabel: 'HEX', placeholder: '#RRGGBB', maxLength: 16, spellcheck: false
  });
  const rgb = ['R', 'G', 'B'].map((channel) => colorElement('input', {
    type: 'number', ariaLabel: channel, min: '0', max: '255', inputMode: 'numeric'
  }));
  const message = colorElement('p', { className: 'color-message', role: 'status' });
  const demo = createPreview();
  const controls = colorElement('div', { className: 'color-actions' });
  const presets = colorElement('div', { className: 'color-swatches', ariaLabel: '预设颜色' });
  const recent = colorElement('div', { className: 'color-swatches', ariaLabel: '最近使用的颜色' });
  const favorites = colorElement('div', { className: 'color-swatches', ariaLabel: '收藏颜色' });
  const favoriteName = colorElement('input', { type: 'text', ariaLabel: '收藏颜色名称', placeholder: '颜色名称', maxLength: 60 });
  const name = colorElement('input', { type: 'text', ariaLabel: '配色名称', placeholder: '名称', maxLength: 60 });
  const library = colorElement('select', { ariaLabel: '配色模板' });
  const history = [];
  const used = new Set();
  let draft = { ...initial };
  let accepted = false;
  let undoField = null;
  let saved = readNamedColors(savedKey);
  let libraryChanged = false;
  let favoriteItems = readNamedColors(FAVORITES_KEY).filter(({ color }) => normalizeColor(color));
  let savedId = saved.some(({ id }) => id === initialId) ? initialId : '';

  function renderLibrary() {
    library.replaceChildren(colorElement('option', { value: '', textContent: '当前配色' }));
    for (const [index, entry] of builtIns.entries()) {
      library.append(colorElement('option', { value: `preset:${index}`, textContent: entry.name }));
    }
    for (const entry of saved) library.append(colorElement('option', { value: entry.id, textContent: entry.name }));
    library.value = savedId;
  }

  function swatch(color, label = color) {
    const button = action(label, () => updateColor(color));
    button.className = 'color-swatch';
    button.style.setProperty('--swatch', color);
    button.dataset.color = color;
    button.title = `${label} ${color}`;
    return button;
  }

  function renderFavorites() {
    favorites.replaceChildren(...favoriteItems.map(({ id, name: label, color }) =>
      colorElement('span', { className: 'color-favorite' }, swatch(color, label),
        action(`删除 ${label}`, () => {
          const next = favoriteItems.filter((entry) => entry.id !== id);
          if (!writePreference(FAVORITES_KEY, next)) { message.textContent = '无法保存颜色收藏。'; return; }
          favoriteItems = next;
          renderFavorites();
          syncSwatches();
        }))));
  }

  function syncSwatches() {
    for (const button of dialog.querySelectorAll('[data-color]')) {
      button.setAttribute('aria-pressed', String(button.dataset.color === draft[choice.value]));
    }
  }

  function render({ skip } = {}) {
    const color = draft[choice.value] ?? '';
    picker.value = color || '#000000';
    if (skip !== 'hex') hex.value = color;
    if (skip !== 'rgb') {
      const channels = color ? rgbFromColor(color) : ['', '', ''];
      rgb.forEach((input, index) => { input.value = channels[index]; });
    }
    syncSwatches();
    preview(draft, demo);
  }

  function change(patch, { skip, merge = false } = {}) {
    const changed = Object.keys(patch).some((key) => draft[key] !== patch[key]);
    if (!changed) { render({ skip }); return; }
    const key = merge ? choice.value : null;
    if (history.length === 100) history.shift();
    if (!merge || undoField !== key) history.push(draft);
    undoField = key;
    draft = { ...draft, ...patch };
    message.textContent = '';
    render({ skip });
  }

  function updateColor(color, options) {
    if (color && color !== draft[choice.value]) used.add(color);
    change({ [choice.value]: color }, options);
  }

  const settings = setup?.({ getDraft: () => draft, getField: () => choice.value, change, controls, addUsed: (color) => used.add(color) });
  choice.addEventListener('change', () => { undoField = null; message.textContent = ''; render(); });
  picker.addEventListener('input', () => updateColor(normalizeColor(picker.value), { merge: true }));
  hex.addEventListener('input', () => {
    const color = normalizeColor(hex.value);
    if (color) updateColor(color, { skip: 'hex', merge: true });
    else message.textContent = '请输入六位 HEX 色值，例如 #F5E6D3。';
  });
  for (const input of rgb) input.addEventListener('input', () => {
    const color = colorFromRgb(rgb.map((channel) => channel.value));
    if (color) updateColor(color, { skip: 'rgb', merge: true });
    else message.textContent = 'RGB 各通道需在 0 到 255 之间。';
  });
  for (const input of [picker, hex, ...rgb]) input.addEventListener('change', () => { undoField = null; });

  library.addEventListener('change', () => {
    savedId = library.value.startsWith('preset:') ? '' : library.value;
    const entry = library.value.startsWith('preset:')
      ? builtIns[Number(library.value.slice(7))]
      : saved.find(({ id }) => id === savedId);
    if (entry) {
      const patch = { ...defaults, ...entry.palette };
      for (const key of preserveOnLoad) delete patch[key];
      change(patch);
    }
    name.value = savedId ? entry.name : '';
  });

  function saveNamed(copy = false) {
    const label = name.value.trim();
    if (!label) { message.textContent = '请输入配色名称。'; name.focus(); return; }
    const id = !copy && savedId ? savedId : crypto.randomUUID();
    const palette = { ...draft };
    for (const key of preserveOnLoad) delete palette[key];
    const next = saved.some((entry) => entry.id === id)
      ? saved.map((entry) => entry.id === id ? { id, name: label, palette } : entry)
      : [...saved, { id, name: label, palette }];
    saved = next;
    libraryChanged = true;
    savedId = id;
    renderLibrary();
    message.textContent = '已命名配色，应用后保存。';
  }

  function deleteNamed() {
    if (!savedId) { message.textContent = '请先选择已保存的配色。'; return; }
    const next = saved.filter(({ id }) => id !== savedId);
    saved = next;
    libraryChanged = true;
    savedId = '';
    name.value = '';
    renderLibrary();
    message.textContent = '已移除配色，应用后保存。';
  }

  controls.append(action('恢复此项默认', () => updateColor(defaults[choice.value] ?? null)));
  if (canClear) controls.append(action('清除此颜色', () => updateColor(null)));
  controls.append(
    action(canClear ? '恢复当前配色默认' : '恢复全部默认', () => change(defaults)),
    action('撤销配色修改', () => {
      if (!history.length) return;
      draft = history.pop();
      undoField = null;
      render();
    })
  );

  function addFavorite() {
    const color = draft[choice.value];
    const label = favoriteName.value.trim();
    if (!color || !label) { message.textContent = '先选择颜色并输入收藏名称。'; return; }
    const next = [...favoriteItems, { id: crypto.randomUUID(), name: label, color }];
    if (!writePreference(FAVORITES_KEY, next)) { message.textContent = '无法保存颜色收藏。'; return; }
    favoriteItems = next;
    favoriteName.value = '';
    renderFavorites();
    syncSwatches();
  }

  const confirm = action('应用配色', () => {
    if (hex.value.trim() && !normalizeColor(hex.value) || rgb.some((input) => input.value !== '') &&
        !colorFromRgb(rgb.map((input) => input.value))) {
      message.textContent = '请修正颜色输入后再应用。';
      return;
    }
    if (libraryChanged && !writePreference(savedKey, saved)) {
      message.textContent = '无法保存配色。';
      return;
    }
    const failure = commit(draft, savedId, saved);
    if (failure) { message.textContent = failure; return; }
    rememberColors([...used].reverse());
    accepted = true;
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (!accepted) cancel?.();
    dialog.remove();
    restoreFocus?.();
  });
  presets.append(...BASIC_COLORS.map((color) => swatch(color)));
  const lastColors = readPreference('mdeditor.recent-colors', []);
  if (Array.isArray(lastColors)) {
    recent.append(...lastColors.map(normalizeColor).filter(Boolean).map((color) => swatch(color)));
  }
  renderFavorites();
  renderLibrary();
  name.value = saved.find(({ id }) => id === savedId)?.name ?? '';
  dialog.append(heading, colorElement('div', { className: 'color-body' },
    colorElement('div', { className: 'color-fields' }, labeled('颜色项目', choice),
      colorElement('div', { className: 'color-inputs' }, labeled('选择颜色', picker), labeled('HEX', hex),
        ...rgb.map((input) => labeled(input.ariaLabel, input))), controls,
      settings ?? '',
      colorElement('h3', { textContent: '预设颜色' }), presets,
      colorElement('h3', { textContent: '最近使用' }), recent,
      colorElement('h3', { textContent: '颜色收藏' }), favorites,
      colorElement('div', { className: 'color-actions' }, favoriteName, action('收藏当前颜色', addFavorite)),
      colorElement('h3', { textContent: '保存配色' }), library,
      colorElement('div', { className: 'color-actions' }, name,
        action('保存名称与配色', () => saveNamed()), action('另存为新配色', () => saveNamed(true)), action('删除配色', deleteNamed))),
    demo), message,
    colorElement('div', { className: 'color-footer' }, action('取消', () => dialog.close()), confirm));
  document.body.append(dialog);
  render();
  dialog.showModal();
}
