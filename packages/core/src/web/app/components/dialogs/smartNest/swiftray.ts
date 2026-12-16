import type { NestJob, NestResult } from './placement';
import { revision } from './revision';

// One worker per search so Stop can interrupt a synchronous WASM call.
export function trySwiftray(
  { boundary, mergeLines, parts, rotations, spacing, stock }: NestJob,
  receive: (result: NestResult) => void,
  settled: () => void,
): (() => void) | undefined {
  if (typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return;

  // The polygon solver cannot handle a two-point line. Leave padding to SvgNest.
  if (
    parts.length > 256 ||
    parts.some(({ points }) => points.length < 3 || points.length > 2048) ||
    parts.reduce((size, part) => size + part.points.length, 0) > 32768
  ) {
    return;
  }

  let worker: undefined | Worker;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  };
  const finish = () => {
    if (!worker) return;

    cancel();
    settled();
  };

  try {
    worker = new Worker(`assets/swiftray-nesting/worker.mjs?v=${revision}`, { type: 'module' });
    timer = setTimeout(finish, 15_000);
    worker.onerror = worker.onmessageerror = finish;
    worker.onmessage = ({ data }: MessageEvent<NestResult | null>) => {
      if (!worker) return;

      if (data) receive(data);
      else finish();
    };

    // Do not clone labels, DOM references or locate callbacks.
    const coordinates = (ring: NestJob['parts'][number]['points']) => ring.map(({ x, y }) => [x, y]);

    worker.postMessage({
      ...boundary,
      ...(mergeLines && { mergeLines }),
      ...(stock && { stock: { holes: stock.holes.map(coordinates), outline: coordinates(stock.outline) } }),
      parts: parts.map(({ points }) => coordinates(points)),
      rotations,
      spacing,
    });

    return cancel;
  } catch {
    cancel();

    return;
  }
}
