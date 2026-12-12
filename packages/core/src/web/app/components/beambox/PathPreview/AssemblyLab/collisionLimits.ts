import type { CollisionInput } from './collision';

// This module is only loaded on the main thread. Keeping the worker independent of
// runtime imports here lets webpack bundle the detector without the shared UI chunk.
const maxBytes = 64 * 1024 * 1024;

// Check limits before structured cloning. Subarrays also clone their backing buffer.
export function checkCollisionSize({ instances, parts }: CollisionInput): void {
  if (parts.length > 512 || instances.length > 1024) throw new RangeError('Too many sheets');

  const buffers = new Set<ArrayBufferLike>();
  let bytes = 0;
  let positionBytes = 0;

  for (const { positions } of parts) {
    if (!(positions instanceof Float32Array) || !positions.length || positions.length % 9 !== 0) {
      throw new Error('Invalid sheet mesh');
    }

    positionBytes += positions.byteLength;

    if (!buffers.has(positions.buffer)) {
      buffers.add(positions.buffer);
      bytes += positions.buffer.byteLength;
    }
  }

  if (bytes > maxBytes || positionBytes > maxBytes) throw new RangeError('Sheet data exceeds 64 MiB');

  for (const { matrix } of instances) {
    if (matrix.length !== 16 || !matrix.every(Number.isFinite)) throw new Error('Invalid sheet transform');
  }
}
