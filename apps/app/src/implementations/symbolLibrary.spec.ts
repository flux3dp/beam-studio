/**
 * The desktop symbol library (docs/prd/symbol.md §5.9) against a real temporary userData folder:
 * the files and index.json on disk are what the behaviour is about, so fs is not faked. Electron's
 * app path and the communicator are.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import { TabEvents } from '@core/app/constants/ipcEvents';

let mockUserData = '';

jest.mock('@electron/remote', () => ({ app: { getPath: () => mockUserData } }));

const mockSend = jest.fn();
const mockOn = jest.fn();

jest.mock('@core/implementations/communicator', () => ({
  on: (...args: any[]) => mockOn(...args),
  send: (...args: any[]) => mockSend(...args),
}));

const mockRenameSymbolFile = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/library/symbolFile', () => ({
  renameSymbolFile: (...args: any[]) => mockRenameSymbolFile(...args),
}));

const symbolFile = (id: string, name: string, thumbnail = `thumb-${id}`) =>
  `<svg data-symbol-file-version="1"><metadata><thumbnail>${thumbnail}</thumbnail></metadata>` +
  `<defs><symbol id="s" data-symbol-def="${id}" data-symbol-name="${name}" data-symbol-version="1"/></defs></svg>`;

// the communicator listener is registered on import, so capture it before clearAllMocks runs
import symbolLibrary from './symbolLibrary';

const otherTabHandler = mockOn.mock.calls.find(([event]) => event === TabEvents.SymbolLibraryChanged)?.[1];

const getDir = () => path.join(mockUserData, 'symbol-library');
const readIndexFile = () => JSON.parse(fs.readFileSync(path.join(getDir(), 'index.json'), 'utf-8'));

describe('desktop symbolLibrary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'symbol-library-spec-'));
    mockRenameSymbolFile.mockImplementation((content: string, name: string) =>
      content.replace(/data-symbol-name="[^"]*"/, `data-symbol-name="${name}"`),
    );
  });

  afterEach(() => {
    fs.rmSync(mockUserData, { force: true, recursive: true });
  });

  test('creates the folder and lists nothing when it is empty', async () => {
    expect(await symbolLibrary.list()).toEqual([]);
    expect(fs.existsSync(getDir())).toBe(true);
  });

  test('put writes the symbol file and the index, then get and list read them back', async () => {
    const content = symbolFile('id-1', 'Badge');

    await symbolLibrary.put({ content, id: 'id-1', name: 'Badge', thumbnail: 'thumb-id-1' });

    expect(fs.readFileSync(path.join(getDir(), 'id-1.bsym'), 'utf-8')).toBe(content);
    expect(readIndexFile()).toEqual([{ file: 'id-1.bsym', id: 'id-1', name: 'Badge', updatedAt: expect.any(Number) }]);
    expect(await symbolLibrary.get('id-1')).toBe(content);
    expect(await symbolLibrary.get('missing')).toBeNull();
    expect(await symbolLibrary.list()).toEqual([
      { id: 'id-1', name: 'Badge', thumbnail: 'thumb-id-1', updatedAt: expect.any(Number) },
    ]);
  });

  test('put replaces the entry of an existing id instead of adding another', async () => {
    await symbolLibrary.put({ content: symbolFile('id-1', 'Old'), id: 'id-1', name: 'Old', thumbnail: '' });
    await symbolLibrary.put({ content: symbolFile('id-1', 'New'), id: 'id-1', name: 'New', thumbnail: '' });

    expect(await symbolLibrary.list()).toEqual([expect.objectContaining({ id: 'id-1', name: 'New' })]);
  });

  test('put turns an id into a file name the file system accepts', async () => {
    await symbolLibrary.put({ content: symbolFile('a/b:c', 'Odd'), id: 'a/b:c', name: 'Odd', thumbnail: '' });

    expect(fs.existsSync(path.join(getDir(), 'a_b_c.bsym'))).toBe(true);
    expect(await symbolLibrary.get('a/b:c')).toBe(symbolFile('a/b:c', 'Odd'));
  });

  test('remove deletes the file and the entry; an unknown id does nothing', async () => {
    await symbolLibrary.put({ content: symbolFile('id-1', 'A'), id: 'id-1', name: 'A', thumbnail: '' });
    await symbolLibrary.put({ content: symbolFile('id-2', 'B'), id: 'id-2', name: 'B', thumbnail: '' });
    mockSend.mockClear();

    await symbolLibrary.remove('unknown');
    expect(mockSend).not.toHaveBeenCalled();

    await symbolLibrary.remove('id-1');

    expect(fs.existsSync(path.join(getDir(), 'id-1.bsym'))).toBe(false);
    expect((await symbolLibrary.list()).map(({ id }) => id)).toEqual(['id-2']);
    expect(mockSend).toHaveBeenCalledWith(TabEvents.SymbolLibraryChanged, ['id-1']);
  });

  test('rename rewrites the file and the index under the same id', async () => {
    await symbolLibrary.put({ content: symbolFile('id-1', 'Old'), id: 'id-1', name: 'Old', thumbnail: '' });

    await symbolLibrary.rename('id-1', 'New');

    expect(mockRenameSymbolFile).toHaveBeenCalledWith(symbolFile('id-1', 'Old'), 'New');
    expect(await symbolLibrary.get('id-1')).toBe(symbolFile('id-1', 'New'));
    expect(await symbolLibrary.list()).toEqual([expect.objectContaining({ id: 'id-1', name: 'New' })]);
  });

  test('rename of an id that is not in the library does nothing', async () => {
    await symbolLibrary.rename('missing', 'New');

    expect(mockRenameSymbolFile).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  });

  // the id of an entry is its file name: the id inside the file is that of the definition the symbol
  // was made from, which two library symbols can share and `put` never used
  describe('index rebuild', () => {
    const writeSymbolFiles = () => {
      fs.mkdirSync(getDir(), { recursive: true });
      fs.writeFileSync(path.join(getDir(), 'one.bsym'), symbolFile('def-x', 'A &amp; B', 'thumb-one'));
      fs.writeFileSync(path.join(getDir(), 'two.bsym'), symbolFile('def-x', 'Two', 'thumb-two'));
      // not a symbol file, or a symbol file without an id: both skipped
      fs.writeFileSync(path.join(getDir(), 'notes.txt'), symbolFile('id-3', 'Text'));
      fs.writeFileSync(path.join(getDir(), 'broken.bsym'), '<svg/>');
    };

    const listSorted = async () => (await symbolLibrary.list()).sort((a, b) => a.id.localeCompare(b.id));

    test('rebuilds from the files when index.json is missing', async () => {
      writeSymbolFiles();

      expect(await listSorted()).toEqual([
        { id: 'one', name: 'A & B', thumbnail: 'thumb-one', updatedAt: expect.any(Number) },
        { id: 'two', name: 'Two', thumbnail: 'thumb-two', updatedAt: expect.any(Number) },
      ]);
      expect(readIndexFile()).toHaveLength(2);
    });

    test('a symbol keeps its library id through a rebuild', async () => {
      await symbolLibrary.put({ content: symbolFile('def-x', 'A'), id: 'lib-1', name: 'A', thumbnail: '' });
      await symbolLibrary.put({ content: symbolFile('def-x', 'B'), id: 'lib-2', name: 'B', thumbnail: '' });
      fs.rmSync(path.join(getDir(), 'index.json'));

      expect((await listSorted()).map(({ id, name }) => [id, name])).toEqual([
        ['lib-1', 'A'],
        ['lib-2', 'B'],
      ]);
      expect(await symbolLibrary.get('lib-2')).toBe(symbolFile('def-x', 'B'));
    });

    test('rebuilds when index.json is not valid JSON', async () => {
      writeSymbolFiles();
      fs.writeFileSync(path.join(getDir(), 'index.json'), '{not json');

      expect((await listSorted()).map(({ id }) => id)).toEqual(['one', 'two']);
      expect(readIndexFile()).toHaveLength(2);
    });

    test('rebuilds when index.json is not a list', async () => {
      writeSymbolFiles();
      fs.writeFileSync(path.join(getDir(), 'index.json'), JSON.stringify({ file: 'one.bsym' }));

      expect((await listSorted()).map(({ id }) => id)).toEqual(['one', 'two']);
    });

    test('rebuilds when index.json names a file that no longer exists', async () => {
      writeSymbolFiles();
      fs.writeFileSync(
        path.join(getDir(), 'index.json'),
        JSON.stringify([{ file: 'gone.bsym', id: 'gone', name: 'Gone', updatedAt: 1 }]),
      );

      expect((await listSorted()).map(({ id }) => id)).toEqual(['one', 'two']);
      expect(await symbolLibrary.get('gone')).toBeNull();
    });

    test('keeps the entries of a valid index.json and adds the files it lacks', async () => {
      const later = Date.now() + 60_000;

      writeSymbolFiles();
      fs.writeFileSync(
        path.join(getDir(), 'index.json'),
        JSON.stringify([{ file: 'two.bsym', id: 'two', name: 'Cached name', updatedAt: later }]),
      );

      // what another tab wrote while this one was writing the index: found again
      expect(await listSorted()).toEqual([
        { id: 'one', name: 'A & B', thumbnail: 'thumb-one', updatedAt: expect.any(Number) },
        { id: 'two', name: 'Cached name', thumbnail: 'thumb-two', updatedAt: later },
      ]);
      expect(readIndexFile()).toHaveLength(2);
    });

    test('reads the name again when the file is newer than its entry', async () => {
      await symbolLibrary.put({ content: symbolFile('def-x', 'Old'), id: 'lib-1', name: 'Old', thumbnail: '' });

      const staleIndex = fs.readFileSync(path.join(getDir(), 'index.json'), 'utf-8');

      await symbolLibrary.rename('lib-1', 'New');
      // another tab read the index before the rename and wrote it after
      fs.utimesSync(path.join(getDir(), 'lib-1.bsym'), new Date(), new Date(Date.now() + 5000));
      fs.writeFileSync(path.join(getDir(), 'index.json'), staleIndex);

      expect(await symbolLibrary.list()).toEqual([expect.objectContaining({ id: 'lib-1', name: 'New' })]);
      expect(readIndexFile()).toEqual([expect.objectContaining({ id: 'lib-1', name: 'New' })]);
    });

    test('reads a symbol file with single quoted attributes', async () => {
      fs.mkdirSync(getDir(), { recursive: true });
      fs.writeFileSync(
        path.join(getDir(), 'quoted.bsym'),
        "<svg data-symbol-file-version='1'><defs><symbol data-symbol-def='d' data-symbol-name='Quoted'/></defs></svg>",
      );

      expect(await symbolLibrary.list()).toEqual([expect.objectContaining({ id: 'quoted', name: 'Quoted' })]);
    });

    test('a folder named like a symbol file and an unreadable file do not break the library', async () => {
      writeSymbolFiles();
      fs.mkdirSync(path.join(getDir(), 'folder.bsym'));

      expect((await listSorted()).map(({ id }) => id)).toEqual(['one', 'two']);

      // the broken file is not read again until it changes
      const readSpy = jest.spyOn(fs, 'readFileSync');

      await symbolLibrary.get('one');
      expect(readSpy.mock.calls.filter(([file]) => String(file).endsWith('broken.bsym'))).toHaveLength(0);
      readSpy.mockRestore();
    });

    test('put keeps the file of an entry whose id is not its file name', async () => {
      fs.mkdirSync(getDir(), { recursive: true });
      fs.writeFileSync(path.join(getDir(), 'uuid-1.bsym'), symbolFile('def-x', 'A'));
      fs.writeFileSync(
        path.join(getDir(), 'index.json'),
        JSON.stringify([{ file: 'uuid-1.bsym', id: 'def-x', name: 'A', updatedAt: Date.now() + 60_000 }]),
      );

      await symbolLibrary.rename('def-x', 'B');

      expect(fs.readdirSync(getDir()).filter((file) => file.endsWith('.bsym'))).toEqual(['uuid-1.bsym']);
      expect(await symbolLibrary.list()).toEqual([expect.objectContaining({ id: 'def-x', name: 'B' })]);
    });

    test('leaves index.json alone when it matches the files', async () => {
      await symbolLibrary.put({ content: symbolFile('def-x', 'A'), id: 'lib-1', name: 'A', thumbnail: '' });

      const writeSpy = jest.spyOn(fs, 'writeFileSync');

      await symbolLibrary.list();
      expect(writeSpy).not.toHaveBeenCalled();
      writeSpy.mockRestore();
    });
  });

  describe('change notification', () => {
    test('put notifies subscribers in this tab and the other tabs', async () => {
      const onChange = jest.fn();
      const unsubscribe = symbolLibrary.subscribe(onChange);

      await symbolLibrary.put({ content: symbolFile('id-1', 'A'), id: 'id-1', name: 'A', thumbnail: '' });

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(mockSend).toHaveBeenCalledWith(TabEvents.SymbolLibraryChanged, ['id-1']);
      unsubscribe();
    });

    test('a change broadcast from another tab notifies subscribers without broadcasting again', () => {
      const onChange = jest.fn();
      const unsubscribe = symbolLibrary.subscribe(onChange);

      expect(otherTabHandler).toEqual(expect.any(Function));
      otherTabHandler();

      expect(onChange).toHaveBeenCalledTimes(1);
      expect(mockSend).not.toHaveBeenCalled();
      unsubscribe();
    });

    test('unsubscribe stops the notifications', async () => {
      const onChange = jest.fn();

      symbolLibrary.subscribe(onChange)();
      await symbolLibrary.put({ content: symbolFile('id-1', 'A'), id: 'id-1', name: 'A', thumbnail: '' });
      otherTabHandler();

      expect(onChange).not.toHaveBeenCalled();
    });
  });
});
