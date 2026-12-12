import { useEffect, useState } from 'react';

import type { CanvasRecord } from '@core/app/svgedit/canvases/constants';

import type { Part } from './types';

export default function useParts(canvases: CanvasRecord[], inner: boolean) {
  const [parts, setParts] = useState<Part[]>([]);
  const order = JSON.stringify(canvases.map(({ id }) => id));

  useEffect(() => {
    const root = document.getElementById('svgcontent');

    if (inner || !root || typeof Worker === 'undefined') return;

    const controller = new AbortController();
    const { signal } = controller;
    const scan = async () => {
      try {
        const { catalogFor } = await import('./catalog');

        if (signal.aborted) throw signal.reason ?? new DOMException('Assembly cancelled', 'AbortError');

        const list = await catalogFor(root, JSON.parse(order) as string[], signal);

        if (!signal.aborted) setParts(list);
      } catch (error) {
        if (!signal.aborted) console.warn('Assembly catalog unavailable', error);
      }
    };

    setParts([]);

    const timer = setTimeout(scan, 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [inner, order]);

  return parts;
}
