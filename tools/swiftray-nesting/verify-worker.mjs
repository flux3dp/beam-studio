// From the Beam Studio root, run node tools/swiftray-nesting/verify-worker.mjs.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { dependency, launch } from '../svg-preprocessing/dependency.mjs';

const root = 'packages/core/src/web/';
const feature = root + 'app/components/dialogs/smartNest/';
const revision = readFileSync(feature + 'revision.ts', 'utf8').match(/'([0-9a-f]{20})'/)?.[1];
assert.ok(revision);
const bundle = dependency('esbuild').buildSync({
  stdin: {
    contents: "export { trySwiftray } from './swiftray'; export { inspectPlacement } from './placement';",
    resolveDir: feature,
  },
  tsconfig: 'packages/core/tsconfig.json',
  globalName: 'smartNest',
  bundle: true,
  write: false,
}).outputFiles[0].text;

const browser = await launch();
try {
  const page = await browser.newPage();
  const requested = new Set();
  let blockBinary = false;
  await page.route('http://localhost/**', (route) => {
    const { pathname, search } = new URL(route.request().url());
    if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<title>Smart Nest</title>' });
    if (search !== '?v=' + revision) return route.abort();
    const name = pathname.split('/').pop();
    if (!['worker.mjs', 'nest.mjs', 'swiftray-nesting.wasm'].includes(name)) return route.abort();
    requested.add(name);
    if (blockBinary && name.endsWith('.wasm')) return route.abort();
    return route.fulfill({
      body: readFileSync(root + 'assets/assets/swiftray-nesting/' + name),
      contentType: name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
    });
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({ content: bundle });
  // Measure a fresh module worker through receipt and the editor's geometry check.
  // Local Playwright responses include routing overhead but no remote network.
  const measure = (input) => page.evaluate(async ({ parts, minX, minY, maxX, maxY, rotations, spacing }) => {
    const job = {
      boundary: { minX, minY, maxX, maxY },
      parts: parts.map((points, i) => ({ label: String(i), points: points.map(([x, y]) => ({ x, y })) })),
      rotations,
      spacing,
    };
    const reports = [];
    const start = performance.now();
    await new Promise((resolve) => {
      const receive = (result) => {
        const report = smartNest.inspectPlacement(job, result);
        reports.push({ report, elapsed: performance.now() - start });
      };
      if (!smartNest.trySwiftray(job, receive, resolve)) throw Error('Worker did not start');
    });
    return reports;
  }, input);
  const run = async (parts) => (await measure({
    parts, minX: -150, minY: 60, maxX: 3850, maxY: 3810, rotations: 4, spacing: 20,
  })).map(({ report }) => report);

  const rectangle = (w, h) => [[0, 0], [w, 0], [w, h], [0, h], [0, 0]];
  const large = rectangle(3000, 2300);
  const tall = rectangle(1000, 3900);
  const concave = [[0, 0], [600, 0], [600, 100], [100, 100], [100, 600], [0, 600]];
  assert.deepEqual((await run([large, large])).map((r) => r.other.length), [1, 1]);
  assert.deepEqual((await run([tall, tall])).map((r) => r.type), ['ready', 'ready']);
  assert.deepEqual((await run([concave, concave, concave])).map((r) => r.type), ['ready', 'ready']);
  assert.equal((await run([rectangle(4100, 4100)]))[0].oversized.length, 1);
  assert.equal(requested.size, 3);
  // Optionally pass Swiftray's generated layouts.json and a destination CSV file.
  if (process.argv[2]) {
    const { jobs } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
    const rows = ['case,run,firstMs,refinedMs,firstStatus,refinedStatus,chrome,revision'];
    for (const { name, job } of jobs) {
      for (let i = 1; i <= 5; i++) {
        const samples = await measure(job);
        assert.equal(samples.length, 2, name);
        const [first, refined] = samples;
        for (const { report } of samples) assert.ok(['ready', 'partial'].includes(report.type), name);
        rows.push([name, i, first.elapsed.toFixed(2), refined.elapsed.toFixed(2),
          first.report.type, refined.report.type, browser.version(), revision].join(','));
      }
    }
    writeFileSync(process.argv[3], rows.join('\n') + '\n');
    console.log('Measured', rows.length - 1, 'worker runs');
  }
  blockBinary = true;
  assert.deepEqual(await run([tall]), []);
  console.log('Passed Smart Nest worker and geometry checks in Chrome', browser.version());
} finally {
  await browser.close();
}
