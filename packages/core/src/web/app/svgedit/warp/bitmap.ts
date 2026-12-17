import type { Projection } from '../rotary/geometry';

import type { Box, Point } from './utils/field';
import { checkSize } from './utils/raster';

export interface BitmapInput {
  aspect: string;
  corners: Point[];
  display: string;
  filter?: string;
  fullColor: boolean;
  height: number;
  shading: boolean;
  source: string;
  threshold: number;
  width: number;
}

export interface BitmapRequest {
  box: Box;
  image: BitmapInput;
  points: Point[];
  rotary?: Projection;
}

export interface WorkerRequest extends Omit<BitmapRequest, 'image'> {
  bitmap: ImageBitmap;
  image: Omit<BitmapInput, 'display' | 'source'>;
}

export interface BitmapResult {
  box: Box;
  display: string;
  pixels: number;
  source: string;
}

type Reply = { error: string } | { progress: number } | { result: BitmapResult };

export async function renderBitmap(
  request: BitmapRequest,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<BitmapResult> {
  // The browser can decode an object URL even when backing a second large Blob
  // would exceed its storage quota. Transfer the decoded source once to the worker.
  const { display: _display, source, ...image } = request.image;
  const img = new Image();
  const cancelled = () => new DOMException('Cancelled', 'AbortError');
  const stopDecode = () => img.removeAttribute('src');

  if (signal.aborted) throw cancelled();

  signal.addEventListener('abort', stopDecode, { once: true });

  let bitmap: ImageBitmap;

  try {
    img.src = source;
    await img.decode();
    checkSize(img.naturalWidth, img.naturalHeight);
    bitmap = await createImageBitmap(img);
  } finally {
    signal.removeEventListener('abort', stopDecode);
    stopDecode();
  }

  if (signal.aborted) {
    bitmap.close();
    throw cancelled();
  }

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./bitmap.worker.ts', import.meta.url));
    const finish = () => {
      signal.removeEventListener('abort', abort);
      worker.terminate();
    };
    const abort = () => {
      finish();
      reject(new DOMException('Cancelled', 'AbortError'));
    };

    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ('progress' in data) {
        progress(data.progress);

        return;
      }

      finish();

      if ('result' in data) resolve(data.result);
      else reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      finish();
      reject(new Error(event.message));
    };
    try {
      worker.postMessage(
        { bitmap, box: request.box, image, points: request.points, rotary: request.rotary } satisfies WorkerRequest,
        [bitmap],
      );
    } catch (error) {
      bitmap.close();
      finish();
      reject(error);
    }
  });
}
