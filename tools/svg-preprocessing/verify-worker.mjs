// Exercise the actual asset worker, including the solver limits and a failed binary download.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launch } from './dependency.mjs';

const pageUrl = process.argv[2] || 'http://127.0.0.1:8797/svg-preprocess-test.html';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(pageUrl)) throw new Error('Use a local test page');
const revision = readFileSync('packages/core/src/web/helpers/svg-preprocessing/revision.ts', 'utf8').match(
  /'([0-9a-f]{20})'/,
)?.[1];
if (!revision) throw new Error('Missing revision');
const browser = await launch();
try {
  const page = await browser.newPage();
  await page.goto(pageUrl);
  const results = await page.evaluate(async (revision) => {
    const worker = new Worker('assets/svg-preprocessing/worker.mjs?v=' + revision, { type: 'module' });
    const simulate = async (path, ga, repeat, reportProgress = false, layerCount = 1) => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50000 5000"><path fill="none" d="' + path + '"/></svg>';
      const layers = Array.from({ length: layerCount }, () => ({
        xml: new TextEncoder().encode(svg).buffer,
        speed: 20,
        travel: 125,
        repeat,
      }));
      const progress = [];
      const start = performance.now();
      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject('timeout'), 25000);
        worker.onmessage = ({ data }) => {
          if (data.kind === 'progress') {
            progress.push(data.percentage);
            return;
          }
          clearTimeout(timer);
          resolve(data);
        };
        worker.onerror = (e) => {
          clearTimeout(timer);
          reject(e.message);
        };
        worker.postMessage({ kind: 'simulate', layers, ga, reportProgress }, layers.map(({ xml }) => xml));
      });
      if (!reportProgress && progress.length) throw Error('Unrequested progress');
      return { result, progress, ms: performance.now() - start };
    };
    const run = async (n, ga, repeat) => {
      const path = Array.from({ length: n }, (_, i) => 'M' + i * 4 + ' 20h2').join('');
      const { result, ms } = await simulate(path, ga, repeat);
      if (!result.ok) return { n, ga, repeat, ms, reason: result.reason };
      const arr = result.records;
      let cuts = 0,
        travel = 0,
        dist = 0;
      for (let i = 9; i < arr.length; i += 9) {
        if (arr[i + 7]) {
          cuts++;
          dist += Math.hypot(arr[i + 1] - arr[i - 8], arr[i + 2] - arr[i - 7]);
        } else travel++;
      }
      return { n, ga, repeat, ms, cuts, travel, dist: Math.round(dist * 1000) / 1000 };
    };
    // Keep one worker alive across monitored and unmonitored jobs.
    const grid = Array.from({ length: 400 }, (_, i) =>
      'M' + (50 + (i % 20) * 120) + ' ' + (50 + Math.floor(i / 20) * 120) + 'h80v80h-80z',
    ).join('');
    const single = await simulate(grid, true, 1, true);
    const multi = await simulate(grid, true, 1, true, 2);
    const greedy = await simulate(grid, false, 1, true);
    if (!single.result.ok || !multi.result.ok || !greedy.result.ok) throw Error('Grid planning failed');
    // A deterministic 2.7.1 reference where GA improves travel and reverses three paths.
    const open = 'M70 20h50 M130 90h60 M30 110h10 M280 70h80 M150 160h20 M220 300h20 M140 20h80 M310 250h110';
    const route = async (ga) => {
      const { result } = await simulate(open, ga, 1);
      const points = [];
      for (let i = 9; i < result.records.length - 9; i += 9) points.push([result.records[i + 1], -result.records[i + 2]]);
      return points;
    };
    const points = await route(true);
    const greedyPoints = await route(false);
    const rows = [];
    for (const [n, ga, repeat] of [
      [2, false, 1],
      [42, true, 2],
      [1000, true, 1],
      [4096, true, 1],
      [4097, true, 1],
      [12288, true, 1],
      [12289, true, 1],
      [3, true, 1],
    ])
      rows.push(await run(n, ga, repeat));
    worker.terminate();
    return { rows, single: single.progress, multi: multi.progress, greedy: greedy.progress, points, greedyPoints };
  }, revision);
  assert.deepEqual(results.points, [
    [3, 11], [4, 11], [7, 2], [12, 2], [14, 2], [22, 2], [19, 9], [13, 9],
    [15, 16], [17, 16], [28, 7], [36, 7], [42, 25], [31, 25], [24, 30], [22, 30],
  ]);
  assert.deepEqual(results.greedyPoints, [
    [7, 2], [12, 2], [14, 2], [22, 2], [19, 9], [13, 9], [15, 16], [17, 16],
    [4, 11], [3, 11], [28, 7], [36, 7], [31, 25], [42, 25], [24, 30], [22, 30],
  ]);
  assert.deepEqual(results.greedy, []);
  assert(results.single.length > 0, 'Single-layer GA should update progress');
  assert(results.multi.includes(50), 'Report the completed first layer');
  // A second layer that finishes inside the throttle interval may emit no further updates.
  assert(results.multi.some((value) => value > 0 && value < 50));
  for (const steps of [results.single, results.multi]) {
    assert(steps.every((value, i) => Number.isInteger(value) && value > (steps[i - 1] ?? 0) && value < 100));
  }
  console.log('Order and direction match. Single / multiple layer progress', results.single, results.multi);
  console.table(results.rows);
  for (const item of results.rows) {
    if (item.n === 12289) {
      assert.equal(item.reason, 'preview-limit');
      continue;
    }
    assert.equal(item.cuts, item.n * item.repeat);
    assert.equal(item.travel, item.cuts + 1);
    assert.equal(item.dist, (item.n * item.repeat * 2) / 10);
  }
  const block = await browser.newPage();
  let failures = 0;
  const wasm = /swiftray-svg\.wasm/;
  await block.context().route(wasm, (r) => {
    failures++;
    return r.abort();
  });
  await block.goto(pageUrl);
  const run = () =>
    block.evaluate(
      async () =>
        (
          await window.preprocessSvg(
            '<svg xmlns="http://www.w3.org/2000/svg" width="5" height="5"><rect width="4" height="4" fill="blue"/></svg>',
            false,
          )
        ).engine,
    );
  const first = await run();
  assert(failures > 0, 'The binary must have been requested');
  assert.equal(first, 'fallback');
  await block.context().unroute(wasm);
  assert.equal(await run(), 'wasm');
  console.log('Fault injection and recovery OK');
} finally {
  await browser.close();
}
