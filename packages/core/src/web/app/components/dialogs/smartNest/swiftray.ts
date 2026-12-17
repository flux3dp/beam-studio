import type { NestJob, NestResult } from './placement';
import { revision } from './revision';
import { searchOutlines } from './searchOutline';

// One worker per search so Stop can interrupt a synchronous WASM call.
export function trySwiftray(
  job: NestJob,
  receive: (result: NestResult) => boolean | void,
  settled: () => void,
  quick = true,
): (() => void) | undefined {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return;

  const { boundary, mergeLines, parts, rotations, spacing, stock } = job;

  if (parts.length > 256) return;

  const { coarse, outlines } = searchOutlines(job, quick);

  if (
    outlines.some((points) => points.length < 3 || points.length > 2048) ||
    outlines.reduce((size, ring) => size + ring.length, 0) > 32768
  ) {
    return;
  }

  let worker: undefined | Worker;
  let retry: (() => void) | undefined;
  let solved = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    retry?.();
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  };
  const finish = () => {
    if (!worker) return;

    cancel();

    // A hull can bridge a useful notch. When it fails, give the solver
    // the detailed parts before reporting a partial layout to the user.
    if (!solved && coarse) {
      retry = trySwiftray(job, receive, settled, false);

      if (retry) return;
    }

    settled();
  };

  try {
    worker = new Worker(`assets/swiftray-nesting/worker.mjs?v=${revision}`, { type: 'module' });
    timer = setTimeout(finish, 15_000);
    worker.onerror = worker.onmessageerror = finish;
    worker.onmessage = ({ data }: MessageEvent<NestResult | null>) => {
      if (!worker) return;

      if (data) solved = receive(data) === true || solved;
      else finish();
    };

    // Do not clone labels, DOM references or locate callbacks.
    const coordinates = (ring: NestJob['parts'][number]['points']) => ring.map(({ x, y }) => [x, y]);

    worker.postMessage({
      ...boundary,
      ...(mergeLines && { mergeLines }),
      ...(stock && { stock: { holes: stock.holes.map(coordinates), outline: coordinates(stock.outline) } }),
      parts: outlines.map(coordinates),
      rotations,
      spacing,
    });

    return cancel;
  } catch {
    cancel();

    return;
  }
}
