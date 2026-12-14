import i18n from '@core/helpers/i18n';
import isWeb from '@core/helpers/is-web';
import dialog from '@core/implementations/dialog';
import fileSystem from '@core/implementations/fileSystem';

import type { ImportSource } from './actions';
import { importSymbolSources } from './actions';
import { SYMBOL_FILE_EXTENSION } from './symbolFile';

const toArrayBuffer = (data: Buffer | string): ArrayBuffer => {
  if (typeof data === 'string') return new TextEncoder().encode(data).buffer as ArrayBuffer;

  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
};

const isSymbolSource = (name: string): boolean => /\.(bsym|zip)$/i.test(name);

/** The symbol files and zips under `dir`, at any depth, as the web folder picker takes them (docs/prd/symbol.md §6.3, folder) */
const walkFolder = (dir: string): ImportSource[] =>
  fileSystem.readdirSync(dir).flatMap((name) => {
    const fullPath = fileSystem.join(dir, name);

    if (fileSystem.isDirectory(fullPath)) return walkFolder(fullPath);

    if (!isSymbolSource(name)) return [];

    return [{ data: toArrayBuffer(fileSystem.readFile(fullPath)), name: fullPath }];
  });

const filters = () => [{ extensions: [SYMBOL_FILE_EXTENSION, 'zip'], name: i18n.lang.symbol.symbol_file }];

/** Opens the browser file picker; with `folder`, a folder whose files all come back */
const pickWebFiles = (folder: boolean): Promise<File[]> =>
  new Promise((resolve) => {
    const input = document.createElement('input');

    input.type = 'file';
    input.multiple = true;

    if (folder) input.setAttribute('webkitdirectory', '');
    else input.accept = `.${SYMBOL_FILE_EXTENSION},.zip`;

    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.oncancel = () => resolve([]);
    input.click();
  });

const fromFiles = async (files: File[]): Promise<ImportSource[]> =>
  Promise.all(
    files
      .filter((file) => isSymbolSource(file.name))
      .map(async (file) => ({ data: await file.arrayBuffer(), name: file.webkitRelativePath || file.name })),
  );

const readEntry = async (entry: FileSystemEntry): Promise<File[]> => {
  if (entry.isFile) {
    return new Promise((resolve) =>
      (entry as FileSystemFileEntry).file(
        (file) => resolve([file]),
        () => resolve([]),
      ),
    );
  }

  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const children: FileSystemEntry[] = [];

  // readEntries returns the entries in batches until an empty one
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));

    if (!batch.length) break;

    children.push(...batch);
  }

  return (await Promise.all(children.map(readEntry))).flat();
};

/** Imports what is dropped on the library: symbol files, zips and folders (docs/prd/symbol.md §6.3) */
export const importDroppedSymbols = async (dataTransfer: DataTransfer): Promise<number> => {
  const entries = Array.from(dataTransfer.items)
    .map((item) => item.webkitGetAsEntry?.())
    .filter(Boolean) as FileSystemEntry[];
  const files = entries.length ? (await Promise.all(entries.map(readEntry))).flat() : Array.from(dataTransfer.files);

  return importSymbolSources(await fromFiles(files));
};

/**
 * File > Import Symbols: picks symbol files, zips or a folder and adds what they hold to the
 * library. The web picker cannot offer files and folders at once, so `folder` chooses.
 */
export const importSymbols = async ({ folder = false }: { folder?: boolean } = {}): Promise<number> => {
  if (isWeb()) {
    const files = await pickWebFiles(folder);

    if (!files.length) return 0;

    return importSymbolSources(await fromFiles(files));
  }

  // macOS picks a file or a folder in one dialog; Windows and Linux show files only when both are
  // asked for, so a folder there has to come as a zip for now (SYMBOL_NOTES follow-up)
  const { canceled, filePaths } = await dialog.showOpenDialog({
    filters: filters(),
    properties: ['openFile', 'openDirectory'],
  });

  if (canceled || !filePaths?.length) return 0;

  const sources = filePaths.flatMap((filePath) =>
    fileSystem.isDirectory(filePath)
      ? walkFolder(filePath)
      : [{ data: toArrayBuffer(fileSystem.readFile(filePath)), name: filePath }],
  );

  return importSymbolSources(sources);
};
