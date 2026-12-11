import type { Box, Point } from './utils/field';

export interface BitmapInput {
  source: string;
  display: string;
  fullColor: boolean;
  shading: boolean;
  threshold: number;
  corners: Point[];
  aspect: string;
  width: number;
  height: number;
}

export interface BitmapRequest {
  image: BitmapInput;
  box: Box;
  points: Point[];
}

export interface WorkerRequest extends Omit<BitmapRequest,'image'> {
  image: Omit<BitmapInput,'source'|'display'>;
  blob: Blob;
}

export interface BitmapResult {
  box: Box;
  source: string;
  display: string;
  pixels: number;
}

type Reply = { progress: number } | { result: BitmapResult } | { error: string };

export async function renderBitmap(request: BitmapRequest, signal: AbortSignal, progress: (percent: number) => void): Promise<BitmapResult> {
  // Fetch in the document that owns the object URL. Workers receive an immutable
  // blob through structured clone, including on Electron file-origin documents.
  const { source, display: _display, ...image } = request.image;
  const response = await fetch(source,{signal});
  if (!response.ok) throw new Error('Image load failed');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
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
    worker.postMessage({image,blob,points:request.points,box:request.box} satisfies WorkerRequest);
  });
}
