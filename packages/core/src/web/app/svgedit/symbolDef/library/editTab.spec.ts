import i18n from '@core/helpers/i18n';

const mockPopUpError = jest.fn();
const mockGetCurrentId = jest.fn();
const mockCloseTab = jest.fn();
const mockSetHasUnsavedChanges = jest.fn();
const mockIsWeb = jest.fn();
const mockGet = jest.fn();
const mockPut = jest.fn();
const mockList = jest.fn();
const mockEnterSymbolEditMode = jest.fn();
const mockAddSymbolFileToDocument = jest.fn();
const mockParseSymbolFile = jest.fn();
const mockRenameSymbolFile = jest.fn();
const mockSerializeFileSymbol = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({ popUpError: (...args: any[]) => mockPopUpError(...args) }));
jest.mock('@core/app/actions/tabController', () => ({
  closeTab: (...args: any[]) => mockCloseTab(...args),
  getCurrentId: (...args: any[]) => mockGetCurrentId(...args),
}));
jest.mock('@core/app/svgedit/currentFileManager', () => ({
  setHasUnsavedChanges: (...args: any[]) => mockSetHasUnsavedChanges(...args),
}));
jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/implementations/symbolLibrary', () => ({
  get: (...args: any[]) => mockGet(...args),
  list: (...args: any[]) => mockList(...args),
  put: (...args: any[]) => mockPut(...args),
}));
jest.mock('../editMode/session', () => ({
  enterSymbolEditMode: (...args: any[]) => mockEnterSymbolEditMode(...args),
}));
jest.mock('./addToDocument', () => ({
  addSymbolFileToDocument: (...args: any[]) => mockAddSymbolFileToDocument(...args),
}));
jest.mock('./symbolFile', () => ({
  parseSymbolFile: (...args: any[]) => mockParseSymbolFile(...args),
  renameSymbolFile: (...args: any[]) => mockRenameSymbolFile(...args),
  serializeFileSymbol: (...args: any[]) => mockSerializeFileSymbol(...args),
}));

import { enterLibrarySymbolEdit, openLibrarySymbolEditor } from './editTab';

describe('test editTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsWeb.mockReturnValue(false);
    mockList.mockResolvedValue([{ id: 'lib-1', name: 'Badge' }]);
  });

  afterEach(() => jest.restoreAllMocks());

  describe('openLibrarySymbolEditor', () => {
    test('opens a new browser page with the library id in the URL on web', async () => {
      mockIsWeb.mockReturnValue(true);

      const openSpy = jest.spyOn(window, 'open').mockReturnValue(null);

      await openLibrarySymbolEditor('lib id/1');

      expect(openSpy).toHaveBeenCalledWith(`${window.location.pathname}#/studio/beambox?symbolLibraryId=lib%20id%2F1`);
    });

    // The desktop path (setFileInAnotherTab) is loaded with a dynamic import(), which ts-jest keeps
    // as import() under module nodenext; Jest cannot run it without --experimental-vm-modules.
  });

  describe('enterLibrarySymbolEdit', () => {
    const parsed = { name: 'Badge' };

    /** enters the edit mode and returns its onEnd callback */
    const enter = async () => {
      mockGet.mockResolvedValue('<svg>content</svg>');
      mockParseSymbolFile.mockReturnValue(parsed);
      mockAddSymbolFileToDocument.mockResolvedValue({ cmd: {}, defId: 'def-1' });
      mockEnterSymbolEditMode.mockReturnValue(true);

      expect(await enterLibrarySymbolEdit('lib-1')).toBe(true);

      return mockEnterSymbolEditMode.mock.calls[0][2].onEnd as (applied: boolean) => Promise<boolean>;
    };

    test('shows an error when the library has no such symbol', async () => {
      mockGet.mockResolvedValue(null);

      expect(await enterLibrarySymbolEdit('lib-1')).toBe(false);
      expect(mockPopUpError).toHaveBeenCalledWith({ message: i18n.lang.symbol.invalid_file });
      expect(mockParseSymbolFile).not.toHaveBeenCalled();
      expect(mockEnterSymbolEditMode).not.toHaveBeenCalled();
    });

    test('shows an error when the library file cannot be read', async () => {
      mockGet.mockResolvedValue('broken');
      mockParseSymbolFile.mockReturnValue(null);

      expect(await enterLibrarySymbolEdit('lib-1')).toBe(false);
      expect(mockPopUpError).toHaveBeenCalledWith({ message: i18n.lang.symbol.invalid_file });
      expect(mockAddSymbolFileToDocument).not.toHaveBeenCalled();
    });

    test('stops when the symbol cannot be added to the document', async () => {
      mockGet.mockResolvedValue('content');
      mockParseSymbolFile.mockReturnValue(parsed);
      mockAddSymbolFileToDocument.mockResolvedValue(null);

      expect(await enterLibrarySymbolEdit('lib-1')).toBe(false);
      expect(mockEnterSymbolEditMode).not.toHaveBeenCalled();
    });

    test('lays the symbol out with its own layers, marks the document clean and enters the library edit', async () => {
      await enter();

      expect(mockGet).toHaveBeenCalledWith('lib-1');
      expect(mockAddSymbolFileToDocument).toHaveBeenCalledWith(parsed, { adoptLayers: true });
      expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
      expect(mockEnterSymbolEditMode).toHaveBeenCalledWith('def-1', undefined, {
        library: true,
        onEnd: expect.any(Function),
      });
    });

    test('returns false when the edit mode does not start', async () => {
      mockGet.mockResolvedValue('content');
      mockParseSymbolFile.mockReturnValue(parsed);
      mockAddSymbolFileToDocument.mockResolvedValue({ cmd: {}, defId: 'def-1' });
      mockEnterSymbolEditMode.mockReturnValue(false);

      expect(await enterLibrarySymbolEdit('lib-1')).toBe(false);
    });

    test('apply writes the edited symbol back under the library id and closes the desktop tab', async () => {
      const onEnd = await enter();

      mockSerializeFileSymbol.mockResolvedValue({ content: 'edited', id: 'def-1', name: 'Badge', thumbnail: 'thumb' });
      mockGetCurrentId.mockReturnValue(7);
      mockSetHasUnsavedChanges.mockClear();

      await onEnd(true);

      expect(mockSerializeFileSymbol).toHaveBeenCalledWith('def-1');
      expect(mockRenameSymbolFile).not.toHaveBeenCalled();
      expect(mockPut).toHaveBeenCalledWith({ content: 'edited', id: 'lib-1', name: 'Badge', thumbnail: 'thumb' });
      expect(mockSetHasUnsavedChanges).toHaveBeenCalledWith(false);
      expect(mockCloseTab).toHaveBeenCalledWith(7);
      expect(mockPut.mock.invocationCallOrder[0]).toBeLessThan(mockCloseTab.mock.invocationCallOrder[0]);
    });

    test('apply keeps the library name when the document gave the symbol another one', async () => {
      const onEnd = await enter();

      mockSerializeFileSymbol.mockResolvedValue({ content: 'edited', id: 'def-1', name: 'Badge 2', thumbnail: 't' });
      mockRenameSymbolFile.mockReturnValue('renamed');

      await onEnd(true);

      expect(mockRenameSymbolFile).toHaveBeenCalledWith('edited', 'Badge');
      expect(mockPut).toHaveBeenCalledWith({ content: 'renamed', id: 'lib-1', name: 'Badge', thumbnail: 't' });
    });

    test('apply writes under the name the library has now, when it was renamed in another tab meanwhile', async () => {
      const onEnd = await enter();

      mockList.mockResolvedValue([{ id: 'lib-1', name: 'Medal' }]);
      mockSerializeFileSymbol.mockResolvedValue({ content: 'edited', id: 'def-1', name: 'Badge', thumbnail: 't' });
      mockRenameSymbolFile.mockReturnValue('renamed');

      await onEnd(true);

      expect(mockRenameSymbolFile).toHaveBeenCalledWith('edited', 'Medal');
      expect(mockPut).toHaveBeenCalledWith({ content: 'renamed', id: 'lib-1', name: 'Medal', thumbnail: 't' });
    });

    test('apply writes the symbol again under its name when it was deleted from the library meanwhile', async () => {
      const onEnd = await enter();

      mockList.mockResolvedValue([]);
      mockSerializeFileSymbol.mockResolvedValue({ content: 'edited', id: 'def-1', name: 'Badge', thumbnail: 't' });

      await onEnd(true);

      expect(mockPut).toHaveBeenCalledWith({ content: 'edited', id: 'lib-1', name: 'Badge', thumbnail: 't' });
    });

    test.each([
      ['the library refuses the write', () => mockPut.mockRejectedValueOnce(new Error('disk full'))],
      ['the symbol cannot be serialized', () => mockSerializeFileSymbol.mockResolvedValueOnce(null)],
    ])('when %s, keeps the tab open and asks to retry or close without saving', async (_, fail) => {
      const onEnd = await enter();

      mockSerializeFileSymbol.mockResolvedValue({ content: 'edited', id: 'def-1', name: 'Badge', thumbnail: 't' });
      mockGetCurrentId.mockReturnValue(7);
      fail();

      // false: a page that is being left must stay for the answer
      await expect(onEnd(true)).resolves.toBe(false);

      expect(mockCloseTab).not.toHaveBeenCalled();
      expect(mockPopUpError).toHaveBeenCalledTimes(1);

      const { buttonLabels, callbacks, message } = mockPopUpError.mock.calls[0][0];

      expect(buttonLabels).toEqual(['Retry', 'Close Without Saving']);
      expect(message).toContain('Could not save the symbol to the library');

      // retry: this time the write goes through and the tab closes
      await callbacks[0]();
      await new Promise(process.nextTick);
      expect(mockPut).toHaveBeenLastCalledWith({ content: 'edited', id: 'lib-1', name: 'Badge', thumbnail: 't' });
      expect(mockCloseTab).toHaveBeenCalledWith(7);
    });

    test('close without saving after a failed write closes the tab', async () => {
      const onEnd = await enter();

      mockSerializeFileSymbol.mockResolvedValue({ content: 'edited', id: 'def-1', name: 'Badge', thumbnail: 't' });
      mockPut.mockRejectedValueOnce(new Error('quota'));
      mockGetCurrentId.mockReturnValue(5);

      await onEnd(true);
      mockPopUpError.mock.calls[0][0].callbacks[1]();

      expect(mockPut).toHaveBeenCalledTimes(1);
      expect(mockCloseTab).toHaveBeenCalledWith(5);
    });

    test('cancel closes the tab without writing the library', async () => {
      const onEnd = await enter();

      mockGetCurrentId.mockReturnValue(3);

      await onEnd(false);

      expect(mockSerializeFileSymbol).not.toHaveBeenCalled();
      expect(mockPut).not.toHaveBeenCalled();
      expect(mockCloseTab).toHaveBeenCalledWith(3);
    });

    test('does not close a tab when there is no current tab id', async () => {
      const onEnd = await enter();

      mockGetCurrentId.mockReturnValue(null);

      await onEnd(false);

      expect(mockCloseTab).not.toHaveBeenCalled();
    });

    test('on web, closes the page and drops the edit parameter so a reload does not edit again', async () => {
      const onEnd = await enter();
      const closeSpy = jest.spyOn(window, 'close').mockImplementation(() => {});

      mockIsWeb.mockReturnValue(true);
      window.location.hash = '#/studio/beambox?symbolLibraryId=lib-1';

      await onEnd(false);

      expect(closeSpy).toHaveBeenCalled();
      expect(window.location.hash).toBe('#/studio/beambox');
      expect(mockCloseTab).not.toHaveBeenCalled();
    });
  });
});
