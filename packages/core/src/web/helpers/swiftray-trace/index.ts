import { createCenterlineWorker } from '@core/helpers/image-edit-workers';

import { revision } from './revision';

export const MAX_TRACE_PIXELS = 16 * 1024 * 1024;
export const MAX_TRACE_SIDE = 32768;

export interface TraceOptions {
  cutoff: number;
  invert?: boolean;
  optimize: number;
  smoothing: number;
  speckle: number;
  threshold: number;
}

export interface TraceResult {
  contours: number;
  d: string;
  segments: number;
}

export interface TraceSession {
  dispose: () => void;
  trace: (options: TraceOptions) => Promise<TraceResult>;
}

interface Request {
  options: TraceOptions;
  reject: (error: Error) => void;
  resolve: (result: TraceResult) => void;
}

type Response = TraceResult | { error: number; fatal: boolean };

function validOptions({ cutoff, optimize, smoothing, speckle, threshold }: TraceOptions) {
  return (
    Number.isInteger(cutoff) &&
    Number.isInteger(threshold) &&
    cutoff >= 0 &&
    cutoff <= threshold &&
    threshold <= 255 &&
    Number.isInteger(speckle) &&
    speckle >= 0 &&
    speckle <= 1000 &&
    smoothing >= 0 &&
    smoothing <= 1.334 &&
    optimize >= 0 &&
    optimize <= 5
  );
}

export type TraceMode = 'outline' | 'vector';

// Each action owns its worker. Keep only the latest pending adjustment while
// the synchronous native tracer is busy. Never enqueue slider history in WASM.
export function createTraceSession({ data, height, width }: ImageData, mode?: 'centerline' | TraceMode): TraceSession {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_TRACE_SIDE ||
    height > MAX_TRACE_SIDE ||
    width * height > MAX_TRACE_PIXELS ||
    data.byteLength !== width * height * 4
  ) {
    throw new RangeError('Invalid trace source');
  }

  const worker =
    mode === 'centerline'
      ? createCenterlineWorker()
      : new Worker(`assets/swiftray-trace/worker.mjs?v=${revision}`, { type: 'module' });
  let image: undefined | { height: number; pixels: ArrayBuffer; width: number };
  let active: Request | undefined;
  let pending: Request | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const abort = () => new DOMException('Trace cancelled', 'AbortError');
  const close = (error: Error) => {
    if (closed) return;

    closed = true;
    clearTimeout(timer);
    worker.terminate();
    active?.reject(error);
    pending?.reject(error);
    active = pending = image = undefined;
  };

  const failed = () => close(new Error('Swiftray image trace unavailable'));

  const run = (request: Request) => {
    active = request;
    timer = setTimeout(failed, 15_000);

    try {
      worker.postMessage({ image, mode, options: request.options }, image ? [image.pixels] : []);
      image = undefined;
    } catch {
      failed();
    }
  };

  worker.onerror = failed;
  worker.onmessageerror = failed;
  worker.onmessage = ({ data: reply }: MessageEvent<Response>) => {
    if (closed || !active) return;

    clearTimeout(timer);

    if ('error' in reply && reply.fatal) {
      failed();

      return;
    }

    if (pending) {
      const next = pending;

      pending = undefined;
      run(next);

      return;
    }

    const request = active;

    active = undefined;

    if ('error' in reply && mode === 'centerline') request.reject(new RangeError('Centerline too dense'));
    else if ('error' in reply) request.reject(new Error('Swiftray trace rejected the image'));
    else request.resolve(reply);
  };

  try {
    // Copy once to keep the editor's buffer attached for its own canvas.
    image = { height, pixels: new Uint8Array(data).buffer, width };
  } catch (error) {
    failed();
    throw error;
  }

  return {
    dispose: () => close(abort()),
    trace: (options) => {
      if (closed) return Promise.reject(new Error('Trace session closed'));

      if (!validOptions(options)) return Promise.reject(new RangeError('Invalid trace settings'));

      return new Promise<TraceResult>((resolve, reject) => {
        const request = { options: { ...options }, reject, resolve };

        if (active) {
          (pending ?? active).reject(abort());
          pending = request;
        } else {
          run(request);
        }
      });
    },
  };
}
