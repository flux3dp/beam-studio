import { promarkModels } from '@core/app/actions/beambox/constant';
import dialogCaller from '@core/app/actions/dialog-caller';
import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import TopBarController from '@core/app/components/beambox/TopBar/contexts/TopBarController';
import { DEVICE_PICKER_EXITED, type SelectionResult } from '@core/app/constants/connection-constants';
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
import { initPromarkInfo } from './promark/promark-info';

const getDevice = async (showModal = false): Promise<{ device: IDeviceInfo | null; isWorkareaMatched?: boolean }> => {
  const currentDevice = TopBarController.getSelectedDevice();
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
        selectRes = await DeviceMaster.select(device);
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

    const picked = !showModal && autoSelect && devices.length === 1 ? devices[0] : await dialogCaller.selectDevice();

    // picker dismissed (close, Esc, #801 cancel) or left through its footer: end the flow that asked for a machine
    // here, keeping the current selection as it is and connecting nothing
    if (!picked || picked === DEVICE_PICKER_EXITED) {
      return { device: null };
    }

    device = picked;

    if (device && !checkSoftwareForAdor(device)) {
      return { device: null };
    }

    TopBarController.setSelectedDevice(device);

    if (device) {
      const { model, uuid } = device;
      const isNewDevice = currentDevice?.uuid !== uuid;

      if (isNewDevice) {
        storage.set('selected-device', uuid);
      }

      const res = await DeviceMaster.select(device);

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
          isWorkareaMatched = await showResizeAlert(device);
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
