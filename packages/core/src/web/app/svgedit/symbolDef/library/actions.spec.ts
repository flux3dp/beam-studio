import JSZip from 'jszip';
import { sprintf } from 'sprintf-js';

import i18n from '@core/helpers/i18n';

const mockList = jest.fn();
const mockRename = jest.fn();
const mockGet = jest.fn();
const mockSave = jest.fn();
const mockPut = jest.fn();
const mockPopUp = jest.fn();
const mockOpenMessage = jest.fn();

jest.mock('@core/implementations/symbolLibrary', () => ({
  get: (id: string) => mockGet(id),
  list: (...args: any[]) => mockList(...args),
  put: (...args: any[]) => mockPut(...args),
  rename: (...args: any[]) => mockRename(...args),
}));
jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUp(...args),
}));
jest.mock('@core/app/actions/message-caller', () => ({
  MessageLevel: { SUCCESS: 'success' },
  openMessage: (...args: any[]) => mockOpenMessage(...args),
}));
jest.mock('@core/app/svgedit/history/history', () => ({}));
jest.mock('@core/app/svgedit/history/undoManager', () => ({}));
jest.mock('@core/app/svgedit/selection', () => ({}));
jest.mock('@core/helpers/svg-editor-helper', () => ({ getSVGAsync: jest.fn() }));
jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (content: () => Promise<Blob>) => mockSave(content),
}));
jest.mock('../fileSymbols', () => ({}));
jest.mock('./addToDocument', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/workarea', () => ({ model: 'fbm1' }));

import { addFileSymbolToLibrary, exportSymbols, importSymbolSources, renameLibrarySymbol } from './actions';
import * as symbolFile from './symbolFile';

const makeFile = (name: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" data-symbol-file-version="1"><defs><symbol data-symbol-def="d" data-symbol-name="${name}"><g data-symbol-layer="Cut"><rect /></g></symbol></defs></svg>`;

const toBuffer = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

describe('test importSymbolSources', () => {
  beforeAll(() => {
    // the whitelist itself is covered by symbolFile.spec
    window.svgedit.sanitize = { sanitizeSvg: jest.fn() };
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockList.mockResolvedValue([{ id: 'x', name: 'Badge', thumbnail: '', updatedAt: 0 }]);
    mockPut.mockResolvedValue(undefined);
  });

  test('renaming reuses the current entry and disambiguates conflicting library names', async () => {
    mockList.mockResolvedValue([
      { id: 'x', name: 'Badge' },
      { id: 'y', name: 'Badge 2' },
    ]);
    await renameLibrarySymbol('y', '  Badge ');
    expect(mockRename).toHaveBeenCalledWith('y', 'Badge 2');
    await renameLibrarySymbol('x', 'Badge');
    expect(mockRename).toHaveBeenCalledWith('x', 'Badge');
  });

  test('reports a storage quota failure when adding an existing symbol to the library', async () => {
    const serialize = jest.spyOn(symbolFile, 'serializeFileSymbol').mockResolvedValueOnce({
      content: makeFile('Mark'),
      id: 'd',
      name: 'Mark',
      thumbnail: '',
    });

    mockPut.mockRejectedValueOnce(new Error('Disk <full>'));
    try {
      await expect(addFileSymbolToLibrary('d')).resolves.toBe(false);
      expect(mockOpenMessage).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledWith({
        message: sprintf(i18n.lang.symbol.library_write_failed, 'Disk &lt;full&gt;'),
      });
    } finally {
      serialize.mockRestore();
    }
  });

  test('unnamed symbols use the leaf filename for both the tile and the stored definition', async () => {
    const count = await importSymbolSources([{ data: toBuffer(makeFile('  ')), name: 'folder/Badge.BSYM' }]);

    expect(count).toBe(1);
    expect(mockPut.mock.calls[0][0].name).toBe('Badge 2');
    expect(symbolFile.parseSymbolFile(mockPut.mock.calls[0][0].content)?.name).toBe('Badge 2');
  });

  test('imports symbol files and suffixes taken names', async () => {
    const count = await importSymbolSources([
      { data: toBuffer(makeFile('Badge')), name: 'a.bsym' },
      { data: toBuffer(makeFile('Logo')), name: 'b.bsym' },
    ]);

    expect(count).toBe(2);
    expect(mockPut.mock.calls.map(([item]) => item.name)).toEqual(['Badge 2', 'Logo']);
    expect(mockPut.mock.calls[0][0].content).toContain('data-symbol-name="Badge 2"');
    expect(mockOpenMessage).toHaveBeenCalledTimes(1);
  });

  test('reads the symbol files of a zip and lists the broken ones', async () => {
    const zip = new JSZip();

    zip.file('inner/one.bsym', makeFile('One'));
    zip.file('broken.bsym', 'nope');
    zip.file('readme.txt', 'ignored');

    const data = await zip.generateAsync({ type: 'arraybuffer' });
    const count = await importSymbolSources([{ data, name: 'pack.zip' }]);

    expect(count).toBe(1);
    expect(mockPut).toHaveBeenCalledWith(expect.objectContaining({ name: 'One' }));
    expect(mockPopUp).toHaveBeenCalledWith({ message: expect.stringContaining('pack.zip/broken.bsym') });
  });

  test('keeps extracting valid symbols after a damaged entry in the same archive', async () => {
    const zip = new JSZip();

    zip.file('broken.bsym', 'unreadable');
    zip.file('valid.bsym', makeFile('Valid'));

    const data = await zip.generateAsync({ type: 'arraybuffer' });
    const load = jest.spyOn(JSZip, 'loadAsync').mockResolvedValueOnce(zip);

    jest.spyOn(zip.file('broken.bsym')!, 'async').mockRejectedValueOnce(new Error('Inflate failed'));
    try {
      expect(await importSymbolSources([{ data, name: 'pack.zip' }])).toBe(1);
      expect(mockPut).toHaveBeenCalledWith(expect.objectContaining({ name: 'Valid' }));
      expect(mockPopUp).toHaveBeenCalledWith({ message: expect.stringContaining('pack.zip/broken.bsym') });
    } finally {
      load.mockRestore();
    }
  });

  test('a damaged selection cannot silently turn a multi-symbol export into one file', async () => {
    mockGet.mockResolvedValueOnce(makeFile('Mark')).mockResolvedValueOnce('<svg/>');
    await exportSymbols([
      { id: 'first', kind: 'library' },
      { id: 'damaged', kind: 'library' },
    ]);

    expect(mockSave).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledWith({ message: i18n.lang.symbol.invalid_file });
  });

  test('an exported zip preserves both case-only names when unpacked on a case-insensitive filesystem', async () => {
    mockGet.mockImplementation(async (id: string) => makeFile(id));
    await exportSymbols([
      { id: 'Mark', kind: 'library' },
      { id: 'mark', kind: 'library' },
    ]);

    const result = await JSZip.loadAsync(await mockSave.mock.calls[0][0]());

    expect(Object.keys(result.files)).toEqual(['Mark.bsym', 'mark 2.bsym']);
    expect(await result.file('mark 2.bsym')!.async('string')).toContain('data-symbol-name="mark"');
  });

  test('reports when nothing is found', async () => {
    const zip = new JSZip();

    zip.file('readme.txt', 'ignored');

    const count = await importSymbolSources([
      { data: await zip.generateAsync({ type: 'arraybuffer' }), name: 'z.zip' },
    ]);

    expect(count).toBe(0);
    expect(mockPut).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledTimes(1);
  });

  describe('import error reporting', () => {
    test('lists damaged and unsupported files and still imports the rest', async () => {
      const unsupported = makeFile('Future').replace('data-symbol-file-version="1"', 'data-symbol-file-version="2"');
      const count = await importSymbolSources([
        { data: toBuffer(makeFile('Good')), name: 'good.bsym' },
        { data: toBuffer('<svg><unclosed'), name: 'damaged.bsym' },
        { data: toBuffer(unsupported), name: 'future.bsym' },
        { data: toBuffer('<svg xmlns="http://www.w3.org/2000/svg" />'), name: 'plain.bsym' },
      ]);

      expect(count).toBe(1);
      expect(mockPut).toHaveBeenCalledTimes(1);
      expect(mockPut).toHaveBeenCalledWith(expect.objectContaining({ id: 'mock-uuid-v4', name: 'Good' }));
      expect(mockPopUp).toHaveBeenCalledWith({
        message: sprintf(i18n.lang.symbol.import_failed, 1, 'damaged.bsym\nfuture.bsym\nplain.bsym'),
      });
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    test('lists a zip that cannot be opened', async () => {
      // a zip header with nothing valid after it
      const data = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]).buffer;
      const count = await importSymbolSources([
        { data, name: 'broken.zip' },
        { data: toBuffer(makeFile('Good')), name: 'good.bsym' },
      ]);

      expect(count).toBe(1);
      expect(mockPopUp).toHaveBeenCalledWith({ message: sprintf(i18n.lang.symbol.import_failed, 1, 'broken.zip') });
    });

    test('reports the failures with a count of zero when nothing could be imported', async () => {
      const count = await importSymbolSources([{ data: toBuffer('nope'), name: 'bad.bsym' }]);

      expect(count).toBe(0);
      expect(mockPut).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledWith({ message: sprintf(i18n.lang.symbol.import_failed, 0, 'bad.bsym') });
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    test('says no symbols were found for a zip without symbol files', async () => {
      const zip = new JSZip();

      zip.file('readme.txt', 'ignored');
      zip.folder('empty');

      const count = await importSymbolSources([
        { data: await zip.generateAsync({ type: 'arraybuffer' }), name: 'z.zip' },
      ]);

      expect(count).toBe(0);
      expect(mockList).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledWith({ message: i18n.lang.symbol.import_none_found });
    });

    test('says no symbols were found for a folder without symbol files', async () => {
      // the pickers pass a folder as its symbol files, so an empty folder arrives as no sources
      const count = await importSymbolSources([]);

      expect(count).toBe(0);
      expect(mockPut).not.toHaveBeenCalled();
      expect(mockPopUp).toHaveBeenCalledWith({ message: i18n.lang.symbol.import_none_found });
    });

    test('reports success with the count when every file imports', async () => {
      await importSymbolSources([{ data: toBuffer(makeFile('One')), name: 'one.bsym' }]);

      expect(mockPopUp).not.toHaveBeenCalled();
      expect(mockOpenMessage).toHaveBeenCalledWith(
        expect.objectContaining({ content: sprintf(i18n.lang.symbol.imported, 1) }),
      );
    });

    test('suffixes names that collide within one import', async () => {
      await importSymbolSources([
        { data: toBuffer(makeFile('Logo')), name: 'a.bsym' },
        { data: toBuffer(makeFile('Logo')), name: 'b.bsym' },
        { data: toBuffer(makeFile('Logo')), name: 'c.bsym' },
      ]);

      expect(mockPut.mock.calls.map(([item]) => item.name)).toEqual(['Logo', 'Logo 2', 'Logo 3']);
    });
  });
});
