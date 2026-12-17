import { MAX_ARCHIVE_BYTES, MAX_FIRMWARE_BYTES, MAX_LOG_BYTES, MAX_MANIFEST_BYTES, MAX_TEXT_BYTES } from '../limits';

export class ReviewError extends Error {
  constructor(public readonly code: 'invalid' | 'limit' | 'unsupported' = 'invalid') {
    super(code);
    this.name = 'ReviewError';
  }
}

const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let crc = i;

  for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);

  return crc;
});

// A forged central-directory size must not let a small file expand without bound.
// Check the output before retaining each chunk, including when using DEFLATE.
async function decode(data: Blob, deflate: boolean, size: number, checksum: number, signal?: AbortSignal) {
  const stream = deflate ? data.stream().pipeThrough(new DecompressionStream('deflate-raw')) : data.stream();
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const pieces: string[] = [];
  let crc = -1;
  let total = 0;

  try {
    while (true) {
      if (signal?.aborted) throw new ReviewError();

      const { done, value } = await reader.read();

      if (done) break;

      total += value.length;

      if (total > size) throw new ReviewError('limit');

      for (const byte of value) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
      pieces.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    await reader.cancel();
  }

  if (total !== size || ~crc >>> 0 !== checksum) throw new ReviewError();

  return pieces.join('') + decoder.decode();
}

/** Only small, single-disk ZIP32 archives. No filesystem paths or recursive unpacking. */
export async function openZip(file: Blob, signal?: AbortSignal) {
  if (file.size > MAX_ARCHIVE_BYTES) throw new ReviewError('limit');

  const view = new DataView(await file.arrayBuffer());

  if (signal?.aborted) throw new ReviewError();

  const u16 = (i: number) => view.getUint16(i, true);
  const u32 = (i: number) => view.getUint32(i, true);
  const nameAt = (i: number, length: number) =>
    new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(view.buffer, i, length));

  let end = file.size - 22;

  while (end >= 0 && end >= file.size - 65557 && u32(end) !== 0x06054b50) end--;

  if (end < 0 || u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== file.size) throw new ReviewError();

  const count = u16(end + 10);
  const start = u32(end + 16);

  if (count > 64) throw new ReviewError('limit');

  if (u32(end + 4) !== 0 || count !== u16(end + 8) || start + u32(end + 12) !== end) throw new ReviewError();

  const entries = new Map<string, { read: () => Promise<string>; size: number }>();
  const seen = new Set<string>();
  let total = 0;
  let firmwareSize = 0;
  let cursor = start;

  for (let i = 0; i < count; i++) {
    if (u32(cursor) !== 0x02014b50) throw new ReviewError();

    const flags = u16(cursor + 8);
    const method = u16(cursor + 10);
    const checksum = u32(cursor + 16);
    const compressed = u32(cursor + 20);
    const size = u32(cursor + 24);
    const length = u16(cursor + 28);
    const local = u32(cursor + 42);
    const name = nameAt(cursor + 46, length);

    total += size;

    if (name.startsWith('firmware/')) firmwareSize += size;

    if (total > MAX_ARCHIVE_BYTES || firmwareSize > MAX_FIRMWARE_BYTES || length > 1024) throw new ReviewError('limit');

    if (
      flags & 1 ||
      (method !== 0 && method !== 8) ||
      u16(cursor + 34) !== 0 ||
      !name ||
      [...name].some((char) => char.charCodeAt(0) < 32) ||
      /[\\:]|^\/|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(name) ||
      seen.has(name.toLowerCase()) ||
      u32(local) !== 0x04034b50 ||
      u16(local + 6) !== flags ||
      u16(local + 8) !== method ||
      u16(local + 26) !== length ||
      nameAt(local + 30, length) !== name
    ) {
      throw new ReviewError();
    }

    seen.add(name.toLowerCase());

    const offset = local + 30 + length + u16(local + 28);

    if (offset + compressed > start) throw new ReviewError();

    cursor += 46 + length + u16(cursor + 30) + u16(cursor + 32);

    if (name.endsWith('/') || name.startsWith('__MACOSX/')) continue;

    const limit =
      name === 'manifest.json' ? MAX_MANIFEST_BYTES : name.startsWith('firmware/') ? MAX_LOG_BYTES : MAX_TEXT_BYTES;

    if (size > limit) throw new ReviewError('limit');

    entries.set(name, {
      read: () => decode(file.slice(offset, offset + compressed), method === 8, size, checksum, signal),
      size,
    });
  }

  if (cursor !== end) throw new ReviewError();

  return entries;
}
