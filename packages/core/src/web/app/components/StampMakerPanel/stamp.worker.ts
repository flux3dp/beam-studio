import { type Engine, loadWorkerEngine } from '@core/helpers/swiftray-editor/engine';

import { compactSource, renderStamp } from './raster';
import type { Request, Response } from './stampTask';

let source: ReturnType<typeof compactSource> | undefined;
let engine: Promise<Engine | undefined>;

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  if ('rgba' in data) {
    source = compactSource(data);
    // A missing or stalled module must not prevent the local JS renderer from running.
    engine = Promise.race([
      loadWorkerEngine(data.url).catch(() => undefined),
      new Promise<undefined>((resolve) => setTimeout(resolve, 2000)),
    ]);

    return;
  }

  try {
    if (!source) throw new Error('Missing stamp image');

    const raster = renderStamp(source, data, data.bevelRadius > 0 ? await engine : undefined);

    self.postMessage({ raster } satisfies Response, { transfer: [raster.gray.buffer, raster.contact.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof RangeError ? 'limit' : 'failed' } satisfies Response);
  }
};
