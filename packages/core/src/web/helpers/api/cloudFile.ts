import alertCaller from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import { showFluxPlusWarning } from '@core/app/actions/dialog-controller';
import progressCaller from '@core/app/actions/progress-caller';
import alertConstants from '@core/app/constants/alert-constants';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import beamFileHelper from '@core/helpers/beam-file-helper';
import { cancelDiscardIntent, getDocumentGeneration } from '@core/helpers/browserCopies/signals';
import { toggleUnsavedChangedDialog } from '@core/helpers/file/export/utils/common';
import { setFileInAnotherTab } from '@core/helpers/fileImportHelper';
import { getOS } from '@core/helpers/getOS';
import i18n from '@core/helpers/i18n';
import dialog from '@core/implementations/dialog';
import type { IFile } from '@core/interfaces/IMyCloud';

import type { ResponseWithError } from './flux-id';
import { axiosFluxId, getCurrentUser, getDefaultHeader, waitForInitialization } from './flux-id';

/**
 * @typedef {Object} CheckResponseResult
 * @property {boolean} res if the request is successful
 * @property {number} [status] status code of the response
 * @property {string} [info] info of the response (usually error code)
 * @property {string} [message] message of the response (usually error message)
 * @property {boolean} [shouldCloseModal] if the MyCloud dialog should be closed
 */
interface CheckResponseResult {
  info?: string;
  message?: string;
  res: boolean;
  shouldCloseModal?: boolean;
  status?: number;
}

interface CheckResponseOptions {
  /** The caller shows the failure itself, so no error popup. Sign-in and subscription prompts still appear. */
  silent?: boolean;
}

export const checkResp = async (
  resp: ResponseWithError,
  { silent = false }: CheckResponseOptions = {},
): Promise<CheckResponseResult> => {
  const { lang } = i18n;
  const popUpError = (args: Parameters<typeof alertCaller.popUpError>[0]) => {
    if (!silent) alertCaller.popUpError(args);
  };

  if (!resp) {
    popUpError({ message: lang.flux_id_login.connection_fail });

    return { res: false };
  }

  const { error } = resp;
  // The FLUX ID interceptor returns only { error } on a failed HTTP request.
  const statusCode = error?.response?.status ?? resp.status;

  if (error) {
    if (!error.response) {
      popUpError({ message: lang.flux_id_login.connection_fail });

      return { res: false, status: statusCode };
    }

    const { status } = error.response;
    const { detail, info, message } = error.response.data || {};

    if (status === 403 && detail && detail.startsWith('CSRF Failed: CSRF')) {
      alertCaller.popUp({
        buttonType: alertConstants.CONFIRM_CANCEL,
        message: lang.beambox.popup.ai_credit.relogin_to_use,
        onConfirm: dialogCaller.showLoginDialog,
      });

      return { res: false, status: statusCode };
    }

    if (info === 'STORAGE_LIMIT_EXCEEDED') {
      alertCaller.popUpError({ message: lang.my_cloud.save_file.storage_limit_exceeded });

      return { info, message, res: false, status: statusCode };
    }

    const errorMessage = `${status}: ${[info, message, detail].filter(Boolean).join(' ')}`;

    popUpError({ message: errorMessage });

    return { info, message, res: false, status: statusCode };
  }

  let { data } = resp;

  if (data instanceof Blob && data.type === 'application/json') {
    data = JSON.parse(await data.text());
  }

  const { info, message, status } = data;

  if (status !== 'error') {
    return { res: true };
  }

  if (info === 'NOT_SUBSCRIBED') {
    showFluxPlusWarning();

    return { info, message, res: false, shouldCloseModal: true, status: statusCode };
  }

  popUpError({ caption: info, message });

  return { info, message, res: false, status: statusCode };
};

interface OperationResult<T = null> extends CheckResponseResult {
  data: null | T;
}

const isOpenCloudFile = (uuid: string) => currentFileManager.isCloudFile && currentFileManager.getPath() === uuid;

// A file selected in My Cloud need not be open. When it is, its binding also identifies the owner.
const getOperationAccount = (uuid: string): null | string => {
  const account = getCurrentUser()?.email;

  if (!account || (isOpenCloudFile(uuid) && !currentFileManager.ownsCloudFile(uuid, account))) {
    alertCaller.popUpError({ message: i18n.lang.beambox.popup.ai_credit.relogin_to_use });

    return null;
  }

  return account;
};

export const openFile = async (file: IFile, account = getCurrentUser()?.email): Promise<OperationResult<Blob>> => {
  const id = 'open-cloud-file';
  const generation = getDocumentGeneration();
  const canApply = () => account === getCurrentUser()?.email && generation === getDocumentGeneration();
  const cancelled = { data: null, res: false, shouldCloseModal: false };

  if (!account) return cancelled;

  // A new Electron tab can receive the Welcome handoff before FLUX ID finishes initializing.
  if (!getCurrentUser()) {
    try {
      await waitForInitialization();
    } catch {
      alertCaller.popUpError({ message: i18n.lang.flux_id_login.connection_fail });

      return cancelled;
    }
  }

  if (!canApply()) return cancelled;

  if (currentFileManager.getHasUnsavedChanges()) {
    const promptRevision = currentFileManager.getRevision();

    if (!(await toggleUnsavedChangedDialog())) return cancelled;

    // Save advances the revision and leaves a clean document. Don't Save covers only the
    // edits in the document that was on screen when the question opened.
    if (
      !canApply() ||
      (currentFileManager.getRevision() !== promptRevision && currentFileManager.getHasUnsavedChanges())
    ) {
      cancelDiscardIntent();

      return cancelled;
    }
  }

  const revision = currentFileManager.getRevision();
  const isStale = () => !canApply() || currentFileManager.getRevision() !== revision;

  try {
    await progressCaller.openNonstopProgress({ id, message: i18n.lang.my_cloud.loading_file });

    if (isStale()) {
      cancelDiscardIntent();

      return cancelled;
    }

    const resp = await axiosFluxId.get(`/api/beam-studio/cloud/file/${file.uuid}`, {
      responseType: 'blob',
      timeout: 120000,
      withCredentials: true,
    });
    const checkRespResult = await checkResp(resp);

    if (checkRespResult.res) {
      // The response may belong to a document replaced or edited during the download.
      if (isStale() || !(await beamFileHelper.readBeam(resp.data, canApply))) {
        cancelDiscardIntent();

        return cancelled;
      }

      currentFileManager.setCloudFile(file, account);
      // Loading publishes a history command. It is the saved baseline for this cloud document.
      currentFileManager.setHasUnsavedChanges(false);
    } else {
      cancelDiscardIntent();
    }

    return { ...checkRespResult, data: resp.data, shouldCloseModal: checkRespResult.res };
  } catch (e) {
    cancelDiscardIntent();
    console.error(e);
    alertCaller.popUpError({ message: `Error: ${i18n.lang.my_cloud.action.open}` });

    return { data: null, res: false };
  } finally {
    progressCaller.popById(id);
  }
};

export const openFileInAnotherTab = async (file: IFile): Promise<OperationResult<null>> => {
  const account = getCurrentUser()?.email;

  if (!account) return { data: null, res: false };

  setFileInAnotherTab({ account, file, type: 'cloud' });

  return { data: null, res: true };
};

export const duplicateFile = async (uuid: string): Promise<OperationResult<{ new_file: string }>> => {
  const id = 'duplicate-cloud-file';
  const account = getOperationAccount(uuid);

  if (!account) return { data: null, res: false };

  await progressCaller.openNonstopProgress({ id, message: i18n.lang.general.processing });
  try {
    if (getCurrentUser()?.email !== account) return { data: null, res: false };

    const resp = await axiosFluxId.put(
      `/api/beam-studio/cloud/file/operation/${uuid}`,
      { method: 'duplicate' },
      { headers: getDefaultHeader(), withCredentials: true },
    );
    const checkRespResult = await checkResp(resp);

    if (getCurrentUser()?.email !== account) return { data: null, res: false };

    return { ...checkRespResult, data: resp.data };
  } catch (e) {
    console.error(e);
    alertCaller.popUpError({ message: `Error: ${i18n.lang.my_cloud.action.duplicate}` });

    return { data: null, res: false };
  } finally {
    progressCaller.popById(id);
  }
};

export const downloadFile = async (file: IFile): Promise<void> => {
  const id = 'download-cloud-file';
  const account = getOperationAccount(file.uuid);

  if (!account) return;

  await progressCaller.openNonstopProgress({ id, message: i18n.lang.my_cloud.loading_file });

  const langFile = i18n.lang.topmenu.file;

  try {
    if (getCurrentUser()?.email !== account) return;

    const resp = await axiosFluxId.get(`/api/beam-studio/cloud/file/${file.uuid}`, {
      responseType: 'blob',
      timeout: 120000,
      withCredentials: true,
    });
    const checkRespResult = await checkResp(resp);

    if (!checkRespResult.res || getCurrentUser()?.email !== account) {
      return;
    }

    const content = resp.data;
    const osName = getOS();

    await dialog.writeFileDialog(
      () => content,
      langFile.save_scene,
      osName === 'Linux' ? `${file.name}.beam` : file.name,
      [
        {
          extensions: ['beam'],
          name: osName === 'MacOS' ? `${langFile.scene_files} (*.beam)` : langFile.scene_files,
        },
        {
          extensions: ['*'],
          name: langFile.all_files,
        },
      ],
    );
  } catch (e) {
    console.error(e);
    alertCaller.popUpError({ message: `Error: ${i18n.lang.my_cloud.action.download}` });
  } finally {
    progressCaller.popById(id);
  }
};

export const renameFile = async (uuid: string, newName: string): Promise<OperationResult> => {
  const id = 'rename-cloud-file';

  if (newName) {
    const account = getOperationAccount(uuid);
    const isBound = isOpenCloudFile(uuid);
    const revision = currentFileManager.getRevision();

    if (!account) return { data: null, res: false };

    await progressCaller.openNonstopProgress({ id, message: i18n.lang.general.processing });
    try {
      if (account !== getCurrentUser()?.email) return { data: null, res: false };

      const resp = await axiosFluxId.put(
        `/api/beam-studio/cloud/file/operation/${uuid}`,
        { data: newName, method: 'rename' },
        { headers: getDefaultHeader(), withCredentials: true },
      );
      const checkRespResult = await checkResp(resp);

      if (account !== getCurrentUser()?.email) return { data: null, res: false };

      if (checkRespResult.res && isBound && revision === currentFileManager.getRevision()) {
        currentFileManager.setFileName(newName);
      }

      return { ...checkRespResult, data: null };
    } catch (e) {
      console.error(e);
      alertCaller.popUpError({ message: `Error: ${i18n.lang.my_cloud.action.rename}` });

      return { data: null, res: false };
    } finally {
      progressCaller.popById(id);
    }
  }

  return { data: null, res: false };
};

export const deleteFile = async (uuid: string): Promise<OperationResult> => {
  const id = 'delete-cloud-file';
  const account = getOperationAccount(uuid);

  if (!account) return { data: null, res: false };

  await progressCaller.openNonstopProgress({ id, message: i18n.lang.general.processing });
  try {
    if (getCurrentUser()?.email !== account) return { data: null, res: false };

    const resp = await axiosFluxId.delete(`/api/beam-studio/cloud/file/${uuid}`, {
      headers: getDefaultHeader(),
      withCredentials: true,
    });
    const checkRespResult = await checkResp(resp);

    if (getCurrentUser()?.email !== account) return { data: null, res: false };

    if (checkRespResult.res && isOpenCloudFile(uuid) && currentFileManager.ownsCloudFile(uuid, account)) {
      currentFileManager.setCloudUUID(null);
    }

    return { ...checkRespResult, data: null };
  } catch (e) {
    console.error(e);
    alertCaller.popUpError({ message: `Error: ${i18n.lang.my_cloud.action.delete}` });

    return { data: null, res: false };
  } finally {
    progressCaller.popById(id);
  }
};

/**
 * `data` is null when the list could not be loaded: an empty array would read as "you have no files".
 * With `silent` the caller shows the failure in place of the list, so no error popup is raised.
 */
export const list = async ({ silent = false }: CheckResponseOptions = {}): Promise<OperationResult<IFile[]>> => {
  try {
    const resp = await axiosFluxId.get('/api/beam-studio/cloud/list', { withCredentials: true });
    const checkRespResult = await checkResp(resp, { silent });

    if (checkRespResult.res) {
      return { ...checkRespResult, data: resp.data.data.files };
    }

    return { ...checkRespResult, data: null };
  } catch (e) {
    console.error(e);

    return { data: null, res: false };
  }
};

export default {
  checkResp,
  deleteFile,
  downloadFile,
  duplicateFile,
  list,
  openFile,
  openFileInAnotherTab,
  renameFile,
};
