import type {
  BitmapOptions,
  BitmapPair,
  BitmapResult,
  DashOutline,
  DashResult,
  Matrix,
  PreviewResult,
  Request,
} from './engine';
import { revision } from './revision';

export const editorModuleUrl = () =>
  new URL('assets/swiftray-editor/swiftray-editor.wasm?v=' + revision, document.baseURI).href;

// Each operation owns its heap. Aborting can interrupt even synchronous WASM
// and PNG encoding without cancelling another dialog's work.
async function run<T>(request: Request, signal?: AbortSignal): Promise<null | T> {
  if (signal?.aborted || typeof Worker === 'undefined' || typeof WebAssembly === 'undefined') return null;

  let worker: undefined | Worker;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;

  try {
    const { createEditorWorker } = await import('./createWorker');

    if (signal?.aborted) return null;

    const instance = createEditorWorker();

    worker = instance;

    return await new Promise<null | T>((resolve) => {
      abort = () => resolve(null);
      signal?.addEventListener('abort', abort, { once: true });
      timer = setTimeout(abort, 30_000);
      instance.onerror = instance.onmessageerror = abort;
      instance.onmessage = ({ data }: MessageEvent<null | T>) => resolve(data);

      const message = { request, url: editorModuleUrl() };

      if (request.type === 'canvas') instance.postMessage(message, [request.source]);
      else instance.postMessage(message);
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);

    if (abort) signal?.removeEventListener('abort', abort);

    worker?.terminate();
  }
}

export function tryDashOutlines(outlines: DashOutline[], signal?: AbortSignal) {
  return run<DashResult>({ outlines, type: 'dash' }, signal);
}

export function trySimplifyPath(source: string, matrix: Matrix, strength: number, signal?: AbortSignal) {
  return run<PreviewResult>({ matrix, source, strength, type: 'path' }, signal);
}

export function tryImportGrayscale(source: Blob, width: number, height: number) {
  return run<Blob>({ height, source, type: 'import', width });
}

export async function tryCanvasGrayscale(canvas: HTMLCanvasElement, display: BitmapOptions) {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return null;

  let source: ImageBitmap | undefined;

  try {
    source = await createImageBitmap(canvas);

    return await run<Blob>({ display, source, type: 'canvas' });
  } catch {
    return null;
  } finally {
    // If startup failed before transfer, the snapshot still belongs to us.
    source?.close();
  }
}

export function tryEditBitmap(
  source: Blob,
  operation: 'invert' | Uint8Array,
  display: BitmapOptions | null,
  signal?: AbortSignal,
) {
  return run<BitmapResult>({ display, operation, source, type: 'bitmap' }, signal);
}

export async function trySharpen(
  url: string,
  sharpness: number,
  radius: number,
  signal: AbortSignal,
  display?: BitmapOptions | null,
) {
  const response = await fetch(url, { signal });

  if (!response.ok) throw new Error('Could not read sharpening input');

  const source = await response.blob();

  return run<BitmapPair | Blob>({ display, radius, sharpness, source, type: 'sharpen' }, signal);
}
