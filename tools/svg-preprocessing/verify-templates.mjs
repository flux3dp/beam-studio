// Offline, fail-closed verification of the bundled projects. Run from the Beam Studio root.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync } from 'node:zlib';

import { dependency, launch } from './dependency.mjs';

const { values } = parseArgs({
  options: {
    stamps: { type: 'boolean' },
    examples: { type: 'boolean' },
    greedy: { type: 'boolean' },
    output: { type: 'string' },
    only: { type: 'string' },
    catalog: { type: 'string', default: '.' },
  },
});
const base = 'http://127.0.0.1:8877/';
const core = 'packages/core/src/web';
const assets = join(core, 'assets/assets');
const catalogAssets = join(values.catalog, assets, 'project-templates');
const esbuild = dependency('esbuild');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const catalogFile = join(values.catalog, core, 'helpers/projectTemplates/fluxPicks.ts');
const content = readFileSync(catalogFile);
const { code } = esbuild.transformSync(content, { loader: 'ts', format: 'esm' });
const { fluxPicks } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const all = fluxPicks.flatMap(({ id, variants }) =>
  variants.map(({ scene, workarea, checksum, sheets = 1, layers }) => ({
    id,
    scene,
    workarea,
    checksum,
    sheets,
    layers: layers.length,
  })),
);
assert.ok(all.length);
const disk = readdirSync(catalogAssets, { recursive: true })
  .filter((s) => /\.(?:bvg(?:\.gz)?|beam|svg)$/i.test(s))
  .map((s) => 'assets/project-templates/' + s.replaceAll('\\', '/'))
  .sort();
assert.deepEqual(all.map((s) => s.scene).sort(), disk, 'Missing or unlisted projects');
// These layered drawings keep their model settings. For older material
// tests without a workarea, use a compatible bed at the original dimensions.
const examples = Object.entries({
  ador_cutting_test: 'ado1',
  ador_cutting_test_simple: 'ado1',
  ador_engraving_test: 'ado1',
  ador_engraving_test_classic: 'ado1',
  beambox_2_focus_probe: 'fbb2',
  focus_probe: 'fbm1',
  mat_test_cut: 'fhexa1',
  mat_test_cut_beambox_2: 'fbb2',
  mat_test_engrave: 'fhexa1',
  mat_test_engrave_beambox_2: 'fbb2',
  mat_test_line: 'fbm1',
  mat_test_old: 'fbm1',
  mat_test_simple_cut: 'fhexa1',
  ador_color_ring: 'ado1',
  beamo_2_color_ring: 'fbm2',
  beamo_2_printing_test: 'fbm2',
  badge: 'fbm1',
  'hello-beambox': 'fbb1b',
  ador_example_laser: 'ado1',
  beamo_2_example_laser: 'fbm2',
  beambox_2_example: 'fbb2',
  hexa_example: 'fhexa1',
  hexa_rf_example: 'fhx2rf',
  ador_example_printing_full: 'ado1',
  ador_example_printing_single: 'ado1',
  beamo_2_example_printing_full: 'fbm2',
}).map(([id, workarea]) => ({
  id,
  workarea,
  scene: 'apps/app/public/examples/' + id + (id === 'beamo_2_printing_test' ? '.beam' : '.bvg'),
  sheets: 1,
  example: true,
}));
if (values.examples) {
  // Promark requires the galvo exporter. Fail if a new flat example has no model mapping.
  const flatFiles = readdirSync(join(values.catalog, 'apps/app/public/examples'))
    .filter((name) => !name.startsWith('promark_') && /\.(bvg|beam)$/i.test(name))
    .map((name) => 'apps/app/public/examples/' + name)
    .sort();
  assert.deepEqual(examples.map((entry) => entry.scene).sort(), flatFiles, 'Missing or unlisted examples');
}
// The beamo II calibration project embeds all 150 displayed PNGs in its
// SVG block. No original-image attachment or thumbnail is needed for replay.
function beamScene(bytes) {
  assert.ok(bytes.subarray(0, 5).equals(Buffer.from([66, 101, 97, 109, 2])), 'Expected Beam v2');
  let offset = 5;
  function vint() {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const b = bytes.readUInt8(offset++);
      value += (b & 127) * 2 ** (7 * i);
      if (b < 128) return value;
    }
    throw Error('Invalid block length');
  }
  const header = vint();
  offset += header;
  assert.equal(bytes.readUInt8(offset++), 1, 'Expected SVG block');
  const size = vint();
  assert.ok(size && offset + size <= bytes.length, 'Incomplete SVG block');
  return bytes.subarray(offset, offset + size);
}

const stampDir = join(core, 'app/components/dialogs/StampGenerator/templates');
const stamps = readdirSync(join(values.catalog, stampDir), { recursive: true })
  .filter((n) => n.endsWith('.svg'))
  .sort()
  .map((n) => ({
    id: n.replaceAll('\\', '/').replace(/\.svg$/, ''),
    workarea: 'fbm1',
    stamp: true,
    sheets: 1,
    layers: 1,
    scene: join(stampDir, n),
  }));
assert.ok(!(values.examples && values.stamps), 'Use only one supplemental corpus');
const list = (values.stamps ? stamps : values.examples ? examples : all).filter(
  (v) => !values.only || new RegExp(values.only).test(v.scene),
);
assert.ok(list.length, 'Empty sample');
const build = async (contents) =>
  (
    await esbuild.build({
      stdin: { contents, resolveDir: process.cwd() },
      nodePaths: ['packages/core/node_modules'],
      tsconfig: 'tsconfig.base.json',
      bundle: true,
      loader: { '.svg': 'text' },
      write: false,
      define: { 'import.meta.url': 'location.href' },
      plugins: [
        {
          name: 'detached-canvas',
          setup(builder) {
            // No active editor, controller, storage or transport. The runner passes detached
            // single-canvas BVG to collectLayers, with its own explicit model settings.
            builder.onResolve(
              {
                filter:
                  /\/(globalPreferenceStore|canvases\/scope|jobScene|layerManager|tempGroupFreeScene|svgPreprocessingPreference)$/,
              },
              ({ path }) => ({ path, namespace: 'unused' }),
            );
            builder.onLoad({ filter: /.*/, namespace: 'unused' }, () => ({ contents: 'module.exports = {};' }));
          },
        },
      ],
    })
  ).outputFiles[0].text;
const stampCode = values.stamps
  ? `
import paper from 'paper';
import { CATALOG_TEMPLATES } from '@core/app/components/dialogs/StampGenerator/templates/catalog';
import { buildBorder } from '@core/app/components/dialogs/StampGenerator/builders/buildBorder';
window.runtimeBorder = (id)=>{
  const template=CATALOG_TEMPLATES.find(t=>'catalog/'+t.id===id);
  if(!template?.border)throw Error('Blank SVG without a border definition');
  const project=new paper.Project(document.createElement('canvas'));
  try {
    const border=template.border;
    const shape=buildBorder(border,{dashed:border.dashed??false,lineWidth:border.lineWidth??2,style:'stroke'},150/template.sizes[0].widthMm);
    return shape.pathData;
  } finally { project.remove(); }
};`
  : '';
const script = await build(`
${stampCode}
import './tools/svg-preprocessing/harness.ts';
import { collectLayers,restoreSymbolReferences } from '@core/app/components/beambox/PathPreview/localVectors';
import { prepareTask } from '@core/app/components/beambox/PathPreview/prepareTask';
import { simulate } from '@core/helpers/svg-preprocessing/client';
import { revision,wasmVersion } from '@core/helpers/svg-preprocessing/revision';
import { parseCanvasMetadata,findCanvasMetadata } from '@core/app/svgedit/canvases/registry';
Object.assign(window,{collectLayers,restoreSymbolReferences,prepareTask,simulate,revision,wasmVersion,parseCanvasMetadata,findCanvasMetadata});`);
const glyph = await build("import '@core/helpers/svg-preprocessing/glyph.worker';");
const browser = await launch();
const errors = [];
const rows = [];
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const files = new Map([
    ['/harness.js', script],
    ['/glyph.worker.ts', glyph],
  ]);
  for (const name of [
    'svg-preprocessing/worker.mjs',
    'svg-preprocessing/swiftray-svg.mjs',
    'svg-preprocessing/swiftray-svg.wasm',
    'fonts/Montserrat-Medium.ttf',
    'fonts/Lobster-Regular.ttf',
  ]) {
    files.set('/assets/' + name, readFileSync(join(assets, name)));
  }
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== new URL(base).origin) return route.abort();
    if (url.pathname === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><script src="/harness.js"></script>' });
    if (!files.has(url.pathname)) return route.abort();
    return route.fulfill({
      contentType: url.pathname.endsWith('wasm')
        ? 'application/wasm'
        : url.pathname.endsWith('ttf')
          ? 'font/ttf'
          : 'text/javascript;charset=utf-8',
      body: files.get(url.pathname),
    });
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('websocket', () => errors.push('Unexpected websocket'));
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 150000 });
  const run = {
    ...(await page.evaluate(() => ({ version: window.wasmVersion, revision: window.revision }))),
    ga: !values.greedy,
    chrome: browser.version(),
    catalog: hash(content),
    wasm: hash(files.get('/assets/svg-preprocessing/swiftray-svg.wasm')),
  };
  assert.ok(run.version && run.revision, errors.join(' / ') || 'Harness did not load');
  console.log(run, list.length);
  if (values.output) writeFileSync(values.output, JSON.stringify(run) + '\n');
  for (const entry of list) {
    let result;
    try {
      const bytes = readFileSync(
        entry.example || entry.stamp
          ? join(values.catalog, entry.scene)
          : join(values.catalog, core, 'assets', entry.scene),
      );
      const xml = entry.scene.endsWith('.gz')
        ? gunzipSync(bytes)
        : entry.scene.endsWith('.beam')
          ? beamScene(bytes)
          : bytes;
      if (entry.example || entry.stamp) entry.checksum = hash(xml);
      else assert.equal(hash(xml), entry.checksum, 'Catalog checksum');
      result = await page.evaluate(
        async ({ source, entry, ga }) => {
          const parser = new DOMParser();
          const root = parser.parseFromString(source, 'image/svg+xml').documentElement;
          const check = (ok, message) => {
            if (!ok) throw new Error(message);
          };
          check(root.localName === 'svg' && !root.querySelector('parsererror'), 'Invalid BVG');
          // The Stamp Generator includes borders and icons, not just complete
          // designs. Exercise the raw source in both modes, then put its
          // geometry on one detached layer. Two authored shells intentionally
          // contain no art, so exercise their actual runtime border builders.
          let runtime = false;
          if (entry.stamp) {
            const ns = 'http://www.w3.org/2000/svg';
            const layer = root.ownerDocument.createElementNS(ns, 'g');
            layer.setAttribute('class', 'layer');
            layer.setAttribute('fill', root.getAttribute('fill') ?? 'black');
            layer.setAttribute('data-speed', '50');
            if (!root.querySelector('path,rect,polygon,circle,ellipse,line,polyline')) {
              runtime = true;
              const path = root.ownerDocument.createElementNS(ns, 'path');
              path.setAttribute('fill', 'black');
              path.setAttribute('fill-rule', 'evenodd');
              path.setAttribute('d', window.runtimeBorder(entry.id));
              layer.append(path);
            } else {
              layer.append(...Array.from(root.children));
            }
            root.append(layer);
            root.setAttribute('data-workarea', entry.workarea);
          }
          if (entry.example) {
            if (!root.hasAttribute('viewBox'))
              root.setAttribute('viewBox', '0 0 ' + root.getAttribute('width') + ' ' + root.getAttribute('height'));
          } else check(root.getAttribute('data-workarea') === entry.workarea, 'Wrong machine');
          const registry = window.findCanvasMetadata(root);
          const canvases = registry ? window.parseCanvasMetadata(registry.textContent).records : [{ id: 'c0' }];
          check(canvases?.length === entry.sheets, 'Canvas count');
          const groups = Array.from(root.children).filter((e) => e.matches('g.layer'));
          check(entry.example ? groups.length > 0 : groups.length === entry.layers, 'Layer count');
          const imports = [];
          for (const byLayer of entry.example ? [] : [false, true]) {
            try {
              const prepared = await window.prepareSvgForCompare(source, byLayer);
              const result = await window.preprocessSvg(prepared, byLayer);
              check(
                result.engine === 'wasm' && Boolean(result.empty) === runtime,
                result.reason || 'Unexpected empty import',
              );
              if (runtime) {
                imports.push({ byLayer, empty: true });
                continue;
              }
              let paths = 0;
              for (const [key, part] of Object.entries(result.parts)) {
                if (key === 'bitmapOffset' || key === 'bitmap') continue;
                const doc = parser.parseFromString(await part.text(), 'image/svg+xml');
                check(!doc.querySelector('parsererror'), 'Invalid divided XML');
                paths += doc.querySelectorAll('path').length;
              }
              check(
                paths >= root.querySelectorAll('path').length,
                'Missing paths ' + paths + '/' + root.querySelectorAll('path').length,
              );
              check(!root.querySelector('image') || result.parts.bitmap?.size, 'Missing PNG');
              imports.push({ byLayer, paths, png: result.parts.bitmap?.size || 0 });
            } catch (e) {
              imports.push({ byLayer, error: e.message });
            }
          }
          const sheets = [];
          for (const { id } of canvases) {
            const sheet = { id };
            try {
              const svg = root.cloneNode(false);
              for (const node of root.children) {
                if (node === registry) continue;
                if (node.matches('g.layer') && (node.getAttribute('data-canvas-id') || canvases[0].id) !== id) continue;
                svg.append(node.cloneNode(true));
              }
              window.restoreSymbolReferences(svg);
              const model = entry.workarea;
              const signal = AbortSignal.timeout(30000);
              const layers = await window.collectLayers(svg, signal, {
                model,
                defaultDpi: root.getAttribute('data-engrave_dpi') || 'medium',
                minSpeed: 0.5,
                speedLimit: model === 'fbb2' ? 50 : model === 'fbm2' ? 30 : 20,
                segment: true,
                travel: 125,
              });
              sheet.layers = layers.length;
              check(sheet.layers === svg.querySelectorAll('g.layer').length, 'Missing layer');
              let raster = false,
                outline = false,
                printing = false;
              for (const layer of layers) {
                if (layer.printing) {
                  printing = true;
                  continue;
                }
                const cleaned = parser.parseFromString(new TextDecoder().decode(layer.xml), 'image/svg+xml');
                raster ||= !!cleaned.querySelector('path[fill],image');
                outline ||= !!cleaned.querySelector('path:not([fill])');
              }
              const r = await window.simulate(layers, ga, signal);
              check(r.ok, [r.reason, r.detail].filter(Boolean).join(' '));
              sheet.moves = r.records.length / 9;
              let cuts = 0,
                engraved = 0,
                printed = 0;
              const channels = new Set();
              for (let i = 9; i < r.records.length; i += 9) {
                if (!r.records[i] || (r.records[i + 1] === r.records[i - 8] && r.records[i + 2] === r.records[i - 7]))
                  continue;
                if (r.records[i + 8] >= 7 && r.records[i + 8] <= 11) {
                  printed++;
                  channels.add(r.records[i + 8]);
                  continue;
                }
                if (r.records[i - 1] === 6) engraved++;
                else cuts++;
              }
              sheet.cuts = cuts;
              sheet.engraved = engraved;
              if (printing) {
                sheet.printed = printed;
                sheet.channels = [...channels].sort((a, b) => a - b);
                check(printed > 0, 'Missing print');
              }
              check(printing === /printing|color_ring/.test(entry.id) || !entry.example, 'Unexpected operation');
              if (entry.id === 'beamo_2_printing_test')
                check(sheet.layers === 10 && svg.querySelectorAll('image').length === 150, 'Calibration assets');
              if (entry.id === 'ador_example_printing_single')
                check(channels.size === 1 && channels.has(8), 'Ador magenta channel');
              if (
                entry.id.endsWith('printing_full') ||
                entry.id === 'beamo_2_printing_test' ||
                entry.id.endsWith('color_ring')
              )
                check(
                  [7, 8, 9, 10].every((c) => channels.has(c)),
                  'Missing CMYK',
                );
              if (entry.id === 'beamo_2_example_printing_full') check(cuts > 0, 'Mixed job lost its cut');
              check(!raster || engraved > 0, 'Missing engraving');
              check(!outline || cuts > 0, 'Missing cuts');
              const {
                result: { preview, legend },
              } = await window.prepareTask({ blob: new Blob([r.records]), kind: 'simulation', dpmm: 10 });
              check(
                legend.hasPrint === printing && legend.hasLaser === Boolean(engraved || cuts),
                'Incorrect operation legend',
              );
              const duration = (preview.g0TimeReal + preview.g1TimeReal) * 60;
              check(Number.isFinite(duration) && duration > 0 && preview.array?.length > 0, 'Invalid playback');
              sheet.seconds = Number(duration.toFixed(3));
            } catch (e) {
              sheet.error = e.message;
            }
            sheets.push(sheet);
          }
          return { imports, sheets, ...(runtime ? { runtime: true } : {}) };
        },
        { source: xml.toString(), entry, ga: !values.greedy },
      );
    } catch (e) {
      result = { error: e.message };
    }
    const row = { ...entry, expectedSheets: entry.sheets, sheets: [], imports: [], ...result };
    rows.push(row);
    if (values.output) appendFileSync(values.output, JSON.stringify(row) + '\n');
    if (rows.length % 20 === 0 || rows.length === list.length) console.log(rows.length, entry.scene, Date.now());
  }
  const sheets = rows.flatMap((r) => r.sheets || []),
    imports = rows.flatMap((r) => r.imports || []);
  const misses = rows.filter((r) => r.error || r.imports.some((i) => i.error) || r.sheets.some((s) => s.error));
  const totals = {
    projects: new Set(list.map((v) => v.id)).size,
    files: list.length,
    failed: misses.length,
    expectedSheets: list.reduce((n, v) => n + v.sheets, 0),
    played: sheets.filter((s) => !s.error).length,
    imports: imports.filter((i) => !i.error).length,
    errors: [...rows, ...sheets, ...imports]
      .filter((r) => r.error)
      .reduce((out, r) => ({ ...out, [r.error]: (out[r.error] || 0) + 1 }), {}),
  };
  console.log(totals, errors.slice(0, 5));
  if (errors.length || misses.length) process.exitCode = 1;
} finally {
  await browser.close();
}
