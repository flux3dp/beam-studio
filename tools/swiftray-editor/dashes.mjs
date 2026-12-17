// Run node tools/swiftray-editor/dashes.mjs from the Beam Studio root.
// Render real non-scaling SVG strokes and editor worker results at the same zoom.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dependency, launch } from '../svg-preprocessing/dependency.mjs';

const web = 'packages/core/src/web/';
const { PNG } = dependency('pngjs');
const bundle = (input) => dependency('esbuild').buildSync({ ...input, bundle: true, write: false }).outputFiles[0].text;
const worker = bundle({ entryPoints: [web + 'helpers/swiftray-editor/editor.worker.ts'] });
const main = bundle({
  stdin: {
    resolveDir: web + 'app/svgedit/dashes',
    contents: `
      import { observeDashDisplay } from './display';
      import { cuttingPattern, readPattern } from './pattern';
      import { shapePath } from './geometry';
      const svg = document.querySelector('svg');
      const canvas = document.querySelector('#svgcanvas');
      observeDashDisplay(canvas);
      const source = svg.firstElementChild;
      const target = source.cloneNode(true);
      const items = [...source.querySelectorAll('[stroke-dasharray]')];
      const outlines = items.map(node => {
        const {a,b,c,d,e,f} = svg.getScreenCTM().inverse().multiply(node.getScreenCTM());
        return { source: shapePath(node), matrix: [a,b,c,d,e,f],
          offset: Number(node.getAttribute('stroke-dashoffset')), pattern: cuttingPattern(readPattern(node)) };
      });
      const worker = new Worker('/worker.js');
      window.ready = new Promise((resolve,reject) => {
        worker.onerror = reject;
        worker.onmessage = ({data}) => {
          worker.terminate();
          if (!Array.isArray(data) || data.length !== items.length) return reject(new Error('Dash worker failed'));
          target.querySelectorAll('[stroke-dasharray]').forEach((node, i) => {
            const path = document.createElementNS(svg.namespaceURI, 'path');
            path.setAttribute('d', data[i]);
            path.setAttribute('vector-effect', 'non-scaling-stroke');
            if (node.hasAttribute('transform')) path.setAttribute('transform', node.getAttribute('transform'));
            node.replaceWith(path);
          });
          resolve(data[0]);
        };
        worker.postMessage({url: '/editor.wasm', request: {type:'dash', outlines}});
      });
      window.display = (zoom, cuts) => {
        canvas.style.setProperty('--beam-dash-zoom', zoom);
        svg.setAttribute('width', 380*zoom);
        svg.setAttribute('height', 460*zoom);
        svg.replaceChildren(cuts ? target : source);
      };
    `,
  },
});
const html = `<!doctype html><body style="margin:0;background:white">
  <div id="svgcanvas"><svg id="svgcontent" viewBox="-10 -10 380 460" width="380" height="460">
    <g fill="none" stroke="black" stroke-width="1">
      <line x2="300" stroke-dasharray="20 10"/>
      <g transform="translate(0 30) scale(1.4 .7)">
        <path d="M0 0h170" transform="rotate(14)" stroke-dasharray="10 4 2" stroke-dashoffset="-4.5"/>
      </g>
      <path d="M0 95C20 30 110 140 140 95S260 60 300 100" transform="matrix(1 .1 .15 1.25 0 0)"
        stroke-dasharray="20 10" stroke-dashoffset="2.5"/>
      <rect x="5" y="170" width="200" height="80" rx="15" ry="9" stroke-dasharray="10 5" stroke-dashoffset="-4"/>
      <ellipse cx="298" cy="208" rx="58" ry="36" stroke-dasharray="10 5" stroke-dashoffset="1"/>
      <path d="M0 290q80 -60 140 0t140 0" stroke-dasharray="20 10"/>
      <path d="M10 410a120 56 0 1 1 240 0" stroke-dasharray="20 10" stroke-dashoffset="-2.5"/>
      <line x2="300" y1="435" y2="435" stroke-dasharray="0 10"/>
    </g>
  </svg></div><script src="/main.js"></script>`;
const assets = {
  '/': ['text/html', html],
  '/main.js': ['text/javascript', main],
  '/worker.js': ['text/javascript', worker],
  '/editor.wasm': ['application/wasm', readFileSync(web + 'assets/assets/swiftray-editor/swiftray-editor.wasm')],
};

// Black on white. Include antialiasing at >= 1/8 coverage. Check both
// directions so missing sections and extra bridges both fail the test.
function compare(left, right) {
  let max = 0;
  let sum = 0;
  let pixels = 0;
  let shifted = 0;
  const { width, height } = left;
  const ink = (image, x, y) => x >= 0 && x < width && y >= 0 && y < height && image.data[4 * (y * width + x)] <= 223;
  for (const [a, b] of [
    [left, right],
    [right, left],
  ]) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!ink(a, x, y)) continue;
        pixels++;
        if (ink(b, x, y)) continue;
        shifted++;
        let distance = Infinity;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            if (ink(b, x + i, y + j)) distance = Math.min(distance, Math.hypot(i, j));
          }
        }
        assert.ok(Number.isFinite(distance), 'No matching stroke in the 3x3 neighborhood at ' + [x, y]);
        max = Math.max(max, distance);
        sum += distance;
      }
    }
  }
  assert.ok(pixels > 0);
  return { pixels, shifted, max, meanDistancePx: Number((sum / pixels).toFixed(4)) };
}

const browser = await launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
  await page.route('http://localhost/**', (route) => {
    const [contentType, body] = assets[new URL(route.request().url()).pathname] || [];
    return body ? route.fulfill({ contentType, body }) : route.abort();
  });
  await page.goto('http://localhost/');
  const baseline = await page.evaluate(() => window.ready);
  assert.equal(baseline, Array.from({ length: 10 }, (_, i) => 'M' + 30 * i + ' 0L' + (30 * i + 20) + ' 0').join(''));
  const rows = [];
  for (const zoom of [0.05, 0.3, 0.75, 1, 3]) {
    const render = async (cuts) => {
      await page.evaluate((args) => window.display(...args), [zoom, cuts]);
      return PNG.sync.read(await page.locator('svg').screenshot());
    };
    rows.push({ zoom, ...compare(await render(false), await render(true)) });
  }
  console.log('Chrome', browser.version());
  console.table(rows);
} finally {
  await browser.close();
}
