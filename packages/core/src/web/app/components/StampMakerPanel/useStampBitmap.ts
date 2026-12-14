import { useEffect, useState } from 'react';

import type { BitmapStamp } from './components/bitmap';
import type { Size, StampRaster } from './raster';
import { decodeSource, stampCanvas, startStampTask } from './stampTask';
import { useStampMakerPanelStore } from './store';
import type { StampOptions } from './store/types';

interface Rendered {
  bitmap: BitmapStamp;
  options: StampOptions;
  raster: StampRaster;
}

export function useStampBitmap(src: string, mm: null | Size, options: StampOptions) {
  const [task, setTask] = useState<ReturnType<typeof startStampTask>>();
  const [result, setResult] = useState<Rendered>();
  const [failure, setFailure] = useState<{ code: 'failed' | 'limit'; options?: StampOptions }>();

  useEffect(() => {
    let closed = false;
    let job: ReturnType<typeof startStampTask> | undefined;

    setTask(undefined);
    setResult(undefined);
    setFailure(undefined);

    const open = async () => {
      try {
        if (!mm) throw new Error('Missing stamp size');

        const source = await decodeSource(src, mm);

        if (closed) return;

        job = startStampTask(source, (revision, reply) => {
          // A user can undo during the debounce before a newer revision reaches the worker.
          if (closed || revision !== useStampMakerPanelStore.getState().options) return;

          if ('error' in reply) {
            setFailure({ code: reply.error, options: revision });

            return;
          }

          try {
            const { raster } = reply;
            const { contact, mm: size, pixels } = raster;
            const bitmap = { canvas: stampCanvas(raster), contact, mm: size, pixels };

            setFailure(undefined);
            setResult({ bitmap, options: revision, raster });
          } catch {
            setFailure({ code: 'limit', options: revision });
          }
        });
        setTask(job);
      } catch (error) {
        if (!closed) setFailure({ code: error instanceof RangeError ? 'limit' : 'failed' });
      }
    };

    void open();

    return () => {
      closed = true;
      job?.close();
    };
  }, [src, mm]);

  useEffect(() => {
    if (!task) return;

    const timer = window.setTimeout(() => task.request(options), 65);

    return () => window.clearTimeout(timer);
  }, [task, options]);

  const error = failure?.options && failure.options !== options ? undefined : failure?.code;
  const busy = !error && result?.options !== options;

  // Keep the previous preview while waiting. Only an exact revision is eligible for Apply.
  return { busy, error, result: error ? undefined : result };
}
