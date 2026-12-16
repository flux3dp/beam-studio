import { tryWorkerBoolean, usesCurves } from './client';
import type { Request } from './engine';
import { curveRevision, revision } from './revision';

const mockCreate = jest.fn();

jest.mock('./createWorker', () => ({ createBooleanWorker: (curved: boolean) => mockCreate(curved) }));

const request: Request = {
  mode: 'diff',
  operands: [0, 2].map((x) => ({ d: 'M0 0h10v10H0Z', evenOdd: false, matrix: [1, 0, 0, 1, x, 0] })),
};
const original = global.Worker;
const stub = () => {
  const worker = { onmessage: jest.fn(), postMessage: jest.fn(), terminate: jest.fn() };

  mockCreate.mockReturnValue(worker);

  return worker;
};

beforeEach(() => {
  jest.useFakeTimers();
  global.Worker = jest.fn() as unknown as typeof Worker;
});
afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
  global.Worker = original;
  mockCreate.mockReset();
});

it('shares preview and click, binds the asset revision, caches empty paths and expires idle memory', async () => {
  const w = stub();
  const result = tryWorkerBoolean(request);

  expect(tryWorkerBoolean(JSON.parse(JSON.stringify(request)))).toBe(result);
  await jest.advanceTimersByTimeAsync(0);
  expect(w.postMessage).toHaveBeenCalledWith({
    request,
    url: expect.stringContaining('swiftray-boolean.wasm?v=' + revision),
  });
  w.onmessage({ data: { d: '' } });
  await expect(result).resolves.toBe('');
  await expect(tryWorkerBoolean(request)).resolves.toBe('');
  expect(w.postMessage).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(60000);
  expect(w.terminate).toHaveBeenCalledTimes(1);
});

it('serializes distinct requests and discards an invalid worker', async () => {
  const w = stub();
  const a = tryWorkerBoolean(request);
  const b = tryWorkerBoolean({ ...request, mode: 'union' });

  await jest.advanceTimersByTimeAsync(0);
  expect(w.postMessage).toHaveBeenCalledTimes(1);
  w.onmessage({ data: { d: 'M0 0Z' } });
  await expect(a).resolves.toBe('M0 0Z');
  await jest.advanceTimersByTimeAsync(0);
  expect(w.postMessage).toHaveBeenCalledTimes(2);
  w.onmessage({ data: { error: true } });
  await expect(b).resolves.toBeNull();
  expect(w.terminate).toHaveBeenCalledTimes(1);
});

it('falls back on timeout, initialization failure or absent workers', async () => {
  const w = stub();
  const result = tryWorkerBoolean(request);

  await jest.advanceTimersByTimeAsync(12001);
  await expect(result).resolves.toBeNull();
  expect(w.terminate).toHaveBeenCalledTimes(1);
  mockCreate.mockImplementation(() => {
    throw new Error('Worker disabled');
  });
  await expect(tryWorkerBoolean(request)).resolves.toBeNull();
  Reflect.deleteProperty(global, 'Worker');
  await expect(tryWorkerBoolean(request)).resolves.toBeNull();
  expect(mockCreate).toHaveBeenCalledTimes(2);
});

it.each('ACQSTacqst'.split(''))('routes mixed geometry containing %s through Paper', (command) => {
  const last = { ...request.operands[1], d: 'M0 0L40 0L40 20ZM20 10' + command + '5 6 0 0 0 12 14Z' };

  expect(usesCurves({ mode: 'union', operands: [...request.operands, last] })).toBe(true);
});

it('distinguishes exponential coordinates from curve commands', () => {
  expect(usesCurves({ ...request, operands: [{ ...request.operands[0], d: 'M1e1 0l2E-1 0H3v2h-2Z' }] })).toBe(false);
});

it('switches workers between shapes, shares the curve hover and click, and never sends curves to the polygon worker', async () => {
  const polygon = stub();
  const first = tryWorkerBoolean(request);

  await jest.advanceTimersByTimeAsync(0);
  expect(mockCreate).toHaveBeenLastCalledWith(false);
  polygon.onmessage({ data: { d: 'M0 0Z' } });
  await first;

  const paper = stub();
  const curved = { ...request, operands: [request.operands[0], { ...request.operands[1], d: 'M0 0C1 8 7 8 8 0Z' }] };
  const result = tryWorkerBoolean(curved);

  expect(tryWorkerBoolean(curved)).toBe(result);
  await jest.advanceTimersByTimeAsync(0);
  expect(polygon.terminate).toHaveBeenCalled();
  expect(mockCreate).toHaveBeenLastCalledWith(true);
  expect(paper.postMessage).toHaveBeenCalledWith({ request: curved });
  paper.onmessage({ data: { error: true } });
  await expect(result).resolves.toBeNull();
  expect(polygon.postMessage).toHaveBeenCalledTimes(1);
});

const mixedRequest = (length: number): Request => ({
  mode: 'union',
  operands: [
    { ...request.operands[0], d: 'M0 0h10v10H0Z'.padEnd(8000) },
    { ...request.operands[1], d: 'M20 0h10v10H20Z'.padEnd(8000) },
    { ...request.operands[0], d: 'M40 0C41 8 47 8 48 0Z'.padEnd(length - 16000) },
  ],
});

it.each([23999, 24000, 24001])('routes by total d.length across the entire selection at %i', async (length) => {
  const w = stub();
  const input = mixedRequest(length);
  const result = tryWorkerBoolean(input);

  expect(tryWorkerBoolean(mixedRequest(length))).toBe(result);
  await jest.advanceTimersByTimeAsync(0);

  if (length > 24000) {
    expect(mockCreate).toHaveBeenCalledWith(false);
    expect(w.postMessage).toHaveBeenCalledWith({
      request: input,
      url: expect.stringContaining('swiftray-curve-boolean.wasm?v=' + curveRevision),
    });
  } else {
    expect(mockCreate).toHaveBeenCalledWith(true);
    expect(w.postMessage).toHaveBeenCalledWith({ request: input });
  }

  w.onmessage({ data: { d: '' } });
  await expect(result).resolves.toBe('');
  expect(tryWorkerBoolean(input)).toBe(result);
  expect(mockCreate).toHaveBeenCalledTimes(1);
});

it('isolates the two WASM instances when switching in both directions', async () => {
  const straight = { ...request, operands: request.operands.map((o) => ({ ...o, d: o.d.padEnd(16000) })) };
  const polygon = stub();
  const a = tryWorkerBoolean(straight);

  await jest.advanceTimersByTimeAsync(0);
  expect(polygon.postMessage.mock.calls[0][0].url).toContain('swiftray-boolean.wasm?v=' + revision);
  polygon.onmessage({ data: { d: '' } });
  await a;

  const skia = stub();
  const b = tryWorkerBoolean(mixedRequest(24001));

  await jest.advanceTimersByTimeAsync(0);
  expect(polygon.terminate).toHaveBeenCalled();
  expect(skia.postMessage.mock.calls[0][0].url).toContain('swiftray-curve-boolean.wasm?v=' + curveRevision);
  skia.onmessage({ data: { d: '' } });
  await b;

  const next = stub();
  const c = tryWorkerBoolean(straight);

  await jest.advanceTimersByTimeAsync(0);
  expect(skia.terminate).toHaveBeenCalled();
  expect(next.postMessage.mock.calls[0][0].url).toContain('swiftray-boolean.wasm?v=' + revision);
  next.onmessage({ data: { d: '' } });
  await c;
});

it.each(['error', 'timeout'])('reuses the background Paper fallback after a Skia %s', async (failure) => {
  const skia = stub();
  const input = mixedRequest(24001);
  const preview = tryWorkerBoolean(input);

  await jest.advanceTimersByTimeAsync(0);

  const paper = stub();

  if (failure === 'error') skia.onmessage({ data: { error: true } });

  await jest.advanceTimersByTimeAsync(failure === 'error' ? 0 : 12001);
  expect(skia.terminate).toHaveBeenCalledTimes(1);
  expect(mockCreate).toHaveBeenLastCalledWith(true);
  expect(paper.postMessage).toHaveBeenCalledWith({ request: input });
  paper.onmessage({ data: { d: 'M0 0C1 8 7 8 8 0Z' } });
  await expect(preview).resolves.toBe('M0 0C1 8 7 8 8 0Z');
  expect(tryWorkerBoolean(mixedRequest(24001))).toBe(preview);
  expect(mockCreate).toHaveBeenCalledTimes(2);
});

it('keeps long curves off the main thread even without WebAssembly', async () => {
  const wasm = global.WebAssembly;

  try {
    Reflect.deleteProperty(global, 'WebAssembly');

    const paper = stub();
    const input = mixedRequest(100000);
    const result = tryWorkerBoolean(input);

    await jest.advanceTimersByTimeAsync(0);
    expect(mockCreate).toHaveBeenCalledWith(true);
    expect(paper.postMessage).toHaveBeenCalledWith({ request: input });
    paper.onmessage({ data: { d: '' } });
    await expect(result).resolves.toBe('');
    await expect(tryWorkerBoolean(request)).resolves.toBeNull();
  } finally {
    global.WebAssembly = wasm;
  }
});
