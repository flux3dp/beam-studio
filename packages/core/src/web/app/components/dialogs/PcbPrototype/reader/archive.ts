import type { Source } from '../types';

import { check } from './common';

export const maxSize = 10 * 1024 * 1024;
export const maxFiles = 64;

export function safePath(name: string) {
  check(
    name.length > 0 &&
      name.length <= 512 &&
      !/[:\\]|(?:^|\/)(?:\.{0,2})(?:\/|$)/.test(name) &&
      !Array.from(name).some((char) => char.charCodeAt(0) < 32),
    'Invalid relative PCB path.',
  );

  return name;
}

function crc32(data: Uint8Array) {
  let crc = -1;

  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }

  return (crc ^ -1) >>> 0;
}

// Bound the actual decompressed bytes as well as the sizes in the central directory.
async function inflate(data: Uint8Array<ArrayBuffer>, size: number) {
  const output = new Uint8Array(size);
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  let offset = 0;

  for (;;) {
    const chunk = await reader.read();

    if (chunk.done) break;

    if (offset + chunk.value.length > size) {
      await reader.cancel();
      throw new Error('ZIP entry exceeds declared size.');
    }

    output.set(chunk.value, offset);
    offset += chunk.value.length;
  }

  check(offset === size, 'Truncated ZIP entry.');

  return output;
}

const ignored = /(^|\/)(__MACOSX\/|\.DS_Store$|\._)/;

async function unzip(buffer: ArrayBuffer, decoder: TextDecoder): Promise<Source[]> {
  const view = new DataView(buffer);
  const u16 = (i: number) => view.getUint16(i, true);
  const u32 = (i: number) => view.getUint32(i, true);
  const bytes = new Uint8Array(buffer);
  const sources: Source[] = [];
  let end = bytes.length - 22;

  while (end >= 0 && end >= bytes.length - 65557 && u32(end) !== 0x06054b50) end--;

  check(
    end >= 0 &&
      end >= bytes.length - 65557 &&
      u32(end + 4) === 0 &&
      u16(end + 8) === u16(end + 10) &&
      end + 22 + u16(end + 20) === bytes.length,
    'Expected a single complete ZIP.',
  );

  const count = u16(end + 10);
  const directory = u32(end + 16);
  let pos = directory;
  let expanded = 0;

  check(count <= maxFiles && directory + u32(end + 12) === end, 'ZIP limit is 64 entries. ZIP64 unsupported.');

  for (let i = 0; i < count; i++) {
    check(pos + 46 <= end && u32(pos) === 0x02014b50 && !(u16(pos + 8) & 1), 'Invalid or encrypted ZIP.');

    const method = u16(pos + 10);
    const checksum = u32(pos + 16);
    const packed = u32(pos + 20);
    const size = u32(pos + 24);
    const local = u32(pos + 42);
    const nameLength = u16(pos + 28);
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLength));

    pos += 46 + nameLength + u16(pos + 30) + u16(pos + 32);
    safePath(name.replace(/\/$/, ''));

    if (name.endsWith('/') || ignored.test(name)) continue;

    expanded += size;
    check(expanded <= maxSize, 'Expanded PCB files exceed 10 MiB.');
    check(
      local + 30 <= directory &&
        u32(local) === 0x04034b50 &&
        u16(local + 8) === method &&
        (method === 0 || method === 8),
      'Use stored or deflated ZIP files.',
    );

    const start = local + 30 + u16(local + 26) + u16(local + 28);

    check(
      start + packed <= directory && decoder.decode(bytes.subarray(local + 30, local + 30 + u16(local + 26))) === name,
      'Invalid ZIP entry.',
    );

    const data = bytes.subarray(start, start + packed);
    const raw = method === 8 ? await inflate(data, size) : data;

    check(raw.length === size && crc32(raw) === checksum, 'ZIP checksum mismatch.');
    sources.push({ name, text: decoder.decode(raw) });
  }

  check(pos === end, 'Invalid ZIP directory.');

  return sources;
}

// Electron's native picker passes absolute paths as the outer File.name.
// ZIP members still go through safePath unchanged.
export const outerName = (f: File) => f.name.split(/[\\/]/).pop() ?? '';

export async function readSources(files: File[]): Promise<Source[]> {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const sources: Source[] = [];

  check(
    files.length <= maxFiles && files.reduce((n, f) => n + f.size, 0) <= maxSize,
    'Select up to 64 files or 10 MiB.',
  );
  for (const file of files) {
    const name = safePath(file.webkitRelativePath || outerName(file));

    if (ignored.test(name)) continue;

    if (/\.zip$/i.test(name)) {
      check(files.length === 1, 'Select a single ZIP or individual PCB files.');

      return unzip(await file.arrayBuffer(), decoder);
    }

    sources.push({ name, text: decoder.decode(await file.arrayBuffer()) });
  }

  return sources;
}
