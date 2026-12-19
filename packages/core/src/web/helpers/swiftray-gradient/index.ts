import type { GradientResult, Layout, Request } from './engine';

export type { GradientResult } from './engine';

export async function analyzeGradient(
  image: ImageData,
  { columns, count }: Layout,
  signal?: AbortSignal,
): Promise<GradientResult> {
  if (signal?.aborted) throw new Error('aborted');

  const { data: pixels, height, width } = image;

  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 4 ||
    ![16, 32, 64, 256].includes(columns) ||
    width < 24 ||
    height < 24 ||
    width > 8192 ||
    height > 8192 ||
    width * height > 16777216 ||
    pixels.length !== width * height * 4
  ) {
    throw new Error('input');
  }

  let worker: undefined | Worker;
  let abort: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const { createWorker } = await import('./createWorker');

    if (signal?.aborted) throw new Error('aborted');

    const instance = createWorker();

    worker = instance;

    const url = new URL('assets/swiftray-gradient/swiftray-gradient.wasm?v=1', document.baseURI).href;
    const request: Request = { columns, count, height, pixels, url, width };

    return await new Promise<GradientResult>((resolve, reject) => {
      abort = () => reject(new Error('aborted'));
      signal?.addEventListener('abort', abort, { once: true });

      const fail = () => reject(new Error('engine'));

      timer = setTimeout(fail, 30000);
      instance.onerror = instance.onmessageerror = fail;
      instance.onmessage = ({ data }: MessageEvent<GradientResult | string>) => {
        if (typeof data === 'string') reject(new Error(data));
        else resolve(data);
      };
      instance.postMessage(request);
    });
  } catch (error) {
    if (error instanceof Error && ['aborted', 'contrast', 'input', 'markers'].includes(error.message)) throw error;

    throw new Error('engine');
  } finally {
    clearTimeout(timer);

    if (abort) signal?.removeEventListener('abort', abort);

    worker?.terminate();
  }
}
