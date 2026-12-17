import { fcodeV2Models, promarkModels } from '@core/app/actions/beambox/constant';
import DeviceConstants from '@core/app/constants/device-constants';
import { checkBlockedSerial } from '@core/helpers/device/checkBlockedSerial';
import { setJobRunInfo } from '@core/helpers/device/jobRunInfo';
import deviceMaster from '@core/helpers/device-master';
import i18n from '@core/helpers/i18n';
import { stageMachineFileStart } from '@core/helpers/job-history/dashboardCapture';
import { tryLaunch, tryWithLock } from '@core/helpers/job-history/locks';
import { beginRun } from '@core/helpers/maintenance/runTracker';
import MonitorStatus from '@core/helpers/monitor-status';
import VersionChecker from '@core/helpers/version-checker';
import type { IDeviceInfo } from '@core/interfaces/IDevice';

export interface QueueJob {
  completed: boolean;
  fileName: string;
}

interface Directory {
  directories: string[];
  files: string[];
}

const clean = (value: string) => value.replace(/[\p{Cc}\\/:"*?<>|]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');

// BM2 treats spaces as parameter separators even after FLUXGhost parses the quoted path.
const storageName = (name: string) => name.replace(/\s/g, '_');
const queueFolder = () => storageName(i18n.lang.production_queue.folder);

// Reserve room in the 255-byte directory entry for the separator, collision suffix and marker.
const component = (value: string) => {
  let bytes = 0;
  let part = '';

  for (const char of storageName(clean(value)).normalize()) {
    const code = char.codePointAt(0)!;

    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;

    if (bytes > 115) break;

    part += char;
  }

  return part.trimEnd() || '_';
};
const key = (name: string) => name.normalize().toUpperCase();
const marker = (name: string) => `${name}.done`;

const nextName = ({ directories, files }: Directory, documentName: string, canvasName: string) => {
  const taken = new Set([...directories, ...files].map(key));
  const base = `${component(documentName)}_${component(canvasName)}`;
  let name = `${base}.fc`;

  for (let i = 2; taken.has(key(name)) || taken.has(key(marker(name))); i += 1) {
    name = `${base}_(${i}).fc`;
  }

  return name;
};

const jobs = ({ directories, files }: Directory): QueueJob[] => {
  const done = new Set(directories);

  return files
    .filter((name) => clean(name) === name && /\.fc$/i.test(name))
    .map((fileName) => ({ completed: done.has(marker(fileName)), fileName }));
};

const assertOk = (response: unknown) => {
  if ((response as { status?: string })?.status?.toLowerCase() !== 'ok') throw new Error('Machine command failed');
};

/** Bind to the connection selected by the caller. Never silently reconnect or switch targets. */
export const createProductionQueue = (target: IDeviceInfo, isCurrent: () => boolean = () => true) => {
  const device = { ...target };
  const connection = deviceMaster.currentDevice;
  const control = connection?.control;
  const socket = control?.connection;
  const folder = queueFolder();
  const path = `SD/${folder}`;
  const current = () =>
    Boolean(
      folder &&
        clean(folder) === folder &&
        folder === queueFolder() &&
        device.uuid &&
        device.source !== 'swiftray' &&
        !promarkModels.has(device.model) &&
        connection === deviceMaster.currentDevice &&
        connection?.info.uuid === device.uuid &&
        connection.info.serial === device.serial &&
        connection.info.model === device.model &&
        control &&
        control === connection.control &&
        control.connection === socket &&
        control.isConnected &&
        !control.getMode() &&
        isCurrent(),
    );

  const checked = () => {
    if (!control || !current() || !control.mkdir || !control.rmdir || !control.uploadFCode) {
      throw new Error('Queue unavailable');
    }

    return control;
  };

  const read = async (create = false): Promise<Directory> => {
    const root = await checked().ls('SD');

    if (!root.directories.includes(folder)) {
      if (!create) return { directories: [], files: [] };

      await checked().mkdir!(path);
    }

    const result = await checked().ls(JSON.stringify(path));

    checked();

    return result;
  };

  const list = async () => checked().addTask(async () => jobs(await read()));

  const verify = async ({ completed, fileName }: QueueJob) => {
    const entries = await read();

    if (!jobs(entries).some((job) => job.fileName === fileName && job.completed === completed)) {
      throw new Error('Queue changed');
    }
  };

  const details = async ({ fileName }: QueueJob) =>
    checked().addTask(async () => {
      if (clean(fileName) !== fileName || !/\.fc$/i.test(fileName)) throw new Error('Invalid queue file');

      const info = await checked().fileInfo(JSON.stringify(path), JSON.stringify(fileName));

      checked();

      const thumbnail = info.find((item): item is Blob => item instanceof Blob && item.size > 0);
      const metadata = (key: string): unknown => {
        const entry = info.find((item): item is Record<string, unknown> =>
          Boolean(item && typeof item === 'object' && Object.hasOwn(item, key)),
        );

        return entry?.[key];
      };
      const time = Number(metadata('TIME_COST') ?? metadata('time_cost'));
      const version = metadata('VERSION') ?? metadata('version');
      const head = metadata('HEAD_TYPE');
      const v2 = fcodeV2Models.has(device.model);
      const incompatible =
        (version != null && Number(version) !== (v2 ? 2 : 1)) || (!v2 && head != null && head !== 'LASER');

      return { duration: Number.isFinite(time) && time >= 0 ? time : undefined, incompatible, thumbnail };
    });

  // Serialize the read/modify pair across desktop tabs as well as on this control socket.
  const exclusive = async <T>(action: () => Promise<T>): Promise<T> => {
    const lock = await tryWithLock(`production-queue:${device.uuid}`, action);

    if (!lock.acquired) throw new Error('Queue busy');

    return lock.result as T;
  };

  const change = <T>(action: () => Promise<T>) => exclusive(async () => checked().addTask(action));

  const upload = (data: Blob, documentName: string, canvasName: string, onProgress?: (ratio: number) => void) =>
    change(async () => {
      if (!data.size) throw new Error('Empty job');

      const name = nextName(await read(true), documentName, canvasName);
      const active = checked();

      if (onProgress) {
        active.setProgressListener((event) => {
          const { step, total } = event as { step: number; total: number };

          if (current() && total > 0) onProgress(Math.min(1, step / total));
        });
      }

      await active.uploadFCode!(data, `${path}/${name}`);

      return name;
    });

  // An empty sibling directory retains the original bytes even if completion is interrupted.
  const complete = ({ completed, fileName }: QueueJob) =>
    change(async () => {
      if (completed) throw new Error('Already completed');

      await verify({ completed, fileName });
      await checked().mkdir!(`${path}/${marker(fileName)}`);
    });

  const remove = ({ completed, fileName }: QueueJob) =>
    change(async () => {
      await verify({ completed, fileName });
      assertOk(await checked().deleteFile(JSON.stringify(`${path}/${fileName}`)));

      if (completed) await checked().rmdir!(`${path}/${marker(fileName)}`);
    });

  const stage = async (job: QueueJob) => {
    const { duration, incompatible, thumbnail } = await details(job);

    if (incompatible) throw new Error('Incompatible file');

    const imageUrl = thumbnail && URL.createObjectURL(thumbnail);

    try {
      return await stageMachineFileStart(device, { fileName: job.fileName, imageUrl, taskTime: duration });
    } finally {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    }
  };

  const start = async ({ completed, fileName }: QueueJob) => {
    if (completed) throw new Error('Already completed');

    const job = { completed, fileName };
    const { acquired } = await tryLaunch(device, () =>
      exclusive(async () => {
        if (!(await checkBlockedSerial(device.serial))) throw new Error('Machine unavailable');

        const dispatch = await stage(job);

        try {
          const beforeSelect = async () => {
            await verify(job);

            let { device_status: report } = await checked().report();

            // Only an explicitly confirmed start may clear a previous finished job.
            if (MonitorStatus.isAbortedOrCompleted(report)) {
              await checked().quit();
              ({ device_status: report } = await checked().report());
            }

            if (report.st_id !== DeviceConstants.status.IDLE) throw new Error('Machine busy');

            if (VersionChecker(device.version).meetRequirement('RELOCATE_ORIGIN')) {
              await checked().setOriginX(0);
              await checked().setOriginY(0);
            }
          };

          assertOk(
            await deviceMaster.goFromFile(JSON.stringify(path), JSON.stringify(fileName), current, beforeSelect),
          );
        } catch (error) {
          await dispatch.fail(error);
          throw error;
        }

        void dispatch.accept();
        setJobRunInfo(device.uuid, { fileName, startedAt: Date.now() });
        beginRun(device);
      }),
    );

    if (!acquired) throw new Error('Machine busy');
  };

  return { complete, details, list, path, remove, start, upload };
};
