import { createTraceSession, MAX_TRACE_PIXELS, MAX_TRACE_SIDE } from '.';

jest.mock('@core/helpers/image-edit-workers', () => ({
  createCenterlineWorker: () => new Worker('centerline.worker'),
}));

const original = globalThis.Worker;
const settings = { cutoff: 0, optimize: 0.2, smoothing: 1, speckle: 2, threshold: 128 };
const result = { contours: 1, d: 'M0,0L10,0L10,10Z', segments: 2 };
const image = { data: new Uint8ClampedArray([255, 0, 0, 255]), height: 1, width: 1 } as ImageData;

const launch = jest.fn();

class TestWorker {
  onerror?: () => void;
  onmessage?: (message: { data: unknown }) => void;
  onmessageerror?: () => void;
  postMessage = jest.fn();
  terminate = jest.fn();

  constructor(url: string, options: { type: string }) {
    launch(url, options, this);
  }
}

const getWorker = (): TestWorker => launch.mock.calls[0][2];

beforeEach(() => {
  jest.useFakeTimers();
  launch.mockClear();
  globalThis.Worker = TestWorker as unknown as typeof Worker;
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  globalThis.Worker = original;
});

it('transfers only a copy of the first source and coalesces edits to the latest settings', async () => {
  const session = createTraceSession(image);
  const worker = getWorker();

  expect(launch).toHaveBeenCalledWith(
    expect.stringMatching(/^assets\/swiftray-trace\/worker\.mjs\?v=[0-9a-f]+$/),
    { type: 'module' },
    worker,
  );

  const first = session.trace(settings);
  const second = session.trace({ ...settings, threshold: 96 });
  const last = session.trace({ ...settings, threshold: 160 });

  await expect(first).rejects.toMatchObject({ name: 'AbortError' });
  await expect(second).rejects.toMatchObject({ name: 'AbortError' });
  expect(worker.postMessage).toHaveBeenCalledTimes(1);

  const [payload, transfer] = worker.postMessage.mock.calls[0];

  expect(payload.image.pixels).not.toBe(image.data.buffer);
  expect(new Uint8ClampedArray(payload.image.pixels)).toEqual(image.data);
  expect(transfer[0]).toBe(payload.image.pixels);
  worker.onmessage?.({ data: result });
  expect(worker.postMessage).toHaveBeenLastCalledWith(
    { image: undefined, options: { ...settings, threshold: 160 } },
    [],
  );

  const empty = { contours: 0, d: '', segments: 0 };

  worker.onmessage?.({ data: empty });
  await expect(last).resolves.toEqual(empty);
  expect(jest.getTimerCount()).toBe(0);
  session.dispose();
});

it('discards all work at close and ignores a late worker message', async () => {
  const session = createTraceSession(image);
  const worker = getWorker();
  const first = session.trace(settings);
  const last = session.trace(settings);

  session.dispose();
  session.dispose();
  worker.onmessage?.({ data: result });
  await expect(first).rejects.toMatchObject({ name: 'AbortError' });
  await expect(last).rejects.toMatchObject({ name: 'AbortError' });
  await expect(session.trace(settings)).rejects.toThrow('closed');
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(worker.postMessage).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('rejects invalid sizes before startup and settings before native calls', async () => {
  for (const width of [0, Number.NaN, MAX_TRACE_SIDE + 1, Math.sqrt(MAX_TRACE_PIXELS) + 1]) {
    expect(() => createTraceSession({ ...image, height: width, width })).toThrow(RangeError);
  }

  expect(launch).not.toHaveBeenCalled();

  const session = createTraceSession(image);

  for (const change of [
    { cutoff: 200 },
    { threshold: 3.1 },
    { speckle: -1 },
    { smoothing: Number.NaN },
    { optimize: 10 },
  ]) {
    await expect(session.trace({ ...settings, ...change })).rejects.toThrow(RangeError);
  }

  expect(getWorker().postMessage).not.toHaveBeenCalled();
  session.dispose();
});

it.each(['worker', 'protocol', 'timeout', 'fatal', 'post'])('releases the session on %s failure', async (reason) => {
  const session = createTraceSession(image);
  const worker = getWorker();

  if (reason === 'post') {
    worker.postMessage.mockImplementationOnce(() => {
      throw new Error('could not transfer');
    });
  }

  const job = session.trace(settings);

  if (reason === 'worker') worker.onerror?.();

  if (reason === 'protocol') worker.onmessageerror?.();

  if (reason === 'timeout') jest.advanceTimersByTime(15_000);

  if (reason === 'fatal') worker.onmessage?.({ data: { error: -2, fatal: true } });

  await expect(job).rejects.toThrow('unavailable');
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it('accepts another adjustment after the result complexity limit', async () => {
  const session = createTraceSession(image);
  const worker = getWorker();
  const first = session.trace(settings);

  worker.onmessage?.({ data: { error: -3, fatal: false } });
  await expect(first).rejects.toThrow('rejected');

  const second = session.trace({ ...settings, speckle: 50 });

  worker.onmessage?.({ data: result });
  await expect(second).resolves.toEqual(result);
  session.dispose();
});

it.each(['outline', 'vector'] as const)('routes %s to its own native entry point', async (mode) => {
  const session = createTraceSession(image, mode);
  const job = session.trace(settings);

  expect(getWorker().postMessage.mock.calls[0][0].mode).toBe(mode);
  getWorker().onmessage?.({ data: result });
  await expect(job).resolves.toEqual(result);
  session.dispose();
});

it('uses the local centerline worker and keeps its source for another try after a dense result', async () => {
  const session = createTraceSession(image, 'centerline');
  const first = session.trace(settings);

  expect(launch.mock.calls[0][0]).toBe('centerline.worker');
  getWorker().onmessage?.({ data: { error: -3, fatal: false } });
  await expect(first).rejects.toThrow(RangeError);

  const second = session.trace({ ...settings, invert: true });

  expect(getWorker().postMessage.mock.calls[1][0]).toMatchObject({
    image: undefined,
    options: { invert: true },
  });
  getWorker().onmessage?.({ data: result });
  await expect(second).resolves.toEqual(result);
  session.dispose();
});
