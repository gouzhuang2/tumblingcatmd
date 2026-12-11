export const BASIC_COLORS = ['#FFFFFF', '#F5F0E6', '#FFF4D6', '#FCE8EC', '#E6F0FA', '#EEE8F7', '#E4F2EA', '#25272B', '#202B3C', '#000000'];

export function normalizeColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim())
    ? value.trim().toUpperCase() : null;
}

export function rgbFromColor(color) {
  return color.slice(1).match(/../g).map((part) => Number.parseInt(part, 16));
}

export function colorFromRgb(channels) {
  if (channels.length !== 3 || channels.some((value) => !/^\d{1,3}$/.test(String(value)) || Number(value) > 255)) return null;
  return '#' + channels.map((value) => Number(value).toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function readableText(color) {
  const [r, g, b] = rgbFromColor(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > Math.sqrt(0.0525) - 0.05 ? '#000000' : '#FFFFFF';
}

export function readPreference(key, fallback, storage) {
  try {
    return JSON.parse((storage ?? globalThis.localStorage)?.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writePreference(key, value, storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) return false;
    target.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readNamedColors(key, storage) {
  const items = readPreference(key, [], storage);
  return Array.isArray(items)
    ? items.filter((item) => typeof item?.id === 'string' && typeof item.name === 'string')
    : [];
}

export function rememberColors(colors, storage) {
  const key = 'mdeditor.recent-colors';
  const existing = readPreference(key, [], storage);
  const recent = Array.isArray(existing) ? existing : [];
  const next = [...new Set([...colors, ...recent].map(normalizeColor).filter(Boolean))].slice(0, 14);
  if (next.length) writePreference(key, next, storage);
  return next;
}
