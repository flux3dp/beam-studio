import type { AssetWrite } from './repository';

const toHex = (buffer: ArrayBuffer): string =>
  Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** SHA-256 of the bytes, or null where the platform cannot hash (then nothing is claimed replayable) */
export const digestBlob = async (blob: Blob): Promise<null | string> => {
  const subtle = typeof crypto === 'undefined' ? undefined : crypto.subtle;

  if (!subtle) return null;

  return toHex(await subtle.digest('SHA-256', await blob.arrayBuffer()));
};

export const toAssetWrite = async (blob: Blob): Promise<AssetWrite | null> => {
  const digest = await digestBlob(blob);

  if (!digest) return null;

  return { blob, ref: { digest, size: blob.size, type: blob.type } };
};

/** A thumbnail handed over as a blob: or data: URL; object URLs themselves are never persisted */
export const readThumbnail = async (url: string | undefined): Promise<Blob | null> => {
  if (!url) return null;

  try {
    const response = await fetch(url);

    return await response.blob();
  } catch (error) {
    console.warn('Failed to read the job thumbnail', error);

    return null;
  }
};

/** The saved bytes are the ones recorded: same length and digest */
export const verifyAsset = async (
  blob: Blob | undefined,
  expected: { digest: string; size: number },
): Promise<boolean> => {
  if (!blob || blob.size !== expected.size) return false;

  return (await digestBlob(blob)) === expected.digest;
};
