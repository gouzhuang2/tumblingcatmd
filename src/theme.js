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

function paletteVariables(palette) {
  const foreground = (background) => palette.autoText ? readableText(background) : palette.text;
  const tint = (background, percent) => `color-mix(in srgb, ${foreground(background)} ${percent}%, ${background})`;
  return {
    '--bg': palette.application,
    '--bg-soft': palette.application,
    '--surface': palette.card,
    '--surface-deep': palette.editor,
    '--surface-raised': tint(palette.card, 5),
    '--sidebar': tint(palette.card, 5),
    '--sidebar-raised': palette.toolbar,
    '--topbar-bg': palette.toolbar,
    '--button-bg': palette.toolbar,
    '--button-hover-bg': tint(palette.toolbar, 9),
    '--button-disabled-bg': tint(palette.toolbar, 6),
    '--toolbar-icon-filter': readableText(palette.toolbar) === '#FFFFFF' ? 'invert(1) grayscale(1)' : 'none',
    '--table-head-bg': tint(palette.card, 9),
    '--table-stripe': tint(palette.card, 3),
    '--text': foreground(palette.application),
    '--text-strong': foreground(palette.application),
    '--muted': palette.muted,
    '--muted-soft': palette.muted,
    '--link': palette.link,
    '--line': palette.border,
    '--line-strong': palette.border,
    '--code-bg': palette.code,
    '--code-text': foreground(palette.code),
    '--editor-canvas': palette.editor,
    '--reader-canvas': palette.reader,
    '--formatting-canvas': palette.toolbar,
    '--editor-foreground': foreground(palette.editor),
    '--reader-foreground': foreground(palette.reader),
    '--card-foreground': foreground(palette.card),
    '--toolbar-foreground': foreground(palette.toolbar)
  };
}

const PALETTE_VARIABLES = Object.keys(paletteVariables(DEFAULT_PALETTE));

export function applyTheme(theme, {
  root = globalThis.document?.documentElement,
  storage,
  persist = true,
  preview
} = {}) {
  const normalized = normalizeTheme(theme, DEFAULT_THEME, storage);
  const usesPalette = preview || !['black', 'white', 'eye'].includes(normalized);
  const palette = usesPalette ? normalizePalette(preview ?? paletteForTheme(normalized, storage)) : null;
  const dark = palette ? readableText(palette.application) === '#FFFFFF' : normalized === 'black';

  if (root) {
    root.dataset.theme = palette ? (dark ? 'black' : 'white') : normalized;
    root.dataset.activeTheme = normalized;
    root.style.colorScheme = dark ? 'dark' : 'light';
    if (palette) root.dataset.customPalette = palette.autoText ? 'auto' : 'manual';
    else delete root.dataset.customPalette;
    if (palette) {
      for (const [name, value] of Object.entries(paletteVariables(palette))) root.style.setProperty(name, value);
    } else {
      for (const name of PALETTE_VARIABLES) root.style.removeProperty?.(name);
    }
  }

  if (persist && !preview) storeTheme(normalized, storage);
  return normalized;
}
