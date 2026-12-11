import { normalizeColor, readableText, readNamedColors, readPreference } from './color-preferences.js';

export const THEME_STORAGE_KEY = 'mdeditor.theme';
export const CUSTOM_THEME_STORAGE_KEY = 'mdeditor.custom-theme';
export const SAVED_THEMES_KEY = 'mdeditor.saved-themes';
export const DEFAULT_THEME = 'eye';

export const PRESET_BACKGROUNDS = Object.freeze({
  ivory: '#F5F0E6', cream: '#FFF4D6', pink: '#FCE8EC', sky: '#E6F0FA',
  lavender: '#EEE8F7', mint: '#E4F2EA', gray: '#25272B', blue: '#202B3C'
});
export const AVAILABLE_THEMES = Object.freeze(['black', 'white', 'eye', ...Object.keys(PRESET_BACKGROUNDS)]);
export const THEME_FIELDS = Object.freeze({
  application: '应用主背景', editor: '编辑器背景', reader: '阅读器背景', card: '内容卡片背景',
  toolbar: '工具栏背景', code: '代码块背景', text: '正文文字', muted: '次要文字', border: '边框', link: '链接'
});
export const BACKGROUNDS = ['application', 'editor', 'reader', 'card', 'toolbar', 'code'];

export const DEFAULT_PALETTE = Object.freeze({
  application: '#E7EDDF', editor: '#F8FAF4', reader: '#F8FAF4', card: '#F8FAF4',
  toolbar: '#F8FAF4', code: '#202720', text: '#2D382F', muted: '#59675B',
  border: '#BAC8B2', link: '#12617F', autoText: true
});

export function normalizePalette(value) {
  const palette = { ...DEFAULT_PALETTE, autoText: value?.autoText !== false };
  for (const key of Object.keys(THEME_FIELDS)) {
    palette[key] = normalizeColor(value?.[key]) ?? palette[key];
  }
  return palette;
}

export function presetPalette(background) {
  const dark = readableText(background) === '#FFFFFF';
  return normalizePalette({
    application: background, editor: background, reader: background, card: background,
    toolbar: background, code: dark ? '#111827' : '#EEF1F4',
    text: dark ? '#FFFFFF' : '#000000', muted: dark ? '#D6DEE8' : '#444A53',
    border: dark ? '#657286' : '#9AA2AA', link: dark ? '#9CD9FF' : '#064968'
  });
}

export function paletteForTheme(theme, storage) {
  if (theme === 'custom') return normalizePalette(readPreference(CUSTOM_THEME_STORAGE_KEY, null, storage));
  if (theme?.startsWith('custom:')) {
    const entry = readNamedColors(SAVED_THEMES_KEY, storage).find(({ id }) => `custom:${id}` === theme);
    return normalizePalette(entry?.palette);
  }
  if (PRESET_BACKGROUNDS[theme]) return presetPalette(PRESET_BACKGROUNDS[theme]);
  if (theme === 'black' || theme === 'white') return presetPalette(theme === 'black' ? '#000000' : '#FFFFFF');
  return { ...DEFAULT_PALETTE };
}

export function normalizeTheme(theme, fallback = DEFAULT_THEME, storage) {
  if (AVAILABLE_THEMES.includes(theme) || theme === 'custom') return theme;
  if (typeof theme === 'string' && theme.startsWith('custom:') &&
      readNamedColors(SAVED_THEMES_KEY, storage).some(({ id }) => `custom:${id}` === theme)) return theme;
  return fallback;
}

export function readStoredTheme(storage) {
  try {
    const activeStorage = storage === undefined ? globalThis.localStorage : storage;
    return normalizeTheme(activeStorage?.getItem(THEME_STORAGE_KEY), DEFAULT_THEME, storage);
  } catch {
    return DEFAULT_THEME;
  }
}

export function storeTheme(theme, storage) {
  try {
    const activeStorage = storage === undefined ? globalThis.localStorage : storage;
    if (!activeStorage) return false;
    activeStorage.setItem(THEME_STORAGE_KEY, normalizeTheme(theme, DEFAULT_THEME, storage));
    return true;
  } catch {
    return false;
  }
}

const PALETTE_VARIABLES = [
  '--bg', '--bg-soft', '--surface', '--surface-deep', '--surface-raised', '--sidebar', '--sidebar-raised',
  '--topbar-bg', '--button-bg', '--button-hover-bg', '--button-disabled-bg', '--table-head-bg', '--table-stripe',
  '--text', '--text-strong', '--muted', '--muted-soft', '--link', '--line', '--line-strong', '--code-bg', '--code-text',
  '--editor-canvas', '--reader-canvas', '--formatting-canvas',
  '--editor-foreground', '--reader-foreground', '--card-foreground', '--toolbar-foreground'
];

export function applyTheme(theme, {
  root = globalThis.document?.documentElement,
  storage,
  persist = true,
  preview
} = {}) {
  const normalized = normalizeTheme(theme, DEFAULT_THEME, storage);
  const usesPalette = preview || !['black', 'white', 'eye'].includes(normalized);
  const palette = usesPalette ? normalizePalette(preview ?? paletteForTheme(normalized, storage)) : null;
  const foreground = (background) => palette.autoText ? readableText(background) : palette.text;
  const dark = palette ? readableText(palette.application) === '#FFFFFF' : normalized === 'black';

  if (root) {
    root.dataset.theme = palette ? (dark ? 'black' : 'white') : normalized;
    root.dataset.activeTheme = normalized;
    root.style.colorScheme = dark ? 'dark' : 'light';
    if (palette) root.dataset.customPalette = palette.autoText ? 'auto' : 'manual';
    else delete root.dataset.customPalette;
    for (const name of PALETTE_VARIABLES) root.style.removeProperty?.(name);
    if (palette) {
      const tint = (background, percent) => `color-mix(in srgb, ${foreground(background)} ${percent}%, ${background})`;
      const values = [
        palette.application, palette.application, palette.card, palette.editor, tint(palette.card, 5),
        tint(palette.card, 5), palette.card, palette.toolbar, palette.toolbar, tint(palette.toolbar, 9),
        tint(palette.toolbar, 6), tint(palette.card, 9), 'transparent',
        foreground(palette.application), foreground(palette.application), palette.muted, palette.muted,
        palette.link, palette.border, palette.border, palette.code, foreground(palette.code),
        palette.editor, palette.reader, palette.toolbar, foreground(palette.editor), foreground(palette.reader),
        foreground(palette.card), foreground(palette.toolbar)
      ];
      PALETTE_VARIABLES.forEach((name, index) => root.style.setProperty(name, values[index]));
    }
  }

  if (persist && !preview) storeTheme(normalized, storage);
  return normalized;
}
