// From the Beam Studio root, run node tools/swiftray-editor/filters.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dependency, launch } from '../svg-preprocessing/dependency.mjs';

const web = 'packages/core/src/web/';
const { PNG } = dependency('pngjs');
const worker = (file) =>
  dependency('esbuild').buildSync({
    entryPoints: [web + file],
    tsconfig: 'packages/core/tsconfig.json',
    bundle: true,
    write: false,
  }).outputFiles[0].text;
const source = PNG.sync.write({
  width: 3,
  height: 2,
  data: Buffer.from([36, 45, 64, 127, 31, 115, 18, 90, 212, 10, 95, 255, 77, 88, 122, 0, 84, 13, 165, 255, 140, 154, 77, 250]),
});
const assets = {
  '/': ['text/html', '<!doctype html><title>Swiftray filters</title>'],
  '/source.png': ['image/png', source],
  '/editor.js': ['text/javascript', worker('helpers/swiftray-editor/editor.worker.ts')],
  '/stamp.js': ['text/javascript', worker('app/components/StampMakerPanel/stamp.worker.ts')],
  '/editor.wasm': ['application/wasm', readFileSync(web + 'assets/assets/swiftray-editor/swiftray-editor.wasm')],
};

const browser = await launch();
try {
  const page = await browser.newPage();
  let modules = 0;
  await page.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/editor.wasm') ++modules;
    const [contentType, body] = assets[path] || [];
    return body ? route.fulfill({ contentType, body }) : route.abort();
  });
  await page.goto('http://localhost/');
  const { bytes, committed, displayAlpha, expectedAlpha, stamps } = await page.evaluate(async () => {
    function run(worker, request) {
      return new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => data && !data.error ? resolve(data) : reject(new Error('Filter failed'));
        worker.onerror = (e) => reject(new Error(e.message));
        worker.postMessage(request, request.request?.type === 'canvas' ? [request.request.source] : []);
      });
    }
    const photo = new Worker('/editor.js');
    const source = await (await fetch('/source.png')).blob();
    const blob = await run(photo, {
      request: { type: 'sharpen', source, radius: 5, sharpness: .3 },
      url: '/editor.wasm',
    });
    const bytes = [...new Uint8Array(await blob.arrayBuffer())];
    const pair = await run(photo, {
      request: { type: 'sharpen', source, radius: 5, sharpness: .3, display: { shading: true, threshold: 254 } },
      url: '/editor.wasm',
    });
    const committed = [...new Uint8Array(await pair.original.arrayBuffer())];
    if (!(pair.display instanceof Blob)) throw new Error('Missing sharpened display');

    // Half-way channel values can round differently on CPU and GPU canvases.
    // At the threshold this can change coverage, not just the gray level.
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(147,77,165,0.66666667)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const image = new Image();
    image.src = canvas.toDataURL();
    await image.decode();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    const gray = (1 - a / 255) * 255 + a / 255 * Math.round(.299 * r + .587 * g + .114 * b);
    const expectedAlpha = gray < 157 ? a : 0;
    const display = await run(photo, {
      request: { type: 'canvas', source: await createImageBitmap(canvas), display: { shading: false, threshold: 157 } },
      url: '/editor.wasm',
    });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(await createImageBitmap(display), 0, 0);
    const displayAlpha = ctx.getImageData(511, 599, 1, 1).data[3];
    photo.terminate();

    const stamps = [];
    for (const url of ['/editor.wasm', '/missing.wasm']) {
      const stamp = new Worker('/stamp.js');
      const rgba = new Uint8ClampedArray(5 * 4).fill(255);
      rgba.fill(0, 8, 11);
      stamp.postMessage({ mm: { width: 5, height: 1 }, pixels: { width: 5, height: 1 }, rgba, url }, [rgba.buffer]);
      const profiles = [];
      for (const profile of ['linear', 'broad', 'steep']) {
        const { raster } = await run(stamp, {
          bevelRadius: 2, binary: true, horizontalFlip: true, inverted: true, margin: 0, profile,
          threshold: 128, widening: 0,
        });
        const row = raster.padding.y * raster.pixels.width;
        profiles.push([...raster.gray.subarray(row, row + raster.pixels.width)]);
      }
      stamp.terminate();
      stamps.push(profiles);
    }
    return { bytes, committed, displayAlpha, expectedAlpha, stamps };
  });
  // OpenCV 4.11.0, with unpremultiplied channels even at alpha zero.
  assert.deepEqual([...PNG.sync.read(Buffer.from(bytes)).data], [
    21, 38, 56, 116, 14, 129, 0, 67, 249, 0, 96, 255, 74, 94, 131, 0, 83, 0, 187, 255, 156, 180, 73, 255,
  ]);
  assert.deepEqual(committed, bytes);
  assert.equal(displayAlpha, expectedAlpha);
  assert.deepEqual(stamps[0], [[64, 191, 255, 191, 64], [112, 239, 255, 239, 112], [16, 143, 255, 143, 16]]);
  assert.deepEqual(stamps[1], stamps[0]);
  assert.equal(modules, 4);
  console.log('Passed local sharpening and stamp workers in Chrome', browser.version());
} finally {
  await browser.close();
}
