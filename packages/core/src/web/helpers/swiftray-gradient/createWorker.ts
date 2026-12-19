export const createWorker = (): Worker =>
  new Worker(new URL(/* webpackChunkName: "swiftray-gradient.worker" */ './gradient.worker.ts', import.meta.url));
