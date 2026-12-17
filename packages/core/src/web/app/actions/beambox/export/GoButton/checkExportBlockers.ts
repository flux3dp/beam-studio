import alertCaller from '@core/app/actions/alert-caller';
import constant, { adorModels, promarkModels } from '@core/app/actions/beambox/constant';
import { executeFirmwareUpdate } from '@core/app/actions/beambox/menuDeviceActions';
import curveEngravingModeController from '@core/app/actions/canvas/curveEngravingModeController';
import { getAddOnInfo } from '@core/app/constants/addOn';
import alertConstants from '@core/app/constants/alert-constants';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { PWM_BITMAP } from '@core/app/svgedit/bitmapInstances/model';
import { getCanvasLayerSelector } from '@core/app/svgedit/canvases/scope';
import { PHOTO_3D_ATTR, STL_ATTR } from '@core/app/svgedit/stl/constants';
import workareaManager from '@core/app/svgedit/workarea';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import isDev from '@core/helpers/is-dev';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { hasModuleLayer } from '@core/helpers/layer-module/layer-module-helper';
import VersionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { ILang } from '@core/interfaces/ILang';

import { showFirmwareTooOldAlert } from '../showFirmwareTooOldAlert';
import { showUnavailableWorkareaAlert } from '../showUnavailableWorkareaAlert';

/**
 * The checks that stop a Start outright (firmware, backend or document incompatible with the selected
 * machine). They run before any warning or confirmation, so a job that cannot be sent never asks the
 * user to confirm anything first. Each shows its own alert; false ends the Start.
 */
export const checkExportBlockers = async (device: IDeviceInfo, lang: ILang): Promise<boolean> => {
  const workarea = device.model;
  const isPromark = promarkModels.has(workarea);
  const workareaObj = getWorkarea(workarea);
  const layers = [
    ...document.querySelectorAll(`#svgcontent > g.layer${getCanvasLayerSelector()}:not([display="none"])`),
  ];
  const addOnInfo = getAddOnInfo(workarea);
  const isCurveEngravingTask = curveEngravingModeController.hasArea() && addOnInfo.curveEngraving;

  if (
    isCurveEngravingTask &&
    workarea === 'fbm2' &&
    hasModuleLayer(
      workareaObj.supportedModules!.filter(
        (module) => module !== LayerModule.LASER_UNIVERSAL && module !== LayerModule.UV_PRINT,
      ),
      { checkRepeat: true, checkVisible: true },
    )
  ) {
    alertCaller.popUp({
      message: lang.beambox.popup.no_curve_engraving_with_modules,
    });

    return false;
  }

  const vc = VersionChecker(device.version);
  const isAdor = adorModels.has(device.model);

  // BeamGo has no PWM and no Beambox firmware to update to: Swiftray just leaves it out
  if (device.model !== 'fbg1' && !vc.meetRequirement(isAdor ? 'ADOR_PWM' : 'PWM')) {
    if (layers.some((layer) => layer.querySelector(PWM_BITMAP))) {
      const res = await new Promise((resolve) => {
        alertCaller.popUp({
          buttonType: alertConstants.CONFIRM_CANCEL,
          message: lang.topbar.alerts.pwm_unavailable,
          onCancel: () => resolve(false),
          onClose: () => resolve(false),
          onConfirm: () => resolve(true),
          type: alertConstants.SHOW_POPUP_ERROR,
        });
      });

      if (res) {
        executeFirmwareUpdate(device);
      }

      return false;
    }
  }

  // Unsupported models ignore data-laserFrequency entirely, so a value kept from another workarea must not block them
  if (workareaObj.defaultLaserFrequency && !vc.meetRequirement('LASER_FREQUENCY')) {
    const hasLaserFrequency = layers.some(
      (layer) =>
        getData(layer, 'module') === LayerModule.LASER_UNIVERSAL && (getData(layer, 'laserFrequency') ?? 0) > 0,
    );

    if (hasLaserFrequency) {
      const res = await new Promise((resolve) => {
        alertCaller.popUp({
          buttonType: alertConstants.CONFIRM_CANCEL,
          message: lang.topbar.alerts.laser_frequency_unavailable,
          onCancel: () => resolve(false),
          onClose: () => resolve(false),
          onConfirm: () => resolve(true),
          type: alertConstants.SHOW_POPUP_ERROR,
        });
      });

      if (res) {
        executeFirmwareUpdate(device);
      }

      return false;
    }
  }

  const documentState = useDocumentStore.getState();
  const { 'enable-job-origin': enableJobOrigin, rotary_mode: rotaryMode } = documentState;

  if (addOnInfo.jobOrigin && enableJobOrigin) {
    if (!vc.meetRequirement(isAdor ? 'ADOR_JOB_ORIGIN' : 'JOB_ORIGIN')) {
      const res = await new Promise((resolve) => {
        alertCaller.popUp({
          buttonType: alertConstants.CONFIRM_CANCEL,
          message: lang.topbar.alerts.job_origin_unavailable,
          onCancel: () => resolve(false),
          onClose: () => resolve(false),
          onConfirm: () => resolve(true),
          type: alertConstants.SHOW_POPUP_ERROR,
        });
      });

      if (res) {
        executeFirmwareUpdate(device);
      }

      return false;
    }
  }

  // inner engraving: an old swiftray silently ignores stlObjects and would engrave nothing, so check
  // before the (potentially tens of MB) mesh payload is even built. checkVersion shows its own alert
  if (
    document.querySelector(`#svgcontent [${STL_ATTR.marker}]`) &&
    !swiftrayClient.checkVersion('SWIFTRAY_SUPPORT_STL')
  ) {
    return false;
  }

  if (
    document.querySelector(`#svgcontent [${PHOTO_3D_ATTR.marker}]`) &&
    !swiftrayClient.checkVersion('SWIFTRAY_SUPPORT_POINT_CLOUD')
  ) {
    return false;
  }

  if (isPromark && rotaryMode && !swiftrayClient.checkVersion('PROMARK_ROTARY')) {
    return false;
  }

  const showForceUpdateAlert = (id: string) => {
    alertCaller.popUp({
      buttonLabels: [lang.update.update],
      buttonType: alertConstants.CUSTOM_CANCEL,
      callbacks: () => executeFirmwareUpdate(device),
      id,
      message: lang.update.firmware.force_update_message,
      onCancel: () => {},
      type: alertConstants.SHOW_POPUP_ERROR,
    });
  };
  const { model, version } = device;

  if (version === '4.1.1' && model !== 'fhexa1') {
    showForceUpdateAlert('4.1.1-version-alert');

    return false;
  }

  // Check 4.1.5 / 4.1.6 rotary
  if (rotaryMode && ['4.1.5', '4.1.6'].includes(version) && model !== 'fhexa1') {
    showForceUpdateAlert('4.1.5,6-rotary-alert');

    return false;
  }

  if (!isDev() && adorModels.has(model)) {
    if (!vc.meetRequirement('ADOR_FCODE_V3')) {
      showForceUpdateAlert('ador-fcode-v3');

      return false;
    }

    if (rotaryMode && !vc.meetRequirement('ADOR_ROTARY')) {
      showForceUpdateAlert('ador-rotary');

      return false;
    }
  }

  // BeamGo reports its own firmware line (e.g. V2.0.79)
  if (model !== 'fbg1' && !vc.meetRequirement('USABLE_VERSION')) {
    showFirmwareTooOldAlert('fatal-occurred');

    return false;
  }

  const currentWorkarea = workareaManager.model;
  const allowedWorkareas: ReadonlyArray<string> = constant.allowedWorkarea[model];

  if (currentWorkarea && allowedWorkareas) {
    if (!allowedWorkareas.includes(currentWorkarea)) {
      if (useCanvasStore.getState().mode === CanvasMode.PathPreview) {
        showUnavailableWorkareaAlert({
          endsPreview: () => {
            const canvas = useCanvasStore.getState();

            if (canvas.mode === CanvasMode.PathPreview) canvas.togglePathPreview();
          },
        });
      } else {
        showUnavailableWorkareaAlert();
      }

      return false;
    }
  }

  return true;
};
