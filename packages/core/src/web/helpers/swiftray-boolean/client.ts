import type { Request } from './engine';
import { curveRevision, revision } from './revision';

// Check the entire fold, including a curved cutter, a later subpath or an
// implicit ellipse/rounded rectangle converted by shapePath(). Exponents are safe.
export const usesCurves = ({ operands }: Request) => operands.some(({ d }) => /[ACQST]/i.test(d));

// Keep ordinary paths editable in Paper. Large selections can take seconds on
// slower CPUs. Sum the existing strings without joining or parsing SVG data.
const paperCurveLimit = 24_000;

type Engine = 'clipper' | 'paper' | 'skia';

function selectEngine(request: Request): Engine {
  if (!usesCurves(request)) return 'clipper';

  if (typeof WebAssembly === 'undefined') return 'paper';

  const length = request.operands.reduce((sum, { d }) => sum + d.length, 0);

  return length > paperCurveLimit ? 'skia' : 'paper';
}

let worker: undefined | Worker;
let workerEngine: Engine | undefined;
let idle: ReturnType<typeof setTimeout> | undefined;
let last: undefined | { request: Request; result: Promise<null | string> };
let queue: Promise<unknown> = Promise.resolve();

function stopWorker() {
  worker?.terminate();
  worker = undefined;
  workerEngine = undefined;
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

async function compute(request: Request, engine: Engine): Promise<null | string> {
  clearTimeout(idle);

  let timeout: ReturnType<typeof setTimeout> | undefined;

  try {
    const { createBooleanWorker } = await import('./createWorker');

    // The shared WASM worker retains its first module. Never reuse that instance
    // for the other binary, even though the message format is identical.
    if (workerEngine !== engine) stopWorker();

    workerEngine = engine;

    const instance = (worker ??= createBooleanWorker(engine === 'paper'));

    return await new Promise<string>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('Boolean operation timed out')), 12000);
      instance.onerror = instance.onmessageerror = () => {
        reject(new Error('Boolean worker unavailable'));
      };
      instance.onmessage = ({ data }) => {
        if (typeof data?.d !== 'string') reject(new Error('Invalid boolean geometry'));
        else resolve(data.d);
      };

      if (engine === 'paper') {
        instance.postMessage({ request });
      } else {
        const asset =
          engine === 'skia' ? 'swiftray-curve-boolean.wasm?v=' + curveRevision : 'swiftray-boolean.wasm?v=' + revision;
        const url = new URL('assets/swiftray-boolean/' + asset, document.baseURI);

        instance.postMessage({ request, url: url.href });
      }
    });
  } catch {
    // Never reuse a trapped WASI instance. A later request may load successfully.
    stopWorker();

    return null;
  } finally {
    clearTimeout(timeout);

    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      idle = setTimeout(() => {
        stopWorker();
        last = undefined;
      }, 60000);
    }
  }
}

// The tooltip and click can consume the very same calculation. Serialize unrelated
// requests (including bulk barcodes) so each worker receives one input at a time.
export function tryWorkerBoolean(request: Request): Promise<null | string> {
  if (typeof Worker === 'undefined') return Promise.resolve(null);

  if (last && sameRequest(last.request, request)) return last.result;

  const engine = selectEngine(request);

  if (engine === 'clipper' && typeof WebAssembly === 'undefined') return Promise.resolve(null);

  const result = queue.then(async () => {
    let d = await compute(request, engine);

    // Retain a successful fallback for the click, including an empty result.
    if (d === null && engine === 'skia') d = await compute(request, 'paper');

    if (d === null && last?.request === request) last = undefined;

    return d;
  });

  queue = result;
  last = { request, result };

  return result;
}
