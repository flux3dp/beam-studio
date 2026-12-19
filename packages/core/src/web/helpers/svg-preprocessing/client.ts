import { startOperation } from '@core/helpers/bug-report/trace';

import type { TextPlacement } from './editableText';
import { revision } from './revision';

type Failure = { fatal?: boolean; ok: false; reason: string };

export type Division =
  | Failure
  | {
      bitmap?: { offset: [number, number]; pngBase64: string };
      estimatedViewport?: true;
      height: number;
      incompleteGeometry?: true;
      ok: true;
      parts: Array<{ name: string; svg: string; texts?: TextPlacement[] }>;
      shapeCount: number;
      width: number;
    };

export interface SimulationLayer {
  dpmm?: number;
  engraving?: {
    acceleration: number;
    backlash: number;
    minimum: number;
    oneWay: boolean;
    pwmLimit: number;
    pwmScale: number;
    reverseX: boolean;
    reverseY: boolean;
    segment: boolean;
  };
  loopMm?: number;
  printing?: {
    channel: number;
    density: number;
    flags: number;
    height: number;
    ink: number;
    left: number;
    module: number;
    passes: number;
    ratios: number[];
    smooth: number;
    top: number;
    width: number;
  };
  repeat: number;
  speed: number;
  speedLimit?: number;
  travel: number;
  xml: ArrayBuffer;
}

type Initialization = Failure | { ok: true };
type Preview =
  | Failure
  | { layerEnds: Array<{ end: number; index: number }>; ok: true; records: Float64Array<ArrayBuffer> };

let worker: undefined | Worker;
let idle: ReturnType<typeof setTimeout> | undefined;
let tail = Promise.resolve();
let warmingUp: Promise<boolean> | undefined;

function dispose() {
  clearTimeout(idle);
  worker?.terminate();
  worker = undefined;
}

type RasterRequest = { kind: 'rasterize'; xml: ArrayBuffer };
type LayerProgress = { kind: 'progress'; percentage: number };

// Chrome decodes isolated SVGs in an image sandbox, preserving gradients,
// symbols and transforms. Return only the next requested layer so ten large
// print layers never require ten concurrent full-bed image buffers.
async function rasterize(xml: ArrayBuffer, port: MessagePort, signal?: AbortSignal) {
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
  const image = new Image();
  let bitmap: ImageBitmap | undefined;

  try {
    signal?.throwIfAborted();
    image.src = url;
    await image.decode();
    signal?.throwIfAborted();
    bitmap = await createImageBitmap(image);
    signal?.throwIfAborted();
    port.postMessage(bitmap, [bitmap]);
  } finally {
    bitmap?.close();
    port.close();
    URL.revokeObjectURL(url);
  }
}

// Process requests serially so cancelling a preview never discards an unrelated import.
function request<T extends Division | Initialization | Preview>(
  data: { [key: string]: unknown; kind: string },
  buffers: ArrayBuffer[],
  signal?: AbortSignal,
  onProgress?: (percentage: number) => void,
): Promise<T> {
  type Reply = T & { releaseWorker?: boolean };

  const execute = async () => {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

    const record = data.kind === 'initialize' ? undefined : startOperation('wasm', data.kind);

    clearTimeout(idle);
    try {
      const active = (worker ??= new Worker(`assets/svg-preprocessing/worker.mjs?v=${revision}`, { type: 'module' }));
      const result = await new Promise<Reply>((resolve, reject) => {
        const cancel = () => reject(new DOMException('Cancelled', 'AbortError'));
        const timer = setTimeout(() => reject(new Error('SVG engine timeout')), 30000);

        signal?.addEventListener('abort', cancel, { once: true });
        active.onmessage = async ({ data: response, ports }: MessageEvent<LayerProgress | RasterRequest | Reply>) => {
          if ('ok' in response) {
            resolve(response);

            return;
          }

          try {
            if (response.kind === 'progress' && onProgress) {
              if (!signal?.aborted) onProgress(response.percentage);

              return;
            }

            if (response.kind !== 'rasterize' || !ports[0]) throw new Error('Invalid print request');

            await rasterize(response.xml, ports[0], signal);
          } catch (error) {
            reject(error);
          }
        };
        active.onerror = (event) => {
          event.preventDefault();
          reject(new Error(event.message || 'SVG engine unavailable'));
        };
        active.onmessageerror = () => reject(new Error('Unreadable SVG engine reply'));

        const cleanup = () => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', cancel);
          active.onmessage = null;
          active.onmessageerror = null;
          active.onerror = null;
        };

        finish = cleanup;
        active.postMessage(data, buffers);
      });

      if (result.ok === false) record?.('failed', result.reason);
      else record?.('ok');

      if (result.releaseWorker || (result.ok === false && result.fatal)) dispose();
      else idle = setTimeout(dispose, 60_000);

      return result;
    } catch (error) {
      record?.(signal?.aborted ? 'cancelled' : 'failed', error);
      dispose();
      throw error;
    } finally {
      finish?.();
    }
  };

  let finish: (() => void) | undefined;
  const pending = tail.then(execute);

  tail = pending.then(
    () => undefined,
    () => undefined,
  );

  return pending;
}

// Only the web editor preloads. Share the normal queue, timeout and idle cleanup with imports.
export function warmUpSvgEngine(): void {
  if (worker || warmingUp || typeof Worker !== 'function' || typeof WebAssembly !== 'object') return;

  warmingUp = request<Initialization>({ kind: 'initialize' }, [])
    .then(
      (result) => result.ok,
      () => false,
    )
    .finally(() => {
      warmingUp = undefined;
    });
}

export const pendingSvgInitialization = (): Promise<boolean> | undefined => warmingUp;

export type VectorMode = 'grouped' | 'plain' | 'wireframe';

export const divide = (source: string, byLayer: boolean, editableText = false, mode: VectorMode = 'plain') => {
  const xml = new TextEncoder().encode(source).buffer;

  return request<Division>(
    { byLayer, editableText, kind: 'divide', preserveGroups: mode === 'grouped', wireframe: mode === 'wireframe', xml },
    [xml],
  );
};

export const simulate = (
  layers: SimulationLayer[],
  ga: boolean,
  signal: AbortSignal,
  onProgress?: (percentage: number) => void,
) =>
  request<Preview>(
    { ga, kind: 'simulate', layers, reportProgress: Boolean(onProgress) },
    layers.map(({ xml }) => xml),
    signal,
    onProgress,
  );
