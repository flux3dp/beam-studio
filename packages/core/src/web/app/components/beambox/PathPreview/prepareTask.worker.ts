import { prepareTask, type TaskInput } from './prepareTask';

const worker = self as unknown as Worker;

worker.onmessage = async ({ data }: MessageEvent<TaskInput>) => {
  try {
    const { result, transfer } = await prepareTask(data);

    worker.postMessage(result, transfer);
  } catch (error) {
    worker.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
