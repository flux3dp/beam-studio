const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: mockPopUp,
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: mockOpenNonstopProgress,
  popById: mockPopById,
}));

const mockGetAllTabs = jest.fn();

jest.mock('@core/app/actions/tabController', () => ({
  getAllTabs: mockGetAllTabs,
}));

const mockOpenFile = jest.fn();

jest.mock('@core/helpers/api/cloudFile', () => ({
  openFile: mockOpenFile,
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => mockIsWeb);

const mockLoadExampleFile = jest.fn();

jest.mock('@core/helpers/menubar/exampleFiles', () => ({
  loadExampleFile: mockLoadExampleFile,
}));

const mockOpenTemplateInCurrentTab = jest.fn();

jest.mock('@core/helpers/projectTemplates/openTemplate', () => ({
  openTemplateInCurrentTab: (...args: unknown[]) => mockOpenTemplateInCurrentTab(...args),
}));

const mockOpenBrowserCopy = jest.fn();

jest.mock('@core/helpers/browserCopies/openCopy', () => ({
  openBrowserCopy: (...args: unknown[]) => mockOpenBrowserCopy(...args),
}));

const mockEditor = {
  handleFile: jest.fn(),
};

const mockWaitForSVGEditor = jest.fn();

jest.mock('@core/helpers/svg-editor-helper', () => ({
  waitForSVGEditor: (...args: unknown[]) => mockWaitForSVGEditor(...args),
}));

const mockUpdateRecentFiles = jest.fn();

jest.mock('@core/helpers/file/recentFiles', () => ({ updateRecentFiles: mockUpdateRecentFiles }));

const mockGetPathForFile = jest.fn();
const mockReadFile = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({
  getPathForFile: mockGetPathForFile,
  readFile: mockReadFile,
}));

const mockOpenRecentFiles = jest.fn();

jest.mock('@core/implementations/recentMenuUpdater', () => ({
  openRecentFiles: mockOpenRecentFiles,
}));

import { TabEvents } from '@core/app/constants/ipcEvents';
import { isFreshDocument, markFreshDocument } from '@core/app/svgedit/freshDocumentStore';
import { checkTabCount, importFileInCurrentTab, setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import communicator from '@core/implementations/communicator';

const mockFiles: any = {
  cloud: { account: 'first@example.com', file: { uuid: 'mock-uuid' }, type: 'cloud' },
  example: { key: 'IMPORT_EXAMPLE', type: 'example' },
  normal: {
    data: {
      blob: 'mockFileBlob',
      name: 'File Name',
      path: '/path/to/file',
      type: 'image/svg',
    },
    type: 'normal',
  },
  path: {
    data: {
      name: 'File Name',
      path: '/path/to/file',
      type: 'image/svg',
    },
    type: 'path',
  },
  recent: { filePath: 'mock-recent-path', type: 'recent' },
};

describe('test fileImportHelper', () => {
  describe('checkTabCount', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      mockGetAllTabs.mockReturnValue([{ id: 'tab1' }]);
    });

    test('in web', () => {
      mockIsWeb.mockReturnValue(true);
      expect(checkTabCount()).toBe(true);
      expect(mockGetAllTabs).not.toHaveBeenCalled();
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('in desktop', () => {
      expect(checkTabCount()).toBe(true);
      expect(mockGetAllTabs).toHaveBeenCalledTimes(1);
      expect(mockPopUp).not.toHaveBeenCalled();
    });

    test('in desktop and reach limit', () => {
      mockGetAllTabs.mockReturnValue([
        { id: 'tab1' },
        { id: 'tab2' },
        { id: 'tab3' },
        { id: 'tab4' },
        { id: 'tab5' },
        { id: 'tab6' },
        { id: 'tab7' },
      ]);
      expect(checkTabCount()).toBe(false);
      expect(mockGetAllTabs).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledTimes(1);
      expect(mockPopUp).toHaveBeenCalledWith({ message: 'Tab count limit reached' });
    });
  });

  describe('setFileInAnotherTab', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      jest.mocked(communicator.invoke).mockResolvedValue(true);
      mockGetAllTabs.mockReturnValue([{ id: 'tab1' }]);
    });

    test('in web', () => {
      mockIsWeb.mockReturnValue(true);
      setFileInAnotherTab(mockFiles.normal);
      expect(window.importingFile).toEqual(mockFiles.normal);
      expect(window.location.hash).toBe('#/studio/beambox');
    });

    test('in desktop', async () => {
      await setFileInAnotherTab(mockFiles.cloud);
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({
        id: 'import-file-in-another-tab',
        message: 'Opening in a new tab…',
        showTips: true,
      });
      expect(mockGetPathForFile).not.toHaveBeenCalled();
      expect(mockGetAllTabs).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenCalledWith('import-file-in-another-tab');
      expect(communicator.invoke).toHaveBeenCalledWith(TabEvents.ImportFileInTab, mockFiles.cloud);
    });

    test('in desktop and type is normal', async () => {
      mockGetPathForFile.mockReturnValue('/path/to/file');
      await setFileInAnotherTab(mockFiles.normal);
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({
        id: 'import-file-in-another-tab',
        message: 'Opening in a new tab…',
        showTips: true,
      });
      expect(mockGetPathForFile).toHaveBeenCalled();
      expect(mockGetAllTabs).toHaveBeenCalledTimes(1);
      expect(mockPopById).toHaveBeenCalledWith('import-file-in-another-tab');
      expect(communicator.invoke).toHaveBeenCalledWith(TabEvents.ImportFileInTab, mockFiles.path);
    });

    test('leaves recents untouched and clears progress when main cannot open the target', async () => {
      jest.mocked(communicator.invoke).mockResolvedValueOnce(false);
      await setFileInAnotherTab(mockFiles.recent);
      expect(mockUpdateRecentFiles).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('import-file-in-another-tab');
      expect(mockPopUp).toHaveBeenCalledWith({ message: "Couldn't open this project." });
    });

    test('clears progress if the native picker provides no path', async () => {
      await setFileInAnotherTab(mockFiles.normal);
      expect(communicator.invoke).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('import-file-in-another-tab');
      expect(mockPopUp).toHaveBeenCalledWith({ message: "Couldn't open this project." });
    });

    test('clears progress and reports a failed IPC handoff', async () => {
      const log = jest.spyOn(console, 'error').mockImplementation(() => {});

      try {
        jest.mocked(communicator.invoke).mockRejectedValueOnce(new Error('renderer gone'));
        await setFileInAnotherTab(mockFiles.recent);
        expect(mockPopById).toHaveBeenCalledWith('import-file-in-another-tab');
        expect(mockPopUp).toHaveBeenCalledWith({ message: "Couldn't open this project." });
      } finally {
        log.mockRestore();
      }
    });
  });

  describe('importFileInCurrentTab', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      mockWaitForSVGEditor.mockResolvedValue({ Editor: mockEditor });
    });

    test('waits for the editor to finish its init before opening the file', async () => {
      let markReady: (value: unknown) => void = () => {};

      mockWaitForSVGEditor.mockReturnValue(new Promise((resolve) => (markReady = resolve)));

      const opening = importFileInCurrentTab(mockFiles.normal);

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockEditor.handleFile).not.toHaveBeenCalled();

      markReady({ Editor: mockEditor });
      await opening;
      expect(mockEditor.handleFile).toHaveBeenCalledWith(mockFiles.normal.data);
    });

    test('type is normal', async () => {
      await importFileInCurrentTab(mockFiles.normal);
      expect(mockEditor.handleFile).toHaveBeenCalledWith(mockFiles.normal.data);
    });

    test('retires the empty canvas hint before the file loads', async () => {
      markFreshDocument();
      mockEditor.handleFile.mockImplementation(() => expect(isFreshDocument()).toBe(false));

      await importFileInCurrentTab(mockFiles.normal);

      expect(mockEditor.handleFile).toHaveBeenCalledTimes(1);
    });

    test('type is path', async () => {
      mockReadFile.mockReturnValue('file-content');
      await importFileInCurrentTab(mockFiles.path);
      expect(mockEditor.handleFile).toHaveBeenCalledTimes(1);

      const file = mockEditor.handleFile.mock.calls[0][0];

      expect(file.path).toBe(mockFiles.path.data.path);
      expect(file.name).toBe(mockFiles.path.data.name);
      expect(file.type).toBe(mockFiles.path.data.type);
    });

    test.each([mockFiles.path, { filePath: '/work/scene.beam', type: 'open' }])(
      'reports a file removed after the $type handoff without invoking the editor',
      async (request) => {
        mockReadFile.mockImplementationOnce(() => {
          throw new Error('ENOENT');
        });
        await importFileInCurrentTab(request);
        expect(mockEditor.handleFile).not.toHaveBeenCalled();
        expect(mockPopUp).toHaveBeenCalledTimes(1);

        if (request.type === 'open') {
          expect(mockPopUp).toHaveBeenCalledWith(
            expect.objectContaining({
              caption: "Couldn't open this project.",
              message: expect.stringContaining('Save As'),
            }),
          );
        } else {
          expect(mockPopUp).toHaveBeenCalledWith({ message: "Couldn't open this project." });
        }
      },
    );

    test('passes the original native path from an OS open to the reader', async () => {
      const filePath = '/work/A%20B#1.beam';

      mockReadFile.mockReturnValue('file-content');
      await importFileInCurrentTab({ filePath, type: 'open' });
      expect(mockReadFile).toHaveBeenCalledWith(filePath);
      expect(mockEditor.handleFile).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'A%20B#1.beam', path: filePath }),
      );
    });

    test('type is cloud', async () => {
      await importFileInCurrentTab(mockFiles.cloud);
      expect(mockOpenFile).toHaveBeenCalledWith(mockFiles.cloud.file, mockFiles.cloud.account);
    });

    test('type is recent', async () => {
      await importFileInCurrentTab(mockFiles.recent);
      expect(mockOpenRecentFiles).toHaveBeenCalledWith(mockFiles.recent.filePath);
    });

    test('type is example', async () => {
      await importFileInCurrentTab(mockFiles.example);
      expect(mockLoadExampleFile).toHaveBeenCalledWith(mockFiles.example.key);
    });

    test('type is template', async () => {
      const request = { exampleKey: 'IMPORT_EXAMPLE', kind: 'machine-example', workarea: 'fbm1' };

      await importFileInCurrentTab({ request, type: 'template' } as any);
      expect(mockOpenTemplateInCurrentTab).toHaveBeenCalledWith(request);
      expect(mockLoadExampleFile).not.toHaveBeenCalled();
    });

    test('type is browser-copy: the editor re-reads the record by id, without the unsaved prompt', async () => {
      await importFileInCurrentTab({ id: 'draft-1', kind: 'draft', revision: 3, type: 'browser-copy' });
      expect(mockOpenBrowserCopy).toHaveBeenCalledWith(
        { id: 'draft-1', kind: 'draft', revision: 3 },
        { askUnsaved: false },
      );
    });
  });
});
