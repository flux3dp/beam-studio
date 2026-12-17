import { sprintf } from 'sprintf-js';

import { promarkModels } from '@core/app/actions/beambox/constant';
import dialogCaller from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { CanvasMode } from '@core/app/constants/canvasMode';
import { isPickerExited, type SelectionResult } from '@core/app/constants/connection-constants';
import { useCanvasStore } from '@core/app/stores/canvas/canvasStore';
import { useDocumentStore } from '@core/app/stores/documentStore';
import checkSoftwareForAdor from '@core/helpers/check-software';
import backgroundTasks from '@core/helpers/device/background';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import i18n from '@core/helpers/i18n';
import storage from '@core/implementations/storage';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

import DeviceMaster from '../device-master';

import { setDefaultDelayTable } from './defaultDelayTable';
import showResizeAlert from './fit-device-workarea-alert';
import { notifyPreviewMachineChange, warnIfPreviewBusy } from './previewSelection';
import { initPromarkInfo } from './promark/promark-info';

const getDevice = async (showModal = false): Promise<{ device: IDeviceInfo | null; isWorkareaMatched?: boolean }> => {
  const currentDevice = TopBarController.getSelectedDevice();
  // where focus goes back to when the user cancels the connection wait
  const initiator = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let device = showModal ? null : currentDevice;
  let isWorkareaMatched = undefined;

  if (device) {
    // endSubTask/getReport below would break a background task mid-capture (auto preview in raw mode): ask first.
    // checkDeviceStatus asks too, for the menu actions that skip getDevice; the task is no longer busy by then.
    if (!(await backgroundTasks.yieldTo(device))) return { device: null };

    let selectRes: SelectionResult = { success: true };
    let statusRes;

    try {
      if (
        DeviceMaster.currentDevice?.info.serial !== device.serial ||
        !DeviceMaster.currentDevice?.control?.isConnected
      ) {
        selectRes = await DeviceMaster.select(device, { cancellable: true });

        // the user stopped waiting: end here, no retry picker and no error
        if (selectRes.cancelled) {
          initiator?.focus();

          return { device: null };
        }
      } else if (DeviceMaster.currentDevice?.control?.getMode() !== '') {
        await DeviceMaster.endSubTask();
      }

      if (selectRes.success) {
        // get current status
        statusRes = await DeviceMaster.getReport();
      }
    } catch (error) {
      console.error('getDeviceError', error);
      await DeviceMaster.currentDevice?.control?.killSelf();
    }

    if (!statusRes || !selectRes.success) {
      device = null;
      MessageCaller.openMessage({
        content: i18n.lang.message.device_not_found.caption,
        duration: 3,
        key: 'reconnect-fail',
        level: MessageLevel.INFO,
      });
    } else {
      // update device status
      device = { ...device, ...statusRes };
    }
  }

  if (!device) {
    const autoSelect = storage.get('auto_connect');
    const devices = DeviceMaster.getAvailableDevices();

    const isAutoConnect = !showModal && autoSelect && devices.length === 1;
    const picked = isAutoConnect ? devices[0] : await dialogCaller.selectDevice();

    // picker dismissed (close, Esc, #801 cancel) or left through its footer: end the flow that asked for a machine
    // here, keeping the current selection as it is and connecting nothing
    if (!picked || isPickerExited(picked)) {
      return { device: null };
    }

    device = picked;

    if (device && !checkSoftwareForAdor(device)) {
      return { device: null };
    }

    if (device) {
      // The explicit picker can change machines while inspecting a completed job. Do not
      // publish a provisional target or interrupt playback when that connection fails.
      const inPreview = showModal && useCanvasStore.getState().mode === CanvasMode.PathPreview;

      if (inPreview && warnIfPreviewBusy()) return { device: null };

      const { model, uuid } = device;
      const isNewDevice = currentDevice?.uuid !== uuid;
      const previousStoredDevice = storage.get('selected-device');
      const select = () => {
        TopBarController.setSelectedDevice(picked);

        if (isNewDevice) storage.set('selected-device', uuid);
      };

      if (!inPreview) select();

      const res = await DeviceMaster.select(device, { cancellable: true });

      if (res.cancelled) {
        // the user stopped waiting: put the previous selection and remembered default back and end the flow
        if (!inPreview) TopBarController.setSelectedDevice(currentDevice);

        if (!inPreview && isNewDevice) {
          if (previousStoredDevice) storage.set('selected-device', previousStoredDevice);
          else storage.removeAt('selected-device');
        }

        initiator?.focus();

        return { device: null };
      }

      if (res.success) {
        if (promarkModels.has(model)) {
          initPromarkInfo(device.serial);
          storage.set('last-promark-serial', device.serial);
          eventEmitterFactory.createEventEmitter('canvas').emit('promark-info-changed');
        } else if (model === 'fhx2rf') {
          await setDefaultDelayTable(device);
        }

        isWorkareaMatched = model === useDocumentStore.getState().workarea;

        if (!isWorkareaMatched && isNewDevice) {
          isWorkareaMatched = await showResizeAlert(device, { endPreview: inPreview });
        }

        if (inPreview) {
          select();

          if (isNewDevice) notifyPreviewMachineChange();
        }

        // confirm a machine the user picked in the list, unless the linking prompt has already named it
        if (!isAutoConnect && !res.linkPromptShown) {
          MessageCaller.openMessage({
            content: sprintf(i18n.lang.initialize.connect_machine_ip.connected_to, device.name),
            duration: 2,
            key: 'device-connected',
            level: MessageLevel.SUCCESS,
          });
        }
      } else {
        // DeviceMaster.select already popped its own error; hand callers null so they stop here
        device = null;
      }
    }
  } else {
    isWorkareaMatched = device.model === useDocumentStore.getState().workarea;
  }

  return { device, isWorkareaMatched };
};

export default getDevice;
