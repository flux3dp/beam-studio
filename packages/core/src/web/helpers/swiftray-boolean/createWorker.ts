export const createBooleanWorker = (): Worker =>
  new Worker(new URL(/* webpackChunkName: "boolean.worker" */ './boolean.worker.ts', import.meta.url));
