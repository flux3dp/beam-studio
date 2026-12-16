import { trySwiftrayBoolean } from './client';
import type { Request } from './engine';
import { revision } from './revision';

const mockCreate = jest.fn();

jest.mock('./createWorker', () => ({ createBooleanWorker: () => mockCreate() }));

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
  const result = trySwiftrayBoolean(request);

  expect(trySwiftrayBoolean(JSON.parse(JSON.stringify(request)))).toBe(result);
  await jest.advanceTimersByTimeAsync(0);
  expect(w.postMessage).toHaveBeenCalledWith({
    request,
    url: expect.stringContaining('swiftray-boolean.wasm?v=' + revision),
  });
  w.onmessage({ data: { d: '' } });
  await expect(result).resolves.toBe('');
  await expect(trySwiftrayBoolean(request)).resolves.toBe('');
  expect(w.postMessage).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(60000);
  expect(w.terminate).toHaveBeenCalledTimes(1);
});

it('serializes distinct requests and discards an invalid worker', async () => {
  const w = stub();
  const a = trySwiftrayBoolean(request);
  const b = trySwiftrayBoolean({ ...request, mode: 'union' });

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
  const result = trySwiftrayBoolean(request);

  await jest.advanceTimersByTimeAsync(12001);
  await expect(result).resolves.toBeNull();
  expect(w.terminate).toHaveBeenCalledTimes(1);
  mockCreate.mockImplementation(() => {
    throw new Error('Worker disabled');
  });
  await expect(trySwiftrayBoolean(request)).resolves.toBeNull();
  Reflect.deleteProperty(global, 'Worker');
  await expect(trySwiftrayBoolean(request)).resolves.toBeNull();
  expect(mockCreate).toHaveBeenCalledTimes(2);
});
