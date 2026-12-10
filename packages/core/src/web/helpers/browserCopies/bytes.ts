import { BrowserCopiesError, ERROR_CODES } from './types';

/** Signature of a native .beam: "Beam" followed by the format version */
const BEAM_SIGNATURE = [66, 101, 97, 109];

/** Bytes backed by a plain ArrayBuffer: what Blob, File and WebCrypto take */
export type Bytes = Uint8Array<ArrayBuffer>;

export const readBlobBytes = async (blob: Blob): Promise<Bytes> => {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());

  return new Promise<Bytes>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
};

const toHex = (bytes: Uint8Array): string => Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');

/** 32-bit FNV-1a, for the rare context without WebCrypto (plain http) */
const fnv1a = (bytes: Uint8Array): string => {
  let hash = 0x811c9dc5;

  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  return hash.toString(16).padStart(8, '0');
};

const getSubtle = (): null | SubtleCrypto => globalThis.crypto?.subtle ?? null;

/** `sha256:<hex>`, or `fnv1a:<hex>` where WebCrypto is missing; the prefix says how to check it */
export const computeDigest = async (bytes: Bytes): Promise<string> => {
  const subtle = getSubtle();

  if (subtle) {
    const hash = await subtle.digest('SHA-256', bytes);

    return `sha256:${toHex(new Uint8Array(hash))}`;
  }

  return `fnv1a:${fnv1a(bytes)}`;
};

const digestWith = async (algorithm: string, bytes: Bytes): Promise<null | string> => {
  if (algorithm === 'fnv1a') return `fnv1a:${fnv1a(bytes)}`;

  const subtle = getSubtle();

  if (algorithm === 'sha256' && subtle) {
    return `sha256:${toHex(new Uint8Array(await subtle.digest('SHA-256', bytes)))}`;
  }

  // a digest this context cannot compute: length and structure still have to hold
  return null;
};

export const isBeamBytes = (bytes: Uint8Array): boolean =>
  bytes.length > BEAM_SIGNATURE.length && BEAM_SIGNATURE.every((value, index) => bytes[index] === value);

/**
 * Before a stored copy may touch the canvas: its length, digest and native structure have to match
 * its record. Throws `corrupt` otherwise, leaving the stored bytes alone for another try.
 */
export const verifyPayload = async (blob: Blob, expected: { byteCount: number; digest: string }): Promise<Bytes> => {
  const bytes = await readBlobBytes(blob);

  if (bytes.length !== expected.byteCount) throw new BrowserCopiesError(ERROR_CODES.corrupt, 'length');

  if (!isBeamBytes(bytes)) throw new BrowserCopiesError(ERROR_CODES.corrupt, 'structure');

  const [algorithm] = expected.digest.split(':');
  const digest = await digestWith(algorithm, bytes);

  if (digest !== null && digest !== expected.digest) throw new BrowserCopiesError(ERROR_CODES.corrupt, 'digest');

  return bytes;
};
