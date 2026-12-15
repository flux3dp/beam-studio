import type { IFile } from '@core/interfaces/IMyCloud';

const mockPromptSceneDownloadName = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  promptSceneDownloadName: (...args: unknown[]) => mockPromptSceneDownloadName(...args),
}));

const mockOpenMessage = jest.fn();

jest.mock('@core/app/actions/message-caller', () => ({
  __esModule: true,
  default: { openMessage: (...args: unknown[]) => mockOpenMessage(...args) },
  MessageLevel: { ERROR: 2, INFO: 3 },
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockPopById(...args),
}));

jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));

const mockToggleAutoSave = jest.fn();

jest.mock('@core/helpers/auto-save-helper', () => ({ toggleAutoSave: (value: boolean) => mockToggleAutoSave(value) }));
jest.mock('@core/app/svgedit/selection', () => ({ clearSelection: jest.fn() }));
jest.mock('@core/helpers/svg-editor-helper', () => ({
  getSVGAsync: (callback: (globalSVG: unknown) => void) =>
    callback({ Canvas: { getSvgString: () => '<svg/>', removeUnusedDefs: jest.fn() } }),
}));

const mockUpdateRecentFiles = jest.fn();

jest.mock('@core/helpers/file/recentFiles', () => ({
  updateRecentFiles: (...args: unknown[]) => mockUpdateRecentFiles(...args),
}));

const mockIsWeb = jest.fn();

jest.mock('@core/helpers/is-web', () => () => mockIsWeb());
jest.mock('@core/helpers/variableText', () => ({ convertVariableText: jest.fn() }));

const mockWriteFileDialog = jest.fn();
const mockShowSaveDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  showSaveDialog: (...args: unknown[]) => mockShowSaveDialog(...args),
  writeFileDialog: (...args: unknown[]) => mockWriteFileDialog(...args),
}));

const mockWriteFile = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({ writeFile: (...args: unknown[]) => mockWriteFile(...args) }));

const mockGenerateBeamBuffer = jest.fn();

jest.mock('../utils/beam', () => ({ generateBeamBuffer: () => mockGenerateBeamBuffer() }));
jest.mock('../utils/common', () => ({
  getDefaultFileName: () => 'Untitled',
  switchSymbolWrapper: (serialize: () => Promise<string>) => serialize(),
}));
jest.mock('../utils/nounProject', () => ({
  checkNounProjectElements: async () => true,
  removeNPElementsWrapper: (serialize: () => Promise<string>) => serialize(),
}));

const mockGetWriterRevision = jest.fn();

jest.mock('@core/helpers/browserCopies/draftWriter', () => ({
  getWriterRevision: () => mockGetWriterRevision(),
}));

const mockRecordLocalSave = jest.fn().mockResolvedValue(undefined);

jest.mock('@core/helpers/browserCopies/localFiles', () => ({
  captureLocalFile: jest.fn(),
  recordLocalSave: (...args: unknown[]) => mockRecordLocalSave(...args),
}));

const mockSaveToCloud = jest.fn();

jest.mock('./cloud', () => ({ saveToCloud: (...args: unknown[]) => mockSaveToCloud(...args) }));

const mockBlockedBySymbolEdit = jest.fn();

jest.mock('@core/app/svgedit/symbolDef/editMode/gate', () => ({
  blockedBySymbolEdit: () => mockBlockedBySymbolEdit(),
}));

import currentFileManager from '@core/app/svgedit/currentFileManager';
import { readBlobBytes } from '@core/helpers/browserCopies/bytes';

import { saveAsFile, saveFile } from './save';

describe('save handlers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    currentFileManager.clear();
    mockIsWeb.mockReturnValue(true);
    mockGenerateBeamBuffer.mockResolvedValue(new Uint8Array([1, 2, 3]));
    mockWriteFileDialog.mockImplementation(async (getContent: () => Promise<Blob>) => {
      await getContent();

      return null;
    });
  });

  it('does not write the temporary symbol scene through the toolbar or Save As', async () => {
    mockBlockedBySymbolEdit.mockReturnValueOnce(true).mockReturnValueOnce(true);

    await expect(saveFile()).resolves.toBe(false);
    await expect(saveAsFile()).resolves.toBe(false);
    expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
    expect(mockWriteFileDialog).not.toHaveBeenCalled();
  });

  describe('on the web', () => {
    it('asks for a name on the first Save and stops without downloading when cancelled', async () => {
      currentFileManager.setHasUnsavedChanges(true);
      mockPromptSceneDownloadName.mockResolvedValue(null);

      await expect(saveFile()).resolves.toBe(false);

      expect(mockPromptSceneDownloadName).toHaveBeenCalledWith('Save');
      expect(mockWriteFileDialog).not.toHaveBeenCalled();
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(currentFileManager.hasConfirmedLocalName).toBe(false);
    });

    it('downloads under the confirmed name, names the document and shows the toast', async () => {
      currentFileManager.setHasUnsavedChanges(true);
      mockPromptSceneDownloadName.mockResolvedValue('杯墊.v2');

      await expect(saveFile()).resolves.toBe(true);

      expect(mockWriteFileDialog).toHaveBeenCalledWith(expect.any(Function), 'Save Scene', '杯墊.v2.beam', [
        { extensions: ['beam'], name: 'Beam Studio Scene' },
      ]);
      expect(currentFileManager.getName()).toBe('杯墊.v2');
      expect(currentFileManager.hasConfirmedLocalName).toBe(true);
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
      expect(mockOpenMessage).toHaveBeenCalledWith({
        content: 'Sent “杯墊.v2.beam” to your browser for download.',
        duration: 4,
        key: 'web-save',
        level: 3,
      });
    });

    it('downloads again without asking once the name is confirmed, but Save As asks again', async () => {
      mockPromptSceneDownloadName.mockResolvedValueOnce('coaster');
      await saveFile();
      mockPromptSceneDownloadName.mockClear();
      mockWriteFileDialog.mockClear();

      currentFileManager.setHasUnsavedChanges(true);
      await expect(saveFile()).resolves.toBe(true);

      expect(mockPromptSceneDownloadName).not.toHaveBeenCalled();
      expect(mockWriteFileDialog).toHaveBeenCalledWith(expect.any(Function), 'Save Scene', 'coaster.beam', [
        { extensions: ['beam'], name: 'Beam Studio Scene' },
      ]);

      mockPromptSceneDownloadName.mockResolvedValueOnce('coaster 2');
      await expect(saveAsFile()).resolves.toBe(true);

      expect(mockPromptSceneDownloadName).toHaveBeenCalledWith('Save As...');
      expect(currentFileManager.getName()).toBe('coaster 2');
    });

    it('asks again for a newly opened or created document', async () => {
      mockPromptSceneDownloadName.mockResolvedValue('coaster');
      await saveFile();

      currentFileManager.clear();
      currentFileManager.setFileName('example');
      mockPromptSceneDownloadName.mockClear();

      await saveFile();

      expect(mockPromptSceneDownloadName).toHaveBeenCalledTimes(1);
    });

    it('keeps the title and dirty state and reports the error when the download fails', async () => {
      currentFileManager.setFileName('old');
      currentFileManager.setHasUnsavedChanges(true);
      mockPromptSceneDownloadName.mockResolvedValue('new');
      mockGenerateBeamBuffer.mockRejectedValue(new Error('boom'));

      await expect(saveFile()).resolves.toBe(false);

      expect(currentFileManager.getName()).toBe('old');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(currentFileManager.hasConfirmedLocalName).toBe(false);
      expect(mockOpenMessage).toHaveBeenCalledWith(
        expect.objectContaining({ content: 'Couldn’t download the file. Please try saving again.', level: 2 }),
      );
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'web-save', message: 'Saving...' });
      expect(mockPopById).toHaveBeenCalledWith('web-save');
    });

    it('joins repeated Save presses into one download', async () => {
      mockPromptSceneDownloadName.mockResolvedValue('coaster');

      const results = await Promise.all([saveFile(), saveFile(), saveFile()]);

      expect(results).toEqual([true, true, true]);
      expect(mockPromptSceneDownloadName).toHaveBeenCalledTimes(1);
      expect(mockWriteFileDialog).toHaveBeenCalledTimes(1);
      expect(mockOpenMessage).toHaveBeenCalledTimes(1);
    });

    it('saves a cloud file in place without a download', async () => {
      currentFileManager.setCloudFile({ name: 'cloud design', uuid: 'cloud-uuid' } as IFile);
      mockSaveToCloud.mockResolvedValue(true);

      await expect(saveFile()).resolves.toBe(true);

      expect(mockSaveToCloud).toHaveBeenCalledWith('cloud-uuid');
      expect(mockPromptSceneDownloadName).not.toHaveBeenCalled();
      expect(mockWriteFileDialog).not.toHaveBeenCalled();
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    it('hands the exact downloaded revision to the browser copies, Save As under a new name as a fork', async () => {
      mockGetWriterRevision.mockReturnValue(7);
      mockPromptSceneDownloadName.mockResolvedValueOnce('coaster');
      await saveFile();

      expect(mockRecordLocalSave).toHaveBeenLastCalledWith({
        blob: expect.any(Blob),
        isRenamed: false,
        name: 'coaster',
        revision: 7,
      });
      expect(await readBlobBytes(mockRecordLocalSave.mock.lastCall[0].blob)).toEqual(new Uint8Array([1, 2, 3]));

      mockGetWriterRevision.mockReturnValue(9);
      mockPromptSceneDownloadName.mockResolvedValueOnce('coaster 2');
      await saveAsFile();

      expect(mockRecordLocalSave).toHaveBeenLastCalledWith(
        expect.objectContaining({ isRenamed: true, name: 'coaster 2', revision: 9 }),
      );
    });

    it('keeps later edits dirty when the download completes', async () => {
      currentFileManager.setHasUnsavedChanges(true);
      mockPromptSceneDownloadName.mockResolvedValueOnce('older');
      mockGetWriterRevision.mockReturnValueOnce(4).mockReturnValue(5);

      await expect(saveFile()).resolves.toBe(false);
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(mockRecordLocalSave).toHaveBeenCalledWith(expect.objectContaining({ revision: 4 }));
    });

    it('keeps a rename made during download even if the draft revision has not changed', async () => {
      currentFileManager.setHasUnsavedChanges(true);
      mockPromptSceneDownloadName.mockResolvedValueOnce('sent');
      mockWriteFileDialog.mockImplementationOnce(async () => {
        currentFileManager.setFileName('later');
      });

      await expect(saveFile()).resolves.toBe(false);
      expect(currentFileManager.getName()).toBe('later');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(mockRecordLocalSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'sent' }));
    });

    it('does not rename or mark the replacement clean when a download finishes', async () => {
      mockPromptSceneDownloadName.mockResolvedValueOnce('older');
      mockWriteFileDialog.mockImplementationOnce(async () => {
        currentFileManager.clear();
        currentFileManager.setFileName('new');
        currentFileManager.setHasUnsavedChanges(true);
      });

      await expect(saveFile()).resolves.toBe(false);
      expect(currentFileManager.getName()).toBe('new');
      expect(currentFileManager.hasConfirmedLocalName).toBe(false);
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(mockRecordLocalSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'older' }));
    });

    it('a cache failure cannot fail the Save; a failed or cancelled download makes no copy', async () => {
      mockRecordLocalSave.mockRejectedValueOnce(new Error('quota'));
      mockPromptSceneDownloadName.mockResolvedValueOnce('coaster');

      await expect(saveFile()).resolves.toBe(true);

      mockRecordLocalSave.mockClear();
      currentFileManager.clear();
      mockPromptSceneDownloadName.mockResolvedValueOnce(null);
      await expect(saveFile()).resolves.toBe(false);

      mockPromptSceneDownloadName.mockResolvedValueOnce('again');
      mockGenerateBeamBuffer.mockRejectedValueOnce(new Error('boom'));
      await expect(saveFile()).resolves.toBe(false);

      expect(mockRecordLocalSave).not.toHaveBeenCalled();
    });

    it('Save As on a cloud file downloads a copy and keeps the cloud document and its owed edits', async () => {
      currentFileManager.setCloudFile({ name: 'cloud design', uuid: 'cloud-uuid' } as IFile);
      currentFileManager.setHasUnsavedChanges(true);
      mockPromptSceneDownloadName.mockResolvedValue('local copy');

      await expect(saveAsFile()).resolves.toBe(true);

      expect(mockWriteFileDialog).toHaveBeenCalledWith(expect.any(Function), 'Save Scene', 'local copy.beam', [
        { extensions: ['beam'], name: 'Beam Studio Scene' },
      ]);
      expect(currentFileManager.getName()).toBe('cloud design');
      expect(currentFileManager.isCloudFile).toBe(true);
      expect(currentFileManager.getPath()).toBe('cloud-uuid');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      // a local download of a cloud document is no implicit local library entry
      expect(mockRecordLocalSave).not.toHaveBeenCalled();
    });
  });

  describe('in the desktop app', () => {
    beforeEach(() => mockIsWeb.mockReturnValue(false));

    it('keeps the native Save As dialog and binds the document to the chosen path', async () => {
      mockShowSaveDialog.mockResolvedValueOnce('/designs/coaster.beam');

      await expect(saveAsFile()).resolves.toBe(true);

      expect(mockPromptSceneDownloadName).not.toHaveBeenCalled();
      expect(mockShowSaveDialog).toHaveBeenCalledWith('Save Scene', expect.any(String), [
        expect.objectContaining({ extensions: ['beam'] }),
        expect.objectContaining({ extensions: ['*'] }),
      ]);
      expect(mockWriteFile).toHaveBeenCalledWith('/designs/coaster.beam', new Uint8Array([1, 2, 3]));
      expect(currentFileManager.getPath()).toBe('/designs/coaster.beam');
      expect(mockUpdateRecentFiles).toHaveBeenCalledWith('/designs/coaster.beam');
      expect(mockOpenMessage).not.toHaveBeenCalled();
    });

    it('returns false when the native dialog is cancelled', async () => {
      mockShowSaveDialog.mockResolvedValueOnce(null);

      await expect(saveAsFile()).resolves.toBe(false);
      expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
      expect(mockWriteFile).not.toHaveBeenCalled();
    });

    it.each([
      ['coaster.beam', new Uint8Array([1, 2, 3])],
      ['Art.BEAM', new Uint8Array([1, 2, 3])],
      ['Art.BvG', '<svg/>'],
    ] as const)('writes %s to the original case-preserved path', async (name, bytes) => {
      const path = `/designs/${name}`;

      currentFileManager.setLocalFile(path);
      currentFileManager.setHasUnsavedChanges(true);

      await expect(saveFile()).resolves.toBe(true);

      expect(mockWriteFile).toHaveBeenCalledWith(path, bytes);
      expect(mockWriteFileDialog).not.toHaveBeenCalled();
      expect(mockShowSaveDialog).not.toHaveBeenCalled();
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
    });

    it.each([
      ['Save', false, saveFile],
      ['Save', true, saveFile],
      ['Save As', false, saveAsFile],
      ['Save As', true, saveAsFile],
    ] as const)('preserves edits and backups after a late %s (replacement: %s)', async (_, replace, save) => {
      currentFileManager.setLocalFile('/a.beam');
      currentFileManager.setHasUnsavedChanges(true);

      if (save === saveAsFile) mockShowSaveDialog.mockResolvedValueOnce('/copy.beam');

      mockWriteFile.mockImplementationOnce(async () => {
        if (replace) currentFileManager.setLocalFile('/b.beam');

        currentFileManager.setHasUnsavedChanges(true);
        mockToggleAutoSave.mockClear();
      });

      await expect(save()).resolves.toBe(false);
      expect(mockWriteFile).toHaveBeenCalledWith(save === saveAsFile ? '/copy.beam' : '/a.beam', expect.anything());
      expect(currentFileManager.getPath()).toBe(replace ? '/b.beam' : '/a.beam');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(mockToggleAutoSave).not.toHaveBeenCalledWith(false);
      expect(mockUpdateRecentFiles).not.toHaveBeenCalled();
    });

    it('does not serialize a replacement document after the native picker closes', async () => {
      mockShowSaveDialog.mockImplementationOnce(async () => {
        currentFileManager.setLocalFile('/b.beam');

        return '/a.beam';
      });
      await expect(saveAsFile()).resolves.toBe(false);
      expect(mockGenerateBeamBuffer).not.toHaveBeenCalled();
      expect(mockWriteFile).not.toHaveBeenCalled();
      expect(currentFileManager.getPath()).toBe('/b.beam');
    });

    it('does not write replacement bytes to the old path when serialization finishes late', async () => {
      currentFileManager.setLocalFile('/a.beam');
      mockGenerateBeamBuffer.mockImplementationOnce(async () => {
        currentFileManager.setLocalFile('/b.beam');

        return Buffer.from('replacement');
      });

      await expect(saveFile()).resolves.toBe(false);
      expect(mockWriteFile).not.toHaveBeenCalled();
      expect(currentFileManager.getPath()).toBe('/b.beam');
    });
  });
});
