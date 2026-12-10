import { sprintf } from 'sprintf-js';

import alertCaller from '@core/app/actions/alert-caller';
import constant, { promarkModels } from '@core/app/actions/beambox/constant';
import { executeFirmwareUpdate } from '@core/app/actions/beambox/menuDeviceActions';
import curveEngravingModeController from '@core/app/actions/canvas/curveEngravingModeController';
import Dialog from '@core/app/actions/dialog-caller';
import { showPromarkSettings } from '@core/app/components/dialogs/promark/PromarkSettings';
import { describeLensProfileKey } from '@core/app/components/dialogs/promark/useLensProfiles';
import { showVectorSpeedConstraintSetting } from '@core/app/components/settings/modal/SettingsModal';
import { getAddOnInfo } from '@core/app/constants/addOn';
import alertConstants from '@core/app/constants/alert-constants';
import { getWarningSpeed } from '@core/app/constants/curveEngraving';
import { LayerModule } from '@core/app/constants/layer-module/layer-modules';
import { LaserType } from '@core/app/constants/promark-constants';
import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useCurveEngravingStore } from '@core/app/stores/curveEngravingStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import { useGlobalPreferenceStore } from '@core/app/stores/globalPreferenceStore';
import { getStorage } from '@core/app/stores/storageStore';
import { PHOTO_3D_ATTR, STL_ATTR } from '@core/app/svgedit/stl/constants';
import { getAutoFeeder } from '@core/helpers/addOn';
import { isInnerEngravingActive } from '@core/helpers/addOn/innerEngraving';
import alertConfig from '@core/helpers/api/alert-config';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import { getDocumentLensProfile } from '@core/helpers/device/promark/lens-profiles';
import promarkDataStore from '@core/helpers/device/promark/promark-data-store';
import { hasCutLayerWithFill, showCutLayerFillAlert } from '@core/helpers/layer/check-cut-layer-fill';
import { getData } from '@core/helpers/layer/layer-config-helper';
import { getLayerName } from '@core/helpers/layer/layer-helper';
import { hasModuleLayer } from '@core/helpers/layer-module/layer-module-helper';
import round from '@core/helpers/math/round';
import SymbolMaker from '@core/helpers/symbol-helper/symbolMaker';
import VersionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { ILang } from '@core/interfaces/ILang';

import { checkInnerEngravingObjects, hasInnerEngravingObjectWarnings } from './checkInnerEngravingObjects';
import { countObjectsOutsideWorkarea } from './checkObjectsOutsideWorkarea';

export const handleExportAlerts = async (device: IDeviceInfo, lang: ILang): Promise<boolean> => {
  const workarea = device.model;
  const isPromark = promarkModels.has(workarea);
  const workareaObj = getWorkarea(workarea);
  const layers = [...document.querySelectorAll('#svgcontent > g.layer:not([display="none"])')];
  const addOnInfo = getAddOnInfo(workarea);
  const isAutoFeederTask = getAutoFeeder({ addOnInfo });
  const isCurveEngravingTask = curveEngravingModeController.hasArea() && addOnInfo.curveEngraving;

  if (
    isCurveEngravingTask &&
    workarea === 'fbm2' &&
    hasModuleLayer(
      workareaObj.supportedModules!.filter(
        (module) => ![LayerModule.LASER_UNIVERSAL, LayerModule.UV_PRINT].includes(module),
      ),
      { checkRepeat: true, checkVisible: true },
    )
  ) {
    alertCaller.popUp({
      message: lang.beambox.popup.no_curve_engraving_with_modules,
    });

    return false;
  }

  if (!constant.highPowerModels.includes(workarea)) {
    // in DOM order, which is the order of the Layers panel
    const highPowerRows = layers.flatMap((layer) => {
      const strength = Number(layer.getAttribute('data-strength'));
      const diode = Number(layer.getAttribute('data-diode'));

      if (!(strength > 70 && diode !== 1)) return [];

      return [
        sprintf(lang.topbar.alerts.high_power_layer_value, getLayerName(layer) || lang.topbar.untitled, `${strength}%`),
      ];
    });

    if (!alertConfig.read('skip-high-power-confirm') && highPowerRows.length > 0) {
      const confirmed = await Dialog.showConfirmPromptDialog({
        alertConfigKey: 'skip-high-power-confirm',
        caption: lang.topbar.alerts.power_too_high,
        confirmValue: lang.topbar.alerts.power_too_high_confirm,
        listItems: highPowerRows,
        listTitle: lang.topbar.alerts.high_power_layers,
        message: lang.topbar.alerts.power_too_high_msg,
      });

      if (!confirmed) {
        return false;
      }
    }
  }

  const vc = VersionChecker(device.version);
  const isAdor = constant.adorModels.includes(device.model);

  if (!vc.meetRequirement(isAdor ? 'ADOR_PWM' : 'PWM')) {
    if (layers.some((layer) => layer.querySelector('image[data-pwm="1"]'))) {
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

  let hasJobOrigin = false;
  const { 'enable-job-origin': enableJobOrigin, rotary_mode: rotaryMode } = useDocumentStore.getState();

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

    hasJobOrigin = true;
  }

  const globalPreference = useGlobalPreferenceStore.getState();

  if (isAutoFeederTask && !alertConfig.read('skip-auto-feeder-instruction')) {
    let animationSrcs = [
      { src: 'video/bb2-auto-feeder/top-down.webm', type: 'video/webm' },
      { src: 'video/bb2-auto-feeder/top-down.mp4', type: 'video/mp4' },
    ];

    if (hasJobOrigin) {
      animationSrcs = [
        { src: 'video/bb2-auto-feeder/job-origin.webm', type: 'video/webm' },
        { src: 'video/bb2-auto-feeder/job-origin.mp4', type: 'video/mp4' },
      ];
    } else if (globalPreference['reverse-engraving']) {
      animationSrcs = [
        { src: 'video/bb2-auto-feeder/bottom-up.webm', type: 'video/webm' },
        { src: 'video/bb2-auto-feeder/bottom-up.mp4', type: 'video/mp4' },
      ];
    }

    await new Promise<void>((resolve) => {
      alertCaller.popUp({
        animationSrcs,
        callbacks: resolve,
        caption: lang.beambox.document_panel.auto_feeder,
        checkbox: {
          callbacks: () => {
            alertConfig.write('skip-auto-feeder-instruction', true);
            resolve();
          },
          text: lang.alert.dont_show_again,
        },
        message: lang.beambox.popup.auto_feeder_origin,
        onClose: () => resolve(),
      });
    });
  }

  if (isInnerEngravingActive()) {
    const warnings = checkInnerEngravingObjects();

    if (hasInnerEngravingObjectWarnings(warnings)) {
      const details = [
        warnings.hasInvalidEngravableArea ? lang.inner_engraving.invalid_engraving_area : '',
        warnings.outOfRange ? sprintf(lang.inner_engraving.objects_out_of_range, { count: warnings.outOfRange }) : '',
        warnings.overlaps ? sprintf(lang.inner_engraving.objects_overlap, { count: warnings.overlaps }) : '',
        warnings.wrongLayerOrder
          ? sprintf(lang.inner_engraving.objects_below_previous_layer, { count: warnings.wrongLayerOrder })
          : '',
      ].filter(Boolean);
      const confirmed = await new Promise<boolean>((resolve) => {
        alertCaller.popUp({
          buttonType: alertConstants.CONFIRM_CANCEL,
          caption: lang.inner_engraving.export_warning_title,
          id: 'inner-engraving-export-warning',
          message: `${details.join('\n')}\n\n${lang.inner_engraving.continue_export}`,
          messageIcon: 'warning',
          onCancel: () => resolve(false),
          onClose: () => resolve(false),
          onConfirm: () => resolve(true),
        });
      });

      if (!confirmed) return false;
    }
  } else {
    // 2D: artwork that extends past the work area; shown on every such Start, no "don't show again"
    const outsideCount = countObjectsOutsideWorkarea();

    if (outsideCount > 0) {
      const confirmed = await new Promise<boolean>((resolve) => {
        alertCaller.popUp({
          buttons: [
            // focused, so Enter on opening cancels; Esc presses it too
            { autoFocus: true, isDismiss: true, label: lang.alert.cancel, onClick: () => resolve(false) },
            { label: lang.beambox.popup.still_continue, onClick: () => resolve(true) },
          ],
          caption: lang.topbar.alerts.check_work_area,
          // buttons and message wrap on narrow screens; the message describes the dialog
          footerLayout: 'stack-below-600',
          id: 'objects-outside-work-area',
          message: `${lang.topbar.alerts.outside_work_area_message}\n${sprintf(lang.topbar.alerts.objects_to_check, { count: outsideCount })}`,
          messageIcon: 'warning',
        });
      });

      if (!confirmed) return false;
    }
  }

  // The machine cannot read its Z position, so the focus is entirely the user's to set and getting
  // it wrong ruins the whole workpiece — the single largest operational risk in this feature. Shown
  // here rather than only in the material settings because this is the last moment it can still be
  // acted on. Confirm-only, with the usual opt-out: it is a reminder, not a decision.
  if (isInnerEngravingActive() && !alertConfig.read('skip-inner-engraving-focus-reminder')) {
    await new Promise<void>((resolve) => {
      alertCaller.popUp({
        callbacks: resolve,
        caption: lang.beambox.document_panel.inner_engraving,
        checkbox: {
          callbacks: () => {
            alertConfig.write('skip-inner-engraving-focus-reminder', true);
            resolve();
          },
          text: lang.alert.dont_show_again,
        },
        message: lang.inner_engraving_settings.focus_reminder,
        messageIcon: 'warning',
        onClose: () => resolve(),
      });
    });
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

  if (hasCutLayerWithFill(layers)) await showCutLayerFillAlert();

  if (isPromark) {
    if (rotaryMode && !swiftrayClient.checkVersion('PROMARK_ROTARY')) {
      return false;
    }

    const lensProfile = getDocumentLensProfile(device.serial);

    if (lensProfile.source === 'fallback' && !alertConfig.read('skip-lens-not-calibrated-warning')) {
      const t = lang.promark_settings;
      const choice = await new Promise<'cancel' | 'settings' | 'skip'>((resolve) => {
        alertCaller.popUp({
          buttonLabels: [t.go_to_settings, lang.global.skip],
          callbacks: [() => resolve('settings'), () => resolve('skip')],
          caption: t.lens_not_calibrated_caption,
          checkbox: {
            callbacks: [
              () => resolve('settings'),
              () => {
                alertConfig.write('skip-lens-not-calibrated-warning', true);
                resolve('skip');
              },
            ],
            text: lang.alert.dont_show_again,
          },
          id: 'lens-not-calibrated',
          message: sprintf(
            t.lens_not_calibrated,
            describeLensProfileKey(
              lensProfile.key,
              promarkDataStore.get(device.serial, 'info')?.laserType ?? LaserType.Desktop,
              t,
            ),
          ),
          messageIcon: 'warning',
          onClose: () => resolve('cancel'),
          primaryButtonIndex: 0,
        });
      });

      if (choice === 'settings') showPromarkSettings(device);

      if (choice !== 'skip') return false;
    }

    // Skip speed check for promark
    return true;
  }

  /** false when the user chose to open Preferences: that ends this export */
  const handleSpeedAlert = async (): Promise<boolean> => {
    const curveSpeedLimit = isCurveEngravingTask
      ? getWarningSpeed(workarea, useCurveEngravingStore.getState().maxAngle)
      : null;
    const vectorSpeedLimit =
      (isAutoFeederTask && addOnInfo.autoFeeder?.vectorSpeedLimit) || workareaObj.vectorSpeedLimit;

    if (!curveSpeedLimit && !vectorSpeedLimit) return true;

    const doLayerContainVectors = (layer: Element) => {
      const paths: SVGElement[] = Array.from(layer.querySelectorAll('path, rect, ellipse, polygon, line'));
      const uses: SVGUseElement[] = Array.from(layer.querySelectorAll('use'));

      for (let i = 0; i < uses.length; i++) {
        const use = uses[i];
        const href = use.getAttribute('xlink:href');
        const elem = document.querySelector(`${href}`);

        if (!elem) continue;

        paths.push(...(Array.from(elem.querySelectorAll('path, rect, ellipse, polygon, line')) as SVGElement[]));

        if (use.getAttribute('data-wireframe') === 'true') return true;
      }

      return paths.some((path) => {
        const fill = path.getAttribute('fill');
        const fillOpacity = Number.parseFloat(path.getAttribute('fill-opacity') ?? '1');

        return fill === 'none' || fill === '#FFF' || fill === '#FFFFFF' || fillOpacity === 0;
      });
    };

    const isLayerTooFast = (layer: Element) => {
      if (layer.getAttribute('display') === 'none') {
        return { curve: false, vector: false };
      }

      const speed = getData(layer, 'speed') ?? 20;

      return {
        curve: curveSpeedLimit !== null && speed > curveSpeedLimit,
        vector: vectorSpeedLimit !== undefined && Boolean(speed > vectorSpeedLimit && doLayerContainVectors(layer)),
      };
    };

    SymbolMaker.switchImageSymbolForAll(false);

    const { curveLayers, vectorLayers } = layers.reduce(
      (acc, layer) => {
        const { curve, vector } = isLayerTooFast(layer);

        if (curve || vector) {
          const layerName = getLayerName(layer);

          if (curve) {
            acc.curveLayers.push(layerName);
          }

          if (vector) {
            acc.vectorLayers.push(layerName);
          }
        }

        return acc;
      },
      { curveLayers: [] as string[], vectorLayers: [] as string[] },
    );

    SymbolMaker.switchImageSymbolForAll(true);

    if (curveLayers.length > 0) {
      await new Promise<void>((resolve) => {
        alertCaller.popUp({
          callbacks: () => resolve(),
          message: sprintf(lang.beambox.popup.too_fast_for_curve, { layers: curveLayers.join(', ') }),
          onClose: () => resolve(),
          type: alertConstants.SHOW_POPUP_WARNING,
        });
      });
    }

    if (vectorLayers.length > 0) {
      return new Promise<boolean>((resolve) => {
        const limit = getStorage('isInch') ? `${round(vectorSpeedLimit! / 25.4, 2)} in/s` : `${vectorSpeedLimit!} mm/s`;

        if (!globalPreference['vector_speed_constraint']) {
          if (!alertConfig.read('skip_path_speed_warning')) {
            const message = sprintf(
              isAutoFeederTask ? lang.beambox.popup.too_fast_for_auto_feeder : lang.beambox.popup.too_fast_for_path,
              { limit },
            );

            alertCaller.popUp({
              callbacks: () => resolve(true),
              checkbox: {
                callbacks: () => {
                  alertConfig.write('skip_path_speed_warning', true);
                  resolve(true);
                },
                text: lang.alert.dont_show_again,
              },
              message,
              onClose: () => resolve(true),
              type: alertConstants.SHOW_POPUP_WARNING,
            });
          } else {
            resolve(true);
          }
        } else if (!alertConfig.read('skip_path_speed_constraint_warning')) {
          const message = sprintf(
            isAutoFeederTask
              ? lang.beambox.popup.too_fast_for_auto_feeder_and_constrain
              : lang.beambox.popup.too_fast_for_path_and_constrain,
            {
              layers: vectorLayers.join(', '),
              limit,
            },
          );
          // the export control, to return to when Preferences closes
          const exportControl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          const continueExport = () => resolve(true);
          // ends this export (nothing is sent; the caller closes the preparing progress), then opens
          // the setting; a checked "Don't show again" is not saved by this choice
          const openPreferences = () => {
            resolve(false);
            showVectorSpeedConstraintSetting(() => {
              if (exportControl?.isConnected && exportControl !== document.body) exportControl.focus();
            });
          };

          alertCaller.popUp({
            alwaysTriggerCheckboxCallbacks: false,
            buttonLabels: [lang.print_and_cut.open_preferences, lang.alert.ok],
            callbacks: [openPreferences, continueExport],
            checkbox: {
              // per button: Open Preferences ignores the checkbox, OK saves it as before
              callbacks: [
                openPreferences,
                () => {
                  alertConfig.write('skip_path_speed_constraint_warning', true);
                  continueExport();
                },
              ],
              text: lang.alert.dont_show_again,
            },
            footerLayout: 'stack-below-600',
            message: `${message}\n${lang.settings.open_preferences_stops_export}`,
            onClose: continueExport,
            primaryButtonIndex: 1,
            type: alertConstants.SHOW_POPUP_WARNING,
          });
        } else {
          resolve(true);
        }
      });
    }

    return true;
  };

  return handleSpeedAlert();
};
