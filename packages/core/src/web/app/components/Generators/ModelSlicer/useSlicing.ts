import { useEffect, useState } from 'react';

import { BUILD_QUIET_MS } from '../../dialogs/RecipeGenerator/constants';

import { createWorker } from './createWorker';
import type { Request, Response } from './types';

/** Each edit owns a worker. Termination stops even synchronous clipping, and a result is
 * importable only while it still belongs to the exact current form and work area. */
export default function useSlicing(request: null | Request) {
  const [last, setLast] = useState<{ request: Request; result: Response }>();

  useEffect(() => {
    if (!request) return undefined;

    let worker: undefined | Worker;
    let active = true;
    const update = (result: Response) => {
      if (!active) return;

      setLast({ request, result });

      if (!('axis' in result)) {
        active = false;
        worker?.terminate();
      }
    };
    const timer = setTimeout(() => {
      try {
        worker = createWorker();
        worker.onmessage = ({ data }: MessageEvent<Response>) => update(data);
        worker.onerror = () => update({ error: 'failed' });
        worker.onmessageerror = () => update({ error: 'failed' });
        worker.postMessage(request);
      } catch {
        update({ error: 'failed' });
      }
    }, BUILD_QUIET_MS);

    return () => {
      active = false;
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [request]);

  return last?.request === request ? last.result : undefined;
}
