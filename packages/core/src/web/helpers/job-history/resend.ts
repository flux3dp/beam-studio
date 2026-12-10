/**
 * Starts a saved job again on the machine it was sent to: its exact bytes, no conversion, no canvas,
 * no variable text counter. Every check that needs no machine runs first and writes nothing; the
 * launch then holds a per-machine lock across tabs and checks the machine again right before sending.
 * A busy machine, another controller's job, a changed setup: each blocks with its reason, never
 * stops, kicks or substitutes anything.
 */
import { isDeepEqual } from 'remeda';

import { promarkModels } from '@core/app/actions/beambox/constant';
import DeviceConstants from '@core/app/constants/device-constants';
import { DeviceOperationEvents } from '@core/app/constants/deviceEvents';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import { setJobRunInfo } from '@core/helpers/device/jobRunInfo';
import { applyLensProfile, getJobLens } from '@core/helpers/device/promark/apply-lens-profile';
import DeviceMaster from '@core/helpers/device-master';
import eventEmitterFactory from '@core/helpers/eventEmitterFactory';
import { beginRun as beginMaintenanceRun } from '@core/helpers/maintenance/runTracker';
import MonitorStatus from '@core/helpers/monitor-status';
import VersionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { JobLens } from '@core/interfaces/Promark';

import { verifyAsset } from './assets';
import { stageDispatch } from './capture';
import { LAUNCH_LOCK_PREFIX, tryWithLock } from './locks';
import type { ResendBlock } from './replay';
import { getReplayBlock } from './replay';
import { getAsset, getRecord } from './repository';
import type { JobRecord } from './types';

export type { ResendBlock } from './replay';
export { getReplayBlock } from './replay';

export type ResendResult = { block: ResendBlock; ok: false } | { device: IDeviceInfo; ok: true; runId: null | string };

const blocked = (block: ResendBlock): ResendResult => ({ block, ok: false });

const deviceEventEmitter = eventEmitterFactory.createEventEmitter('device');

/** The physical machine the job went to: same serial (uuid when there is none), never a namesake */
export const findTargetDevice = (
  record: JobRecord,
  devices: IDeviceInfo[] = DeviceMaster.getAvailableDevices(),
): IDeviceInfo | null => {
  const { serial, uuid } = record.machine;

  return devices.find((device) => (serial ? device.serial === serial : device.uuid === uuid)) ?? null;
};

/** Promark: the lens the job ran with must still be the lens its profile stands for */
const getVerifiedLens = (record: JobRecord, device: IDeviceInfo): JobLens | null | undefined => {
  if (!promarkModels.has(device.model)) return undefined;

  const { lens: savedLens, lensKey } = record.requirements;
  const lens = getJobLens(device, { key: lensKey });

  if (!savedLens || !isDeepEqual(lens, savedLens)) return null;

  return lens;
};

/** Checks needing no machine command: the target is discovered and still set up as the job requires */
export const checkTarget = (record: JobRecord, device: IDeviceInfo | null): null | ResendBlock => {
  if (!device) return { kind: 'offline' };

  const { firmware, model } = record.requirements;

  if (device.model !== model || device.version !== firmware) return { kind: 'setup' };

  if (getVerifiedLens(record, device) === null) return { kind: 'setup' };

  return null;
};

const { ABORTED, COMPLETED, IDLE } = DeviceConstants.status;

/**
 * Everything the preview can tell before Start, from the record and discovery only; null when Start
 * may be pressed. Start checks the machine itself again: discovery can be a few seconds old.
 */
export const preflightResend = (record: JobRecord, devices?: IDeviceInfo[]): null | ResendBlock => {
  const device = findTargetDevice(record, devices);
  const block = getReplayBlock(record) ?? checkTarget(record, device);

  if (block) return block;

  const stId = device!.st_id;

  return stId === undefined || [ABORTED, COMPLETED, IDLE].includes(stId) ? null : { kind: 'busy' };
};

const launchLocked = async (
  record: JobRecord,
  device: IDeviceInfo,
  onProgress?: (percentage: number) => void,
): Promise<ResendResult> => {
  if (!(await checkBlockedSerial(device.serial))) return blocked({ kind: 'cancelled' });

  const selected = await DeviceMaster.select(device);

  if (!selected?.success) return blocked(selected?.cancelled ? { kind: 'cancelled' } : { kind: 'offline' });

  // the machine's state under the lock, right before anything is sent
  let report = await DeviceMaster.getReport();

  // a finished or stopped job: the permitted quit back to idle, then check again
  if (MonitorStatus.isAbortedOrCompleted(report)) {
    await DeviceMaster.quit();
    report = await DeviceMaster.getReport();
  }

  if (report?.st_id !== DeviceConstants.status.IDLE) return blocked({ kind: 'busy' });

  const blob = await getAsset(record.blob!.digest);

  if (!(await verifyAsset(blob, record.blob!))) return blocked({ kind: 'unavailable', reason: 'integrity' });

  // another tab may have deleted it while the preview was open
  if (!(await getRecord(record.id))) return blocked({ kind: 'missing' });

  const lens = getVerifiedLens(record, device);

  if (lens === null) return blocked({ kind: 'setup' });

  if (lens && !(await applyLensProfile(DeviceMaster, device, { key: record.requirements.lensKey }))) {
    return blocked({ kind: 'busy' });
  }

  if (VersionChecker(device.version).meetRequirement('RELOCATE_ORIGIN')) {
    await DeviceMaster.setOriginX(0);
    await DeviceMaster.setOriginY(0);
  }

  const dispatch = await stageDispatch({
    bytes: record.blob,
    device,
    estimate: record.estimate,
    kind: record.kind,
    layers: record.layers,
    lens,
    lensKey: record.requirements.lensKey,
    name: record.name,
    origin: 'resend',
    parent: record,
    sourceKey: record.sourceKey,
    thumbnail: record.thumbnail,
    variableText: record.requirements.variableText,
  });

  try {
    await DeviceMaster.go(
      blob!,
      ({ step, total }: { step: number; total: number }) => onProgress?.(Math.floor((step / total) * 100)),
      record.estimate,
      lens,
    );
  } catch (error) {
    console.error('Failed to resend the job', error);

    const outcome = await dispatch.fail(error);

    return blocked(outcome === 'ambiguous' ? { kind: 'unknown' } : { error, kind: 'failed' });
  }

  const run = await dispatch.accept();

  // notifications name the run and time it, and the usage tracker counts it, as for any new start
  setJobRunInfo(device.uuid, { fileName: record.name, startedAt: Date.now() });
  // an accepted upload-and-start is an attributed run of the maintenance usage counter (never throws)
  beginMaintenanceRun(device);
  deviceEventEmitter.emit(DeviceOperationEvents.JobStarted, device);

  return { device, ok: true, runId: run?.id ?? null };
};

/**
 * Sends the saved job of `recordId` again. Resolves with the new run, or with why nothing was started.
 * Calls while a launch to the same machine is in progress (a double click, another tab) are refused.
 */
export const launchResend = async (
  recordId: string,
  { onProgress }: { onProgress?: (percentage: number) => void } = {},
): Promise<ResendResult> => {
  const record = await getRecord(recordId);

  if (!record) return blocked({ kind: 'missing' });

  const device = findTargetDevice(record);
  const block = getReplayBlock(record) ?? checkTarget(record, device);

  if (block) return blocked(block);

  const { acquired, result } = await tryWithLock(
    `${LAUNCH_LOCK_PREFIX}${record.machine.serial || record.machine.uuid}`,
    async () => {
      try {
        return await launchLocked(record, device!, onProgress);
      } catch (error) {
        // the checks before sending could not reach the machine; nothing was sent
        console.error('Failed to check the machine before resending', error);

        return blocked({ kind: 'offline' });
      }
    },
  );

  if (!acquired || !result) return blocked({ kind: 'busy' });

  return result;
};
