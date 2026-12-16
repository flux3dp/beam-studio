import type { Stock } from './model';

export async function loadStock(file: File, ring: number | undefined, signal: AbortSignal): Promise<Stock> {
  signal.throwIfAborted();

  const worker = new Worker(new URL(/* webpackChunkName: "pcb.stock.worker" */ './stock.worker.ts', import.meta.url));
  let timeout: number;

  return new Promise<Stock>((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    timeout = window.setTimeout(() => reject(new Error('Template import timed out. Simplify the blank.')), 45000);
    worker.onmessage = ({ data }: MessageEvent<{ error?: string; stock?: Stock }>) => {
      if (data.stock) resolve(data.stock);
      else reject(new Error(data.error || 'Cannot read the stock template.'));
    };

    const fail = () => reject(new Error('Template import failed.'));

    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.postMessage({ file, ring });
  }).finally(() => {
    window.clearTimeout(timeout);
    worker.terminate();
  });
}
