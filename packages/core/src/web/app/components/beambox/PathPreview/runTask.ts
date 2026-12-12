import { createTaskWorker } from './createTaskWorker';
import type { PreparedTask, TaskInput, TaskResponse } from './prepareTask';

export const runTask = async (input: TaskInput, signal: AbortSignal): Promise<PreparedTask> => {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');

  const worker = createTaskWorker();
  let abort: () => void;

  try {
    return await new Promise<PreparedTask>((resolve, reject) => {
      abort = () => reject(new DOMException('Cancelled', 'AbortError'));
      signal.addEventListener('abort', abort, { once: true });
      worker.onerror = (event) => reject(new Error(event.message));
      worker.onmessageerror = () => reject(new Error('Invalid path preview response'));
      worker.onmessage = ({ data }: MessageEvent<TaskResponse>) => {
        if ('error' in data) reject(new Error(data.error));
        else resolve(data);
      };
      // Blobs are immutable and can be shared. Read and decode them in the worker.
      worker.postMessage(input);
    });
  } finally {
    signal.removeEventListener('abort', abort!);
    worker.terminate();
  }
};
