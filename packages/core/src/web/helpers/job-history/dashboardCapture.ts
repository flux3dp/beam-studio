/**
 * The Dashboard's three kinds of new runs, as job history records them. Each call stages the run right
 * before the Dashboard's own side effect; the Dashboard then accepts or fails the handle.
 */
import type { IDeviceInfo } from '@core/interfaces/IDevice';
import type { TaskMetaData } from '@core/interfaces/ITask';
import type { JobLens, LensProfileKey } from '@core/interfaces/Promark';

import type { DispatchHandle } from './capture';
import { stageDispatch } from './capture';
import type { PreparedJobSource, ReplayBlockReason } from './types';

/** The parts of the Dashboard's PreviewTask a send records */
export interface SentPreviewTask {
  fcodeBlob: Blob;
  fileName: string;
  jobSource?: PreparedJobSource;
  lensProfileKey?: LensProfileKey;
  metadata: TaskMetaData;
  taskImageURL: string;
}

const getReplayBlock = (task: SentPreviewTask): ReplayBlockReason | undefined => {
  if (task.jobSource?.kind === 'remaining-path') return 'remaining-path';

  if (task.metadata?.['3D_CURVE_TASK'] === '1') return 'curve';

  // A legacy cache entry has no evidence that it is safe to run without a rotary setup.
  if (!task.jobSource || task.jobSource.rotary) return 'rotary';

  return undefined;
};

/**
 * Start Job on a prepared job (Go, Path Preview) or a cached one (Promark). `taskBlob` is what is
 * uploaded: with variable text, the freshly baked fields followed by the job.
 */
export const stagePreviewTaskSend = (
  device: IDeviceInfo,
  task: SentPreviewTask,
  { lens, taskBlob, taskTime }: { lens?: JobLens; taskBlob: Blob; taskTime: number },
): Promise<DispatchHandle> =>
  stageDispatch({
    bytes: taskBlob,
    device,
    estimate: taskTime,
    kind: task.jobSource?.kind ?? 'job',
    layers: task.jobSource?.layers,
    lens,
    lensKey: task.lensProfileKey,
    name: task.fileName,
    origin: task.jobSource ? 'go' : 'monitor',
    replayBlock: getReplayBlock(task),
    sourceKey: task.jobSource?.sourceKey,
    thumbnail: task.taskImageURL,
    variableText: taskBlob !== task.fcodeBlob,
  });

/** Start Job on a file stored on the machine: a receipt only, the bytes never pass through the app */
export const stageMachineFileStart = (
  device: IDeviceInfo,
  { fileName, imageUrl, taskTime }: { fileName: string; imageUrl?: null | string; taskTime?: null | number },
): Promise<DispatchHandle> =>
  stageDispatch({
    device,
    estimate: taskTime ?? undefined,
    kind: 'machine-file',
    name: fileName,
    origin: 'monitor',
    replayBlock: 'machine-file',
    thumbnail: imageUrl ?? undefined,
  });

/** Start Job on a completed or stopped job: the machine runs its current job again, a new run */
export const stageRestart = (
  device: IDeviceInfo,
  { fileName, imageUrl, taskTime }: { fileName?: string; imageUrl?: null | string; taskTime?: null | number },
): Promise<DispatchHandle> =>
  stageDispatch({
    device,
    estimate: taskTime ?? undefined,
    kind: 'restart',
    name: fileName ?? '',
    origin: 'monitor',
    thumbnail: imageUrl ?? undefined,
  });
