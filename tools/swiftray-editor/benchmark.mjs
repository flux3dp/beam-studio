// From the Beam Studio root, run node tools/swiftray-editor/benchmark.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { dependency, launch } from '../svg-preprocessing/dependency.mjs';

const web = 'packages/core/src/web/';
const worker = dependency('esbuild').buildSync({
  entryPoints: [web + 'helpers/swiftray-editor/editor.worker.ts'],
  bundle: true,
  write: false,
}).outputFiles[0].text;
// Construct without a canvas so the partially transparent color still
// contains its original low bits when the worker decodes the source.
const { PNG } = dependency('pngjs');
const raw = PNG.sync.write({ width: 2, height: 1, data: Buffer.from([77, 77, 77, 250, 255, 0, 10, 255]) });
const assets = {
  '/raw.png': ['image/png', raw],
  '/': ['text/html', '<!doctype html><title>Swiftray editor benchmark</title>'],
  '/worker.js': ['text/javascript', worker],
  '/editor.wasm': ['application/wasm', readFileSync(web + 'assets/assets/swiftray-editor/swiftray-editor.wasm')],
  '/trace.wasm': ['application/wasm', readFileSync(web + 'assets/assets/swiftray-trace/swiftray-trace.wasm')],
};

const browser = await launch();
try {
  console.log(cpus()[0].model, browser.version());
  const page = await browser.newPage();
  await page.route('http://localhost/**', (route) => {
    const [contentType, body] = assets[new URL(route.request().url()).pathname] || [];
    return body ? route.fulfill({ contentType, body }) : route.abort();
  });
  await page.goto('http://localhost/');
  const results = await page.evaluate(async () => {
    async function measure(request) {
      const samples = [];
      let value;
      for (let i = 0; i < 3; ++i) {
        const t = performance.now();
        const worker = new Worker('/worker.js');
        try {
          value = await new Promise((resolve, reject) => {
            worker.onmessage = ({ data }) => resolve(data);
            worker.onerror = (err) => reject(new Error(err.message));
            worker.postMessage({ url: '/editor.wasm', request });
          });
        } finally {
          worker.terminate();
        }
        samples.push(Math.round(performance.now() - t));
        if (typeof value !== 'object' || !value) throw new Error('Worker failure ' + value);
      }
      return { samples, value };
    }

    // Trace a deterministic, high-frequency mask with holes using the shipped
    // one-click engine. Exclude mask generation and tracing from the fit timer.
    const { instance } = await WebAssembly.instantiateStreaming(fetch('/trace.wasm'));
    const api = instance.exports;
    api._initialize();
    const n = 1536;
    const ptr = api.traceInput(n, n);
    const data = new Uint8Array(api.memory.buffer, ptr, n * n * 4);
    for (let y = 0; y < n; ++y) {
      for (let x = 0; x < n; ++x) {
        const level = Math.sin(x / 2) + Math.sin(x / 7 + y / 2) + Math.cos((x + y) / 19) +
          Math.sin(x * y / 144000) + Math.cos(x / 5 - y / 9);
        if (level > 0.8) data[4 * (y * n + x) + 3] = 255;
      }
    }
    const length = api.traceVector(0, 128, 10, 1, 0.2);
    const source = new TextDecoder().decode(new Uint8Array(api.memory.buffer, api.traceOutput(), length));
    const paths = [];
    for (const strength of [0.5, 1, 3]) {
      const { samples, value } = await measure({ type: 'path', source, matrix: [1, 0, 0, 1, 0, 0], strength });
      const contours = value.d.match(/M/g).length;
      if (contours !== api.traceContours() || !value.d.includes('C')) throw Error('Missing contours or curves');
      paths.push({ strength, length, contours, before: value.before, after: value.after, samples });
    }

    const width = 4096, height = 3072;
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, height);
    const words = new Uint32Array(image.data.buffer);
    let state = 42;
    for (let i = 1; i < words.length; ++i) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      words[i] = 0xff000000 | (state >>> 8);
    }
    words[1] = 0xff0020f0;
    ctx.putImageData(image, 0, 0);
    const bitmap = await canvas.convertToBlob({ type: 'image/png' });
    const bitmaps = [];
    for (const display of [null, { shading: true, threshold: 128 }]) {
      const { samples, value } = await measure({ type: 'bitmap', source: bitmap, operation: 'invert', display });
      const result = await createImageBitmap(value.original);
      ctx.drawImage(result, 0, 0);
      const pixel = ctx.getImageData(1, 0, 1, 1).data;
      if (pixel.join() !== '15,223,255,255' || !value.hasMixedAlpha || value.isBlank ||
        result.width !== width || result.height !== height) throw Error('Incorrect inversion');
      result.close();
      if (display) {
        const preview = await createImageBitmap(value.display);
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(preview, 0, 0);
        if (ctx.getImageData(1, 0, 1, 1).data[3]) throw Error('Threshold failed');
        preview.close();
      }
      bitmaps.push({ width, height, grayscale: !!display, bytes: bitmap.size, samples });
    }
    // At alpha 2 the raw inverse is 127, but the stored canvas pixel is
    // 128. Thresholding the former leaks a visible pixel into the preview.
    const edge = new OffscreenCanvas(1, 1);
    const edgeCtx = edge.getContext('2d');
    edgeCtx.putImageData(new ImageData(new Uint8ClampedArray([128, 128, 128, 2]), 1), 0, 0);
    const { value } = await measure({
      type: 'bitmap',
      source: await edge.convertToBlob(),
      operation: 'invert',
      display: { shading: true, threshold: 254 },
    });
    const result = await createImageBitmap(value.display);
    edgeCtx.clearRect(0, 0, 1, 1);
    edgeCtx.drawImage(result, 0, 0);
    result.close();
    if (!value.isBlank || edgeCtx.getImageData(0, 0, 1, 1).data[3]) throw Error('Premultiplied alpha mismatch');
    // The grading control maps 255 to 55. Premultiplying before applying
    // this curve incorrectly maps red 77 to 16 rather than 17.
    const curve = await measure({
      type: 'bitmap',
      source: await (await fetch('/raw.png')).blob(),
      operation: Uint8Array.from({ length: 256 }, (_, i) => Math.round(i * 55 / 255)),
      display: { shading: true, threshold: 254 },
    });
    const read = async (blob) => {
      const frame = await createImageBitmap(blob);
      const target = new OffscreenCanvas(2, 1).getContext('2d');
      target.drawImage(frame, 0, 0);
      frame.close();
      return target.getImageData(0, 0, 2, 1).data;
    };
    if ((await read(curve.value.original)).join() !== '17,17,17,250,55,0,2,255' ||
        (await read(curve.value.display))[0] !== 21) throw Error('Color table alpha or channel order mismatch');
    return { paths, bitmaps };
  });
  console.table(results.paths);
  console.table(results.bitmaps);
  for (const row of results.paths) assert.ok(row.before > row.after);
} finally {
  await browser.close();
}
