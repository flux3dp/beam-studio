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
import { bindDispatchTarget, targetChange } from './dispatchTarget';
import { tryLaunch } from './locks';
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

  return savedLens;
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

class ResendInterruptedError extends Error {
  constructor(readonly kind: 'busy' | 'missing' | 'offline' | 'setup') {
    super(kind);
    this.name = 'ResendInterruptedError';
  }
}

const launchLocked = async (
  record: JobRecord,
  device: IDeviceInfo,
  discovered: IDeviceInfo,
  onProgress?: (percentage: number) => void,
): Promise<ResendResult> => {
  if (!(await checkBlockedSerial(device.serial))) return blocked({ kind: 'cancelled' });

  const blob = await getAsset(record.blob!.digest);

  if (!(await verifyAsset(blob, record.blob!))) return blocked({ kind: 'unavailable', reason: 'integrity' });

  if (!(await getRecord(record.id))) return blocked({ kind: 'missing' });

  const change = targetChange(device, discovered);

  if (change) return blocked({ kind: change });

  // Swiftray can refresh the passed object in place. Keep the locked and checked values separate.
  const selected = await DeviceMaster.select(discovered);

  if (!selected?.success) return blocked(selected?.cancelled ? { kind: 'cancelled' } : { kind: 'offline' });

  const targetChanged = bindDispatchTarget(device, () => discovered);
  const assertCurrent = () => {
    const kind = targetChanged();

    if (kind) throw new ResendInterruptedError(kind);

    const lens = getVerifiedLens(record, device);

    if (lens === null) throw new ResendInterruptedError('setup');

    return lens;
  };

  const lens = assertCurrent();
  let report = await DeviceMaster.getReport();

  assertCurrent();

  // a finished or stopped job: the permitted quit back to idle, then check again
  if (MonitorStatus.isAbortedOrCompleted(report)) {
    await DeviceMaster.quit();
    assertCurrent();
    report = await DeviceMaster.getReport();
    assertCurrent();
  }

  if (report?.st_id !== IDLE) return blocked({ kind: 'busy' });

  if (lens) {
    const applied = await applyLensProfile(
      {
        setField: (...args) => DeviceMaster.setField(...args),
        setGalvoParameters: (data) => {
          assertCurrent();

          return DeviceMaster.setGalvoParameters(data);
        },
      },
      device,
      { key: record.requirements.lensKey },
    );

    assertCurrent();

    if (!applied) return blocked({ kind: 'busy' });
  }

  if (VersionChecker(device.version).meetRequirement('RELOCATE_ORIGIN')) {
    await DeviceMaster.setOriginX(0);
    assertCurrent();
    await DeviceMaster.setOriginY(0);
    assertCurrent();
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
  let sending = false;

  try {
    // Staging can take long enough for a deletion, reconnect or someone else's start.
    if (!(await getRecord(record.id))) throw new ResendInterruptedError('missing');

    assertCurrent();
    report = await DeviceMaster.getReport();
    assertCurrent();

    if (report?.st_id !== IDLE) throw new ResendInterruptedError('busy');

    sending = true;
    await DeviceMaster.go(
      blob!,
      ({ step, total }: { step: number; total: number }) => onProgress?.(Math.floor((step / total) * 100)),
      record.estimate,
      lens,
      () => !targetChanged() && getVerifiedLens(record, device) !== null,
    );
  } catch (error) {
    if (!sending) {
      // A timeout reading status is a known non-start, never an ambiguous dispatch.
      await dispatch.fail(null);
      throw error;
    }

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

  const discovered = findTargetDevice(record);
  const block = getReplayBlock(record) ?? checkTarget(record, discovered);

  if (block) return blocked(block);

  const device = { ...discovered! };

  try {
    const { result } = await tryLaunch(device, () => launchLocked(record, device, discovered!, onProgress));

    return result ?? blocked({ kind: 'busy' });
  } catch (error) {
    if (error instanceof ResendInterruptedError) return blocked({ kind: error.kind });

    console.error('Failed to check the machine before resending', error);

    return blocked({ kind: 'offline' });
  }
};
