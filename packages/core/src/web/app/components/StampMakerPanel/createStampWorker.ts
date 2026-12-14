export default function createStampWorker() {
  return new Worker(new URL(/* webpackChunkName: "stamp-raster.worker" */ './stamp.worker.ts', import.meta.url));
}
