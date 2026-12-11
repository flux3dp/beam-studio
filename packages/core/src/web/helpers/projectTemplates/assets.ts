/**
 * Reads a file shipped with the app (`assets/...`). XMLHttpRequest rather than fetch: the desktop
 * app loads its pages over file://, which fetch refuses and which reports status 0 on success.
 */
export const readBundledAsset = (path: string): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const req = new XMLHttpRequest();

    req.open('GET', path, true);
    req.responseType = 'arraybuffer';
    req.onerror = () => reject(new Error(`Failed to read ${path}`));
    req.onload = () => {
      if (req.status !== 0 && (req.status < 200 || req.status >= 300)) {
        reject(new Error(`Failed to read ${path}: ${req.status}`));

        return;
      }

      resolve(req.response as ArrayBuffer);
    };
    req.send();
  });

/** sha-256 of the bytes, as lowercase hex: the form the catalog records checksums in */
export const sha256Hex = async (data: ArrayBuffer): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', data);

  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
};

/** Whether the bytes are a gzip stream (its magic number), rather than ones a server already inflated */
export const isGzip = (data: ArrayBuffer): boolean => {
  const head = new Uint8Array(data, 0, Math.min(2, data.byteLength));

  return head[0] === 0x1f && head[1] === 0x8b;
};

/** Inflates a gzip file (a `.bvg.gz` scene) with the platform's DecompressionStream */
export const gunzip = async (data: ArrayBuffer): Promise<ArrayBuffer> => {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));

  return new Response(stream).arrayBuffer();
};
