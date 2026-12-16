import type { Request } from './engine';
import { revision } from './revision';

// Check the entire fold, including a curved cutter, a later subpath or an
// implicit ellipse/rounded rectangle converted by shapePath(). Exponents are safe.
export const usesCurves = ({ operands }: Request) => operands.some(({ d }) => /[ACQST]/i.test(d));

let worker: undefined | Worker;
let curvedWorker = false;
let idle: ReturnType<typeof setTimeout> | undefined;
let last: undefined | { request: Request; result: Promise<null | string> };
let queue: Promise<unknown> = Promise.resolve();

function dispose() {
  worker?.terminate();
  worker = undefined;
  last = undefined;
  clearTimeout(idle);
}

export function sameRequest(a: Request, b: Request) {
  return (
    a.mode === b.mode &&
    a.operands.length === b.operands.length &&
    a.operands.every(({ d, evenOdd, matrix }, i) => {
      const other = b.operands[i];

      return d === other.d && evenOdd === other.evenOdd && matrix.every((n, j) => n === other.matrix[j]);
    })
  );
}

async function compute(request: Request, curved: boolean): Promise<null | string> {
  clearTimeout(idle);

  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    const { createBooleanWorker } = await import('./createWorker');

    if (worker && curved !== curvedWorker) {
      worker.terminate();
      worker = undefined;
    }

    curvedWorker = curved;

    const instance = (worker ??= createBooleanWorker(curved));

    return await new Promise<string>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Boolean operation timed out')), 12000);
      instance.onerror = instance.onmessageerror = () => {
        reject(new Error('Boolean worker unavailable'));
      };
      instance.onmessage = ({ data }) => {
        if (typeof data?.d !== 'string') reject(new Error('Invalid boolean geometry'));
        else resolve(data.d);
      };

      if (curved) {
        instance.postMessage({ request });
      } else {
        const url = new URL('assets/swiftray-boolean/swiftray-boolean.wasm?v=' + revision, document.baseURI);

        instance.postMessage({ request, url: url.href });
      }
    });
  } catch {
    // Never reuse a trapped WASI instance. A later request may load successfully.
    dispose();

    return null;
  } finally {
    clearTimeout(timeout);

    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      idle = setTimeout(dispose, 60000);
    }
  }
}

// The tooltip and click can consume the very same calculation. Serialize unrelated
// requests (including bulk barcodes) so each worker receives one input at a time.
export function tryWorkerBoolean(request: Request): Promise<null | string> {
  if (typeof Worker === 'undefined') return Promise.resolve(null);

  const curved = usesCurves(request);

  if (!curved && typeof WebAssembly === 'undefined') return Promise.resolve(null);

  if (last && sameRequest(last.request, request)) return last.result;

  const result = queue.then(() => compute(request, curved));

  queue = result;
  last = { request, result };

  return result;
}
