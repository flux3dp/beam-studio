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
  if (!/^2\.(?:[3-9]|[1-9]\d+)\.\d+$/.test(module.UTF8ToString(module._version())) || !module._planLayer || !module._planPrint) throw Error('Incompatible module');
  return module;
}
const engine = initialize();

function invoke(module, method, data, flag, ...settings) {
  const bytes = new Uint8Array(data);
  if (!bytes.byteLength || bytes.byteLength > (method === module._planPrint ? 80 : 32) * 1024 * 1024) return { ok: false, reason: 'input-size' };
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

// Ink is a timed physical sweep plus zero-time display runs, like the
// FCode preview. No printer commands or machine calibration leave this worker.
async function print(module, { printing, xml, speed }) {
  const { port1, port2 } = new MessageChannel();
  const bitmap = await new Promise((resolve, reject) => {
    port1.onmessage = (event) => { port1.close(); resolve(event.data); };
    port1.onmessageerror = () => { port1.close(); reject(Error('Print layer decode')); };
    self.postMessage({ kind: 'rasterize', xml }, [xml, port2]);
  });
  const { width, height, left, top, channel, passes, flags, ink, smooth, density, ratios } = printing;
  if (!bitmap || width !== bitmap.width || height !== bitmap.height || width * height > 20 * 1024 * 1024) {
    bitmap?.close();
    return { ok: false, reason: 'print-size' };
  }
  const canvas = new OffscreenCanvas(width, height);
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, width, height);
    return invoke(module, module._planPrint, data.buffer, width, height, 10, left, top, printing.module,
      channel, passes, flags, speed, ink, smooth, density, ...ratios);
  } finally {
    bitmap.close();
    canvas.width = 0;
  }
}

const maxRecords = 1800000; // 9 doubles per move, less than 128 MiB per job
async function simulate(module, layers, ga, reportProgress) {
  // The desktop and WebAssembly builds share contour planning and scanline
  // geometry. This adapter only expands their results into playback records.
  const prepared = [];
  // Segment count after every pass of a layer, excluding the initial point and final trip home.
  const layerEnds = [];
  let count = 1;
  let reported = 0;
  let lastReport = -Infinity;
  const report = (index, fraction = 0) => {
    const percentage = Math.min(99, Math.floor((index + fraction) * 100 / layers.length));
    if (percentage <= reported) return;
    const now = performance.now();
    // Preserve layer boundaries. Limit intermediate updates to 25 per second.
    if (fraction && now - lastReport < 40) return;
    reported = percentage;
    lastReport = now;
    self.postMessage({ kind: 'progress', percentage });
  };
  for (const [index, layer] of layers.entries()) {
    if (reportProgress) report(index);
    const { xml, repeat, speed, travel, dpmm = 10, loopMm = 0, speedLimit = 0, engraving } = layer;
    if (!Number.isInteger(repeat) || repeat < 1 || repeat > 1000 || !(travel > 0 && Number.isFinite(travel))) {
      return { ok: false, reason: 'layer-settings' };
    }
    if (layer.printing) {
      const job = await print(module, layer);
      if (!job.ok) return job;
      let size = 0;
      for (const [from, to, y, samples] of job.strokes) {
        if (![from, to, y].every(Number.isFinite) || !samples.length || samples.length % 5 ||
            !samples.every(Number.isFinite)) throw Error('Invalid print response');
        size += 4 + 3 * (samples.length / 5);
      }
      count += size * repeat;
      if (!Number.isSafeInteger(count) || count > maxRecords) return { ok: false, reason: 'preview-limit' };
      if (size) layerEnds.push({ index, end: count - 1 });
      prepared.push({ strokes: job.strokes, feed: speed, travel, repeat });
      continue;
    }
    const flags = (engraving?.oneWay ? 1 : 0) | (engraving?.reverseX ? 2 : 0) |
      (engraving?.reverseY ? 4 : 0) | (engraving?.segment === false ? 0 : 8);
    // _planLayer is synchronous. Never retain a job callback on the shared module.
    let result;
    if (reportProgress && ga) module.onSortProgress = (fraction) => report(index, fraction);
    try {
      result = invoke(module, module._planLayer, xml, ga, dpmm, loopMm, speed, speedLimit,
        flags, engraving?.acceleration ?? 4000, engraving?.minimum ?? 0,
        engraving?.backlash ?? 0, engraving?.pwmScale ?? 1, engraving?.pwmLimit ?? 0);
    } finally {
      module.onSortProgress = undefined;
    }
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
    layerEnds.push({ index, end: count - 1 });
    prepared.push({ moves, sweeps, speed: result.speed, feed: speed, travel, repeat });
  }
  if (count < 3) return { ok: false, reason: 'empty' };
  // The flat preview starts and finishes at home. The native exporter owns task data.
  const last = prepared.at(-1);
  const lastRow = last.sweeps?.at(-1);
  const returnHome = last.strokes || (lastRow ? lastRow[2] !== 0 || lastRow[0] !== 0 : last.moves.at(-2) !== 0 || last.moves.at(-1) !== 0);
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
  for (const { moves, sweeps, strokes, speed, feed, travel, repeat } of prepared) {
    for (let pass = 0; pass < repeat; pass++) {
      if (strokes) {
        for (const [from, to, y, samples] of strokes) {
          add(0, from, y, travel, 0);
          add(0, to, y, feed, 0);
          for (let i = 0; i < samples.length; i += 5) {
            const tag = 7 + samples[i + 3];
            add(0, NaN, NaN, NaN, 0);
            add(0, samples[i], samples[i + 2], NaN, 0, tag);
            add(1, samples[i + 1], samples[i + 2], NaN, samples[i + 4], tag);
          }
          add(0, NaN, NaN, NaN, 0);
          add(0, to, y, NaN, 0);
        }
        continue;
      }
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
  return { ok: true, records, layerEnds };
}

self.onmessage = async ({ data }) => {
  try {
    const module = await engine;
    if (data.kind === 'initialize') {
      self.postMessage({ ok: true });
      return;
    }
    const result =
      data.kind === 'divide'
        ? invoke(module, module._divide, data.xml, Number(data.byLayer) | (data.editableText ? 2 : 0) |
          (data.preserveGroups && !data.byLayer ? 4 : 0) | (data.wireframe && !data.byLayer ? 8 : 0))
        : await simulate(module, data.layers, data.ga, data.reportProgress);
    // WASM linear memory never shrinks. Reclaim a large decode as soon as its output is copied.
    if (data.kind === 'divide' && module.HEAPU8.byteLength > 256 * 1024 * 1024) result.releaseWorker = true;
    self.postMessage(result, result.records ? [result.records.buffer] : []);
  } catch (error) {
    self.postMessage({ ok: false, fatal: true, reason: String(error) });
  }
};
