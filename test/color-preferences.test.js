import assert from 'node:assert/strict';
import test from 'node:test';
import {
  colorFromRgb, normalizeColor, readableText, readPreference, rememberColors, rgbFromColor, writePreference
} from '../src/color-preferences.js';
import { applyTheme, DEFAULT_PALETTE, normalizePalette, paletteForTheme } from '../src/theme.js';
import { decodeCellColor, decodeTableColors, encodeTableColors, tableColorStyle } from '../src/table-colors.js';

test('HEX and RGB are validated and round trip as a single canonical color', () => {
  assert.equal(normalizeColor(' #f5e6d3 '), '#F5E6D3');
  for (const value of ['#abcd', '#zz0099', 'red', '#000000; color: red', undefined]) assert.equal(normalizeColor(value), null);
  assert.deepEqual(rgbFromColor('#F5E6D3'), [245, 230, 211]);
  assert.equal(colorFromRgb([245, 230, 211]), '#F5E6D3');
  for (const rgb of [[-1, 1, 2], [256, 1, 2], [1.5, 1, 2], ['', 1, 2], [1, 2]]) assert.equal(colorFromRgb(rgb), null);
  assert.equal(readableText('#101010'), '#FFFFFF');
  assert.equal(readableText('#777777'), '#000000');
});

test('custom palette persists independently of favorite or recent colors', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const palette = { ...DEFAULT_PALETTE, application: '#202B3C', editor: '#FFFFFF', text: '#123456' };
  assert.ok(writePreference('mdeditor.custom-theme', palette, storage));
  assert.ok(writePreference('mdeditor.favorite-colors', [{ name: 'Wine', color: '#CC0033' }], storage));
  assert.deepEqual(rememberColors(['#cc0033', '#CC0033', '#000000'], storage), ['#CC0033', '#000000']);
  assert.deepEqual(readPreference('mdeditor.favorite-colors', [], storage), [{ name: 'Wine', color: '#CC0033' }]);
  assert.deepEqual(paletteForTheme('custom', storage), palette);
  const styles = new Map();
  const root = { dataset: {}, style: { setProperty: (key, val) => styles.set(key, val), removeProperty: (key) => styles.delete(key) } };
  applyTheme('custom', { root, storage });
  assert.equal(styles.get('--text'), '#FFFFFF');
  assert.equal(styles.get('--editor-foreground'), '#000000');
  applyTheme('custom', { root, storage, preview: { ...palette, autoText: false } });
  assert.equal(styles.get('--editor-foreground'), '#123456');
  applyTheme('eye', { root, storage });
  assert.equal(styles.size, 0);
  assert.equal(normalizePalette({ border: 'invalid' }).border, DEFAULT_PALETTE.border);
});

test('table metadata preserves unset values and excludes non-color CSS', () => {
  const payload = encodeTableColors({ background: '#bbccdd', header: '#00FFAA', text: 'red', border: '#444444' });
  assert.equal(payload, 'BBCCDD,00FFAA,,,,444444');
  assert.equal(encodeTableColors({}), null);
  assert.deepEqual(decodeTableColors(payload), {
    background: '#BBCCDD', header: '#00FFAA', odd: null, even: null,
    text: null, border: '#444444', cell: null
  });
  assert.equal(decodeCellColor('112233'), '#112233');
  assert.equal(decodeCellColor('112233;display:none'), null);
  assert.equal(tableColorStyle({ background: 'url(https://example.com)', cell: '#AAFFCC' }), '--table-color-cell:#AAFFCC');
});
