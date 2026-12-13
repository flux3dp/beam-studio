jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));

const mockToggleAutoSave = jest.fn();

jest.mock('@core/helpers/auto-save-helper', () => ({
  toggleAutoSave: (...args: unknown[]) => mockToggleAutoSave(...args),
}));

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: (...args: unknown[]) => mockPopUpError(...args),
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: unknown[]) => mockOpenNonstopProgress(...args),
  popById: (...args: unknown[]) => mockPopById(...args),
}));

const mockReadBeam = jest.fn();

jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: (...args: unknown[]) => mockReadBeam(...args) }));

const mockToggleUnsavedChangedDialog = jest.fn();

jest.mock('@core/helpers/file/export/utils/common', () => ({
  toggleUnsavedChangedDialog: () => mockToggleUnsavedChangedDialog(),
}));

const mockExists = jest.fn();
const mockReadFile = jest.fn();
const mockOpenFolder = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({
  exists: (...args: unknown[]) => mockExists(...args),
  openFolder: (...args: unknown[]) => mockOpenFolder(...args),
  readFile: (...args: unknown[]) => mockReadFile(...args),
}));

const mockAdoptBackup = jest.fn();
const mockDiscardBackup = jest.fn();

jest.mock('./pendingBackups', () => ({
  adoptBackup: (...args: unknown[]) => mockAdoptBackup(...args),
  discardBackup: (...args: unknown[]) => mockDiscardBackup(...args),
}));

import currentFileManager from '@core/app/svgedit/currentFileManager';
import { isFreshDocument, markFreshDocument } from '@core/app/svgedit/freshDocumentStore';

import { restoreBackup } from './restoreBackup';
import type { PendingBackup } from './types';

// 'Beam', the version byte, a body and the closing 0 every .beam ends with
const completeBeam = Buffer.from([66, 101, 97, 109, 2, 7, 7, 0]);
const backupPath = '/docs/Beam Studio/auto-save/beam-studio autosave-2026-12-10 06-32-00-2.beam';
const backup: PendingBackup = { name: 'Box', path: backupPath, sessionId: 'run-1', tabId: 2, writtenAt: 1000 };

describe('restoreBackup', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockToggleUnsavedChangedDialog.mockResolvedValue(true);
    mockExists.mockReturnValue(true);
    mockReadFile.mockReturnValue(completeBeam);
    mockReadBeam.mockResolvedValue(true);
    mockOpenFolder.mockResolvedValue(true);
    currentFileManager.setLocalFile('/projects/previous.beam');
    currentFileManager.setHasUnsavedChanges(false);
    markFreshDocument();
    mockToggleAutoSave.mockClear();
  });

  it('opens the backup as an unsaved document with the original name, bound to no file', async () => {
    await expect(restoreBackup(backup)).resolves.toBe(true);

    expect(mockReadFile).toHaveBeenCalledWith(backupPath);

    const [file] = mockReadBeam.mock.calls[0] as [File];

    expect(file.size).toBe(completeBeam.length);
    expect(currentFileManager.getName()).toBe('Box');
    // never the backup file itself: Save has to ask where, and the title is not the backup's name
    expect(currentFileManager.getPath()).toBeNull();
    expect(currentFileManager.isCloudFile).toBe(false);
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(isFreshDocument()).toBe(false);
    expect(mockOpenNonstopProgress).toHaveBeenCalledWith(expect.objectContaining({ id: 'loading_image' }));
    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(mockPopUp).not.toHaveBeenCalled();
  });

  it('ends the replaced document’s unsaved state before the backup becomes this tab’s own', async () => {
    const order: string[] = [];

    mockToggleAutoSave.mockImplementation((start: boolean) => order.push(start ? 'dirty' : 'clean'));
    mockAdoptBackup.mockImplementation(() => order.push('adopt'));

    await restoreBackup(backup);

    expect(order).toEqual(['clean', 'dirty', 'adopt']);
    expect(mockAdoptBackup).toHaveBeenCalledWith(backup);
    expect(mockDiscardBackup).not.toHaveBeenCalled();
  });

  it('restores an untitled drawing as Untitled', async () => {
    await expect(restoreBackup({ ...backup, name: null })).resolves.toBe(true);

    expect(currentFileManager.getName()).toBeNull();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
  });

  it('asks the ordinary unsaved-changes question first, and stops when the user cancels', async () => {
    mockToggleUnsavedChangedDialog.mockResolvedValue(false);

    await expect(restoreBackup(backup)).resolves.toBe(false);

    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(mockAdoptBackup).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/projects/previous.beam');
  });

  it('runs once when Restore is activated again while it is loading', async () => {
    const first = restoreBackup(backup);
    const second = restoreBackup(backup);

    await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
    expect(mockToggleUnsavedChangedDialog).toHaveBeenCalledTimes(1);
    expect(mockReadBeam).toHaveBeenCalledTimes(1);
  });

  it('does not replace a document edited while the loading dialog is opening', async () => {
    mockOpenNonstopProgress.mockImplementationOnce(async () => {
      currentFileManager.setHasUnsavedChanges(true);
    });

    await expect(restoreBackup(backup)).resolves.toBe(false);
    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(mockAdoptBackup).not.toHaveBeenCalled();
    expect(mockDiscardBackup).not.toHaveBeenCalled();
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/projects/previous.beam');
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
  });

  it('turns down a backup that was cut short before the canvas is touched, and keeps its entry', async () => {
    mockReadFile.mockReturnValue(completeBeam.subarray(0, 6));

    await expect(restoreBackup(backup)).resolves.toBe(false);

    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(mockAdoptBackup).not.toHaveBeenCalled();
    expect(mockDiscardBackup).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/projects/previous.beam');
    expect(mockPopById).toHaveBeenCalledWith('loading_image');
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'auto-save-restore-failed',
        message:
          "Couldn't restore “Box”. The Auto Save file is missing or incomplete. Look for an earlier one in the Auto Save folder.",
      }),
    );
  });

  it('keeps the entry when the scene cannot be loaded', async () => {
    mockReadBeam.mockRejectedValue(new Error('malformed'));

    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    await expect(restoreBackup({ ...backup, name: null })).resolves.toBe(false);
    consoleError.mockRestore();

    expect(mockAdoptBackup).not.toHaveBeenCalled();
    expect(mockDiscardBackup).not.toHaveBeenCalled();
    expect(mockPopUp).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining("Couldn't restore “Untitled”.") }),
    );
  });

  it('drops the entry of a file that has gone since it was listed, and says so', async () => {
    mockExists.mockReturnValue(false);

    await expect(restoreBackup(backup)).resolves.toBe(false);

    expect(mockReadFile).not.toHaveBeenCalled();
    expect(mockDiscardBackup).toHaveBeenCalledWith(backup);
    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'auto-save-restore-failed' }));
  });

  it('offers the folder the backup was written to, where earlier backups may be', async () => {
    mockReadFile.mockReturnValue(Buffer.from([]));

    await restoreBackup(backup);

    const { buttons } = mockPopUp.mock.calls[0][0];

    expect(buttons.map(({ label }: { label: string }) => label)).toEqual(['Open current Auto Save folder', 'Close']);

    buttons[0].onClick();
    expect(mockOpenFolder).toHaveBeenCalledWith('/docs/Beam Studio/auto-save');
    await Promise.resolve();
    expect(mockPopUpError).not.toHaveBeenCalled();
  });

  it('says so when that folder cannot be opened', async () => {
    mockReadFile.mockReturnValue(Buffer.from([]));
    mockOpenFolder.mockResolvedValue(false);

    await restoreBackup({ ...backup, path: 'C:\\Users\\me\\auto-save\\backup.beam' });
    mockPopUp.mock.calls[0][0].buttons[0].onClick();
    await Promise.resolve();
    await Promise.resolve();

    expect(mockOpenFolder).toHaveBeenCalledWith('C:\\Users\\me\\auto-save');
    expect(mockPopUpError).toHaveBeenCalledWith({
      message: "Couldn't open the Auto Save folder. Check its location and permissions.",
    });
  });
});
