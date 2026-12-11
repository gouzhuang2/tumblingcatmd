import { colorElement, openColorDialog } from './color-dialog.js';
import { readNamedColors, writePreference } from './color-preferences.js';
import {
  applyTheme, BACKGROUNDS, CUSTOM_THEME_STORAGE_KEY, DEFAULT_PALETTE, normalizePalette,
  paletteForTheme, SAVED_THEMES_KEY, THEME_FIELDS
} from './theme.js';

export function refreshThemeOptions(select, selected) {
  select.querySelectorAll('[data-saved-theme]').forEach((item) => item.remove());
  const custom = select.querySelector('option[value="edit-colors"]');
  const choices = [
    { id: 'custom', name: '自定义配色' },
    ...readNamedColors(SAVED_THEMES_KEY).map(({ id, name }) => ({ id: `custom:${id}`, name }))
  ];
  for (const { id, name } of choices) {
    if (id === 'custom' && selected !== id) continue;
    const item = colorElement('option', { value: id, textContent: name });
    item.dataset.savedTheme = '';
    custom.before(item);
  }
  select.value = selected;
}

export function editTheme(select) {
  const previous = document.documentElement.dataset.activeTheme;
  select.value = previous;
  let automatic;
  openColorDialog({
    title: '自定义主题颜色',
    fields: THEME_FIELDS,
    initial: paletteForTheme(previous),
    defaults: DEFAULT_PALETTE,
    savedKey: SAVED_THEMES_KEY,
    initialId: previous.startsWith('custom:') ? previous.slice(7) : '',
    setup({ controls, getDraft, getField, change }) {
      automatic = colorElement('input', { type: 'checkbox' });
      automatic.addEventListener('change', () => change({ autoText: automatic.checked }));
      const unify = colorElement('button', { type: 'button', textContent: '统一所有背景色' });
      unify.addEventListener('click', () => {
        const palette = getDraft();
        const field = getField();
        const color = palette[BACKGROUNDS.includes(field) ? field : 'application'];
        change(Object.fromEntries(BACKGROUNDS.map((key) => [key, color])));
      });
      controls.prepend(unify);
      return colorElement('label', { className: 'color-checkbox' }, automatic, '自动正文颜色（关闭后使用手动正文颜色）');
    },
    createPreview() {
      return colorElement('div', { className: 'color-demo theme-color-demo' },
        colorElement('div', { className: 'theme-demo-toolbar', textContent: '工具栏' }),
        colorElement('section', { className: 'theme-demo-editor' },
          colorElement('h3', { textContent: '编辑器' }), colorElement('p', { textContent: '# 滚猫 md' })),
        colorElement('section', { className: 'theme-demo-reader' },
          colorElement('h3', { textContent: '阅读器' }),
          colorElement('p', { textContent: 'Markdown 正文 · ' }, colorElement('span', { className: 'theme-demo-link', textContent: '链接' })),
          colorElement('pre', {}, colorElement('code', { textContent: 'console.log("滚猫 md")' }))),
        colorElement('div', { className: 'theme-demo-card' },
          colorElement('p', { textContent: '内容卡片' }), colorElement('small', { textContent: '次要文字' })));
    },
    preview(palette) {
      automatic.checked = palette.autoText;
      applyTheme(previous, { persist: false, preview: palette });
    },
    commit(palette, id, saved) {
      const applied = normalizePalette(palette);
      const named = saved.find((item) => item.id === id);
      const matches = named && JSON.stringify(normalizePalette(named.palette)) === JSON.stringify(applied);
      if (!matches && !writePreference(CUSTOM_THEME_STORAGE_KEY, applied)) return '无法持久保存自定义主题。';
      const theme = applyTheme(matches ? `custom:${id}` : 'custom');
      refreshThemeOptions(select, theme);
    },
    cancel() {
      refreshThemeOptions(select, applyTheme(previous, { persist: false }));
    }
  });
}
