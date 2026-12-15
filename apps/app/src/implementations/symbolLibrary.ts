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
 * userData/symbol-library, named after its library id, and index.json as a cache of the list that
 * is kept in step with the files. Not in `storage`, so resetting Beam Studio leaves it.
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
  const match = content.match(new RegExp(`<symbol[^>]*\\s${name}=(?:"([^"]*)"|'([^']*)')`));

  return match
    ? (match[1] ?? match[2])
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
    : '';
};

const readThumbnail = (content: string): string => content.match(/<thumbnail>([^<]*)<\/thumbnail>/)?.[1].trim() ?? '';

/** symbol files that gave no entry, by modification time: not read again until they change */
const unreadable = new Map<string, number>();

/** The index entry of a symbol file; its id is the file name, as `put` names the file after the id */
const toEntry = (dir: string, file: string, mtimeMs: number): IndexEntry | null => {
  const filePath = path.join(dir, file);

  if (unreadable.get(filePath) === mtimeMs) return null;

  try {
    const content = fs.readFileSync(filePath, 'utf-8');

    if (readAttr(content, 'data-symbol-def')) {
      return {
        file,
        id: file.slice(0, -EXTENSION.length),
        name: readAttr(content, 'data-symbol-name'),
        updatedAt: mtimeMs,
      };
    }
  } catch (error) {
    console.error(`Symbol library: cannot read ${file}`, error);
  }

  unreadable.set(filePath, mtimeMs);

  return null;
};

/** The symbol files of the folder with their modification times; a folder named like one is none */
const listFiles = (dir: string): Map<string, number> => {
  const files = new Map<string, number>();

  fs.readdirSync(dir)
    .filter((file) => file.endsWith(EXTENSION))
    .forEach((file) => {
      try {
        const stat = fs.statSync(path.join(dir, file));

        if (stat.isFile()) files.set(file, stat.mtimeMs);
      } catch {
        // removed by another tab since the folder was listed
      }
    });

  return files;
};

/**
 * The index, made to match the symbol files: they are the truth and index.json a cache of their
 * names. An entry without its file is dropped, a file without an entry gets one, and an entry older
 * than its file is read again. So a missing or broken index, or one that lost the write of another
 * tab writing at the same time (an added, removed or renamed symbol), mends itself.
 */
const readIndex = (dir: string): IndexEntry[] => {
  const files = listFiles(dir);
  let entries: IndexEntry[] = [];
  let isChanged = false;

  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, INDEX_FILE), 'utf-8'));

    if (Array.isArray(parsed)) entries = parsed as IndexEntry[];
    else isChanged = true;
  } catch {
    isChanged = true;
  }

  const result: IndexEntry[] = [];
  const known = new Set<string>();

  entries.forEach((entry) => {
    const mtimeMs = files.get(entry.file);

    known.add(entry.file);

    if (mtimeMs !== undefined && entry.updatedAt >= mtimeMs) {
      result.push(entry);

      return;
    }

    // gone, or written after the index was: the name in the file is the one that counts
    const fresh = mtimeMs === undefined ? null : toEntry(dir, entry.file, mtimeMs);

    isChanged = true;

    if (fresh) result.push({ ...fresh, id: entry.id });
  });
  files.forEach((mtimeMs, file) => {
    if (known.has(file)) return;

    const entry = toEntry(dir, file, mtimeMs);

    if (!entry) return;

    isChanged = true;
    result.push(entry);
  });

  if (isChanged) fs.writeFileSync(path.join(dir, INDEX_FILE), JSON.stringify(result));

  return result;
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
    // the file the entry already has: an index of an earlier build may name another than the id gives
    const file = readIndex(dir).find((item) => item.id === id)?.file ?? getFileName(id);

    // the symbol file first, then the index (§5.9)
    await writeFileAtomic(path.join(dir, file), content);
    await writeIndex(dir, [
      ...readIndex(dir).filter((item) => item.id !== id && item.file !== file),
      // not older than the file, or the next read takes the entry for a stale one
      { file, id, name, updatedAt: Math.max(Date.now(), fs.statSync(path.join(dir, file)).mtimeMs) },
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
