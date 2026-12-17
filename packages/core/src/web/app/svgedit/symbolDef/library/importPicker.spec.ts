const mockIsWeb = jest.fn();
const mockShowOpenDialog = jest.fn();
const mockImportSymbolSources = jest.fn();
const mockFiles: Record<string, string> = {};
const mockDirs: Record<string, string[]> = {};

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/implementations/dialog', () => ({
  showOpenDialog: (...args: any[]) => mockShowOpenDialog(...args),
}));
jest.mock('@core/implementations/fileSystem', () => ({
  isDirectory: (path: string) => path in mockDirs,
  join: (...parts: string[]) => parts.join('/'),
  readdirSync: (path: string) => mockDirs[path],
  readFile: (path: string) => mockFiles[path],
}));
jest.mock('./actions', () => ({
  importSymbolSources: (...args: any[]) => mockImportSymbolSources(...args),
}));
jest.mock('./symbolFile', () => ({ SYMBOL_FILE_EXTENSION: 'bsym' }));

import { importDroppedSymbols, importSymbols } from './importPicker';

interface Source {
  data: ArrayBuffer;
  name: string;
}

/** the sources passed to importSymbolSources, as name → text */
const getImported = (): Record<string, string> =>
  Object.fromEntries(
    (mockImportSymbolSources.mock.calls[0][0] as Source[]).map(({ data, name }) => [
      name,
      new TextDecoder().decode(data),
    ]),
  );

const makeFile = (name: string, content = name, relativePath = ''): File => {
  const file = new File([content], name);

  Object.defineProperty(file, 'webkitRelativePath', { value: relativePath });
  // jsdom's File may lack arrayBuffer
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new TextEncoder().encode(content).buffer,
  });

  return file;
};

describe('test importPicker', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.keys(mockFiles).forEach((key) => delete mockFiles[key]);
    Object.keys(mockDirs).forEach((key) => delete mockDirs[key]);
    mockImportSymbolSources.mockResolvedValue(3);
  });

  describe('desktop', () => {
    beforeEach(() => mockIsWeb.mockReturnValue(false));

    test('asks for files with the symbol filters, or for a folder with folder', async () => {
      mockShowOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] });

      expect(await importSymbols()).toBe(0);
      expect(mockShowOpenDialog).toHaveBeenLastCalledWith({
        filters: [{ extensions: ['bsym', 'zip'], name: expect.any(String) }],
        properties: ['openFile', 'multiSelections'],
      });

      expect(await importSymbols({ folder: true })).toBe(0);
      expect(mockShowOpenDialog).toHaveBeenLastCalledWith({ properties: ['openDirectory'] });
      expect(mockImportSymbolSources).not.toHaveBeenCalled();
    });

    test('returns 0 when nothing is picked', async () => {
      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [] });

      expect(await importSymbols()).toBe(0);
      expect(mockImportSymbolSources).not.toHaveBeenCalled();
    });

    test('passes picked files as they are, whatever their extension, for the content check', async () => {
      mockFiles['/a/one.bsym'] = 'one';
      mockFiles['/a/pack.zip'] = 'zip';
      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/a/one.bsym', '/a/pack.zip'] });

      expect(await importSymbols()).toBe(3);
      expect(getImported()).toEqual({ '/a/one.bsym': 'one', '/a/pack.zip': 'zip' });
    });

    test('reads a string or a Buffer from the file system into the bytes', async () => {
      mockFiles['/a/text.bsym'] = 'text';
      (mockFiles as Record<string, unknown>)['/a/buffer.bsym'] = Buffer.from('xxbufferxx').subarray(2, 8);
      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/a/text.bsym', '/a/buffer.bsym'] });

      await importSymbols();

      expect(getImported()).toEqual({ '/a/buffer.bsym': 'buffer', '/a/text.bsym': 'text' });
    });

    test('expands a folder into its symbol files and zips at any depth and skips other files, like the web picker', async () => {
      mockDirs['/lib'] = ['one.bsym', 'notes.txt', 'nested', 'Upper.BSYM', 'pack.zip'];
      mockDirs['/lib/nested'] = ['two.bsym', 'deeper'];
      mockDirs['/lib/nested/deeper'] = ['three.bsym'];
      mockFiles['/lib/one.bsym'] = '1';
      mockFiles['/lib/Upper.BSYM'] = 'U';
      mockFiles['/lib/nested/two.bsym'] = '2';
      mockFiles['/lib/nested/deeper/three.bsym'] = '3';
      mockFiles['/lib/pack.zip'] = 'Z';
      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/lib'] });

      await importSymbols({ folder: true });

      expect(getImported()).toEqual({
        '/lib/nested/deeper/three.bsym': '3',
        '/lib/nested/two.bsym': '2',
        '/lib/one.bsym': '1',
        '/lib/pack.zip': 'Z',
        '/lib/Upper.BSYM': 'U',
      });
    });

    test('passes an empty list for a folder without symbol files, so the import reports none found', async () => {
      mockDirs['/empty'] = ['readme.txt'];
      mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: ['/empty'] });

      await importSymbols({ folder: true });

      expect(mockImportSymbolSources).toHaveBeenCalledWith([]);
    });
  });

  describe('web picker', () => {
    let pickedFiles: File[] | null;
    let pickedInput: HTMLInputElement | null;
    let cancel = false;

    beforeEach(() => {
      mockIsWeb.mockReturnValue(true);
      pickedFiles = [];
      pickedInput = null;
      cancel = false;
      jest.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
        pickedInput = this;

        if (cancel) {
          this.oncancel?.(new Event('cancel'));

          return;
        }

        Object.defineProperty(this, 'files', { value: pickedFiles });
        this.onchange?.(new Event('change'));
      });
    });

    afterEach(() => jest.restoreAllMocks());

    test('opens a file picker for symbol files and zips', async () => {
      pickedFiles = [makeFile('a.bsym'), makeFile('b.zip')];

      expect(await importSymbols()).toBe(3);
      expect(pickedInput!.type).toBe('file');
      expect(pickedInput!.multiple).toBe(true);
      expect(pickedInput!.accept).toBe('.bsym,.zip');
      expect(pickedInput!.hasAttribute('webkitdirectory')).toBe(false);
      expect(getImported()).toEqual({ 'a.bsym': 'a.bsym', 'b.zip': 'b.zip' });
    });

    test('opens a folder picker with folder, keeps symbol files and zips and names them by their path', async () => {
      pickedFiles = [
        makeFile('a.bsym', 'A', 'lib/a.bsym'),
        makeFile('B.ZIP', 'B', 'lib/sub/B.ZIP'),
        makeFile('notes.txt', 'N', 'lib/notes.txt'),
      ];

      await importSymbols({ folder: true });

      expect(pickedInput!.hasAttribute('webkitdirectory')).toBe(true);
      expect(getImported()).toEqual({ 'lib/a.bsym': 'A', 'lib/sub/B.ZIP': 'B' });
    });

    test('returns 0 without importing when the picker is cancelled', async () => {
      cancel = true;

      expect(await importSymbols()).toBe(0);
      expect(mockImportSymbolSources).not.toHaveBeenCalled();
    });

    test('returns 0 without importing when no file is picked', async () => {
      expect(await importSymbols({ folder: true })).toBe(0);
      expect(mockImportSymbolSources).not.toHaveBeenCalled();
      expect(mockShowOpenDialog).not.toHaveBeenCalled();
    });

    test('passes an empty list when a picked folder has no symbol files', async () => {
      pickedFiles = [makeFile('notes.txt', 'N', 'lib/notes.txt')];

      await importSymbols({ folder: true });

      expect(mockImportSymbolSources).toHaveBeenCalledWith([]);
    });
  });

  describe('importDroppedSymbols', () => {
    const fileEntry = (file: File) => ({ file: (resolve: (f: File) => void) => resolve(file), isFile: true });
    const dirEntry = (batches: unknown[][]) => ({
      createReader: () => {
        const queue = [...batches, []];

        return { readEntries: (resolve: (entries: unknown[]) => void) => resolve(queue.shift()!) };
      },
      isFile: false,
    });
    const brokenFileEntry = () => ({ file: (_: unknown, reject: () => void) => reject(), isFile: true });

    test('reads dropped entries, folders at any depth and in batches', async () => {
      const nested = dirEntry([[fileEntry(makeFile('deep.bsym'))]]);
      const folder = dirEntry([
        [fileEntry(makeFile('one.bsym')), fileEntry(makeFile('skip.png'))],
        [nested, brokenFileEntry()],
      ]);
      const dataTransfer = {
        files: [],
        items: [{ webkitGetAsEntry: () => folder }, { webkitGetAsEntry: () => fileEntry(makeFile('pack.zip')) }],
      } as unknown as DataTransfer;

      expect(await importDroppedSymbols(dataTransfer)).toBe(3);
      expect(getImported()).toEqual({ 'deep.bsym': 'deep.bsym', 'one.bsym': 'one.bsym', 'pack.zip': 'pack.zip' });
    });

    test('reads ordinary file items alongside a dropped directory with entries', async () => {
      const folder = dirEntry([[fileEntry(makeFile('nested.bsym'))]]);
      const loose = makeFile('loose.bsym');

      await importDroppedSymbols({
        files: [loose],
        items: [{ webkitGetAsEntry: () => folder }, { getAsFile: () => loose, webkitGetAsEntry: () => null }],
      } as unknown as DataTransfer);
      expect(getImported()).toEqual({ 'loose.bsym': 'loose.bsym', 'nested.bsym': 'nested.bsym' });
    });

    test('falls back to the dropped files when entries are not available', async () => {
      const dataTransfer = {
        files: [makeFile('a.bsym'), makeFile('b.txt')],
        items: [{}, { webkitGetAsEntry: () => null }],
      } as unknown as DataTransfer;

      await importDroppedSymbols(dataTransfer);

      expect(getImported()).toEqual({ 'a.bsym': 'a.bsym' });
    });
  });
});
