import { estimateLayerTimes, type LegacyJob } from '@core/helpers/fcode/layerTimes';

import { prepareTask, type TaskInput } from './prepareTask';

type TimingInput = { blob: Blob; kind: 'timing'; legacy?: LegacyJob };

const worker = self as unknown as Worker;

worker.onmessage = async ({ data }: MessageEvent<TaskInput | TimingInput>) => {
  try {
    if (data.kind === 'timing') {
      worker.postMessage({ layerTimes: estimateLayerTimes(await data.blob.arrayBuffer(), data.legacy) });

      return;
    }

    const { result, transfer } = await prepareTask(data);

    worker.postMessage(result, transfer);
  } catch (error) {
    worker.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
