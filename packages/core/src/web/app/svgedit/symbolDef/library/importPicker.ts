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

/** The symbol files under `dir`, at any depth (docs/prd/symbol.md §6.3, folder) */
const walkFolder = (dir: string): ImportSource[] =>
  fileSystem.readdirSync(dir).flatMap((name) => {
    const fullPath = fileSystem.join(dir, name);

    if (fileSystem.isDirectory(fullPath)) return walkFolder(fullPath);

    if (!name.toLowerCase().endsWith(`.${SYMBOL_FILE_EXTENSION}`)) return [];

    return [{ data: toArrayBuffer(fileSystem.readFile(fullPath)), name: fullPath }];
  });

const filters = () => [{ extensions: [SYMBOL_FILE_EXTENSION, 'zip'], name: i18n.lang.symbol.symbol_file }];

/** File > Import Symbols: picks a symbol file, a zip or a folder and adds what it holds to the library */
export const importSymbols = async (): Promise<number> => {
  if (isWeb()) {
    const file = await dialog.getFileFromDialog({ filters: filters() });

    if (!file) return 0;

    return importSymbolSources([{ data: await file.arrayBuffer(), name: file.name }]);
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
