import { type CenterlineSource, traceCenterline } from './centerline';

import type { TraceOptions } from '.';

let source: CenterlineSource;

onmessage = ({ data }: MessageEvent<{ image?: CenterlineSource; options: TraceOptions }>) => {
  if (data.image) source = data.image;

  try {
    postMessage(traceCenterline(source, data.options));
  } catch (error) {
    // Keep the source for the next settings change after a complexity rejection.
    postMessage({ error: -3, fatal: !(error instanceof RangeError) });
  }
};
