import arrayBuffer from '@core/helpers/arrayBuffer';

import { estimateLayerTimes, type LayerTime, type LegacyJob } from './layerTimes';

// Keep small tasks cheap. Reuse the preview worker for large files without passing the script
// through the renderer or creating another copy of its raster pixels on the UI thread.
export const getLayerTimes = async (blob: Blob, legacy?: LegacyJob): Promise<LayerTime[] | undefined> => {
  let worker: undefined | Worker;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    if (blob.size < 8) return;

    if (blob.size <= 1024 * 1024) return estimateLayerTimes(await arrayBuffer(blob), legacy);

    const { createTaskWorker } = await import('@core/app/components/beambox/PathPreview/createTaskWorker');
    const task = createTaskWorker();

    worker = task;

    return await new Promise<LayerTime[] | undefined>((resolve) => {
      timeout = setTimeout(() => resolve(undefined), 10_000);
      task.onmessage = ({ data }) => resolve(data?.layerTimes);
      task.onmessageerror = () => resolve(undefined);
      task.onerror = (event) => {
        event.preventDefault();
        resolve(undefined);
      };
      task.postMessage({ blob, kind: 'timing', legacy });
    });
  } catch {
    return;
  } finally {
    clearTimeout(timeout);
    worker?.terminate();
  }
};
