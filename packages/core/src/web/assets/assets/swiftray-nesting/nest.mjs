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

  return function nest({ minX = 0, minY = 0, maxX, maxY, spacing = 0, rotations = 4,
                         iterations = 8, seed = 1, parts, holes = [] }) {
    if (!Array.isArray(parts) || !parts.length || parts.length > 256 ||
        !Array.isArray(holes) || holes.length > parts.length) throw RangeError('Invalid parts');
    const data = [minX, minY, maxX, maxY, spacing, rotations, iterations, seed, parts.length];
    let points = 0;
    for (let i = 0; i < parts.length; i++) {
      const cutouts = holes[i] ?? [];
      if (!Array.isArray(cutouts) || cutouts.length > 64) throw RangeError('Invalid holes');
      data.push(cutouts.length);
      for (const ring of [parts[i], ...cutouts]) {
        if (!Array.isArray(ring) || ring.length < 3 || ring.length > 2048 ||
            (points += ring.length) > 32768) throw RangeError('Invalid contour size');
        data.push(ring.length);
        for (const pair of ring) {
          if (!Array.isArray(pair) || pair.length !== 2) throw TypeError('Expected [x, y]');
          data.push(pair[0], pair[1]);
        }
      }
    }
    if (!data.every(Number.isFinite)) throw RangeError('Non-finite nesting input');
    const ptr = api.nestInput(data.length);
    if (!ptr) throw RangeError('Nesting input too large');
    new Float64Array(api.memory.buffer, ptr, data.length).set(data);
    const count = api.nestRun();
    if (count < 0) throw Error(['', 'Invalid nesting geometry', 'Nesting limit exceeded',
                               'Polygon operation failed'][-count] ?? 'Nesting failed');
    if (count !== parts.length) throw Error('Incomplete nesting result');
    const values = new Float64Array(api.memory.buffer, api.nestOutput(), count * 5);
    const placements = [], paths = [];
    for (let i = 0; i < values.length; i += 5) {
      const sheet = values[i], id = values[i + 1];
      if (sheet < 0) paths.push({ id });
      else (placements[sheet] ??= []).push({
        id, x: values[i + 2], y: values[i + 3], rotation: values[i + 4],
      });
    }
    return { placements, paths };
  };
}
