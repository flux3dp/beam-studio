export const createImageSymbolWorker = () =>
  new Worker(new URL(/* webpackChunkName: "image-symbol.worker" */ './image-symbol.worker.ts', import.meta.url));
