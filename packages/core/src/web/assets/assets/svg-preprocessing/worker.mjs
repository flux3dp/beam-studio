// One single-thread Qt module per editor. Never hand a pointer or a view of its heap to the page.
const url = (file) => new URL(file + self.location.search, self.location.href).href;

async function initialize() {
  const { default: create } = await import(url('swiftray-svg.mjs'));
  const binary = url('swiftray-svg.wasm');
  const options = { locateFile: () => binary };
  if (self.location.protocol === 'file:') {
    // Electron reads packaged assets from disk. Fetch streaming is unavailable on file URLs.
    const xhr = new XMLHttpRequest();
    xhr.open('GET', binary, false);
    xhr.responseType = 'arraybuffer';
    xhr.send();
    if (!xhr.response?.byteLength) throw Error('Missing WASM binary');
    options.wasmBinary = new Uint8Array(xhr.response);
  }
  const module = await create(options);
  if (!/^2\.(?:[2-9]|[1-9]\d+)\.\d+$/.test(module.UTF8ToString(module._version())) || !module._planLayer) throw Error('Incompatible module');
  return module;
}
const engine = initialize();

function invoke(module, method, data, flag, ...settings) {
  const bytes = new Uint8Array(data);
  if (!bytes.byteLength || bytes.byteLength > 32 * 1024 * 1024) return { ok: false, reason: 'input-size' };
  const ptr = module._malloc(bytes.length);
  if (!ptr) throw Error('Input allocation failed');
  let output;
  try {
    module.HEAPU8.set(bytes, ptr);
    output = method(ptr, bytes.length, Number(flag), ...settings);
    if (!output) throw Error('Invalid WASM result');
    return JSON.parse(module.UTF8ToString(output));
  } finally {
    if (output) module._free(output);
    module._free(ptr);
  }
}

const maxRecords = 1800000; // 9 doubles per move, less than 128 MiB per job
function simulate(module, layers, ga) {
  // The desktop and WebAssembly builds share contour planning and scanline
  // geometry. This adapter only expands their results into playback records.
  const prepared = [];
  let count = 1;
  for (const layer of layers) {
    const { xml, repeat, speed, travel, dpmm = 10, loopMm = 0, speedLimit = 0, engraving } = layer;
    if (!Number.isInteger(repeat) || repeat < 1 || repeat > 1000 || !(travel > 0 && Number.isFinite(travel))) {
      return { ok: false, reason: 'layer-settings' };
    }
    const flags = (engraving?.oneWay ? 1 : 0) | (engraving?.reverseX ? 2 : 0) |
      (engraving?.reverseY ? 4 : 0) | (engraving?.segment === false ? 0 : 8);
    const result = invoke(module, module._planLayer, xml, ga, dpmm, loopMm, speed, speedLimit,
      flags, engraving?.acceleration ?? 4000, engraving?.minimum ?? 0,
      engraving?.backlash ?? 0, engraving?.pwmScale ?? 1, engraving?.pwmLimit ?? 0);
    if (!result.ok) return result;
    const { moves, sweeps = [] } = result;
    if (moves.length % 3 || !moves.every(Number.isFinite)) throw Error('Invalid planner response');
    let size = moves.length / 3;
    for (const row of sweeps) {
      if (row.length < 6 || row.length % 3 || !row.every(Number.isFinite)) throw Error('Invalid raster response');
      size += 4 + (row.length / 3 - 1) * 2;
    }
    if (!size) continue;
    count += size * repeat;
    if (!Number.isSafeInteger(count) || count > maxRecords) return { ok: false, reason: 'preview-limit' };
    prepared.push({ moves, sweeps, speed: result.speed, feed: speed, travel, repeat });
  }
  if (count < 3) return { ok: false, reason: 'empty' };
  // The flat preview starts and finishes at home. The native exporter owns task data.
  const last = prepared.at(-1);
  const lastRow = last.sweeps.at(-1);
  const returnHome = lastRow ? lastRow[2] !== 0 || lastRow[0] !== 0 : last.moves.at(-2) !== 0 || last.moves.at(-1) !== 0;
  if (returnHome && ++count > maxRecords) return { ok: false, reason: 'preview-limit' };
  const records = new Float64Array(count * 9);
  let at = 9;
  const add = (active, x, y, speed, power, tag = 0) => {
    records[at] = active;
    records[at + 1] = x;
    records[at + 2] = -y;
    records[at + 5] = speed * 60;
    records[at + 7] = power;
    records[at + 8] = tag;
    at += 9;
  };
  for (const { moves, sweeps, speed, feed, travel, repeat } of prepared) {
    for (let pass = 0; pass < repeat; pass++) {
      for (let j = 0; j < moves.length; j += 3) {
        const active = moves[j];
        add(active, moves[j + 1], moves[j + 2], active ? speed : travel, active);
      }
      // Same stride and power convention as parseFcode.emitRasterSweep.
      // Type 6 starts a raster run. Type 12 dims its internal travel.
      for (const [index, row] of sweeps.entries()) {
        const [y, from, to] = row;
        if (index) records[at - 1] = 12;
        add(0, records[at - 8], y, travel, 0, 12);
        add(0, from, y, Math.max(travel, feed), 0, 12);
        add(0, from, y, Math.max(travel, feed), 0, 12);
        for (let j = 3; j < row.length; j += 3) {
          add(0, row[j], y, feed, 0, 6);
          add(1, row[j + 1], y, feed, row[j + 2], 12);
        }
        add(0, to, y, feed, 0);
      }
    }
  }
  if (returnHome) records[at + 5] = last.travel * 60;
  return { ok: true, records };
}

self.onmessage = async ({ data }) => {
  try {
    const module = await engine;
    const result =
      data.kind === 'divide'
        ? invoke(module, module._divide, data.xml, data.byLayer)
        : simulate(module, data.layers, data.ga);
    self.postMessage(result, result.records ? [result.records.buffer] : []);
  } catch (error) {
    self.postMessage({ ok: false, fatal: true, reason: String(error) });
  }
};
