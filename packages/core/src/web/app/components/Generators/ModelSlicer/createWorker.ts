export const createWorker = () =>
  new Worker(new URL(/* webpackChunkName: "model-slicer.worker" */ './slice.worker.ts', import.meta.url));
