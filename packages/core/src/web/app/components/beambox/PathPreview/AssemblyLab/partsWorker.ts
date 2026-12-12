export const partsWorker = () =>
  new Worker(new URL(/* webpackChunkName: "assembly-parts.worker" */ './parts.worker.ts', import.meta.url));
