import fs from 'fs';
import path from 'path';

import { app } from '@electron/remote';
import writeFileAtomic from 'write-file-atomic';

import { TabEvents } from '@core/app/constants/ipcEvents';
import { renameSymbolFile } from '@core/app/svgedit/symbolDef/library/symbolFile';
import communicator from '@core/implementations/communicator';
import type { ISymbolLibrary, SymbolLibraryEntry, SymbolLibraryItem } from '@core/interfaces/ISymbolLibrary';

/**
 * The desktop symbol library (docs/prd/symbol.md §5.9): one symbol file per symbol in
 * userData/symbol-library, and index.json as a cache of the list, rebuilt from the files when it is
 * missing or broken. Not in `storage`, so resetting Beam Studio leaves it.
 */

const EXTENSION = '.bsym';
const INDEX_FILE = 'index.json';

interface IndexEntry {
  file: string;
  id: string;
  name: string;
  updatedAt: number;
}

const getDir = (): string => {
  const dir = path.join(app.getPath('userData'), 'symbol-library');

  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  return dir;
};

const listeners = new Set<() => void>();

const notify = (ids: string[]): void => {
  listeners.forEach((listener) => listener());
  communicator.send(TabEvents.SymbolLibraryChanged, ids);
};

communicator.on(TabEvents.SymbolLibraryChanged, () => listeners.forEach((listener) => listener()));

const readAttr = (content: string, name: string): string => {
  const match = content.match(new RegExp(`<symbol[^>]*\\s${name}="([^"]*)"`));

  return match
    ? match[1]
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
    : '';
};

const readThumbnail = (content: string): string => content.match(/<thumbnail>([^<]*)<\/thumbnail>/)?.[1].trim() ?? '';

const rebuildIndex = (dir: string): IndexEntry[] => {
  const entries = fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(EXTENSION))
    .map((file) => {
      const content = fs.readFileSync(path.join(dir, file), 'utf-8');

      return {
        file,
        id: readAttr(content, 'data-symbol-def'),
        name: readAttr(content, 'data-symbol-name'),
        updatedAt: fs.statSync(path.join(dir, file)).mtimeMs,
      };
    })
    .filter(({ id }) => id);

  fs.writeFileSync(path.join(dir, INDEX_FILE), JSON.stringify(entries));

  return entries;
};

const readIndex = (dir: string): IndexEntry[] => {
  try {
    const entries = JSON.parse(fs.readFileSync(path.join(dir, INDEX_FILE), 'utf-8')) as IndexEntry[];

    if (Array.isArray(entries) && entries.every(({ file }) => fs.existsSync(path.join(dir, file)))) return entries;
  } catch {
    // missing or broken: rebuilt below
  }

  return rebuildIndex(dir);
};

const writeIndex = async (dir: string, entries: IndexEntry[]): Promise<void> => {
  await writeFileAtomic(path.join(dir, INDEX_FILE), JSON.stringify(entries));
};

/** a file name for `id` that the file system accepts */
const getFileName = (id: string): string => `${id.replace(/[^\w-]/g, '_')}${EXTENSION}`;

const symbolLibrary: ISymbolLibrary = {
  async get(id: string): Promise<null | string> {
    const dir = getDir();
    const entry = readIndex(dir).find((item) => item.id === id);

    return entry ? fs.readFileSync(path.join(dir, entry.file), 'utf-8') : null;
  },
  async list(): Promise<SymbolLibraryEntry[]> {
    const dir = getDir();

    return readIndex(dir).map(({ file, id, name, updatedAt }) => ({
      id,
      name,
      thumbnail: readThumbnail(fs.readFileSync(path.join(dir, file), 'utf-8')),
      updatedAt,
    }));
  },
  async put({ content, id, name }: SymbolLibraryItem): Promise<void> {
    const dir = getDir();
    const file = getFileName(id);

    // the symbol file first, then the index (§5.9)
    await writeFileAtomic(path.join(dir, file), content);
    await writeIndex(dir, [
      ...readIndex(dir).filter((item) => item.id !== id),
      { file, id, name, updatedAt: Date.now() },
    ]);
    notify([id]);
  },
  async remove(id: string): Promise<void> {
    const dir = getDir();
    const entries = readIndex(dir);
    const entry = entries.find((item) => item.id === id);

    if (!entry) return;

    fs.rmSync(path.join(dir, entry.file), { force: true });
    await writeIndex(
      dir,
      entries.filter((item) => item.id !== id),
    );
    notify([id]);
  },
  async rename(id: string, name: string): Promise<void> {
    const content = await symbolLibrary.get(id);

    if (content === null) return;

    await symbolLibrary.put({
      content: renameSymbolFile(content, name),
      id,
      name,
      thumbnail: readThumbnail(content),
    });
  },
  subscribe(onChange: () => void): () => void {
    listeners.add(onChange);

    return () => listeners.delete(onChange);
  },
};

export default symbolLibrary;
