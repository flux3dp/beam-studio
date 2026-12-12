// Keep webpack's import.meta expression outside the worker lifecycle module (also tested under CommonJS).
export const createTaskWorker = (): Worker =>
  new Worker(new URL(/* webpackChunkName: "path-preview.worker" */ './prepareTask.worker.ts', import.meta.url));
