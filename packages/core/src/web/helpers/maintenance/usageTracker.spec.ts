import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import { getStorage, setStorage, useStorageStore } from '@core/app/stores/storageStore';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

const mockRegister = jest.fn();

jest.mock('@core/helpers/api/discover', () => ({
  discoverManager: { register: (...args: unknown[]) => mockRegister(...args) },
}));

const mockObserveDiscovery = jest.fn();

jest.mock('./runTracker', () => ({
  observeDiscovery: (...args: unknown[]) => mockObserveDiscovery(...args),
}));

import { registerMaintenanceUsageTracker, syncMaintenanceStorageEvent } from './usageTracker';

const phase1 = {
  lastUsedAt: '2026-12-09T03:00:00.000Z',
  machineKey: 'FBB2TEST0003',
  model: 'fbb2',
  tasks: { chassis: { lastDoneAt: '2026-12-08T03:00:00.000Z', lastResult: 'done' } },
} as const;

describe('registerMaintenanceUsageTracker', () => {
  const mockSetState = jest.fn();

  beforeAll(() => {
    (useStorageStore as unknown as { setState: jest.Mock }).setState = mockSetState;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    setStorage('maintenance-records', { FBB2TEST0003: { ...phase1 } } as any);
    registerMaintenanceUsageTracker();
  });

  afterEach(() => {
    eventEmitterFactory.createEventEmitter('device').removeAllListeners(DeviceOperationEvents.JobStarted);
  });

  it('upgrades stored Phase 1 records at startup, adding no jobs', () => {
    const record = getStorage('maintenance-records').FBB2TEST0003;

    expect(record.usage).toMatchObject({ completedJobs: 0, operatingDays: 0, runningSeconds: 0, version: 2 });
    expect(record.lastUsedAt).toBe(phase1.lastUsedAt);
  });

  it('passes every discovery entry to the run tracker, without polling', () => {
    expect(mockRegister).toHaveBeenCalledWith('maintenance-usage', expect.any(Function));

    const devices = [{ uuid: 'a' }, { uuid: 'b' }] as IDeviceInfo[];

    mockRegister.mock.calls[0][1](devices);

    expect(mockObserveDiscovery).toHaveBeenCalledTimes(2);
    expect(mockObserveDiscovery.mock.calls[0][0]).toBe(devices[0]);
  });

  it('keeps stamping the Phase 1 last-used time on job starts, for existing records only', () => {
    const emitter = eventEmitterFactory.createEventEmitter('device');

    emitter.emit(DeviceOperationEvents.JobStarted, { serial: 'FBB2TEST0003', uuid: 'u' });
    emitter.emit(DeviceOperationEvents.JobStarted, { serial: 'UNKNOWN', uuid: 'v' });

    expect(getStorage('maintenance-records').FBB2TEST0003.lastUsedAt).not.toBe(phase1.lastUsedAt);
    expect(getStorage('maintenance-records').UNKNOWN).toBeUndefined();
  });

  it('refreshes this tab when another browser tab commits a maintenance change', () => {
    const value = { A: { machineKey: 'A' } };

    syncMaintenanceStorageEvent({ key: 'maintenance-records', newValue: JSON.stringify(value) } as StorageEvent);
    syncMaintenanceStorageEvent({ key: 'should_remind_maintenance', newValue: 'false' } as StorageEvent);
    syncMaintenanceStorageEvent({ key: 'recent_files', newValue: '[]' } as StorageEvent);

    expect(mockSetState).toHaveBeenCalledTimes(2);
    expect(mockSetState).toHaveBeenNthCalledWith(1, { 'maintenance-records': value });
    expect(mockSetState).toHaveBeenNthCalledWith(2, { should_remind_maintenance: false });
  });
});
