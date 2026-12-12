// Offline comparison of the installed macOS Swiftray parser and the checkout's actual browser worker.
// Run from the repository root, with the editor idle. No machine discovery or machine actions.
// Use --replay <prior directory> to compare another checkout with the captured native results.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { parseArgs } from 'node:util';

import { dependency, launch } from './dependency.mjs';

const { values } = parseArgs({
  options: {
    capture: { type: 'boolean' },
    check: { type: 'boolean' },
    output: { type: 'string' },
    replay: { type: 'string' },
    vsl: { type: 'boolean' },
  },
});
if (!values.output || Boolean(values.capture) === Boolean(values.replay))
  throw Error('Supply --output <new directory> [--check] and either --replay <prior directory> or --capture [--vsl].');
const speedLimit = values.replay
  ? JSON.parse(readFileSync(join(values.replay, 'inputs.json'), 'utf8')).taskConfig.vsl
  : values.vsl
    ? 1200
    : 0;
if (values.vsl && !speedLimit) throw Error('This capture did not include vector speed constraints.');
const output = resolve(values.output);
mkdirSync(output);
const save = (name, data) => writeFileSync(join(output, name), data);
const json = (name, data) => save(name, JSON.stringify(data, null, 2) + '\n');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const assets = 'packages/core/src/web/assets/assets/svg-preprocessing';
const wasm = readFileSync(join(assets, 'swiftray-svg.wasm'));
const number = (value) => Number(value.toFixed(6));
const model = 'fbb1b';
const taskConfig = {
  isPromark: false,
  loop_compensation: 0,
  model,
  pts: 7500,
  travelSpeed: 100,
  ts: 7500,
  workarea: { height: 375, width: 400 },
  ...(speedLimit ? { hardware_name: 'beambox', min_speed: 0.5, vsc: true, vsl: 1200 } : {}),
};
const defaultConfig = {
  backlash: 0,
  dpi: 'medium',
  focus: -2,
  focusStep: -2,
  height: -3,
  module: 15,
  power: 15,
  repeat: 1,
  speed: 20,
};
const layer = (id, content, speed = 20, repeat = 1, power = 15) =>
  '<g class="layer" data-color="#333333" data-module="15" data-speed="' +
  speed +
  '" data-strength="' +
  power +
  '" data-repeat="' +
  repeat +
  '"><title>' +
  id +
  '</title>' +
  content +
  '</g>';
const path = (d) => '<path d="' + d + '" fill="none" stroke="#333333" vector-effect="non-scaling-stroke"/>';
const frame = path('M1199 799L2201 799L2201 1401L1199 1401Z');
const hole = path('M1401 1001L1599 1001L1599 1199L1401 1199Z');
const jobs = {
  rectangle: layer('A', '<rect x="300" y="200" width="800" height="500" fill="none" stroke="#333333"/>'),
  nested: layer('A', frame + hole),
  curve: layer(
    'A',
    '<g transform="translate(320 160)">' + path('M100 300 C120 0 720 0 800 300 A350 280 0 0 1 100 300 Z') + '</g>',
  ),
  layers:
    layer('A', path('M250 250h320v160h-320Z'), 12, 1, 10) +
    layer('B', path('M1200 800h150v120h-150Z') + path('M1600 850h100v150h-100Z'), 32, 2, 25),
  lines: layer('A', path('M1000 900H900 M500 300H200 M300 650H760'), 24),
};
const cases = Object.entries(jobs).map(([name, layers]) => {
  // Width/height and viewBox both use the editor's 10 units/mm, not a CSS pixel root scaled by 1/10.
  const svg =
    '<svg id="svgcontent" xmlns="http://www.w3.org/2000/svg" width="4000" height="3750" viewBox="0 0 4000 3750" data-workarea="fbb1b">' +
    layers +
    '</svg>';
  save(name + '.svg', svg);
  return { name, svg };
});
const settings = { cases, defaultConfig, model, taskConfig };
const fingerprint = hash(JSON.stringify(settings));
json('inputs.json', settings);

// The daemon has one transient parser scene. Avoid an active editor and do not retry a busy response.
const shell = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
function parserTraffic() {
  const clients = shell('netstat', ['-anv', '-p', 'tcp'])
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields[3] === '127.0.0.1.6611' && fields[5] === 'ESTABLISHED');
  return clients
    .map((fields) => fields.slice(1, 8).join(' '))
    .sort()
    .join('\n');
}
async function idleWindow() {
  assert.equal(process.platform, 'darwin', 'For other hosts, use --replay with saved parser results.');
  for (let i = 0; i < 3; i++) {
    const initial = parserTraffic();
    await delay(1200);
    if (initial !== parserTraffic()) continue;
    const front = shell('lsappinfo', ['info', '-only', 'name', shell('lsappinfo', ['front']).trim()]);
    if (/Beam Studio|Swiftray/i.test(front)) throw Error('The editor is in front. Wait for an idle parser.');
    return;
  }
  throw Error('Parser has active traffic. Wait until the editor is idle.');
}

async function desktop() {
  if (values.replay) {
    const cached = JSON.parse(readFileSync(join(values.replay, 'desktop.json'), 'utf8'));
    assert.equal(cached.fingerprint, fingerprint, 'Replay was captured with different SVGs or parameters.');
    return cached;
  }
  await idleWindow();
  const socket = new WebSocket('ws://127.0.0.1:6611');
  await once(socket, 'open', { signal: AbortSignal.timeout(5000) });
  function request(action, params = {}) {
    assert.ok(['getInfo', 'loadSVG', 'convert'].includes(action));
    const path = action === 'getInfo' ? '/ws/sr/system' : '/parser';
    const id = randomUUID();
    return new Promise((accept, reject) => {
      const timeout = setTimeout(() => reject(Error('Timed out waiting for ' + action)), 15000);
      let chunks = '';
      socket.onmessage = ({ data }) => {
        const msg = JSON.parse(data);
        if (msg.id !== id) return;
        if (msg.type === 'chunk') chunks += msg.result.chunk;
        if (msg.type !== 'callback') return;
        clearTimeout(timeout);
        if (!msg.result?.success) return reject(Error(JSON.stringify(msg.result)));
        if (chunks) msg.result.fcode = chunks;
        accept(msg.result);
      };
      socket.send(JSON.stringify({ type: 'action', path, data: { id, action, params } }));
    });
  }

  try {
    const { info } = await request('getInfo');
    const results = {};
    for (const { name, svg } of cases) {
      const file = { data: svg, extension: 'svg', name: 'svgeditor.svg', thumbnail: '', uploadName: '' };
      await request('loadSVG', { defaultConfig, file, model, rotaryMode: false });
      const options = { ...taskConfig, use_ga_reorder: true };
      const { gcode } = await request('convert', { ...options, type: 'gcode', ...(speedLimit ? { mfg: true } : {}) });
      const { fcode, timeCost, metadata } = await request('convert', {
        ...options,
        type: 'fcode',
        ...(speedLimit ? { fg: true } : {}),
      });
      assert.ok(gcode && fcode && Number.isFinite(timeCost));
      results[name] = { gcode, fcode, timeCost, metadata };
    }
    return { fingerprint, info, results };
  } finally {
    socket.close();
  }
}

// The input is the detached, already-prepared job SVG. Exclude editor-only dependencies of
// vectorSimulation, but use the unmodified layer collector, worker client, parser and renderer.
async function compileHarness() {
  const { outputFiles } = await dependency('esbuild').build({
    stdin: {
      contents: `
        import { collectLayers } from '@core/app/components/beambox/PathPreview/localVectors';
        import { prepareTask } from '@core/app/components/beambox/PathPreview/prepareTask';
        import { simulate } from '@core/helpers/svg-preprocessing/client';
        import { revision } from '@core/helpers/svg-preprocessing/revision';
        Object.assign(window, { collectLayers, prepareTask, simulate, revision });`,
      resolveDir: process.cwd(),
    },
    nodePaths: ['packages/core/node_modules'],
    tsconfig: 'tsconfig.base.json',
    bundle: true,
    write: false,
    plugins: [
      {
        name: 'omit-editor-only-imports',
        setup(build) {
          build.onResolve(
            {
              filter:
                /\/(globalPreferenceStore|canvases\/scope|jobScene|layerManager|tempGroupFreeScene|svgPreprocessingPreference)$/,
            },
            ({ path }) => ({ path, namespace: 'unused' }),
          );
          build.onLoad({ filter: /.*/, namespace: 'unused' }, () => ({ contents: 'module.exports = {};' }));
        },
      },
    ],
  });
  return outputFiles[0].text;
}

async function browserTraces(capture) {
  const script = await compileHarness();
  const browser = await launch();
  try {
    const page = await browser.newPage();
    // An intercepted loopback origin supplies the worker and local static files. No HTTP server is needed.
    const base = 'http://127.0.0.1:8877/';
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== new URL(base).origin) return route.abort();
      if (url.pathname === '/')
        return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/harness.js"></script>' });
      if (url.pathname === '/harness.js') return route.fulfill({ contentType: 'text/javascript', body: script });
      if (!/^\/assets\/svg-preprocessing\/(worker\.mjs|swiftray-svg\.(mjs|wasm))$/.test(url.pathname))
        return route.abort();
      const name = url.pathname.split('/').at(-1);
      return route.fulfill(
        name.endsWith('.wasm')
          ? { contentType: 'application/wasm', body: wasm }
          : { contentType: 'text/javascript', body: readFileSync(join(assets, name)) },
      );
    });
    page.on('pageerror', (error) => console.error(error.message));
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const browserVersion = browser.version();
    const traces = await page.evaluate(
      async ({ cases, results, taskConfig }) => {
        const traces = {};
        const previewFields = ({ g0DistReal, g1DistReal, g0TimeReal, g1TimeReal }) => ({
          travel: g0DistReal,
          cut: g1DistReal,
          seconds: (g0TimeReal + g1TimeReal) * 60,
        });
        for (const { name, svg } of cases) {
          const signal = AbortSignal.timeout(30000);
          const source = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
          const layers = taskConfig.vsl
            ? await window.collectLayers(source, signal, { speedLimit: (taskConfig.vsl ?? 0) / 60 })
            : await window.collectLayers(source, signal);
          const xml = layers.map((layer) => new TextDecoder().decode(layer.xml));
          const simulation = await window.simulate(layers, true, signal);
          if (!simulation.ok) throw Error(name + ': ' + simulation.reason);
          const { result: local } = await window.prepareTask({
            kind: 'simulation',
            blob: new Blob([simulation.records]),
            dpmm: 10,
          });
          const bytes = Uint8Array.from(atob(results[name].fcode), (ch) => ch.charCodeAt(0));
          const { result: native } = await window.prepareTask({
            kind: 'fcode',
            blob: new Blob([bytes]),
            dpmm: 10,
            spinning: null,
          });
          traces[name] = {
            xml,
            local: {
              preview: previewFields(local.preview),
              records: Array.from(simulation.records),
              hasTask: Boolean(local.task),
            },
            desktop: {
              preview: previewFields(native.preview),
              records: native.task.chunks.flatMap((chunk) => Array.from(chunk)),
              hasTask: Boolean(native.task),
            },
          };
        }
        return { revision: window.revision, traces };
      },
      { cases, results: capture.results, taskConfig },
    );
    return { browserVersion, ...traces, wasmSHA256: hash(wasm) };
  } finally {
    await browser.close();
  }
}

// Stride 9 is shared by parseFcode and the Worker. Normalize Y-up preview coordinates to
// SVG Y-down mm and ignore stationary state changes when comparing physical XY movement.
function summarize({ records, preview, hasTask }) {
  assert.ok(records.length >= 27 && records.length % 9 === 0);
  const moves = [],
    passes = [];
  let cut = 0,
    travel = 0,
    constantSpeedSeconds = 0,
    start = true;
  for (let i = 9; i < records.length; i += 9) {
    const active = Boolean(records[i]);
    const x1 = records[i - 8],
      y1 = -records[i - 7],
      x2 = records[i + 1],
      y2 = -records[i + 2];
    const length = Math.hypot(x2 - x1, y2 - y1);
    const speed = records[i + 5] / 60;
    if (!active) start = true;
    if (!length) continue;
    assert.ok(Number.isFinite(length) && speed > 0);
    if (active && start) passes.push([number(x1), number(y1), number(speed)]);
    if (active) cut += length;
    else travel += length;
    start = !active;
    constantSpeedSeconds += length / speed;
    moves.push({ active, x1, y1, x2, y2, speed, power: records[i + 7] });
  }
  assert.ok(
    Math.abs(cut - preview.cut) < 0.001 && Math.abs(travel - preview.travel) < 0.001,
    'Preview distance mismatch',
  );
  const list = (active, key) =>
    Array.from(new Set(moves.filter((m) => m.active === active).map((m) => number(m[key]))));
  return {
    passes,
    cut: number(cut),
    travel: number(travel),
    cutSpeeds: list(true, 'speed'),
    travelSpeeds: list(false, 'speed'),
    activeValues: list(true, 'power'),
    constantSpeedSeconds: number(constantSpeedSeconds),
    previewSeconds: number(preview.seconds),
    hasTask,
    moves,
  };
}

function sampledDeviation(source, target) {
  let maximum = 0;
  for (const { x1, y1, x2, y2 } of source) {
    const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.1);
    for (let i = 0; i <= n; i++) {
      const x = x1 + ((x2 - x1) * i) / n,
        y = y1 + ((y2 - y1) * i) / n;
      let nearest = Infinity;
      for (const p of target) {
        const dx = p.x2 - p.x1,
          dy = p.y2 - p.y1;
        const t = Math.max(0, Math.min(1, ((x - p.x1) * dx + (y - p.y1) * dy) / (dx * dx + dy * dy)));
        nearest = Math.min(nearest, Math.hypot(x - p.x1 - dx * t, y - p.y1 - dy * t));
      }
      maximum = Math.max(maximum, nearest);
    }
  }
  return maximum;
}
function beforeReturn(moves) {
  const last = moves.at(-1);
  if (!last.active && Math.hypot(last.x2, last.y2) <= 0.0001) return moves.slice(0, -1);
  return moves;
}

function equalMoves(left, right, includeSpeed = true) {
  const keys = ['x1', 'y1', 'x2', 'y2'];
  if (includeSpeed) keys.push('speed');
  return (
    left.length === right.length &&
    left.every(
      (m, i) => m.active === right[i].active && keys.every((key) => Math.abs(m[key] - right[i][key]) <= 0.0001),
    )
  );
}

const capture = await desktop();
json('desktop.json', capture);
const result = await browserTraces(capture);
json('traces.json', result);
const rows = [];
for (const { name } of cases) {
  const { gcode, fcode, timeCost } = capture.results[name];
  const binary = Buffer.from(fcode, 'base64');
  const desktop = summarize(result.traces[name].desktop);
  const local = summarize(result.traces[name].local);
  const nativeCuts = desktop.moves.filter((m) => m.active);
  const wasmCuts = local.moves.filter((m) => m.active);
  assert.ok(nativeCuts.length && wasmCuts.length);
  const deviation = number(Math.max(sampledDeviation(nativeCuts, wasmCuts), sampledDeviation(wasmCuts, nativeCuts)));
  const row = {
    name,
    deviation,
    sameCutGeometry: equalMoves(nativeCuts, wasmCuts, false),
    sameDirectedCuts: equalMoves(nativeCuts, wasmCuts),
    sameMoveGeometry: equalMoves(desktop.moves, local.moves, false),
    sameAllMoves: equalMoves(desktop.moves, local.moves),
    sameBeforeReturn: equalMoves(beforeReturn(desktop.moves), beforeReturn(local.moves)),
    samePassStarts:
      desktop.passes.length === local.passes.length &&
      desktop.passes.every((p, i) => p.slice(0, 2).every((v, j) => Math.abs(v - local.passes[i][j]) <= 0.0001)),
    taskFormat: binary.subarray(0, 7).toString(),
    taskBytes: binary.byteLength,
    nativeTime: number(timeCost),
    desktop,
    local,
  };
  rows.push(row);
  save(name + '.gcode', gcode);
  save(name + '.fc', binary);
}
json('summary.json', {
  ...capture.info,
  revision: result.revision,
  browserVersion: result.browserVersion,
  wasmSHA256: result.wasmSHA256,
  workerSHA256: hash(readFileSync(join(assets, 'worker.mjs'))),
  collectorSHA256: hash(readFileSync('packages/core/src/web/app/components/beambox/PathPreview/localVectors.ts')),
  fingerprint,
  ga: true,
  vsl: taskConfig.vsl ?? 0,
  rows,
});
console.table(
  rows.map(({ name, deviation, sameDirectedCuts, sameAllMoves, desktop, local, nativeTime }) => ({
    name,
    deviation,
    sameDirectedCuts,
    sameAllMoves,
    nativeCut: desktop.cut,
    localCut: local.cut,
    nativeTravel: desktop.travel,
    localTravel: local.travel,
    nativeTime,
    localTime: local.previewSeconds,
  })),
);
if (values.check) {
  for (const { desktop, local, name, sameAllMoves, samePassStarts } of rows) {
    assert.ok(sameAllMoves && samePassStarts, name + ': directed moves or pass boundaries differ');
    assert.ok(Math.abs(desktop.previewSeconds - local.previewSeconds) <= 0.001, name + ': renderer time differs');
    assert.ok(desktop.hasTask && !local.hasTask, name + ': unexpected task output');
  }
}
