// Exercise the actual unsaved-changes prompt and document identity, with no server or editor.
import type { IFile } from '@core/interfaces/IMyCloud';
import { axiosFluxId } from '@mocks/@core/helpers/api/flux-id';

const mockPopUp = jest.fn();
const mockOpenProgress = jest.fn();
const mockReadBeam = jest.fn();
const mockSave = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popById: jest.fn(),
  popUp: (...args: unknown[]) => mockPopUp(...args),
  popUpError: jest.fn(),
}));
jest.mock('@core/app/actions/dialog-caller', () => ({}));
jest.mock('@core/app/actions/dialog-controller', () => ({}));
jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: () => mockOpenProgress(),
  popById: jest.fn(),
}));
jest.mock('@core/app/components/beambox/TopBar/contexts/TopBarController', () => ({
  setHasUnsavedChange: jest.fn(),
  updateTitle: jest.fn(),
}));
jest.mock('@core/helpers/auto-save-helper', () => ({ toggleAutoSave: jest.fn() }));
jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: (...args: unknown[]) => mockReadBeam(...args) }));
jest.mock('@core/helpers/file/export/handlers/save', () => ({ saveFile: () => mockSave() }));
jest.mock('@core/helpers/fileImportHelper', () => ({}));
jest.mock('@core/helpers/symbol-helper/symbolMaker', () => ({}));
jest.mock('@core/implementations/dialog', () => ({}));
jest.mock('./flux-id', () => jest.requireActual('@mocks/@core/helpers/api/flux-id'));

import lang from '@core/app/lang/en';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import { subscribeDocumentSignals } from '@core/helpers/browserCopies/signals';

import { openFile } from './cloudFile';
import { getCurrentUser, waitForInitialization } from './flux-id';

const file: IFile = {
  created_at: '2026-12-11',
  last_modified_at: '2026-12-12',
  name: 'Remote',
  size: 4,
  thumbnail_url: null,
  uuid: 'remote',
  workarea: null,
};
const account = { email: 'first@example.com' };
const response = { data: new Blob(['scene']), status: 200 };

const openAndAnswer = async (label: string, whileAsking?: () => void) => {
  const result = openFile(file);

  expect(mockPopUp).toHaveBeenCalledTimes(1);
  expect(mockOpenProgress).not.toHaveBeenCalled();
  expect(axiosFluxId.get).not.toHaveBeenCalled();
  whileAsking?.();
  await mockPopUp.mock.calls[0][0].buttons.find((button: { label: string }) => button.label === label).onClick();

  return result;
};

describe('opening a cloud project over the current document', () => {
  const replaced = jest.fn();
  let unsubscribe: () => void;

  beforeEach(() => {
    currentFileManager.clear();
    currentFileManager.setLocalFile('/projects/Local.beam');
    currentFileManager.setHasUnsavedChanges(true);
    jest.clearAllMocks();
    window.location.hash = '#/studio/beambox';
    jest.mocked(getCurrentUser).mockReturnValue(account);
    axiosFluxId.get.mockResolvedValue(response);
    // The BEAM reader publishes a history step, which marks the document dirty.
    mockReadBeam.mockImplementation(async () => {
      currentFileManager.setHasUnsavedChanges(true);

      return true;
    });
    unsubscribe = subscribeDocumentSignals((signal) => {
      if (signal.type === 'replaced') replaced(signal.discarded);
    });
  });

  afterEach(() => unsubscribe());

  it.each([lang.alert.cancel, lang.alert.save])(
    'keeps unsaved work after cancellation or a failed save (%s)',
    async (label) => {
      mockSave.mockResolvedValue(false);

      expect((await openAndAnswer(label)).res).toBe(false);
      expect(axiosFluxId.get).not.toHaveBeenCalled();
      expect(mockReadBeam).not.toHaveBeenCalled();
      expect(currentFileManager.getPath()).toBe('/projects/Local.beam');
      expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
      expect(replaced).not.toHaveBeenCalled();
    },
  );

  it.each([lang.alert.dont_save, lang.alert.save])(
    'binds a clean cloud file only after success (%s)',
    async (label) => {
      mockSave.mockImplementation(async () => {
        currentFileManager.setHasUnsavedChanges(false);

        return true;
      });

      expect((await openAndAnswer(label)).res).toBe(true);
      expect(mockReadBeam).toHaveBeenCalledWith(response.data, expect.any(Function));
      expect(currentFileManager.getPath()).toBe(file.uuid);
      expect(currentFileManager.isCloudFile).toBe(true);
      expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
      expect(replaced).toHaveBeenCalledWith(label === lang.alert.dont_save);
    },
  );

  it('does not carry a discard decision past a failed network request', async () => {
    axiosFluxId.get.mockResolvedValueOnce({ error: {} });

    expect((await openAndAnswer(lang.alert.dont_save)).res).toBe(false);
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(replaced).not.toHaveBeenCalled();
    currentFileManager.clear();
    expect(replaced).toHaveBeenCalledWith(false);
  });

  it('can open another cloud project after saving the current cloud document', async () => {
    currentFileManager.setCloudFile({ ...file, uuid: 'old' }, account.email);
    mockSave.mockImplementationOnce(async () => {
      currentFileManager.setCloudUUID('old', account.email);
      currentFileManager.setHasUnsavedChanges(false, false);

      return true;
    });

    expect((await openAndAnswer(lang.alert.save)).res).toBe(true);
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(currentFileManager.ownsCloudFile(file.uuid, account.email)).toBe(true);
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
  });

  it('does not discard an edit that landed after asking about unsaved work', async () => {
    const result = await openAndAnswer(lang.alert.dont_save, () => currentFileManager.setHasUnsavedChanges(true));

    expect(result.res).toBe(false);
    expect(axiosFluxId.get).not.toHaveBeenCalled();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    currentFileManager.clear();
    expect(replaced).toHaveBeenCalledWith(false);
  });

  it('discards an earlier account’s download before it reaches the editor', async () => {
    currentFileManager.setHasUnsavedChanges(false);
    axiosFluxId.get.mockImplementationOnce(async () => {
      jest.mocked(getCurrentUser).mockReturnValue({ email: 'other@example.com' });

      return response;
    });

    expect((await openFile(file)).res).toBe(false);
    expect(mockReadBeam).not.toHaveBeenCalled();
    expect(replaced).not.toHaveBeenCalled();
  });

  it('withdraws permission to install the project after sign-out during decoding', async () => {
    mockReadBeam.mockImplementationOnce(async (_data: File, canApply: () => boolean) => {
      jest.mocked(getCurrentUser).mockReturnValue(null);

      return canApply();
    });

    expect((await openAndAnswer(lang.alert.dont_save)).res).toBe(false);
    expect(mockReadBeam).toHaveBeenCalledWith(response.data, expect.any(Function));
    expect(currentFileManager.getPath()).toBe('/projects/Local.beam');
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
    expect(replaced).not.toHaveBeenCalled();
  });

  it('accepts a Welcome handoff while the new renderer is initializing its signed-in user', async () => {
    currentFileManager.clear();
    jest.mocked(getCurrentUser).mockReturnValue(null);
    jest.mocked(waitForInitialization).mockImplementationOnce(async () => {
      jest.mocked(getCurrentUser).mockReturnValue(account);
    });

    expect((await openFile(file, account.email)).res).toBe(true);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(false);
  });

  it('declines a Welcome handoff for a different account before asking about unsaved work', async () => {
    expect((await openFile(file, 'other@example.com')).res).toBe(false);
    expect(mockPopUp).not.toHaveBeenCalled();
    expect(axiosFluxId.get).not.toHaveBeenCalled();
    expect(currentFileManager.getPath()).toBe('/projects/Local.beam');
  });

  it('does not start the download when startup account initialization fails', async () => {
    jest.mocked(getCurrentUser).mockReturnValue(null);
    jest.mocked(waitForInitialization).mockRejectedValueOnce(new Error('offline'));

    await expect(openFile(file, account.email)).resolves.toMatchObject({ res: false });
    expect(axiosFluxId.get).not.toHaveBeenCalled();
    expect(currentFileManager.getHasUnsavedChanges()).toBe(true);
  });
});
