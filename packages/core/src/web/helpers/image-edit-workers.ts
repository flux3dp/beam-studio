// Keep Webpack's import.meta.url outside modules that run in Jest.
export const createCenterlineWorker = (): Worker =>
  new Worker(
    new URL(/* webpackChunkName: "centerline.worker" */ './swiftray-trace/centerline.worker.ts', import.meta.url),
  );

export const createOutlineMaskWorker = (): Worker =>
  new Worker(
    new URL(/* webpackChunkName: "outline-mask.worker" */ './swiftray-trace/outline-mask.worker.ts', import.meta.url),
  );
