export const createEditorWorker = (): Worker =>
  new Worker(new URL(/* webpackChunkName: "swiftray-editor.worker" */ './editor.worker.ts', import.meta.url));
