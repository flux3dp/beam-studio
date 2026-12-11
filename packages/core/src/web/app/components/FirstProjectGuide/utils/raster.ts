/** The embedded PNG of a raster starter: decoding its data URL and reading its pixel size */

const PNG_DATA_URL = 'data:image/png;base64,';
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The bytes of a `data:image/png;base64,` href; null for anything else (a file, a URL, another type) */
export const decodePngDataUrl = (href: null | string | undefined): null | Uint8Array => {
  if (!href?.startsWith(PNG_DATA_URL)) return null;

  return Uint8Array.from(Buffer.from(href.slice(PNG_DATA_URL.length), 'base64'));
};

/** Width and height from the PNG header (IHDR comes first), or null when the bytes are not a PNG */
export const pngSize = (bytes: Uint8Array): null | { height: number; width: number } => {
  if (bytes.length < 24 || PNG_SIGNATURE.some((byte, index) => bytes[index] !== byte)) return null;

  if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR') return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  return { height: view.getUint32(20), width: view.getUint32(16) };
};

/** A copy of the bytes as their own ArrayBuffer (for crypto.subtle.digest) */
export const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
