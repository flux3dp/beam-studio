/**
 * The life of a pending backup through the real modules that decide it: auto-save-helper (writes the
 * backup), currentFileManager (the dirty flag), the unsaved-changes question and the window-close
 * reply. Only the outside is faked: the store on disk, the file system, the main process and Save.
 */
import type { AutoSaveConfig } from '@core/interfaces/AutoSaveConfig';

import type { PendingBackupsRecord } from './types';

const KEY = 'auto-save-pending-backups';
const config: AutoSaveConfig = { directory: '/auto-save', enabled: true, fileNumber: 5, timeInterval: 10 };

// one store on disk for every read and write (the central __mocks__ keep two unrelated states)
let disk: Record<string, unknown> = {};
// auto-save-helper subscribes to its settings once, at import
const mockSettings: { onChanged: () => void } = { onChanged: () => {} };

jest.mock('@core/implementations/storage', () => ({ get: (key: string) => disk[key] }));
jest.mock('@core/app/stores/storageStore', () => ({
  getStorage: (key: string) => disk[key],
  setStorage: (key: string, value: unknown) => {
    disk[key] = value;
  },
  useStorageStore: {
    subscribe: (_selector: unknown, listener: () => void) => {
      mockSettings.onChanged = listener;

      return () => {};
    },
  },
}));

const mockWriteFile = jest.fn();

jest.mock('@core/implementations/fileSystem', () => ({
  delete: jest.fn(),
  exists: () => true,
  join: (...parts: string[]) => parts.join('/'),
  readdirSync: () => [],
  writeFile: (...args: unknown[]) => mockWriteFile(...args),
}));

let mockSessionId = 'run-1';
const mockSend = jest.fn();

jest.mock('@core/implementations/communicator', () => ({
  send: (...args: unknown[]) => mockSend(...args),
  sendSync: (event: string, _previous: unknown, next: unknown) => {
    if (event === 'get-session-id') return mockSessionId;

    if (event !== 'commit-pending-backups') return undefined;

    disk[KEY] = next;

    return 'committed';
  },
}));
jest.mock('@core/app/actions/tabController', () => ({ currentId: 2 }));
jest.mock('@core/helpers/is-web', () => () => false);
jest.mock('@core/helpers/hashHelper', () => ({ isAtPage: () => true }));
jest.mock('@core/app/components/settings', () => ({ SettingCategory: {}, showSettingsModal: jest.fn() }));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({ switchImageSymbolForAll: jest.fn() }));

const mockPopUp = jest.fn();
const mockPopUpError = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: jest.fn(),
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: mockPopUpError,
}));

const mockSaveFile = jest.fn();

jest.mock('@core/helpers/file/export/handlers/save', () => ({ saveFile: () => mockSaveFile() }));

const mockGenerateBeamBuffer = jest.fn();

// the real unsaved-changes question, without the save and export handlers behind the index
jest.mock('@core/helpers/file/export', () => ({
  generateBeamBuffer: () => mockGenerateBeamBuffer(),
  toggleUnsavedChangedDialog: () =>
    jest.requireActual('@core/helpers/file/export/utils/common').toggleUnsavedChangedDialog(),
}));

import currentFileManager from '@core/app/svgedit/currentFileManager';

import { handleWindowClose } from './handleWindowClose';
import { claimRecoveryNotice, listRecoverableBackups, resetPendingBackupsForTesting } from './pendingBackups';

const TEN_MINUTES = 10 * 60 * 1000;
const pending = () => (disk[KEY] as PendingBackupsRecord | undefined)?.backups ?? [];

/** Edit a document and let auto-save write one backup of it */
const editAndBackUp = async (name = 'Box') => {
  currentFileManager.setFileName(name);
  currentFileManager.setHasUnsavedChanges(true);
  await jest.advanceTimersByTimeAsync(TEN_MINUTES);
};

/** The unsaved-changes question on screen: press one of its buttons */
const answer = async (label: string) => {
  const { buttons } = mockPopUp.mock.calls[mockPopUp.mock.calls.length - 1][0];

  await buttons.find((button: { label: string }) => button.label === label).onClick();
};

describe('pending backup lifecycle', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    disk = { 'auto-save-config': config };
    mockSessionId = 'run-1';
    resetPendingBackupsForTesting();
    mockGenerateBeamBuffer.mockResolvedValue(Buffer.from('beam'));
    mockSaveFile.mockImplementation(async () => {
      // every save handler ends like this
      currentFileManager.setHasUnsavedChanges(false, false);

      return true;
    });
    window.location.hash = '#/studio/beambox';
    currentFileManager.clear();
  });

  afterEach(() => {
    currentFileManager.setHasUnsavedChanges(false);
    jest.useRealTimers();
  });

  it('writes an entry with every backup, pointing at the newest file', async () => {
    jest.setSystemTime(new Date('2026-12-10T14:32:00+08:00'));
    await editAndBackUp('Box');

    const [target] = mockWriteFile.mock.calls[0];

    expect(pending()).toEqual([
      { name: 'Box', path: target, sessionId: 'run-1', tabId: 2, writtenAt: expect.any(Number) },
    ]);
    expect(target).toMatch(/^\/auto-save\/beam-studio autosave-.*-2\.beam$/);

    await jest.advanceTimersByTimeAsync(TEN_MINUTES);

    expect(pending()).toHaveLength(1);
    expect(pending()[0].path).toBe(mockWriteFile.mock.calls[1][0]);
    expect(pending()[0].path).not.toBe(target);
  });

  it('removes the entry when the document is saved', async () => {
    await editAndBackUp();
    await mockSaveFile();

    expect(pending()).toEqual([]);
  });

  it('removes the entry when the document is cleared (File > New)', async () => {
    await editAndBackUp();
    currentFileManager.clear();

    expect(pending()).toEqual([]);
  });

  it('removes the entry when another file replaces the document', async () => {
    await editAndBackUp();
    // what a completed open does (handleImportFile)
    currentFileManager.setLocalFile('/projects/other.beam');
    currentFileManager.setHasUnsavedChanges(false);

    expect(pending()).toEqual([]);
  });

  it('removes the entry when the tab closes through Don’t Save, and only then agrees to close', async () => {
    await editAndBackUp();

    const closing = handleWindowClose();

    expect(mockPopUp).toHaveBeenCalledWith(expect.objectContaining({ id: 'unsaved_change_dialog' }));
    expect(mockSend).not.toHaveBeenCalledWith('close-reply', true);

    await answer("Don't Save");
    await closing;

    expect(pending()).toEqual([]);
    expect(mockSend).toHaveBeenCalledWith('close-reply', true);
  });

  it('removes the entry when the tab closes through Save', async () => {
    await editAndBackUp();

    const closing = handleWindowClose();

    await answer('Save');
    await closing;

    expect(mockSaveFile).toHaveBeenCalledTimes(1);
    expect(pending()).toEqual([]);
    expect(mockSend).toHaveBeenCalledWith('close-reply', true);
  });

  it('keeps the entry and does not agree to close when the question is cancelled', async () => {
    await editAndBackUp();

    const closing = handleWindowClose();

    await answer('Cancel');
    await closing;

    expect(pending()).toHaveLength(1);
    // End this request so the next tab close cannot also approve a cancelled Quit.
    expect(mockSend).toHaveBeenLastCalledWith('close-reply', false);
  });

  it('declines the pending close when Save is cancelled and a later close can be answered independently', async () => {
    await editAndBackUp();
    mockSaveFile.mockResolvedValueOnce(false);

    const first = handleWindowClose();

    await answer('Save');
    await first;
    expect(mockSend).toHaveBeenLastCalledWith('close-reply', false);
    expect(pending()).toHaveLength(1);

    const second = handleWindowClose();

    await answer("Don't Save");
    await second;
    expect(mockSend).toHaveBeenLastCalledWith('close-reply', true);
    expect(pending()).toEqual([]);
  });

  it('does not republish a backup that finishes writing after Don’t Save approved a close', async () => {
    await editAndBackUp();

    let finish!: () => void;

    mockWriteFile.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    await jest.advanceTimersByTimeAsync(TEN_MINUTES);
    expect(mockWriteFile).toHaveBeenCalledTimes(2);

    const closing = handleWindowClose();

    await answer("Don't Save");
    await closing;
    expect(pending()).toEqual([]);
    finish();
    await jest.advanceTimersByTimeAsync(0);
    expect(pending()).toEqual([]);
    await jest.advanceTimersByTimeAsync(TEN_MINUTES);
    expect(pending()).toEqual([]);
    expect(mockWriteFile).toHaveBeenCalledTimes(2);
  });

  it('declines a close and keeps the backup when the disk write throws', async () => {
    await editAndBackUp();

    const log = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      mockSaveFile.mockRejectedValueOnce(new Error('disk full'));

      const closing = handleWindowClose();

      await answer('Save');
      await closing;
      expect(mockPopUpError).toHaveBeenCalledWith({ message: "Couldn't save. Try again." });
      expect(mockSend).toHaveBeenLastCalledWith('close-reply', false);
      expect(pending()).toHaveLength(1);
    } finally {
      log.mockRestore();
    }
  });

  it('agrees to close a tab with nothing unsaved without asking', async () => {
    await handleWindowClose();

    expect(mockPopUp).not.toHaveBeenCalled();
    expect(mockSend).toHaveBeenCalledWith('close-reply', true);
  });

  it('keeps the entry when none of that happens, and the next run finds it', async () => {
    await editAndBackUp('Box');

    // the app goes away without a save, a reset or a close reply; a new run starts
    mockSessionId = 'run-2';
    resetPendingBackupsForTesting();

    expect(claimRecoveryNotice()).toBe(true);
    expect(listRecoverableBackups(disk[KEY])).toEqual([expect.objectContaining({ name: 'Box', sessionId: 'run-1' })]);
  });

  it('keeps the entry when the auto-save settings change under an unsaved document', async () => {
    await editAndBackUp();

    disk['auto-save-config'] = { ...config, timeInterval: 2 };
    mockSettings.onChanged();

    expect(pending()).toHaveLength(1);

    // and the timer runs on the new interval
    await jest.advanceTimersByTimeAsync(2 * 60 * 1000);
    expect(mockWriteFile).toHaveBeenCalledTimes(2);
  });

  it('records nothing for a backup that was still being written when the document was saved', async () => {
    let finishSerializing: (buffer: Buffer) => void = () => {};

    mockGenerateBeamBuffer.mockReturnValue(
      new Promise<Buffer>((resolve) => {
        finishSerializing = resolve;
      }),
    );
    await editAndBackUp();
    await mockSaveFile();
    finishSerializing(Buffer.from('beam'));
    await jest.advanceTimersByTimeAsync(0);

    expect(mockWriteFile).toHaveBeenCalledTimes(1);
    expect(pending()).toEqual([]);
  });
});
