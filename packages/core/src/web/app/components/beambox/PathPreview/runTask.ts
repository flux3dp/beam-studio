import { createTaskWorker } from './createTaskWorker';
import type { PreparedTask, TaskInput, TaskResponse } from './prepareTask';

// Both local and native previews depend on this worker. Retrying the other planner cannot fix startup.
export class PathWorkerError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'PathWorkerError';
  }
}

export const runTask = async (input: TaskInput, signal: AbortSignal): Promise<PreparedTask> => {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  let worker: Worker;

  try {
    worker = createTaskWorker();
  } catch (cause) {
    throw new PathWorkerError('Path preview worker unavailable', cause);
  }

  let abort: (() => void) | undefined;

  try {
    return await new Promise<PreparedTask>((resolve, reject) => {
      abort = () => reject(new DOMException('Cancelled', 'AbortError'));
      signal.addEventListener('abort', abort, { once: true });
      worker.onerror = (event) => {
        event.preventDefault();
        reject(new PathWorkerError(event.message));
      };
      worker.onmessageerror = () => reject(new PathWorkerError('Invalid path preview response'));
      worker.onmessage = ({ data }: MessageEvent<TaskResponse>) => {
        if (!data || typeof data !== 'object') reject(new PathWorkerError('Invalid path preview response'));
        else if ('error' in data) reject(new Error(data.error));
        else if (!data.preview) reject(new PathWorkerError('Invalid path preview response'));
        else resolve(data);
      };
      // Blobs are immutable and can be shared. Read and decode them in the worker.
      worker.postMessage(input);
    });
  } finally {
    if (abort) signal.removeEventListener('abort', abort);

    worker.terminate();
  }
};
