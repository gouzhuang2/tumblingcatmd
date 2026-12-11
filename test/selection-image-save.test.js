import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseBrowserImage, chooseDesktopImage } from '../src/selection-image-save.js';

test('desktop saves use the approved file and remember the last successful directory', async () => {
  const calls = [];
  const values = new Map();
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  const options = {
    fileName: 'note.jpg', format: 'jpg', storage,
    join: async (directory, name) => `${directory}/${name}`,
    dirname: async (path) => path.slice(0, path.lastIndexOf('/')),
    saveDialog: async (request) => { calls.push(request); return 'D:/Images/chosen.jpeg'; },
    writeFile: async (...args) => calls.push(args)
  };
  const save = await chooseDesktopImage(options);
  await save(new Blob([new Uint8Array([255, 216, 255])], { type: 'image/jpeg' }));
  assert.equal(calls[0].defaultPath, 'note.jpg');
  assert.deepEqual(calls[0].filters[0].extensions, ['jpg', 'jpeg']);
  assert.deepEqual(calls[1], ['D:/Images/chosen.jpeg', new Uint8Array([255, 216, 255])]);
  const cancelled = await chooseDesktopImage({
    ...options,
    saveDialog: async (request) => { assert.equal(request.defaultPath, 'D:/Images/note.jpg'); return null; }
  });
  assert.equal(cancelled, null);
  await assert.rejects(chooseDesktopImage({ ...options, saveDialog: async () => 'D:/Images/wrong.png' }), /\.jpg/);
});

test('browser picker uses a stable directory ID and writes the selected format', async () => {
  const writes = [];
  const image = new Blob(['PNG'], { type: 'image/png' });
  const save = await chooseBrowserImage({
    fileName: 'note.png', format: 'png',
    picker: async ({ id, suggestedName, types }) => {
      assert.equal(id, 'rollcat-selection-image');
      assert.equal(suggestedName, 'note.png');
      assert.deepEqual(types[0].accept, { 'image/png': ['.png'] });
      return { name: 'chosen.png', createWritable: async () => ({
        write: async (blob) => writes.push(await blob.text()), close: async () => writes.push('closed')
      }) };
    }
  });
  assert.ok(await save(image));
  assert.deepEqual(writes, ['PNG', 'closed']);
  assert.equal(await chooseBrowserImage({
    fileName: 'note.png', format: 'png', picker: async () => { throw new DOMException('cancel', 'AbortError'); }
  }), null);
});
