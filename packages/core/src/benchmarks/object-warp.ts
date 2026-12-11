// From repo root: npx ts-node --skip-project --transpile-only -O '{"module":"commonjs","moduleResolution":"node"}' packages/core/src/benchmarks/object-warp.ts
import { performance } from 'node:perf_hooks';

import { createField, grid, shearGrid } from '../web/app/svgedit/warp/utils/field';
import { mapPath, preparePath } from '../web/app/svgedit/warp/utils/path';
import { resample } from '../web/app/svgedit/warp/utils/raster';

const box = { height: 4000, width: 4000, x: 0, y: 0 };
const path =
  'M0 2000' +
  Array.from({ length: 9999 }, (_, i) => {
    const x = (4000 * (i + 1)) / 9999;
    const y = 2000 + 1600 * Math.sin(x / 30);

    return i % 4 ? 'L' + x + ' ' + y : 'Q' + (x - 0.2) + ' ' + (y + 4) + ' ' + x + ' ' + y;
  }).join('');
const quad = grid(box, 2);

quad[1].x -= 280;

const patch = grid(box, 4);

patch[5].y += 360;

const frame = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
];
const pixels = { data: new Uint8ClampedArray(4000 * 4000 * 4), height: 4000, width: 4000 };

for (let i = 0; i < pixels.data.length; i += 4) {
  pixels.data[i] = (i >> 4) % 256;
  pixels.data[i + 1] = (i >> 9) % 256;
  pixels.data[i + 2] = 96;
  pixels.data[i + 3] = 255;
}

function measure(fn: () => void, runs: number) {
  fn();

  const times = Array.from({ length: runs }, () => {
    const start = performance.now();

    fn();

    return performance.now() - start;
  }).sort((a, b) => a - b);

  return Number(times[Math.floor(runs / 2)].toFixed(2));
}

const segments = preparePath(path, box);

for (const [mode, points] of [
  ['shear', shearGrid(box, 15, 0)],
  ['warp', quad],
  ['deform', patch],
] as const) {
  const field = createField(points);
  const preview = measure(() => {
    mapPath(segments, field, 1.5);
  }, 15);
  const commit = measure(() => {
    mapPath(segments, field);
  }, 15);
  const raster = measure(() => {
    resample(pixels, field, frame, 1);
  }, 3);

  console.log(JSON.stringify({ commit, mode, preview, raster }));
}
