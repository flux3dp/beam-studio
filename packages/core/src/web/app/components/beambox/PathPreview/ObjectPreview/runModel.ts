import type { GeometryInput, ModelData } from './types';

export function runModel(input: GeometryInput, signal: AbortSignal): Promise<ModelData> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();

    const worker = new Worker(
      new URL(/* webpackChunkName: "object-preview.worker" */ './model.worker.ts', import.meta.url),
    );
    const finish = (result?: ModelData) => {
      worker.terminate();
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);

      if (result) resolve(result);
      else reject(signal.reason ?? new Error('Model unavailable'));
    };
    const cancel = () => finish();
    const timer = setTimeout(cancel, 30000);

    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = (event: MessageEvent<ModelData>) => finish(event.data);
    worker.onmessageerror = cancel;
    worker.onerror = (event) => {
      // Terminating during importScripts can still deliver an error to the old worker.
      // Route real errors through the existing retry UI, never to the next preview mode.
      event.preventDefault();

      if (!signal.aborted) console.warn('Preview worker unavailable', event.message);

      cancel();
    };
    try {
      const transfer: ImageBitmap[] = [];

      if (input.camera) transfer.push(input.camera.photo);

      if (input.engraving) transfer.push(input.engraving);

      worker.postMessage(input, transfer);
    } catch {
      cancel();
    }
  });
}
