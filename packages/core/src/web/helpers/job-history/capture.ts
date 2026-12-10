/**
 * Records a send at the moment of dispatch. The record is staged (private) before any byte leaves, so
 * a crash mid-dispatch is recovered as an uncertain attempt; the transport's acceptance publishes it;
 * a known refusal drops it; a lost answer keeps it as Outcome unknown. Nothing here ever throws into
 * the send: a history failure is reported once and the machine result stays what it is.
 */
import { v4 as uuidv4 } from 'uuid';

import MessageCaller, { MessageLevel } from '@core/app/actions/message-caller';
import i18n from '@core/helpers/i18n';
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { JobLens, LensProfileKey } from '@core/interfaces/Promark';

import { readThumbnail, toAssetWrite } from './assets';
import { holdLock, OBSERVE_LOCK_PREFIX } from './locks';
import { markObserved } from './observedRuns';
import { startObserving } from './observer';
import type { AssetWrite } from './repository';
import { deleteRecords, getHostId, putRecord, updateRecord } from './repository';
import { applyRollingCap, getRetentionLimit } from './retention';
import { notifyJobHistoryChanged } from './sync';
import type { AssetRef, JobKind, JobLayer, JobOrigin, JobRecord, MachineSnapshot, ReplayBlockReason } from './types';
import { JOB_RECORD_SCHEMA } from './types';

export interface DispatchCandidate {
  /** the final bytes sent, or the saved file a resend sends again */
  bytes?: AssetRef | Blob;
  device: IDeviceInfo;
  estimate?: number;
  kind: JobKind;
  layers?: JobLayer[];
  lens?: JobLens;
  lensKey?: LensProfileKey;
  name: string;
  origin: JobOrigin;
  /** the run this one repeats (resend, restart) */
  parent?: JobRecord;
  /** a reason the bytes must not be started again, known when the job was prepared */
  replayBlock?: ReplayBlockReason;
  sourceKey?: string;
  /** a blob:/data: URL to read now, or a saved thumbnail */
  thumbnail?: AssetRef | string;
  variableText?: boolean;
}

export type DispatchOutcome = 'ambiguous' | 'rejected';

export interface DispatchHandle {
  /** The transport accepted the start: publish the run and follow it */
  accept: () => Promise<JobRecord | null>;
  /** The dispatch failed: a known refusal leaves no row, a lost answer an unknown one */
  fail: (error: unknown) => Promise<DispatchOutcome>;
  readonly id: null | string;
}

export const toMachineSnapshot = ({ model, name, serial, source, uuid, version }: IDeviceInfo): MachineSnapshot => ({
  model,
  name,
  serial,
  source,
  uuid,
  version,
});

/** The machine never answered (timeout, dropped connection): whether it started is unknown */
export const isLostAnswer = (error: unknown): boolean => {
  if (!error || typeof error !== 'object') return false;

  const { error: codes, status, text } = error as { error?: unknown; status?: string; text?: string };

  if (status === 'fatal' || text === 'TIMEOUT') return true;

  const list = Array.isArray(codes) ? codes : [codes];

  return list.includes('TIMEOUT') || list.includes('DISCONNECTED');
};

let lastReportedFailure: null | string = null;

/** "Couldn't save this job to history", once per send */
const reportSaveFailure = (key: string): void => {
  if (lastReportedFailure === key) return;

  lastReportedFailure = key;
  MessageCaller.openMessage({
    content: i18n.lang.job_history.save_failed,
    key: 'job-history-save-failed',
    level: MessageLevel.WARNING,
  });
};

const isAssetRef = (value: unknown): value is AssetRef =>
  !!value && typeof value === 'object' && !(value instanceof Blob) && 'digest' in value;

const prepareAssets = async (
  candidate: DispatchCandidate,
): Promise<{ blob?: AssetRef; thumbnail?: AssetRef; writes: AssetWrite[] }> => {
  const writes: AssetWrite[] = [];
  let blob: AssetRef | undefined;
  let thumbnail: AssetRef | undefined;

  try {
    if (isAssetRef(candidate.bytes)) {
      blob = candidate.bytes;
    } else if (candidate.bytes) {
      const write = await toAssetWrite(candidate.bytes);

      if (write) {
        writes.push(write);
        blob = write.ref;
      }
    }

    // a variable text thumbnail shows placeholders, not what is sent: keep none rather than mislead
    if (isAssetRef(candidate.thumbnail)) {
      thumbnail = candidate.thumbnail;
    } else if (!candidate.variableText) {
      const image = await readThumbnail(candidate.thumbnail);
      const write = image ? await toAssetWrite(image) : null;

      if (write) {
        writes.push(write);
        thumbnail = write.ref;
      }
    }
  } catch (error) {
    console.warn('Failed to prepare the job files for history', error);
  }

  return { blob, thumbnail, writes };
};

const noopHandle = (onAccept: () => void): DispatchHandle => ({
  accept: async () => {
    onAccept();

    return null;
  },
  fail: async (error) => (isLostAnswer(error) ? 'ambiguous' : 'rejected'),
  id: null,
});

/**
 * Call right before the side effect, with the exact bytes about to be sent. Resolves once the staged
 * record is saved (or saving failed); the send goes on either way.
 */
export const stageDispatch = async (candidate: DispatchCandidate): Promise<DispatchHandle> => {
  // history is off: nothing kept, not even the name
  if (getRetentionLimit() <= 0) return noopHandle(() => {});

  const attemptedAt = Date.now();
  let id: string;

  try {
    id = `${await getHostId()}-${uuidv4()}`;
  } catch (error) {
    // no durable store in this browser (or it cannot open): said once, not on every send
    if (lastReportedFailure !== 'unavailable') console.warn('Job history is unavailable', error);

    return noopHandle(() => reportSaveFailure('unavailable'));
  }

  // held for as long as this tab follows the run: other tabs know it is not orphaned
  const release = await holdLock(`${OBSERVE_LOCK_PREFIX}${id}`);
  const { blob, thumbnail, writes } = await prepareAssets(candidate);
  const { device, parent } = candidate;
  const replayBlock: ReplayBlockReason | undefined =
    candidate.replayBlock ?? (candidate.bytes ? (blob ? undefined : 'storage') : 'no-bytes');
  const record: JobRecord = {
    attemptedAt,
    blob,
    estimate: candidate.estimate || undefined,
    groupKey: candidate.sourceKey ?? parent?.groupKey ?? id,
    id,
    kind: candidate.kind,
    layers: candidate.layers,
    machine: toMachineSnapshot(device),
    name: candidate.name,
    origin: candidate.origin,
    parentRunId: parent?.id,
    replay: replayBlock ? { available: false, reason: replayBlock } : { available: true },
    requirements: {
      firmware: device.version,
      lens: candidate.lens,
      lensKey: candidate.lensKey,
      model: device.model,
      variableText: candidate.variableText || undefined,
    },
    schema: JOB_RECORD_SCHEMA,
    sourceKey: candidate.sourceKey,
    staged: true,
    status: 'sending',
    statusHistory: [{ at: attemptedAt, status: 'sending' }],
    thumbnail,
  };
  let saved = true;

  try {
    await putRecord(record, { assets: writes });
  } catch (error) {
    console.warn('Failed to save the job files, keeping its details only', error);

    // e.g. over quota: a receipt without the files still says what was sent
    const withoutFiles: JobRecord = {
      ...record,
      blob: undefined,
      replay: { available: false, reason: replayBlock ?? 'storage' },
      thumbnail: isAssetRef(candidate.thumbnail) ? thumbnail : undefined,
    };

    try {
      await putRecord(withoutFiles);
      Object.assign(record, withoutFiles);
    } catch (secondError) {
      console.warn('Failed to save the job to history', secondError);
      saved = false;
    }
  }

  if (!saved) {
    release();

    return noopHandle(() => reportSaveFailure(id));
  }

  // this tab's own reads never take the dispatch in progress for an orphan
  markObserved(id, true);

  if (record.replay.reason === 'storage') reportSaveFailure(id);

  let settled = false;

  return {
    accept: async () => {
      if (settled) return null;

      settled = true;

      try {
        const sentAt = Date.now();
        const published = await updateRecord(id, (current) => ({ ...current, sentAt, staged: false }), {
          pointer: 'if-newer',
        });

        if (!published) {
          markObserved(id, false);
          release();

          return null;
        }

        notifyJobHistoryChanged();
        startObserving(published, release);

        return published;
      } catch (error) {
        console.warn('Failed to publish the job to history', error);
        markObserved(id, false);
        release();
        reportSaveFailure(id);

        return null;
      }
    },
    fail: async (error) => {
      const outcome: DispatchOutcome = isLostAnswer(error) ? 'ambiguous' : 'rejected';

      if (settled) return outcome;

      settled = true;
      markObserved(id, false);
      release();

      try {
        if (outcome === 'rejected') {
          await deleteRecords([id]);
        } else {
          await updateRecord(
            id,
            (current) => ({
              ...current,
              staged: false,
              status: 'disconnected',
              statusHistory: [...current.statusHistory, { at: Date.now(), status: 'disconnected' }],
              unknownReason: 'ambiguous-dispatch',
            }),
            { pointer: 'if-newer' },
          );
          notifyJobHistoryChanged();
          await applyRollingCap();
        }
      } catch (historyError) {
        console.warn('Failed to record the failed dispatch', historyError);
      }

      return outcome;
    },
    id,
  };
};

/** Specs: forget which failure was already reported */
export const resetCaptureReports = (): void => {
  lastReportedFailure = null;
};
