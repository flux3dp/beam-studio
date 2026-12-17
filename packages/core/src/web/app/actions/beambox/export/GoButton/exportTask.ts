import alertCaller from '@core/app/actions/alert-caller';
import ExportFuncs from '@core/app/actions/beambox/export-funcs';
import progressCaller from '@core/app/actions/progress-caller';
import { getAddOnInfo } from '@core/app/constants/addOn';
import alertConstants from '@core/app/constants/alert-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';
import alertConfig from '@core/helpers/api/alert-config';
import checkOldFirmware from '@core/helpers/device/checkOldFirmware';
import promarkButtonHandler from '@core/helpers/device/promark/promark-button-handler';
import { hasVariableText } from '@core/helpers/variableText';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { ILang } from '@core/interfaces/ILang';

export const warnJobOrigin = async (device: IDeviceInfo, lang: ILang): Promise<void> => {
  const { model } = device;
  const addOnInfo = getAddOnInfo(model);
  const documentState = useDocumentStore.getState();

  if (addOnInfo.jobOrigin && documentState['enable-job-origin'] && !alertConfig.read('skip-job-origin-warning')) {
    await new Promise((resolve) => {
      alertCaller.popUp({
        callbacks: () => resolve(null),
        checkbox: {
          callbacks: () => {
            alertConfig.write('skip-job-origin-warning', true);
            resolve(null);
          },
          text: lang.alert.dont_show_again,
        },
        message: lang.topbar.alerts.job_origin_warning,
        type: alertConstants.SHOW_POPUP_WARNING,
      });
    });
  }
};

export const exportTask = async (
  device: IDeviceInfo,
  byHandler: boolean,
  lang: ILang,
  signal?: AbortSignal,
): Promise<void> => {
  // the hard blocks (firmware, work area) already ran in checkExportBlockers
  // BeamGo has its own firmware line, so the Beambox update suggestion does not apply.
  const res = device.model === 'fbg1' || (await checkOldFirmware(device.version));

  if (!res || signal?.aborted) {
    return;
  }

  await warnJobOrigin(device, lang);

  if (signal?.aborted) return;

  if (hasVariableText({ visibleOnly: true }) && !alertConfig.read('skip_variable_text_warning')) {
    await new Promise((resolve) => {
      alertCaller.popUp({
        callbacks: () => resolve(null),
        checkbox: {
          callbacks: () => {
            alertConfig.write('skip_variable_text_warning', true);
            resolve(null);
          },
          text: lang.alert.dont_show_again,
        },
        message: lang.topbar.alerts.variable_text_warning,
        type: alertConstants.SHOW_POPUP_WARNING,
      });
    });
  }

  if (signal?.aborted) return;

  promarkButtonHandler.setStatus('uploading');
  progressCaller.popById('preparing-export');

  if (signal) await ExportFuncs.uploadFcode(device, byHandler, signal);
  else await ExportFuncs.uploadFcode(device, byHandler);
};
