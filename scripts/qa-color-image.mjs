import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { decodeTextPack } from '../src/textpack.js';

const runner = process.env.PLAYWRIGHT_MODULE || new URL('../work/qa/node_modules/playwright/index.mjs', import.meta.url).href;
const { chromium } = await import(runner);
const executablePath = process.env.QA_CHROMIUM;
const source = '| Topic | Detail |\n| --- | --- |\n| First | **Bold** |\n| Second | <ul><li>List</li><br><li>Entry</li></ul> |\n\n| Separate | Table |\n| --- | --- |\n| Unchanged | Row |\n';
const server = await createServer({ server: { host: '127.0.0.1', port: 1432, hmr: false } });
let browser;
try {
  await server.listen();
  const url = server.resolvedUrls.local[0];
  browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'msedge' });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write']
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  await page.addInitScript((markdown) => {
    localStorage.setItem('rollcat-md.hide-startup-help', 'true');
    const files = new Map([['sample.md', new TextEncoder().encode(markdown)]]);
    window.qa = { files, read: 'sample.md', write: '', picker: null };
    const handle = (name) => ({
      name, kind: 'file',
      getFile: async () => new File([files.get(name)], name),
      createWritable: async () => {
        let bytes;
        return {
          async write(value) {
            bytes = typeof value === 'string' ? new TextEncoder().encode(value)
              : value instanceof Blob ? new Uint8Array(await value.arrayBuffer()) : new Uint8Array(value);
          },
          async close() { files.set(name, bytes); }
        };
      }
    });
    window.showOpenFilePicker = async () => [handle(window.qa.read)];
    window.showSaveFilePicker = async (options) => {
      window.qa.picker = options;
      return handle(window.qa.write || options.suggestedName);
    };
  }, source);

  async function click(id) { await page.locator('#' + id).click(); }
  async function menu(id) {
    if (await page.locator('#moreMenu').getAttribute('open') === null) await click('moreButton');
    await click(id);
  }
  async function open(name) {
    await page.evaluate((file) => { window.qa.read = file; }, name);
    await click('openButton');
    await page.waitForFunction((file) => document.title.includes(file), name);
  }
  const dialog = page.locator('.color-dialog[open]');
  const field = dialog.getByLabel('颜色项目', { exact: true });
  const hex = dialog.getByRole('textbox', { name: 'HEX', exact: true });
  const button = (name) => dialog.getByRole('button', { name, exact: true });
  const root = page.locator('html');
  const rootColor = () => root.evaluate((element) => getComputedStyle(element).getPropertyValue('--bg').trim().toUpperCase());
  const theme = page.locator('#themeSelect');
  const ww = page.locator('.toastui-editor-ww-container .ProseMirror');
  const selectTheme = (value) => theme.selectOption(value);
  const color = (locator, property = 'backgroundColor') => locator.evaluate((element, name) => getComputedStyle(element)[name], property);

  await page.goto(url);
  for (const [name, background] of Object.entries({
    black: '#000000', white: '#FFFFFF', eye: '#E7EDDF', ivory: '#F5F0E6', cream: '#FFF4D6', pink: '#FCE8EC',
    sky: '#E6F0FA', lavender: '#EEE8F7', mint: '#E4F2EA', gray: '#25272B', blue: '#202B3C'
  })) {
    await selectTheme(name);
    assert.equal(await rootColor(), background);
  }

  await selectTheme('edit-colors');
  await hex.fill('#123456');
  assert.equal(await rootColor(), '#123456');
  await button('取消').click();
  assert.equal(await rootColor(), '#202B3C');

  await selectTheme('edit-colors');
  await hex.fill('#F5E6D3');
  await field.selectOption('editor');
  await hex.fill('#010203');
  await dialog.getByRole('spinbutton', { name: 'R', exact: true }).fill('15');
  await dialog.getByRole('spinbutton', { name: 'G', exact: true }).fill('25');
  await dialog.getByRole('spinbutton', { name: 'B', exact: true }).fill('35');
  assert.equal(await hex.inputValue(), '#0F1923');
  await field.selectOption('toolbar');
  await hex.fill('#123456');
  assert.equal(await color(page.locator('header.sidebar')), 'rgb(18, 52, 86)');
  await field.selectOption('editor');
  await dialog.getByLabel('收藏颜色名称').fill('夜色');
  await button('收藏当前颜色').click();
  await dialog.getByLabel('配色名称', { exact: true }).fill('实测主题');
  await button('保存名称与配色').click();
  await button('应用配色').click();
  await page.reload();
  await ww.waitFor();
  await page.waitForFunction(() => document.documentElement.dataset.activeTheme?.startsWith('custom:'));
  assert.equal(await rootColor(), '#F5E6D3');
  assert.equal(await color(page.locator('#editorPanel')), 'rgb(15, 25, 35)');
  await selectTheme('edit-colors');
  await button('夜色').click();
  assert.equal(await rootColor(), '#0F1923');
  await button('撤销配色修改').click();
  assert.equal(await rootColor(), '#F5E6D3');
  await button('取消').click();
  console.log('Passed 11 built-in themes, HEX/RGB preview and cancel, named theme persistence, favorites and undo.');

  await open('sample.md');
  const table = ww.locator('table').first();
  const cell = table.locator('tbody td').nth(1);
  await cell.click({ button: 'right' });
  await page.locator('.rollcat-table-colors').click();
  await dialog.getByLabel('配色模板').selectOption({ label: '蓝白商务' });
  await field.selectOption('cell');
  await hex.fill('#FEDCBA');
  assert.equal(await color(dialog.locator('[data-selected-cell]')), 'rgb(254, 220, 186)');
  await button('应用配色').click();
  assert.equal(await color(table.locator('th').first()), 'rgb(206, 223, 245)');
  assert.equal(await color(cell), 'rgb(254, 220, 186)');
  assert.equal(await color(table.locator('tbody td').nth(2)), 'rgb(227, 238, 249)');
  assert.equal(await ww.locator('table').nth(1).getAttribute('data-rollcat-table'), null);
  await click('markdownMode');
  await page.locator('.toastui-editor-md-preview table[data-rollcat-table]').waitFor();
  assert.equal(await color(page.locator('.toastui-editor-md-preview [data-rollcat-cell]').first()), 'rgb(254, 220, 186)');
  await click('wysiwygMode');
  await click('saveButton');
  await page.waitForFunction(() => new TextDecoder().decode(window.qa.files.get('sample.md')).includes('rollcat-cell:FEDCBA'));
  const file = await page.evaluate(() => new TextDecoder().decode(window.qa.files.get('sample.md')));
  assert.match(file, /<!--rollcat-table:[^>]+-->Topic/);
  assert.match(file, /<!--rollcat-cell:FEDCBA-->\*\*Bold\*\*/);
  assert.equal((file.match(/<!--rollcat-table:/g) || []).length, 1);

  await page.evaluate(() => {
    window.qa.files.set('reopen.md', window.qa.files.get('sample.md'));
    window.qa.write = 'colored.textpack';
  });
  await open('reopen.md');
  await click('readerMode');
  await page.locator('#viewer [data-rollcat-cell]').waitFor();
  assert.equal(await color(page.locator('#viewer [data-rollcat-cell]')), 'rgb(254, 220, 186)');
  assert.match(await page.locator('#viewer table').first().innerText(), /List\s+Entry/);
  await menu('saveTextPackButton');
  await page.waitForFunction(() => window.qa.files.has('colored.textpack'));
  const bytes = await page.evaluate(() => Array.from(window.qa.files.get('colored.textpack')));
  const decoded = await decodeTextPack(Uint8Array.from(bytes));
  assert.match(decoded.content, /<!--rollcat-cell:FEDCBA-->/);
  await open('colored.textpack');
  await click('readerMode');
  await page.locator('#viewer [data-rollcat-cell]').waitFor();
  assert.equal(await color(page.locator('#viewer [data-rollcat-cell]')), 'rgb(254, 220, 186)');
  console.log('Passed template preview, independent cell and table styling, adjacent table isolation, Markdown and TextPack reopen.');

  async function selectTableText() {
    await page.locator('#viewer th').first().evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      if (!selection.toString().trim()) throw new Error('Reader selection is empty');
    });
  }
  await selectTableText();
  await menu('copySelectionImageButton');
  await page.waitForFunction(() => document.querySelector('#statusText').textContent.includes('选区图片已复制'))
    .catch(async (error) => { throw new Error(await page.locator('#statusText').innerText(), { cause: error }); });
  const clipboard = await page.evaluate(async () => (await navigator.clipboard.read()).flatMap((item) => item.types));
  assert.ok(clipboard.includes('image/png'));
  for (const [format, id, expected] of [
    ['png', 'saveSelectionPngButton', [137, 80, 78, 71]],
    ['jpg', 'saveSelectionJpgButton', [255, 216, 255]]
  ]) {
    const name = `custom-selection.${format}`;
    await page.evaluate((file) => { window.qa.write = file; }, name);
    await selectTableText();
    await menu(id);
    await page.waitForFunction((file) => window.qa.files.has(file), name);
    const signature = await page.evaluate(({ file, size }) => Array.from(window.qa.files.get(file).slice(0, size)), {
      file: name, size: expected.length
    });
    assert.deepEqual(signature, expected);
    const picker = await page.evaluate(() => window.qa.picker);
    assert.equal(picker.id, 'rollcat-selection-image');
    assert.ok(picker.suggestedName.endsWith('.' + format));
  }
  console.log('Passed actual image clipboard copy and PNG/JPG encoding through the browser file picker interface.');

  const start = Date.now();
  await page.evaluate(() => {
    const tableMarkdown = new TextDecoder().decode(window.qa.files.get('sample.md'));
    const text = tableMarkdown + '\n' + 'Large document body with several words. '.repeat(240) + '\n\n';
    const large = text + ('Large document body with line breaks. '.repeat(70) + '\n\n').repeat(1150);
    window.qa.files.set('large.md', new TextEncoder().encode(large));
  });
  await open('large.md');
  await click('readerMode');
  const cm = page.locator('#largeFileEditor .cm-content');
  await cm.waitFor();
  await cm.locator('.cm-line').filter({ hasText: 'First' }).first().waitFor();
  assert.equal(await cm.locator('.cm-line').filter({ hasText: 'First' }).locator('span[style*="254"]').count() > 0, true);
  assert.ok(await cm.locator('.cm-line').count() < 100, 'viewport rendering must avoid mounting the entire document');
  assert.doesNotMatch(await cm.innerText(), /<!--rollcat-cell/);
  console.log(`Passed viewport-only rendering with colored cells on a >2.5 MiB document in ${Date.now() - start} ms.`);
  await click('markdownMode');
  const row = cm.locator('.cm-line').filter({ hasText: 'First' }).first();
  await row.click();
  await page.keyboard.press('Home');
  for (let index = 0; index < 4; index += 1) await page.keyboard.press('ArrowRight');
  await menu('tableColorsButton');
  await field.selectOption('cell');
  await hex.fill('#4455FF');
  await button('应用配色').click();
  assert.match(await row.innerText(), /<!--rollcat-cell:4455FF-->First/);
  await page.waitForFunction(() => document.activeElement.matches('#largeFileEditor .cm-content'));
  await page.keyboard.press('Control+z');
  assert.doesNotMatch(await row.innerText(), /4455FF/);
  console.log('Passed viewport table color editing and document undo.');
  await click('wysiwygMode');
  await page.setViewportSize({ width: 320, height: 620 });
  await selectTheme('edit-colors');
  assert.ok(await dialog.locator('.color-body').evaluate((node) => node.scrollWidth <= node.clientWidth));
  await button('取消').click();
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
