import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dependency, launch } from './dependency.mjs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { cpus, release } from 'node:os';
import { tmpdir } from 'node:os';
import { corpus, digest } from './corpus.mjs';
import { install } from './browser.mjs';
import { inspect } from './inspect.mjs';

const { values: options } = parseArgs({
  options: {
    baseline: { type: 'boolean' },
    input: { type: 'string' },
    output: { type: 'string', default: join(tmpdir(), 'svg-preprocessing-' + Date.now()) },
    only: { type: 'string' },
    page: { type: 'string', default: 'http://127.0.0.1:8797/svg-preprocess-test.html' },
    port: { type: 'string', default: '56530' },
    repeats: { type: 'string', default: '9' },
    cold: { type: 'string', default: '3' },
  },
});
const endpoint = new URL('ws://127.0.0.1:' + options.port + '/ws/svgeditor-laser-parser');
if (!/^\d+$/.test(options.port) || !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(options.page)) {
  throw new Error('Use a local test page and numeric Ghost port');
}
const repeats = Number(options.repeats);
const cold = Number(options.cold);
for (const value of [repeats, cold]) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Expect a non-negative repeat count');
}
const names = options.only?.split(',');
const all = corpus(options.input);
const cases = names ? new Map(names.map((name) => [name, all.get(name)])) : all;
for (const [name, text] of cases) if (!text) throw new Error('Unknown SVG ' + name);
const benchmarks = new Set([
  'line',
  'layers',
  'inkscape-css',
  'gradient',
  'paths-100',
  'paths-1000',
  'text',
  'text-montserrat',
  'textPath-montserrat',
  'bitmap-offset',
  'dashed',
  'clip',
  'export-Illustrator',
]);
const output = resolve(options.output);
mkdirSync(output, { recursive: true });
if (readdirSync(output).length) throw new Error('Select a new or empty output folder');
console.log(`Writing ${cases.size} SVGs in two modes to ${output}`);

// Baseline mode works before the WASM page exists by bundling the exact editor preflight.
function baselinePreflight() {
  const entry = '@core/app/svgedit/operations/import/vectorImport';
  return dependency('esbuild').buildSync({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
      import {prepareSvg} from '${entry}/prepareSvg';
      import {prepareLayerTransforms} from '${entry}/layerTransforms';
      window.prepareSvgForCompare=async (text,byLayer)=>{
        const {doc,normalized}=await prepareSvg(new Blob([text]));
        return (byLayer && prepareLayerTransforms(doc)) || normalized || text;
      };
    `,
    },
    alias: { '@core': resolve('packages/core/src/web') },
    bundle: true,
    write: false,
  }).outputFiles[0].text;
}
const preflight = options.baseline ? baselinePreflight() : null;
const browser = await launch();
const metadata = {
  date: new Date().toISOString(),
  browser: browser.version(),
  cpu: cpus()[0].model,
  os: process.platform + ' ' + release(),
  endpoint: endpoint.href,
  page: options.baseline ? null : options.page,
  repeats,
  cold,
  external: Boolean(options.input),
  files: cases.size,
};
const server = createServer((_request, response) => {
  response.writeHead(200, { 'Content-Type': 'text/html' });
  response.end('<!doctype html><title>Baseline</title>');
});

async function newPage() {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.uploads = 0;
  page.wasm = [];
  page.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload === 'string' && payload.startsWith('upload_plain_svg ')) page.uploads++;
    }),
  );
  page.context().on('response', (response) => {
    if (/\.wasm($|\?)/.test(response.url())) page.wasm.push(response);
    if (/\/harness\.js($|\?)/.test(response.url())) page.adapter = response;
  });
  const response = await page.goto(options.page);
  if (!response.ok()) throw new Error('Test page failed: ' + response.status());
  if (preflight) await page.addScriptTag({ content: preflight });
  await page.waitForFunction(
    (baseline) =>
      typeof window.prepareSvgForCompare === 'function' && (baseline || typeof window.preprocessSvg === 'function'),
    Boolean(preflight),
    { timeout: 10000 },
  );
  if (page.adapter) page.adapterSha256 = digest(await page.adapter.body());
  await page.evaluate(install, { endpoint: endpoint.href });
  return page;
}

async function measure(page, text, byLayer, count) {
  const args = { text, byLayer, repeats: count, baseline: Boolean(preflight) };
  const before = page.uploads;
  const result = await page.evaluate((settings) => window.measureCase(settings), args);
  result.uploads = page.uploads - before;
  return result;
}

async function transfers(page) {
  const files = [];
  for (const response of page.wasm) {
    const request = response.request();
    const { responseBodySize } = await request.sizes();
    const { responseEnd } = request.timing();
    files.push({ url: response.url(), status: response.status(), bytes: responseBodySize, ms: responseEnd });
  }
  return files;
}

function saveParts(dir, engine, parts) {
  return parts.map(({ name, xml, png, ...rest }, index) => {
    const data = png ? Buffer.from(png, 'base64') : Buffer.from(xml);
    const filename = engine + '-' + index + (png ? '.png' : '.svg');
    writeFileSync(join(dir, filename), data);
    return { name, filename, sha256: digest(data), ...rest };
  });
}

function save(row) {
  writeFileSync(join(output, 'results.jsonl'), JSON.stringify(row) + '\n', { flag: 'a' });
}

try {
  if (preflight) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    options.page = 'http://127.0.0.1:' + server.address().port;
  }
  writeFileSync(join(output, 'environment.json'), JSON.stringify(metadata, null, 2));
  for (let i = 0; i < cold; i++) {
    const page = await newPage();
    const { rows, uploads } = await measure(page, all.get('line'), false, 0);
    const resources = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter((entry) => entry.name.includes('.wasm'))
        .map(({ name, duration, transferSize }) => ({ name, duration, transferSize })),
    );
    save({
      id: 'line',
      mode: 'color',
      cold: true,
      rows,
      resources,
      uploads,
      wasm: await transfers(page),
      adapterSha256: page.adapterSha256,
    });
    console.log('First use', i + 1, JSON.stringify(rows));
    await page.close();
    if (
      rows.ghost[0].error ||
      rows.candidate?.[0].error ||
      uploads !== (rows.candidate?.[0].engine === 'fallback' ? 2 : 1)
    ) {
      throw new Error('First-use run failed or triggered an unexpected Ghost upload');
    }
  }
  const page = await newPage();
  let errors = 0;
  for (const [id, text] of cases) {
    const dir = join(output, id);
    mkdirSync(dir);
    writeFileSync(join(dir, 'input.svg'), text);
    for (const byLayer of [false, true]) {
      const mode = byLayer ? 'layer' : 'color';
      const subdir = join(dir, mode);
      mkdirSync(subdir);
      const row = { id, mode, bytes: Buffer.byteLength(text), sha256: digest(text) };
      try {
        const result = await measure(page, text, byLayer, benchmarks.has(id) ? repeats : 0);
        row.preparedSha256 = digest(result.prepared);
        row.preparedBytes = Buffer.byteLength(result.prepared);
        row.rows = result.rows;
        row.uploads = result.uploads;
        row.parts = {};
        writeFileSync(join(subdir, 'prepared.svg'), result.prepared);
        for (const [engine, parts] of Object.entries(result.parts))
          row.parts[engine] = saveParts(subdir, engine, parts);
        for (const [engine, samples] of Object.entries(row.rows)) {
          if (samples.some((s) => s.error)) throw new Error(engine + ': ' + samples.find((s) => s.error).error);
          if (samples.some((s) => s.engine !== samples[0].engine || s.reason !== samples[0].reason))
            throw new Error('Unstable engine or reason');
        }
        const expected =
          row.rows.ghost.length + (row.rows.candidate?.filter((s) => s.engine === 'fallback').length || 0);
        if (row.uploads !== expected)
          throw new Error('Unexpected number of legacy uploads: ' + row.uploads + ' vs ' + expected);
        row.comparison = await page.evaluate(inspect, result.parts);
      } catch (error) {
        row.error = error.message;
        errors++;
      }
      save(row);
      console.log(
        id,
        mode,
        row.error ?? row.rows.candidate?.[0].engine ?? 'ghost',
        row.rows?.candidate?.[0].reason ?? '',
      );
      if (row.rows?.ghost[0]?.error?.includes('disconnected')) throw new Error('Check installed FLUXGhost port');
    }
  }
  metadata.warmWasm = await transfers(page);
  metadata.adapterSha256 = page.adapterSha256;
  await page.close();
  writeFileSync(join(output, 'environment.json'), JSON.stringify(metadata, null, 2));
  console.log('Cases with errors:', errors);
  if (errors) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
