import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { analyzeGradient } from './index';
import { analyze } from './engine';

const mockCreate = jest.fn();

jest.mock('./createWorker', () => ({ createWorker: () => mockCreate() }));

const layout = { columns: 32, count: 1 };
const image = { data: new Uint8ClampedArray(64 * 64 * 4), height: 64, width: 64 } as ImageData;

it('checks layout, input and cancellation before starting a worker', async () => {
  await expect(analyzeGradient(image, { ...layout, count: 5 })).rejects.toThrow('input');
  await expect(analyzeGradient(image, { ...layout, columns: 128 })).rejects.toThrow('input');
  await expect(analyzeGradient(image, layout, AbortSignal.abort())).rejects.toThrow('aborted');
  expect(mockCreate).not.toHaveBeenCalled();
});

it('keeps a retry alive when an earlier analysis is cancelled and propagates photo errors', async () => {
  const first = { postMessage: jest.fn(), terminate: jest.fn() };
  const second = { onmessage: jest.fn(), postMessage: jest.fn(), terminate: jest.fn() };

  mockCreate.mockReturnValueOnce(first).mockReturnValueOnce(second);

  const controller = new AbortController();
  const pending = analyzeGradient(image, layout, controller.signal);
  const retry = analyzeGradient(image, layout);

  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(first.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ url: expect.stringContaining('swiftray-gradient.wasm') }),
  );
  controller.abort();
  await expect(pending).rejects.toThrow('aborted');
  expect(first.terminate).toHaveBeenCalledTimes(1);
  expect(second.terminate).not.toHaveBeenCalled();

  second.onmessage({ data: 'contrast' });
  await expect(retry).rejects.toThrow('contrast');
  expect(second.terminate).toHaveBeenCalledTimes(1);
});

it('reads the bundled reactor and rejects transparent images', async () => {
  const bytes = readFileSync(resolve(__dirname, '../../assets/assets/swiftray-gradient/swiftray-gradient.wasm'));
  const request = { ...layout, height: image.height, pixels: image.data, url: '', width: image.width };

  await expect(analyze(Uint8Array.from(bytes).buffer, request)).resolves.toBe('markers');
});
