import deviceMaster from '@core/helpers/device-master';

type FileInfo = Awaited<ReturnType<typeof deviceMaster.fileInfo>>;

interface Job {
  cancelled: boolean;
  fileName: string;
  onLoaded: (info: FileInfo) => void;
  path: string;
}

const RETRY_DELAY_MS = 2000;

const jobs: Job[] = [];
let running = false;

const fetchInfo = async (job: Job): Promise<FileInfo | null> => {
  try {
    return await deviceMaster.fileInfo(job.path, job.fileName);
  } catch (error) {
    console.error('Failed to get file info', job.path, job.fileName, error);
  }

  // Once more after a moment: the usual failure is the control socket reconnecting.
  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));

  if (job.cancelled) return null;

  try {
    return await deviceMaster.fileInfo(job.path, job.fileName);
  } catch (error) {
    console.error('Failed to get file info again', job.path, job.fileName, error);

    return null;
  }
};

const pump = async (): Promise<void> => {
  if (running) return;

  running = true;

  while (jobs.length > 0) {
    const job = jobs.shift()!;

    if (!job.cancelled) {
      const info = await fetchInfo(job);

      if (info && !job.cancelled) job.onLoaded(info);
    }
  }

  running = false;
};

/**
 * Asks the machine for a file's info (metadata and thumbnail), one file at a time across the whole
 * monitor. Every file item used to ask on mounting, so a folder of a few dozen files queued that many
 * requests at once and overflowed the control socket's task queue (see Control.addTask).
 *
 * Returns a cancel function: a file that is no longer shown is skipped when its turn comes, and a
 * late answer is not delivered.
 */
export const loadFileInfo = (path: string, fileName: string, onLoaded: (info: FileInfo) => void): (() => void) => {
  const job: Job = { cancelled: false, fileName, onLoaded, path };

  jobs.push(job);
  pump();

  return () => {
    job.cancelled = true;
  };
};
