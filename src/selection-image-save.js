import { readPreference, writePreference } from './color-preferences.js';

const DIRECTORY_KEY = 'mdeditor.selection-image-directory';
const FORMATS = {
  png: { mime: 'image/png', description: 'PNG 图片', extensions: ['png'] },
  jpg: { mime: 'image/jpeg', description: 'JPEG 图片', extensions: ['jpg', 'jpeg'] }
};

export function imageSelectionFormat(format) {
  return FORMATS[format] ?? FORMATS.png;
}

// The native save dialog selects and authorizes a file, asks before replacing
// it, and accepts both a different folder and an edited filename on every save.
export async function chooseDesktopImage({
  fileName, format, saveDialog, join, dirname, writeFile, storage
}) {
  const type = imageSelectionFormat(format);
  const previousDirectory = readPreference(DIRECTORY_KEY, null, storage);
  const target = await saveDialog({
    title: '保存选区图片',
    defaultPath: typeof previousDirectory === 'string' ? await join(previousDirectory, fileName) : fileName,
    filters: [{ name: type.description, extensions: type.extensions }]
  });
  if (!target) return null;
  const extension = target.split('.').at(-1).toLowerCase();
  if (!type.extensions.includes(extension)) throw new Error(`请选择 .${format} 文件名。`);
  return async (blob) => {
    await writeFile(target, new Uint8Array(await blob.arrayBuffer()));
    try { writePreference(DIRECTORY_KEY, await dirname(target), storage); }
    catch { /* Saving succeeded even when the folder hint could not be retained. */ }
    return true;
  };
}

export async function chooseBrowserImage({ fileName, format, picker, download }) {
  if (!picker) {
    return (blob) => { download(fileName, blob); return true; };
  }

  const type = imageSelectionFormat(format);
  let handle;
  try {
    handle = await picker({
      id: 'rollcat-selection-image',
      suggestedName: fileName,
      types: [{ description: type.description, accept: { [type.mime]: type.extensions.map((extension) => '.' + extension) } }],
      excludeAcceptAllOption: true
    });
  } catch (error) {
    if (error.name === 'AbortError') return null;
    if (error.name !== 'SecurityError' && error.name !== 'NotSupportedError') throw error;
    return (blob) => { download(fileName, blob); return true; };
  }

  if (!type.extensions.includes(handle.name.split('.').at(-1).toLowerCase())) {
    throw new Error(`请选择 .${format} 文件名。`);
  }
  return async (blob) => {
    const writer = await handle.createWritable();
    try {
      await writer.write(blob);
      await writer.close();
    } catch (error) {
      await writer.abort().catch(() => {});
      throw error;
    }
    return true;
  };
}
