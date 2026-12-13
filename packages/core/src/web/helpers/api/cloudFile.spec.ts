import type { IFile } from '@core/interfaces/IMyCloud';
import { axiosFluxId } from '@mocks/@core/helpers/api/flux-id';
import { __setMockOS } from '@mocks/@core/helpers/getOS';

const mockPopUpError = jest.fn();
const mockPopUp = jest.fn();

jest.mock('@core/app/actions/alert-caller', () => ({
  popUp: (...args: any[]) => mockPopUp(...args),
  popUpError: (...args: any[]) => mockPopUpError(...args),
}));

const mockShowLoginDialog = jest.fn();

jest.mock('@core/app/actions/dialog-caller', () => ({
  showLoginDialog: (...args: any[]) => mockShowLoginDialog(...args),
}));

const mockShowFluxPlusWarning = jest.fn();

jest.mock('@core/app/actions/dialog-controller', () => ({
  showFluxPlusWarning: (...args: any[]) => mockShowFluxPlusWarning(...args),
}));

const mockOpenNonstopProgress = jest.fn();
const mockPopById = jest.fn();

jest.mock('@core/app/actions/progress-caller', () => ({
  openNonstopProgress: (...args: any[]) => mockOpenNonstopProgress(...args),
  popById: (...args: any[]) => mockPopById(...args),
}));

const mockSetCloudFile = jest.fn();
const mockSetFileName = jest.fn();
const mockSetCloudUUID = jest.fn();
const mockGetPath = jest.fn();
const mockGetRevision = jest.fn(() => 0);
const mockOwnsCloudFile = jest.fn();
const mockIsCloudFile = jest.fn(() => false);

jest.mock('@core/app/svgedit/currentFileManager', () => ({
  getHasUnsavedChanges: () => false,
  getPath: (...args: any[]) => mockGetPath(...args),
  getRevision: () => mockGetRevision(),
  get isCloudFile() {
    return mockIsCloudFile();
  },
  ownsCloudFile: (...args: unknown[]) => mockOwnsCloudFile(...args),
  setCloudFile: (...args: any[]) => mockSetCloudFile(...args),
  setCloudUUID: (...args: any[]) => mockSetCloudUUID(...args),
  setFileName: (...args: any[]) => mockSetFileName(...args),
  setHasUnsavedChanges: jest.fn(),
}));

const mockReadBeam = jest.fn();

jest.mock('@core/helpers/beam-file-helper', () => ({ readBeam: (...args: any[]) => mockReadBeam(...args) }));
jest.mock('@core/helpers/file/export/utils/common', () => ({ toggleUnsavedChangedDialog: jest.fn() }));

const mockSetFileInAnotherTab = jest.fn();

jest.mock('@core/helpers/fileImportHelper', () => ({
  setFileInAnotherTab: (...args: any[]) => mockSetFileInAnotherTab(...args),
}));

const mockWriteFileDialog = jest.fn();

jest.mock('@core/implementations/dialog', () => ({
  writeFileDialog: (...args: any[]) => mockWriteFileDialog(...args),
}));

// cloudFile imports flux-id by its relative path, so point it at the shared API mock.
jest.mock('./flux-id', () => jest.requireActual('@mocks/@core/helpers/api/flux-id'));

const { delete: mockDelete, get: mockGet, put: mockPut } = axiosFluxId;

import {
  checkResp,
  deleteFile,
  downloadFile,
  duplicateFile,
  list,
  openFile,
  openFileInAnotherTab,
  renameFile,
} from './cloudFile';
import { getCurrentUser, getDefaultHeader } from './flux-id';
// The central i18n mock resolves to the real en.ts, so referencing keys from it keeps
// assertions pinned to "the right lang key was used" without breaking on copy edits.
import langEn from '@core/app/lang/en';

const mockFile: IFile = {
  created_at: '2024-01-01',
  last_modified_at: '2024-01-02',
  name: 'my-scene',
  size: 1234,
  thumbnail_url: null,
  uuid: 'uuid-1',
  workarea: null,
};

describe('helpers/api/cloudFile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    __setMockOS('MacOS');
    mockIsCloudFile.mockReturnValue(false);
    mockOwnsCloudFile.mockReturnValue(true);
    jest.mocked(getCurrentUser).mockReturnValue({ email: 'owner@example.com' });
    jest.mocked(getDefaultHeader).mockReturnValue({ 'X-CSRFToken': 'token' });
    mockOpenNonstopProgress.mockResolvedValue(undefined);
  });

  describe('checkResp', () => {
    test('null response surfaces connection_fail error', async () => {
      const result = await checkResp(null as any);

      expect(mockPopUpError).toHaveBeenCalledWith({ message: langEn.flux_id_login.connection_fail });
      expect(result).toEqual({ res: false });
    });

    test('error without response surfaces connection_fail with status', async () => {
      const result = await checkResp({ error: {}, status: 500 } as any);

      expect(mockPopUpError).toHaveBeenCalledWith({ message: langEn.flux_id_login.connection_fail });
      expect(result).toEqual({ res: false, status: 500 });
    });

    test('403 CSRF failure prompts re-login', async () => {
      const result = await checkResp({
        error: {
          response: {
            data: { detail: 'CSRF Failed: CSRF token missing' },
            status: 403,
          },
        },
        status: 403,
      } as any);

      expect(mockPopUp).toHaveBeenCalledTimes(1);

      const call = mockPopUp.mock.calls[0][0];

      expect(call.message).toBe(langEn.beambox.popup.ai_credit.relogin_to_use);
      call.onConfirm();
      expect(mockShowLoginDialog).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ res: false, status: 403 });
    });

    test('STORAGE_LIMIT_EXCEEDED surfaces storage_limit_exceeded error (5-file / quota branch)', async () => {
      const result = await checkResp({
        error: {
          response: {
            data: { info: 'STORAGE_LIMIT_EXCEEDED', message: 'too many' },
            status: 400,
          },
        },
        status: 400,
      } as any);

      expect(mockPopUpError).toHaveBeenCalledWith({
        message: langEn.my_cloud.save_file.storage_limit_exceeded,
      });
      expect(result).toEqual({ info: 'STORAGE_LIMIT_EXCEEDED', message: 'too many', res: false, status: 400 });
    });

    test('error response without data still reports status without crashing', async () => {
      // Pins the `error.response.data || {}` guard: dropping it would throw on destructure.
      const result = await checkResp({ error: { response: { status: 502 } }, status: 502 } as any);

      expect(mockPopUpError).toHaveBeenCalledWith({ message: '502: ' });
      expect(result).toEqual({ info: undefined, message: undefined, res: false, status: 502 });
    });

    test('generic error builds combined message', async () => {
      const result = await checkResp({
        error: {
          response: {
            data: { detail: 'bad detail', info: 'SOME_INFO', message: 'some message' },
            status: 500,
          },
        },
        status: 500,
      } as any);

      expect(mockPopUpError).toHaveBeenCalledWith({ message: '500: SOME_INFO some message bad detail' });
      expect(result).toEqual({ info: 'SOME_INFO', message: 'some message', res: false, status: 500 });
    });

    test('success data with non-error status returns res true', async () => {
      const result = await checkResp({ data: { status: 'ok' } } as any);

      expect(mockPopUpError).not.toHaveBeenCalled();
      expect(result).toEqual({ res: true });
    });

    test('data status error with NOT_SUBSCRIBED shows FluxPlus warning', async () => {
      const result = await checkResp({
        data: { info: 'NOT_SUBSCRIBED', message: 'subscribe', status: 'error' },
        status: 200,
      } as any);

      expect(mockShowFluxPlusWarning).toHaveBeenCalledTimes(1);
      expect(result).toEqual({
        info: 'NOT_SUBSCRIBED',
        message: 'subscribe',
        res: false,
        shouldCloseModal: true,
        status: 200,
      });
    });

    test('data status error with other info shows caption error', async () => {
      const result = await checkResp({
        data: { info: 'OTHER', message: 'boom', status: 'error' },
        status: 200,
      } as any);

      expect(mockPopUpError).toHaveBeenCalledWith({ caption: 'OTHER', message: 'boom' });
      expect(result).toEqual({ info: 'OTHER', message: 'boom', res: false, status: 200 });
    });

    test('parses JSON Blob data before checking status', async () => {
      const payload = JSON.stringify({ info: 'X', message: 'blob-msg', status: 'error' });
      const blob = new Blob([payload], { type: 'application/json' });

      // jsdom's Blob has no .text() implementation; stub it while keeping instanceof Blob.
      (blob as any).text = jest.fn().mockResolvedValue(payload);

      const result = await checkResp({ data: blob } as any);

      expect(mockPopUpError).toHaveBeenCalledWith({ caption: 'X', message: 'blob-msg' });
      expect(result).toEqual({ info: 'X', message: 'blob-msg', res: false, status: undefined });
    });
  });

  describe('openFile', () => {
    test('does not replace work edited during a cloud download', async () => {
      mockGetRevision.mockReturnValueOnce(1).mockReturnValueOnce(1).mockReturnValueOnce(2);
      mockGet.mockResolvedValueOnce({ data: new Blob(['scene']), status: 200 });

      expect((await openFile(mockFile)).res).toBe(false);
      expect(mockReadBeam).not.toHaveBeenCalled();
      expect(mockSetCloudFile).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('open-cloud-file');
    });

    test('does not bind the cloud id after a rejected scene', async () => {
      mockGet.mockResolvedValueOnce({ data: new Blob(['bad']), status: 200 });
      mockReadBeam.mockResolvedValueOnce(false);

      expect(await openFile(mockFile)).toEqual({ data: null, res: false, shouldCloseModal: false });
      expect(mockSetCloudFile).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('open-cloud-file');
    });

    test('success reads beam, sets cloud file and returns data', async () => {
      mockReadBeam.mockResolvedValueOnce(true);

      const blobData = new Blob(['beam-content']);

      mockGet.mockResolvedValueOnce({ data: blobData, status: 200 });

      const result = await openFile(mockFile);

      expect(mockGet).toHaveBeenCalledWith('/api/beam-studio/cloud/file/uuid-1', {
        responseType: 'blob',
        timeout: 120000,
        withCredentials: true,
      });
      expect(mockReadBeam).toHaveBeenCalledWith(blobData, expect.any(Function));
      expect(mockSetCloudFile).toHaveBeenCalledWith(mockFile, 'owner@example.com');
      expect(result.res).toBe(true);
      expect(result.data).toBe(blobData);
      expect(result.shouldCloseModal).toBe(true);
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'open-cloud-file', message: 'Loading...' });
      expect(mockPopById).toHaveBeenCalledWith('open-cloud-file');
    });

    test('failed checkResp does not read beam and shouldCloseModal false', async () => {
      mockGet.mockResolvedValueOnce({
        error: { response: { data: { info: 'OTHER', message: 'boom' }, status: 400 } },
        status: 400,
      });

      const result = await openFile(mockFile);

      expect(mockReadBeam).not.toHaveBeenCalled();
      expect(mockSetCloudFile).not.toHaveBeenCalled();
      expect(result.res).toBe(false);
      expect(result.shouldCloseModal).toBe(false);
    });

    test('thrown error surfaces alert and returns res false', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockGet.mockRejectedValueOnce(new Error('network'));

      const result = await openFile(mockFile);

      expect(mockPopUpError).toHaveBeenCalledWith({ message: `Error: ${langEn.my_cloud.action.open}` });
      expect(result).toEqual({ data: null, res: false });
      expect(mockPopById).toHaveBeenCalledWith('open-cloud-file');
    });
  });

  describe('openFileInAnotherTab', () => {
    test('delegates to setFileInAnotherTab and returns res true', async () => {
      const result = await openFileInAnotherTab(mockFile);

      expect(mockSetFileInAnotherTab).toHaveBeenCalledWith({
        account: 'owner@example.com',
        file: mockFile,
        type: 'cloud',
      });
      expect(result).toEqual({ data: null, res: true });
    });

    test('does not hand a signed-out user’s private file to another tab', async () => {
      jest.mocked(getCurrentUser).mockReturnValue(null);
      expect((await openFileInAnotherTab(mockFile)).res).toBe(false);
      expect(mockSetFileInAnotherTab).not.toHaveBeenCalled();
    });
  });

  describe('duplicateFile', () => {
    test('skips a duplicate requested before an account switch while progress was opening', async () => {
      mockOpenNonstopProgress.mockImplementationOnce(async () => {
        jest.mocked(getCurrentUser).mockReturnValue({ email: 'other@example.com' });
      });

      expect((await duplicateFile('uuid-1')).res).toBe(false);
      expect(mockPut).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('duplicate-cloud-file');
    });

    test('puts duplicate operation with headers and returns data', async () => {
      mockPut.mockResolvedValueOnce({ data: { new_file: 'uuid-2', status: 'ok' }, status: 200 });

      const result = await duplicateFile('uuid-1');

      expect(mockPut).toHaveBeenCalledWith(
        '/api/beam-studio/cloud/file/operation/uuid-1',
        { method: 'duplicate' },
        { headers: { 'X-CSRFToken': 'token' }, withCredentials: true },
      );
      expect(result.res).toBe(true);
      expect(result.data).toEqual({ new_file: 'uuid-2', status: 'ok' });
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'duplicate-cloud-file', message: 'Processing...' });
      expect(mockPopById).toHaveBeenCalledWith('duplicate-cloud-file');
    });

    test('thrown error surfaces alert', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockPut.mockRejectedValueOnce(new Error('fail'));

      const result = await duplicateFile('uuid-1');

      expect(mockPopUpError).toHaveBeenCalledWith({ message: `Error: ${langEn.my_cloud.action.duplicate}` });
      expect(result).toEqual({ data: null, res: false });
    });
  });

  describe('downloadFile', () => {
    test('does not write the previous account’s file after sign-out', async () => {
      mockGet.mockImplementationOnce(async () => {
        jest.mocked(getCurrentUser).mockReturnValue(null);

        return { data: new Blob(['private']), status: 200 };
      });

      await downloadFile(mockFile);
      expect(mockWriteFileDialog).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('download-cloud-file');
    });

    test('success writes file dialog with beam extension (MacOS naming)', async () => {
      const content = new Blob(['data']);

      mockGet.mockResolvedValueOnce({ data: content, status: 200 });

      await downloadFile(mockFile);

      expect(mockGet).toHaveBeenCalledWith('/api/beam-studio/cloud/file/uuid-1', {
        responseType: 'blob',
        timeout: 120000,
        withCredentials: true,
      });
      expect(mockWriteFileDialog).toHaveBeenCalledTimes(1);

      const [getContent, , defaultName, filters] = mockWriteFileDialog.mock.calls[0];

      expect(getContent()).toBe(content);
      expect(defaultName).toBe('my-scene');
      expect(filters[0].extensions).toEqual(['beam']);
      expect(filters[0].name).toContain('*.beam');
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'download-cloud-file', message: 'Loading...' });
      expect(mockPopById).toHaveBeenCalledWith('download-cloud-file');
    });

    test('Linux appends .beam to default file name', async () => {
      __setMockOS('Linux');
      mockGet.mockResolvedValueOnce({ data: new Blob(['data']), status: 200 });

      await downloadFile(mockFile);

      const [, , defaultName] = mockWriteFileDialog.mock.calls[0];

      expect(defaultName).toBe('my-scene.beam');
    });

    test('failed checkResp returns early without dialog', async () => {
      mockGet.mockResolvedValueOnce({
        error: { response: { data: { info: 'OTHER', message: 'boom' }, status: 400 } },
        status: 400,
      });

      await downloadFile(mockFile);

      expect(mockWriteFileDialog).not.toHaveBeenCalled();
      expect(mockPopById).toHaveBeenCalledWith('download-cloud-file');
    });

    test('thrown error surfaces alert', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockGet.mockRejectedValueOnce(new Error('fail'));

      await downloadFile(mockFile);

      expect(mockPopUpError).toHaveBeenCalledWith({ message: `Error: ${langEn.my_cloud.action.download}` });
    });
  });

  describe('renameFile', () => {
    test('empty new name short-circuits without request', async () => {
      const result = await renameFile('uuid-1', '');

      expect(mockPut).not.toHaveBeenCalled();
      expect(mockOpenNonstopProgress).not.toHaveBeenCalled();
      expect(result).toEqual({ data: null, res: false });
    });

    test('preserves the HTTP status from the FLUX ID interceptor for a deleted file', async () => {
      mockPut.mockResolvedValueOnce({ error: { response: { status: 404 } } });

      expect(await renameFile('uuid-1', 'new-name')).toMatchObject({ res: false, status: 404 });
      expect(mockSetFileName).not.toHaveBeenCalled();
    });

    test('a rename requested before sign-out cannot change the active title', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('uuid-1');
      mockPut.mockImplementationOnce(async () => {
        jest.mocked(getCurrentUser).mockReturnValue(null);

        return { data: { status: 'ok' }, status: 200 };
      });

      expect((await renameFile('uuid-1', 'new-name')).res).toBe(false);
      expect(mockSetFileName).not.toHaveBeenCalled();
    });

    test('blocks rename of a bound cloud document after account switch', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('uuid-1');
      mockOwnsCloudFile.mockReturnValue(false);

      expect((await renameFile('uuid-1', 'new-name')).res).toBe(false);
      expect(mockPut).not.toHaveBeenCalled();
      expect(mockPopUpError).toHaveBeenCalled();
      expect(mockSetFileName).not.toHaveBeenCalled();
    });

    test('success updates current file name when it is the open cloud file', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('uuid-1');
      mockPut.mockResolvedValueOnce({ data: { status: 'ok' }, status: 200 });

      const result = await renameFile('uuid-1', 'new-name');

      expect(mockPut).toHaveBeenCalledWith(
        '/api/beam-studio/cloud/file/operation/uuid-1',
        { data: 'new-name', method: 'rename' },
        { headers: { 'X-CSRFToken': 'token' }, withCredentials: true },
      );
      expect(mockSetFileName).toHaveBeenCalledWith('new-name');
      expect(result.res).toBe(true);
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'rename-cloud-file', message: 'Processing...' });
    });

    test('success does not rename current file when path differs', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('other-uuid');
      mockPut.mockResolvedValueOnce({ data: { status: 'ok' }, status: 200 });

      await renameFile('uuid-1', 'new-name');

      expect(mockSetFileName).not.toHaveBeenCalled();
    });

    test('thrown error surfaces alert', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockPut.mockRejectedValueOnce(new Error('fail'));

      const result = await renameFile('uuid-1', 'new-name');

      expect(mockPopUpError).toHaveBeenCalledWith({ message: `Error: ${langEn.my_cloud.action.rename}` });
      expect(result).toEqual({ data: null, res: false });
    });
  });

  describe('deleteFile', () => {
    test('does not unlink the current project after an account change during deletion', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('uuid-1');
      mockDelete.mockImplementationOnce(async () => {
        jest.mocked(getCurrentUser).mockReturnValue({ email: 'other@example.com' });

        return { data: { status: 'ok' }, status: 200 };
      });

      expect((await deleteFile('uuid-1')).res).toBe(false);
      expect(mockSetCloudUUID).not.toHaveBeenCalled();
    });

    test('success deletes and clears cloud uuid for the open file', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('uuid-1');
      mockDelete.mockResolvedValueOnce({ data: { status: 'ok' }, status: 200 });

      const result = await deleteFile('uuid-1');

      expect(mockDelete).toHaveBeenCalledWith('/api/beam-studio/cloud/file/uuid-1', {
        headers: { 'X-CSRFToken': 'token' },
        withCredentials: true,
      });
      expect(mockSetCloudUUID).toHaveBeenCalledWith(null);
      expect(result.res).toBe(true);
      expect(mockOpenNonstopProgress).toHaveBeenCalledWith({ id: 'delete-cloud-file', message: 'Processing...' });
      expect(mockPopById).toHaveBeenCalledWith('delete-cloud-file');
    });

    test('does not clear cloud uuid when deleting a different file', async () => {
      mockIsCloudFile.mockReturnValue(true);
      mockGetPath.mockReturnValue('other-uuid');
      mockDelete.mockResolvedValueOnce({ data: { status: 'ok' }, status: 200 });

      await deleteFile('uuid-1');

      expect(mockSetCloudUUID).not.toHaveBeenCalled();
    });

    test('thrown error surfaces alert', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockDelete.mockRejectedValueOnce(new Error('fail'));

      const result = await deleteFile('uuid-1');

      expect(mockPopUpError).toHaveBeenCalledWith({ message: `Error: ${langEn.my_cloud.action.delete}` });
      expect(result).toEqual({ data: null, res: false });
    });
  });

  describe('list', () => {
    test('success returns files array', async () => {
      const files = [mockFile];

      mockGet.mockResolvedValueOnce({ data: { data: { files }, status: 'ok' }, status: 200 });

      const result = await list();

      expect(mockGet).toHaveBeenCalledWith('/api/beam-studio/cloud/list', { withCredentials: true });
      expect(result.res).toBe(true);
      expect(result.data).toBe(files);
    });

    test('failed checkResp returns no data, so it cannot be read as an empty cloud', async () => {
      mockGet.mockResolvedValueOnce({
        error: { response: { data: { info: 'OTHER', message: 'boom' }, status: 400 } },
        status: 400,
      });

      const result = await list();

      expect(result.res).toBe(false);
      expect(result.data).toBeNull();
      expect(mockPopUpError).toHaveBeenCalledTimes(1);
    });

    test('silent failure raises no popup', async () => {
      mockGet.mockResolvedValueOnce({ error: {}, status: 0 });

      const result = await list({ silent: true });

      expect(result.res).toBe(false);
      expect(result.data).toBeNull();
      expect(mockPopUpError).not.toHaveBeenCalled();
    });

    test('thrown error returns no data with res false', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockGet.mockRejectedValueOnce(new Error('fail'));

      const result = await list();

      expect(result).toEqual({ data: null, res: false });
    });
  });
});
