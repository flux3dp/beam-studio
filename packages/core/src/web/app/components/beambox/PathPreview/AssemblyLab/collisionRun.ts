import type { CollisionInput, CollisionPair, CollisionRequest, CollisionResponse } from './collision';
import { checkCollisionSize } from './collisionLimits';
import { createCollisionWorker } from './collisionWorker';

const cancelled = () => new DOMException('Collision check cancelled', 'AbortError');

interface Request {
  abort: () => void;
  input: CollisionInput;
  reject: (error: unknown) => void;
  resolve: (pairs: CollisionPair[]) => void;
  signal: AbortSignal;
  ticket: number;
}

/** One worker per visible lab. Only the most recent unsent pose is queued during a calculation. */
function session(singleUse: boolean) {
  let worker: undefined | Worker;
  let pending: Request | undefined;
  let active: number | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let meshes: CollisionInput['parts'] = [];
  let generation = 0;
  let disposed = false;

  const takePending = () => {
    const request = pending;

    pending = undefined;
    request?.signal.removeEventListener('abort', request.abort);

    return request;
  };

  const stopWorker = () => {
    clearTimeout(timer);
    active = undefined;
    meshes = [];
    worker?.terminate();
    worker = undefined;
  };

  const fail = (error: unknown) => {
    const superseded = active !== undefined && active !== pending?.ticket;

    stopWorker();

    if (superseded) sendLatest();
    else takePending()?.reject(error);
  };

  const startWorker = () => {
    const current = createCollisionWorker();

    current.onerror = (event) => {
      event.preventDefault?.();

      if (worker === current) fail(new Error(event.message || 'Collision worker failed'));
    };
    current.onmessageerror = () => {
      if (worker === current) fail(new Error('Invalid collision response'));
    };
    current.onmessage = ({ data }: MessageEvent<CollisionResponse>) => {
      if (worker !== current || active === undefined) return;

      if (!data || typeof data !== 'object') return fail(new Error('Invalid collision response'));

      if (!singleUse && data.ticket !== active) return;

      clearTimeout(timer);

      const completed = active;

      active = undefined;

      if ('error' in data) meshes = [];

      // An aborted job may still finish. Never give its result to the queued pose.
      if (pending?.ticket === completed) {
        const request = takePending()!;

        if ('error' in data) request.reject(new Error(data.error));
        else if (Array.isArray(data.pairs)) request.resolve(data.pairs);
        else request.reject(new Error('Invalid collision response'));
      }

      sendLatest();
    };

    return current;
  };

  function sendLatest() {
    if (!pending || active !== undefined) return;

    const { input, ticket } = pending;

    try {
      worker ??= startWorker();
      active = ticket;
      timer = setTimeout(() => fail(new Error('Collision check timed out')), 10_000);

      // A rebuilt library replaces the immutable position arrays, even when IDs are reused.
      const unchanged =
        meshes.length > 0 &&
        meshes.length === input.parts.length &&
        meshes.every(({ id, positions }, i) => input.parts[i].id === id && input.parts[i].positions === positions);
      const message: CollisionRequest = singleUse
        ? input
        : { instances: input.instances, ...(unchanged ? {} : { parts: input.parts }), ticket };

      if (!unchanged) meshes = input.parts.map(({ id, positions }) => ({ id, positions }));

      // Structured cloning keeps all original scene buffers attached.
      worker.postMessage(message);
    } catch (error) {
      fail(error);
    }
  }

  return {
    dispose() {
      disposed = true;
      takePending()?.reject(cancelled());
      stopWorker();
    },
    async run(input: CollisionInput, signal: AbortSignal): Promise<CollisionPair[]> {
      if (disposed || signal.aborted) throw cancelled();

      const ticket = ++generation;

      takePending()?.reject(cancelled());
      checkCollisionSize(input);

      const pairs = await new Promise<CollisionPair[]>((resolve, reject) => {
        const abort = () => {
          if (pending?.ticket === ticket) takePending()?.reject(cancelled());
        };

        pending = { abort, input, reject, resolve, signal, ticket };
        signal.addEventListener('abort', abort, { once: true });
        sendLatest();
      });

      if (disposed || signal.aborted || ticket !== generation) throw cancelled();

      return pairs;
    },
  };
}

export const createCollisionSession = () => session(false);

/** Keep the disposable one-shot API for callers that have no mounted session. */
export async function runCollision(input: CollisionInput, signal: AbortSignal): Promise<CollisionPair[]> {
  const single = session(true);

  try {
    return await single.run(input, signal);
  } finally {
    single.dispose();
  }
}
