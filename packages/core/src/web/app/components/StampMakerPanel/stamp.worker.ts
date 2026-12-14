import { renderStamp } from './raster';
import type { RasterSource, Request, Response } from './stampTask';

let source: RasterSource | undefined;

self.onmessage = ({ data }: MessageEvent<Request>) => {
  if ('rgba' in data) {
    source = data;

    return;
  }

  try {
    if (!source) throw new Error('Missing stamp image');

    const raster = renderStamp(source, data);

    self.postMessage({ raster } satisfies Response, { transfer: [raster.gray.buffer, raster.contact.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof RangeError ? 'limit' : 'failed' } satisfies Response);
  }
};
