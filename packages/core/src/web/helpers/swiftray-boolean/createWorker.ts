export const createBooleanWorker = (curved: boolean): Worker =>
  curved
    ? new Worker(new URL(/* webpackChunkName: "paper-boolean.worker" */ './paper-boolean.worker.ts', import.meta.url))
    : new Worker(new URL(/* webpackChunkName: "boolean.worker" */ './boolean.worker.ts', import.meta.url));
