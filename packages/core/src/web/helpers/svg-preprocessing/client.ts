import { revision } from './revision';

type Failure = { fatal?: boolean; ok: false; reason: string };

export type Division =
  | Failure
  | {
      bitmap?: { offset: [number, number]; pngBase64: string };
      height: number;
      ok: true;
      parts: Array<{ name: string; svg: string }>;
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
  repeat: number;
  speed: number;
  speedLimit?: number;
  travel: number;
  xml: ArrayBuffer;
}

type Preview = Failure | { ok: true; records: Float64Array<ArrayBuffer> };

let worker: undefined | Worker;
let idle: ReturnType<typeof setTimeout> | undefined;
let tail = Promise.resolve();

function dispose() {
  clearTimeout(idle);
  worker?.terminate();
  worker = undefined;
}

// Process requests serially so cancelling a preview never discards an unrelated import.
function request<T extends Division | Preview>(data: object, buffers: ArrayBuffer[], signal?: AbortSignal): Promise<T> {
  const execute = async () => {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

    clearTimeout(idle);
    try {
      const active = (worker ??= new Worker(`assets/svg-preprocessing/worker.mjs?v=${revision}`, { type: 'module' }));
      const result = await new Promise<T>((resolve, reject) => {
        const cancel = () => reject(new DOMException('Cancelled', 'AbortError'));
        const timer = setTimeout(() => reject(new Error('SVG engine timeout')), 30000);

        signal?.addEventListener('abort', cancel, { once: true });
        active.onmessage = ({ data: response }: MessageEvent<T>) => resolve(response);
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

      if (!result.ok && result.fatal) dispose();
      else idle = setTimeout(dispose, 60_000);

      return result;
    } catch (error) {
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

export const divide = (source: string, byLayer: boolean) => {
  const xml = new TextEncoder().encode(source).buffer;

  return request<Division>({ byLayer, kind: 'divide', xml }, [xml]);
};

export const simulate = (layers: SimulationLayer[], ga: boolean, signal: AbortSignal) =>
  request<Preview>(
    { ga, kind: 'simulate', layers },
    layers.map(({ xml }) => xml),
    signal,
  );
