import { webcrypto } from 'crypto';

import { digestBlob, readThumbnail, verifyAsset } from './assets';

/** jsdom has neither SubtleCrypto nor Blob.arrayBuffer: node's own stand in for the browser's */
const bytesBlob = (text: string): Blob => {
  const blob = new Blob([text]);
  const bytes = new TextEncoder().encode(text);

  Object.defineProperty(blob, 'arrayBuffer', { value: async () => bytes.buffer });

  return blob;
};

describe('job history assets', () => {
  const originalCrypto = globalThis.crypto;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: originalCrypto });
  });

  test('digests the exact bytes with SHA-256', async () => {
    expect(await digestBlob(bytesBlob('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  test('claims nothing where the platform cannot hash', async () => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {} });
    expect(await digestBlob(bytesBlob('abc'))).toBeNull();
  });

  test('a saved file is replayable only with the recorded size and digest', async () => {
    const digest = (await digestBlob(bytesBlob('abc')))!;

    expect(await verifyAsset(bytesBlob('abc'), { digest, size: 3 })).toBe(true);
    expect(await verifyAsset(bytesBlob('abd'), { digest, size: 3 })).toBe(false);
    expect(await verifyAsset(bytesBlob('abcd'), { digest, size: 3 })).toBe(false);
    expect(await verifyAsset(undefined, { digest, size: 3 })).toBe(false);
  });

  test('reads a thumbnail URL into bytes, and survives one it cannot read', async () => {
    const image = new Blob(['png']);

    jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({ blob: async () => image } as Response);
    expect(await readThumbnail('blob:thumbnail')).toBe(image);

    jest.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('revoked'));
    expect(await readThumbnail('blob:revoked')).toBeNull();
    expect(await readThumbnail(undefined)).toBeNull();
  });
});
