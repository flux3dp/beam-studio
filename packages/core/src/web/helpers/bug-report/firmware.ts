import DeviceConstants from '@core/app/constants/device-constants';
import Control from '@core/helpers/api/control';
import { swiftrayClient } from '@core/helpers/api/swiftray-client';
import deviceMaster from '@core/helpers/device-master';
import VersionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export type Selection = Pick<IDeviceInfo, 'alive' | 'ipaddr' | 'model' | 'source' | 'st_id' | 'uuid' | 'version'>;

export interface LogEntry {
  bytes?: number;
  name: string;
  reason?: string;
  status: 'failed' | 'saved' | 'skipped';
}

// Same downloads as menuDeviceActions. LOG_USBLIST is an interactive lsusb command.
const playerName = (version: string) => {
  try {
    return VersionChecker(version || '0.0.0').meetRequirement('NEW_PLAYER') ? 'playerd.log' : 'fluxplayerd.log';
  } catch {
    return 'fluxplayerd.log';
  }
};

export const firmwareNames = (version: string) => [
  'fluxnetworkd.log',
  'fluxhald.log',
  'fluxupnpd.log',
  'fluxusbd.log',
  'fluxcamerad.log',
  playerName(version),
  'fluxrobotd.log',
  'gradient_telnet_bridge.log',
];

const TIMEOUT = 10_000;
const deadline = async <T>(promise: Promise<T>, timeout: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('TIMEOUT')), timeout);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

const { ABORTED, ALARM, COMPLETED, FATAL, IDLE } = DeviceConstants.status;
const quietStates = new Set([IDLE, COMPLETED, ABORTED, ALARM, FATAL]);

function unavailable(device: Selection): string {
  const { uuid } = device;

  if (!uuid || device.alive === false) return 'offline';

  const current = deviceMaster.getAvailableDevices().find((item) => item.uuid === uuid) ?? device;

  if (current.alive === false) return 'offline';

  const control = deviceMaster.getLogControl(uuid);

  if (!quietStates.has(current.st_id) || control?.getMode() || control?.hasPendingTasks || control?.isLineCheckMode) {
    return 'busy';
  }

  return '';
}

export async function collectFirmware(
  device: null | Selection,
  save: (name: string, blob: Blob) => Promise<LogEntry>,
  progress: (name: string, percentage: number) => void,
): Promise<LogEntry[]> {
  if (!device) return [];

  const { source, uuid, version } = device;
  const names = firmwareNames(version);
  const logs: LogEntry[] = [];
  const end = Date.now() + 45_000;
  const swift = source === 'swiftray';
  const lifetime = new AbortController();
  let control: Control | undefined;

  try {
    let stop = unavailable(device);

    if (!stop && !swift) {
      // A log timeout retires its socket and rejects its queue. Never borrow the editor's control.
      control = new Control(uuid);

      try {
        await deadline(control.connect(lifetime.signal), TIMEOUT);
      } catch {
        stop = 'connection-unavailable';
      }
    }

    for (const name of names) {
      const remaining = Math.min(TIMEOUT + 1000, end - Date.now());

      if (remaining <= 0) stop = 'timeout';

      stop ||= unavailable(device);

      if (stop) {
        logs.push({ name, reason: stop, status: 'skipped' });
        continue;
      }

      progress(name, (logs.length / names.length) * 100);

      try {
        const blob = control
          ? (await deadline(control.downloadLog(name, TIMEOUT), remaining)).find(
              (item): item is Blob => item instanceof Blob,
            )
          : await deadline(swiftrayClient.downloadLog(name, uuid, TIMEOUT), remaining);

        if (!(blob instanceof Blob)) throw new Error('no-data');

        logs.push(await save(name, blob));
      } catch (error) {
        const message = error instanceof Error ? error.message : (error as { error?: string })?.error;

        if (/timeout/i.test(String(message))) stop = 'timeout';

        logs.push({ name, reason: stop || 'unavailable', status: 'failed' });
      }
    }
  } catch {
    for (const name of names.slice(logs.length)) logs.push({ name, reason: 'unavailable', status: 'failed' });
  } finally {
    lifetime.abort();
  }

  return logs;
}
