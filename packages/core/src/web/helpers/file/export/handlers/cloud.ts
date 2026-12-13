import { pipe, prop } from 'remeda';
import { sprintf } from 'sprintf-js';

import Alert from '@core/app/actions/alert-caller';
import dialogCaller from '@core/app/actions/dialog-caller';
import Progress from '@core/app/actions/progress-caller';
import AlertConstants from '@core/app/constants/alert-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import currentFileManager from '@core/app/svgedit/currentFileManager';
import selectionManager from '@core/app/svgedit/selection';
import type { ResponseWithError } from '@core/helpers/api/flux-id';
import { axiosFluxId, getCurrentUser, getDefaultHeader } from '@core/helpers/api/flux-id';
import { captureCloudDraft, retireAfterCloudSave } from '@core/helpers/browserCopies/localFiles';
import i18n from '@core/helpers/i18n';
import { getSVGAsync } from '@core/helpers/svg-editor-helper';
import type ISVGCanvas from '@core/interfaces/ISVGCanvas';

import { generateBeamBuffer } from '../utils/beam';

let svgCanvas: ISVGCanvas;

getSVGAsync((globalSVG) => {
  svgCanvas = globalSVG.Canvas;
});

export const saveToCloud = async (uuid?: string): Promise<boolean> => {
  const { lang } = i18n;
  const id = 'upload-cloud-file';
  const user = getCurrentUser();

  if (!user) {
    dialogCaller.showLoginDialog();

    return false;
  }

  // Sign-in can change from another tab while naming, exporting or uploading.
  const account = user.email;

  // A new, explicitly named copy belongs to the signed-in user. Only the original
  // account may overwrite a project that is already bound to My Cloud.
  if (uuid && !currentFileManager.ownsCloudFile(uuid, account)) {
    Alert.popUpError({ message: lang.beambox.popup.ai_credit.relogin_to_use });

    return false;
  }

  const isCurrent = (revision: number) =>
    currentFileManager.getRevision() === revision && getCurrentUser()?.email === account;
  let fileName: string | undefined;

  // A new cloud file is named before the progress opens, so the progress never sits behind the dialog
  if (!uuid) {
    const namingRevision = currentFileManager.getRevision();
    const res = await dialogCaller.saveToCloud();

    if (res.isCancelled || !res.fileName || !isCurrent(namingRevision)) return false;

    fileName = res.fileName;
  }

  selectionManager.clearSelection();
  svgCanvas.removeUnusedDefs();

  const revision = currentFileManager.getRevision();
  const draft = uuid ? null : captureCloudDraft();

  await Progress.openNonstopProgress({ id, message: lang.global.saving });

  try {
    if (!isCurrent(revision)) return false;

    const blob = pipe(
      await generateBeamBuffer(),
      (val) => Uint8Array.from(val),
      prop('buffer'),
      (arrayBuffer) => new Blob([arrayBuffer]),
    );

    if (!isCurrent(revision)) return false;

    const form = new FormData();

    form.append('file', blob);
    form.append('workarea', useDocumentStore.getState().workarea);

    let resp: ResponseWithError;

    if (uuid) {
      resp = await axiosFluxId.put(`/api/beam-studio/cloud/file/${uuid}`, form, {
        headers: getDefaultHeader(),
        timeout: 120000,
        withCredentials: true,
      });
    } else {
      form.append('type', 'file');
      resp = await axiosFluxId.post(`/api/beam-studio/cloud/add/${fileName}`, form, {
        headers: getDefaultHeader(),
        timeout: 120000,
        withCredentials: true,
      });
    }

    // Success also authorizes a pending close. A response for an earlier revision
    // cannot answer that question or retire a draft for the current document.
    if (!isCurrent(revision)) return false;

    const { data, error, status: respStatus } = resp;

    if (error) {
      if (!error.response) {
        Alert.popUpError({ message: lang.flux_id_login.connection_fail });

        return false;
      }

      const { status, statusText } = error.response;
      const { detail, info, message } = error.response.data || {};

      if (status === 403 && detail && detail.startsWith('CSRF Failed: CSRF')) {
        Alert.popUp({
          buttonType: AlertConstants.CONFIRM_CANCEL,
          message: lang.beambox.popup.ai_credit.relogin_to_use,
          onConfirm: dialogCaller.showLoginDialog,
        });

        return false;
      }

      if (info === 'STORAGE_LIMIT_EXCEEDED') {
        Alert.popUpError({ message: lang.my_cloud.save_file.storage_limit_exceeded });

        return false;
      }

      Alert.popUpError({ caption: info, message: detail || message || `${status}: ${statusText}` });

      return false;
    }

    const { info, new_file: newUuid, status } = data;

    if (status === 'ok' && (uuid || newUuid)) {
      if (fileName) currentFileManager.setFileName(fileName);

      if (newUuid) {
        currentFileManager.setCloudUUID(newUuid, account);
      }

      currentFileManager.setHasUnsavedChanges(false, false);

      // a local document now lives in My Cloud: its web draft retires only after the server said yes
      if (draft) retireAfterCloudSave(draft).catch((error) => console.warn('Failed to retire the draft', error));

      return true;
    }

    Alert.popUpError({ message: sprintf(lang.my_cloud.save_file.server_error, `${respStatus} ${info ?? ''}`.trim()) });

    return false;
  } catch (error) {
    console.error(error);
    Alert.popUpError({ message: lang.my_cloud.save_file.failed });

    return false;
  } finally {
    Progress.popById(id);
  }
};
