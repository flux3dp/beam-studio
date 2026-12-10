/**
 * The image-edit workers, kept apart from image-edit.ts: `import.meta.url` cannot be parsed by
 * Jest, so specs of image-edit.ts mock this module instead.
 */
export const createImageTracerWorker = (): Worker =>
  new Worker(
    new URL(/* webpackChunkName: "image-tracer.worker" */ './image-tracer/image-tracer.worker.ts', import.meta.url),
  );

export const createPotraceWorker = (): Worker =>
  new Worker(new URL(/* webpackChunkName: "potrace.worker" */ './potrace/potrace.worker.ts', import.meta.url));
