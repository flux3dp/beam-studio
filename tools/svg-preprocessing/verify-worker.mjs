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
    const svg = (n) =>
      new TextEncoder().encode(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50000 5000"><path fill="none" d="' +
          Array.from({ length: n }, (_, i) => 'M' + i * 4 + ' 20h2').join('') +
          '"/></svg>',
      ).buffer;
    const run = async (n, ga, repeat) => {
      const input = svg(n);
      const start = performance.now();
      const result = await new Promise((res, rej) => {
        worker.onmessage = (e) => res(e.data);
        worker.onerror = (e) => rej(e.message);
        worker.postMessage({ kind: 'simulate', layers: [{ xml: input, speed: 20, travel: 125, repeat }], ga }, [input]);
        setTimeout(() => rej('timeout'), 25000);
      });
      const ms = performance.now() - start;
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
    return rows;
  }, revision);
  console.table(results);
  for (const item of results) {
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
