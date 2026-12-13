import DeviceMaster from '@core/helpers/device-master';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

/** Discovery can replace an object or refresh its fields in place while the launch is awaiting I/O. */
export const targetChange = (expected: IDeviceInfo, actual?: IDeviceInfo): 'offline' | 'setup' | null => {
  if (!actual || !expected.uuid || actual.uuid !== expected.uuid || actual.serial !== expected.serial) return 'offline';

  return actual.model !== expected.model || actual.version !== expected.version ? 'setup' : null;
};

/** Pin the control itself. A reconnect can reuse both the device info and the connection object. */
export const bindDispatchTarget = (expected: IDeviceInfo, getSelection: () => IDeviceInfo | undefined) => {
  const connection = DeviceMaster.currentDevice;
  const control = connection?.control;

  return (): 'offline' | 'setup' | null => {
    if (!connection || !control || DeviceMaster.currentDevice !== connection || connection.control !== control) {
      return 'offline';
    }

    return targetChange(expected, getSelection()) ?? targetChange(expected, connection.info);
  };
};
