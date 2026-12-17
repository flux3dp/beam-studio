import { divide, pendingSvgInitialization, simulate, warmUpSvgEngine } from './client';

const original = globalThis.Worker;
const launch = jest.fn();

class TestWorker {
  onerror?: (event: Pick<ErrorEvent, 'message' | 'preventDefault'>) => void;
  onmessage?: (event: { data: unknown }) => void;
  postMessage = jest.fn();
  terminate = jest.fn();

  constructor(url: string, options: { type: string }) {
    launch(url, options, this);
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  launch.mockClear();
  globalThis.Worker = TestWorker as unknown as typeof Worker;
});

afterEach(async () => {
  await jest.runAllTimersAsync();
  jest.useRealTimers();
  globalThis.Worker = original;
});

it('loads on demand, serializes work, transfers bytes and releases the idle heap', async () => {
  expect(launch).not.toHaveBeenCalled();

  const first = divide('<svg/>', true);
  const second = divide('<svg/>', false);

  await jest.advanceTimersByTimeAsync(0);
  expect(launch).toHaveBeenCalledWith(expect.stringContaining('worker.mjs?v='), { type: 'module' }, expect.anything());

  const worker: TestWorker = launch.mock.calls[0][2];

  expect(worker.postMessage).toHaveBeenCalledTimes(1);

  const [payload, transfer] = worker.postMessage.mock.calls[0];

  expect(transfer[0]).toBe(payload.xml);
  expect(payload.byLayer).toBe(true);
  worker.onmessage?.({ data: { ok: false, reason: 'unsupported' } });
  await first;
  await jest.advanceTimersByTimeAsync(0);
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  expect(worker.postMessage.mock.calls[1][0].byLayer).toBe(false);
  worker.onmessage?.({ data: { ok: true } });
  await second;
  expect(launch).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(60000);
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

it('reports completed layers without completing the simulation or releasing its worker', async () => {
  const report = jest.fn();
  const simulation = simulate([], false, new AbortController().signal, report);

  await jest.advanceTimersByTimeAsync(0);

  const worker: TestWorker = launch.mock.calls[0][2];

  expect(worker.postMessage.mock.calls[0][0]).toMatchObject({ kind: 'simulate', reportProgress: true });
  worker.onmessage?.({ data: { kind: 'progress', percentage: 33 } });
  expect(report).toHaveBeenCalledWith(33);
  expect(worker.terminate).not.toHaveBeenCalled();
  worker.onmessage?.({ data: { ok: true, records: new Float64Array([1, 2]) } });
  await expect(simulation).resolves.toMatchObject({ ok: true });
  expect(worker.onmessage).toBeNull();
});

it('aborts a running simulation and lets the next import use a clean worker', async () => {
  const controller = new AbortController();
  const simulation = simulate([], false, controller.signal);

  await jest.advanceTimersByTimeAsync(0);
  controller.abort();
  await expect(simulation).rejects.toMatchObject({ name: 'AbortError' });
  expect(launch.mock.calls[0][2].terminate).toHaveBeenCalled();

  const next = divide('<svg/>', false);

  await jest.advanceTimersByTimeAsync(0);

  const replacement: TestWorker = launch.mock.calls[1][2];

  replacement.onmessage?.({ data: { fatal: true, ok: false, reason: 'failed load' } });
  await expect(next).resolves.toMatchObject({ ok: false });
  expect(replacement.terminate).toHaveBeenCalled();
});

it('bounds a stalled request and does not start an already cancelled preview', async () => {
  const timedOut = expect(divide('<svg/>', false)).rejects.toThrow('timeout');
  const controller = new AbortController();

  controller.abort();

  const aborted = expect(simulate([], false, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });

  await jest.advanceTimersByTimeAsync(30000);
  await Promise.all([timedOut, aborted]);
  expect(launch).toHaveBeenCalledTimes(1);
  expect(launch.mock.calls[0][2].terminate).toHaveBeenCalled();
});

it('handles worker startup errors locally and discards the failed worker', async () => {
  const failed = expect(divide('<svg/>', false)).rejects.toThrow('Loading failed');
  const preventDefault = jest.fn();

  await jest.advanceTimersByTimeAsync(0);

  const worker: TestWorker = launch.mock.calls[0][2];

  worker.onerror?.({ message: 'Loading failed', preventDefault });
  await failed;
  expect(preventDefault).toHaveBeenCalledTimes(1);
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

it('initializes only once, reuses the ready worker and still frees its idle heap', async () => {
  warmUpSvgEngine();

  const ready = pendingSvgInitialization();

  warmUpSvgEngine();
  expect(pendingSvgInitialization()).toBe(ready);
  await jest.advanceTimersByTimeAsync(0);

  const worker: TestWorker = launch.mock.calls[0][2];

  expect(worker.postMessage).toHaveBeenCalledWith({ kind: 'initialize' }, []);
  worker.onmessage?.({ data: { ok: true } });
  await expect(ready).resolves.toBe(true);
  expect(pendingSvgInitialization()).toBeUndefined();
  warmUpSvgEngine();

  const imported = divide('<svg/>', false);

  await jest.advanceTimersByTimeAsync(0);
  expect(worker.postMessage.mock.calls[1][0].kind).toBe('divide');
  worker.onmessage?.({ data: { ok: true } });
  await imported;
  expect(launch).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(60000);
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

it('clears a stalled warmup and lets the next import retry on a fresh worker', async () => {
  warmUpSvgEngine();

  const ready = pendingSvgInitialization();

  await jest.advanceTimersByTimeAsync(30000);
  await expect(ready).resolves.toBe(false);
  expect(pendingSvgInitialization()).toBeUndefined();
  expect(launch.mock.calls[0][2].terminate).toHaveBeenCalledTimes(1);

  const retry = divide('<svg/>', false);

  await jest.advanceTimersByTimeAsync(0);
  launch.mock.calls[1][2].onmessage({ data: { ok: true } });
  await expect(retry).resolves.toEqual({ ok: true });
});

it('returns a large bitmap result before running the next queued import on a fresh heap', async () => {
  const first = divide('<svg/>', false);
  const next = divide('<svg/>', true);

  await jest.advanceTimersByTimeAsync(0);

  const worker: TestWorker = launch.mock.calls[0][2];

  worker.onmessage?.({ data: { ok: true, releaseWorker: true, shapeCount: 1 } });
  await expect(first).resolves.toMatchObject({ ok: true, shapeCount: 1 });
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(0);
  expect(launch).toHaveBeenCalledTimes(2);
  launch.mock.calls[1][2].onmessage({ data: { ok: true } });
  await expect(next).resolves.toEqual({ ok: true });
});
