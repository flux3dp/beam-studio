// Instantiate once inside a disposable worker. Never keep a view across a call
// that may grow WebAssembly.Memory, and discard the instance after a trap.
export function createNest(bytes) {
  const noIO = () => { throw Error('Unexpected nesting WASI call'); };
  const module = bytes instanceof WebAssembly.Module ? bytes : new WebAssembly.Module(bytes);
  const api = new WebAssembly.Instance(module, {
    wasi_snapshot_preview1: { fd_close: noIO, fd_seek: noIO, fd_write: noIO },
  }).exports;
  api._initialize();
  if (api.nestVersion() !== 1) throw Error('Incompatible nesting ABI');

  return function nest({ minX, minY, maxX, maxY, spacing = 0, rotations = 4,
                         iterations = 8, seed = 1, parts, holes = [], stock, mergeLines = false }) {
    if (!Array.isArray(parts) || !parts.length || parts.length > 256 ||
        !Array.isArray(holes) || holes.length > parts.length) throw RangeError('Invalid parts');
    if (typeof mergeLines !== 'boolean' || (mergeLines && spacing !== 0))
      throw RangeError('Common cuts require a boolean mergeLines and zero spacing');
    const data = [minX, minY, maxX, maxY, spacing, rotations, iterations, seed, parts.length];
    let points = 0;
    function appendPart(outline, cutouts = []) {
      if (!Array.isArray(cutouts) || cutouts.length > 64) throw RangeError('Invalid holes');
      data.push(cutouts.length);
      for (const ring of [outline, ...cutouts]) {
        if (!Array.isArray(ring) || ring.length < 3 || ring.length > 2048 ||
            (points += ring.length) > 32768) throw RangeError('Invalid contour size');
        data.push(ring.length);
        for (const pair of ring) {
          if (!Array.isArray(pair) || pair.length !== 2) throw TypeError('Expected [x, y]');
          data.push(pair[0], pair[1]);
        }
      }
    }
    for (let i = 0; i < parts.length; i++) appendPart(parts[i], holes[i] ?? []);

    // Keep the original ABI stream intact for ordinary rectangular jobs.
    const hasStock = stock !== undefined;
    if (hasStock || mergeLines) data.push(0x4e535431, (hasStock ? 1 : 0) | (mergeLines ? 2 : 0));
    if (hasStock) {
      if (!stock || typeof stock !== 'object' || Array.isArray(stock)) throw TypeError('Invalid stock');
      appendPart(stock.outline, stock.holes);
      const xs = stock.outline.map(([x]) => x), ys = stock.outline.map(([, y]) => y);
      if (minX === undefined) data[0] = Math.min(...xs);
      if (minY === undefined) data[1] = Math.min(...ys);
      if (maxX === undefined) data[2] = Math.max(...xs);
      if (maxY === undefined) data[3] = Math.max(...ys);
    } else {
      if (minX === undefined) data[0] = 0;
      if (minY === undefined) data[1] = 0;
    }
    if (!data.every(Number.isFinite)) throw RangeError('Non-finite nesting input');
    const ptr = api.nestInput(data.length);
    if (!ptr) throw RangeError('Nesting input too large');
    new Float64Array(api.memory.buffer, ptr, data.length).set(data);
    const count = api.nestRun();
    if (count < 0) throw Error(['', 'Invalid nesting geometry', 'Nesting limit exceeded',
                               'Polygon operation failed'][-count] ?? 'Nesting failed');
    if (count !== parts.length) throw Error('Incomplete nesting result');
    const size = count * 5;
    const values = new Float64Array(api.memory.buffer, api.nestOutput(), size + (mergeLines ? 2 : 0));
    const placements = [], paths = [];
    for (let i = 0; i < size; i += 5) {
      const sheet = values[i], id = values[i + 1];
      if (sheet < 0) paths.push({ id });
      else (placements[sheet] ??= []).push({
        id, x: values[i + 2], y: values[i + 3], rotation: values[i + 4],
      });
    }
    if (!mergeLines) return { placements, paths };
    const mergedLength = values[size], cutCount = values[size + 1];
    const cuts = placements.map(() => []);
    const segments = new Float64Array(values.buffer, values.byteOffset + values.byteLength, cutCount * 6);
    for (let i = 0; i < segments.length; i += 6) {
      cuts[segments[i]].push({
        a: [segments[i + 1], segments[i + 2]],
        b: [segments[i + 3], segments[i + 4]],
        shared: segments[i + 5] === 1,
      });
    }
    return { placements, paths, mergedLength, cuts };
  };
}
