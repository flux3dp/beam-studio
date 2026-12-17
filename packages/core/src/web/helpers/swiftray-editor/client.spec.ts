import { tryCanvasGrayscale, tryEditBitmap, trySimplifyPath } from './client';
import { revision } from './revision';

const mockCreate = jest.fn();

jest.mock('./createWorker', () => ({ createEditorWorker: () => mockCreate() }));

const original = global.Worker;
const createBitmap = global.createImageBitmap;
const stub = () => {
  const worker = { onerror: jest.fn(), onmessage: jest.fn(), postMessage: jest.fn(), terminate: jest.fn() };

  mockCreate.mockReturnValueOnce(worker);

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
  global.createImageBitmap = createBitmap;
  mockCreate.mockReset();
});

it('terminates only the aborted worker and allows another operation to finish', async () => {
  const path = stub();
  const bitmap = stub();
  const controller = new AbortController();
  const first = trySimplifyPath('M0 0H10', [1, 0, 0, 1, 0, 0], 1, controller.signal);
  const source = new Blob();
  const second = tryEditBitmap(source, 'invert', null);

  await jest.advanceTimersByTimeAsync(0);
  expect(path.postMessage).toHaveBeenCalledWith({
    request: expect.objectContaining({ source: 'M0 0H10', strength: 1, type: 'path' }),
    url: expect.stringContaining('swiftray-editor.wasm?v=' + revision),
  });
  controller.abort();
  await expect(first).resolves.toBeNull();
  expect(path.terminate).toHaveBeenCalledTimes(1);
  expect(bitmap.terminate).not.toHaveBeenCalled();

  const data = { display: source, hasMixedAlpha: false, isBlank: false, original: source };

  bitmap.onmessage({ data });
  await expect(second).resolves.toEqual(data);
  expect(bitmap.terminate).toHaveBeenCalledTimes(1);
});

it('transfers the canvas snapshot and releases it even when the worker fails to start', async () => {
  const source = { close: jest.fn() };
  const display = { shading: true, threshold: 254 };
  const canvas = document.createElement('canvas');
  const worker = stub();

  global.createImageBitmap = jest.fn().mockResolvedValue(source);

  const pending = tryCanvasGrayscale(canvas, display);

  await jest.advanceTimersByTimeAsync(0);
  expect(worker.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ request: { display, source, type: 'canvas' } }),
    [source],
  );

  const png = new Blob();

  worker.onmessage({ data: png });
  await expect(pending).resolves.toBe(png);
  mockCreate.mockImplementationOnce(() => {
    throw new Error('Worker disabled');
  });
  await expect(tryCanvasGrayscale(canvas, display)).resolves.toBeNull();
  expect(source.close).toHaveBeenCalledTimes(2);
});

it('falls back after timeout, startup failure or an unsupported platform', async () => {
  const worker = stub();
  const run = () => tryEditBitmap(new Blob(), 'invert', null);
  const pending = run();

  await jest.advanceTimersByTimeAsync(30_001);
  await expect(pending).resolves.toBeNull();
  expect(worker.terminate).toHaveBeenCalledTimes(1);

  mockCreate.mockImplementation(() => {
    throw new Error('Worker disabled');
  });
  await expect(run()).resolves.toBeNull();

  Reflect.deleteProperty(global, 'Worker');
  await expect(run()).resolves.toBeNull();
  expect(mockCreate).toHaveBeenCalledTimes(2);
});
