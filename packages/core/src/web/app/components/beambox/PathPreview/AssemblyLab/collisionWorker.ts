// Isolate webpack's import.meta expression from the lifecycle tests, which run under CommonJS.
export const createCollisionWorker = (): Worker =>
  new Worker(new URL(/* webpackChunkName: "assembly-collision.worker" */ './collision.worker.ts', import.meta.url));
