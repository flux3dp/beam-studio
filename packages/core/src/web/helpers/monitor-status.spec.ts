import DeviceConstants from '@core/app/constants/device-constants';
import { getMachineStatusText } from '@core/helpers/device/machineStatus';
import i18n from '@core/helpers/i18n';
import type { IReport } from '@core/interfaces/IDevice';

import MonitorStatus, { ButtonTypes } from './monitor-status';

describe('test monitor-status', () => {
  test('getDisplayStatus', () => {
    expect(MonitorStatus.getDisplayStatus('IDLE')).toBe('Ready');
    expect(MonitorStatus.getDisplayStatus('IDLE1')).toBe('IDLE1');
    expect(MonitorStatus.getDisplayStatus('RESUMING')).toBe('Resuming');
    expect(MonitorStatus.getDisplayStatus('STARTING')).toBe('Starting');
  });

  test('getDisplayStatus names status 68 as the machine picker does, not as a finished job', () => {
    const label = MonitorStatus.getStLabel(DeviceConstants.status.PREPARING);

    expect(label).toBe('PREPARING');
    expect(MonitorStatus.getDisplayStatus(label)).toBe('Preparing');
    expect(MonitorStatus.getDisplayStatus(label)).toBe(
      getMachineStatusText(DeviceConstants.status.PREPARING, i18n.lang),
    );
    expect(MonitorStatus.getDisplayStatus('"PREPARING"')).toBe('Preparing');
    expect(MonitorStatus.getDisplayStatus(label)).not.toBe(MonitorStatus.getDisplayStatus('COMPLETED'));
  });

  test('isAbortedOrCompleted', () => {
    expect(MonitorStatus.isAbortedOrCompleted(null)).toBeFalsy();
    expect(
      MonitorStatus.isAbortedOrCompleted({
        st_id: DeviceConstants.status.ABORTED,
      } as IReport),
    ).toBeTruthy();
    expect(
      MonitorStatus.isAbortedOrCompleted({
        st_id: DeviceConstants.status.COMPLETED,
      } as IReport),
    ).toBeTruthy();
    expect(
      MonitorStatus.isAbortedOrCompleted({
        st_id: DeviceConstants.status.COMPLETING,
      } as IReport),
    ).toBeFalsy();
  });

  test('getControlButtonType', () => {
    expect(MonitorStatus.getControlButtonType(null)).toEqual([]);
    expect(MonitorStatus.getControlButtonType({ st_id: DeviceConstants.status.INIT } as IReport)).toEqual([
      ButtonTypes.STOP,
    ]);
    expect(MonitorStatus.getControlButtonType({ st_id: DeviceConstants.status.RUNNING } as IReport)).toEqual([
      ButtonTypes.STOP,
      ButtonTypes.PAUSE,
    ]);
    expect(MonitorStatus.getControlButtonType({ st_id: DeviceConstants.status.PAUSED } as IReport)).toEqual([
      ButtonTypes.STOP,
      ButtonTypes.RESUME,
    ]);
  });
});
