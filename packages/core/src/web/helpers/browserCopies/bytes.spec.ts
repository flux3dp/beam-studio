import { computeDigest, isBeamBytes, readBlobBytes, verifyPayload } from './bytes';

const beam = new Uint8Array([66, 101, 97, 109, 2, 1, 2, 3]);

describe('browser copies bytes', () => {
  const originalCrypto = globalThis.crypto;

  afterEach(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: originalCrypto });
  });

  it('reads a Blob even where Blob.arrayBuffer is missing', async () => {
    await expect(readBlobBytes(new Blob([beam]))).resolves.toEqual(beam);
  });

  it('tells a native .beam by its signature', () => {
    expect(isBeamBytes(beam)).toBe(true);
    expect(isBeamBytes(new TextEncoder().encode('<svg/>'))).toBe(false);
  });

  it('uses SHA-256 where WebCrypto exists and FNV-1a otherwise', async () => {
    const digest = jest.fn().mockResolvedValue(new Uint8Array([0, 255]).buffer);

    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { subtle: { digest } } });
    await expect(computeDigest(beam)).resolves.toBe('sha256:00ff');
    expect(digest).toHaveBeenCalledWith('SHA-256', beam);

    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {} });
    await expect(computeDigest(beam)).resolves.toMatch(/^fnv1a:[0-9a-f]{8}$/);
  });

  describe('verifyPayload', () => {
    beforeEach(() => {
      Object.defineProperty(globalThis, 'crypto', { configurable: true, value: {} });
    });

    it('passes a copy whose length, structure and digest match its record', async () => {
      const digest = await computeDigest(beam);

      await expect(verifyPayload(new Blob([beam]), { byteCount: beam.length, digest })).resolves.toEqual(beam);
    });

    it('reports a truncated, foreign or altered copy as corrupt', async () => {
      const digest = await computeDigest(beam);
      const altered = new Uint8Array(beam);

      altered[7] = 9;

      await expect(
        verifyPayload(new Blob([beam.slice(0, 6)]), { byteCount: beam.length, digest }),
      ).rejects.toMatchObject({
        code: 'corrupt',
      });
      await expect(
        verifyPayload(new Blob(['<svg></svg>']), { byteCount: 11, digest: 'fnv1a:00000000' }),
      ).rejects.toMatchObject({ code: 'corrupt' });
      await expect(verifyPayload(new Blob([altered]), { byteCount: beam.length, digest })).rejects.toMatchObject({
        code: 'corrupt',
      });
    });
  });
});
