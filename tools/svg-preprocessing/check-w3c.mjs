// Use the same offline harness as the comparison runner. Never mount source markup in the editor.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

import { launch } from './dependency.mjs';

const [directory, port = '8797', images] = process.argv.slice(2);
const origin = 'http://127.0.0.1:' + Number(port);
const browser = await launch();
const cases = {
  'empty-pattern':
    '<defs><pattern id="tile" width="0" height="2"><rect width="2" height="2"/></pattern></defs><rect width="10" height="8" fill="url(#tile) lime"/>',
  conditional:
    '<switch><rect requiredExtensions="urn:unknown" width="4" height="4" fill="red"/><rect x="2" y="2" width="4" height="4"/></switch>',
  'css-vars': '<style>g{--ink:#e03} g > rect{fill:var(--ink)}</style><g><rect width="4" height="8"/></g>',
  'decorated-label':
    '<style>text {text-decoration:underline}</style><text x="3" y="7" font-size="4" font-family="Arial">Beam</text>',
  'path-label':
    '<defs><path id="curve" d="M0 10H35"/></defs><text font-family="Arial" font-size="4"><textPath href="#curve" startOffset="15%">Beam</textPath></text>',
  label: '<style>text {font: italic bold 4px Arial;fill:#E34}</style><text x="3" y="7">Beam</text>',
  static:
    '<style>@keyframes blink {from {fill:blue} to {fill:red}} rect {animation: blink 2s 10s; cursor:pointer} rect:hover {fill:red}</style><rect width="4" height="4" onclick="void(0)"><animate attributeName="x" begin="indefinite" to="3"/></rect>',
  'clip-use-symbol': `<defs>
    <rect id="box" width="18" height="14"/>
    <clipPath id="A"><use href="#box" x="3" y="2"/></clipPath>
    <clipPath id="B" clip-path="url(#A)"><rect x="8" y="1" width="18" height="12"/></clipPath>
    <symbol id="tile" viewBox="0 0 10 10"><g><rect width="10" height="10" fill="currentColor"/></g></symbol>
    <use id="unit" href="#tile" width="24" height="24"/>
    <g id="row"><use href="#unit"/></g>
    </defs><g transform="translate(4 2)"><use href="#row" clip-path="url(#B)" color="green"/></g>`,
  'clip-child': `<defs><path id="cut" d="M2 2h15v15H2z"/>
    <clipPath id="window"><rect x="6" y="5" width="16" height="7"/></clipPath>
    <clipPath id="pair"><use href="#cut" clip-path="url(#window)"/><rect x="20" y="2" width="12" height="12"/></clipPath>
    </defs><rect clip-path="url(#pair)" width="40" height="20" fill="blue"/>`,
  'clip-position': `<defs><rect id="r" width="16" height="12"/>
    <clipPath id="c"><rect x="8" y="4" width="10" height="8"/></clipPath></defs>
    <use x="6" y="3" href="#r" clip-path="url(#c)" transform="translate(1 0)" opacity=".7"/>`,
  'nested-svg': `<defs><svg id="tile" width="16" height="16" viewBox="0 0 8 8">
    <rect width="8" height="8" fill="currentColor"/></svg>
    <symbol id="pair" viewBox="0 0 32 16"><use href="#tile"/><use href="#tile" x="16" color="blue"/></symbol>
    </defs><use x="4" y="2" href="#pair" width="32" height="16" color="green"/>`,
  'viewport-crop': `<defs><symbol id="s" viewBox="0 0 10 10"><rect x="-6" y="-6" width="19" height="20"/></symbol></defs>
    <svg x="5" y="3" width="28" height="14" viewBox="0 0 28 14">
    <use href="#s" x="9" y="3" width="10" height="14"/></svg>`,
  'css-cascade': `<style><![CDATA[
    g > rect:first-child {fill: red} [data-paint="a.b#c"] {fill: blue}
    #group > rect {fill: green} .ink + .ink {fill: green !important}
    g rect:nth-child(3) {fill: red !important}
    [lang|="en"] {fill: red} [class~="last"] {fill: green}
    ]]></style><g id="group"><rect class="ink" data-paint="a.b#c" width="8" height="10"/>
    <rect class="ink" x="10" width="8" height="10" style="fill:red"/>
    <rect x="20" width="8" height="10" style="fill:green!important"/>
    </g><rect lang="en-GB" class="last" x="30" width="8" height="10"/>`,
  'css-clip': `<style>g > use {clip-path:url(#Window);color:green} symbol rect {fill:currentColor}</style>
    <defs><clipPath id="Window"><rect width="14" height="12"/></clipPath>
    <symbol id="tile" viewBox="0 0 20 20"><rect width="20" height="20"/></symbol></defs>
    <g><use width="20" height="20" href="#tile"/></g>`,
};
const fallback = {
  'use-cycle': '<g id="a"><use href="#a"/></g>',
  'clip-cycle':
    '<clipPath id="a" clip-path="url(#a)"><rect width="4" height="4"/></clipPath><rect clip-path="url(#a)" width="4" height="4"/>',
  variables: '<style>rect {fill:var(--color)}</style><rect width="4" height="4"/>',
  import: '<style>@import "unavailable.css" print;</style><rect width="4" height="4"/>',
};
const fixture = (body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40mm" height="20mm" viewBox="0 0 40 20">${body}</svg>`;

async function check({ xml, visual, reference, linked }) {
  window.lastReason = undefined;
  const normalized = await window.prepareSvgForCompare(xml, false);
  const read = linked
    ? async (href) => {
        const encoded = await window.readSuiteImage(href);
        if (!encoded) throw new Error('Missing image');
        return Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      }
    : undefined;
  const { source, skipped, references } = await window.resolveLinkedImages(normalized, read);
  const result = await window.preprocessSvg(source, false, true);
  const extra = {
    references: references?.length ?? 0,
    rasterized: Boolean(result.rasterized),
    estimatedViewport: result.estimatedViewport,
    incompleteGeometry: result.incompleteGeometry,
  };
  if (result.engine === 'fallback') return { reason: result.reason, detail: window.lastReason, skipped, ...extra };
  if (result.empty) return { reason: 'empty', skipped };
  const texts = Object.values(result.parts).reduce((sum, part) => sum + (part.texts?.length ?? 0), 0);
  if (result.parts.bitmap) return { engine: 'wasm', bitmap: true, skipped, texts, ...extra };

  // Render the editable baselines in the same coordinate system as the returned paths.
  async function markup(part) {
    const serialized = await part.text();
    if (!part.texts) return serialized;
    const doc = new DOMParser().parseFromString(serialized, 'image/svg+xml');
    for (const item of part.texts) {
      const text = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
      const attrs = {
        fill: item.fill,
        stroke: item.stroke,
        opacity: item.opacity,
        'fill-opacity': item.fillOpacity,
        'stroke-opacity': item.strokeOpacity,
        'stroke-width': item.strokeWidth,
        'letter-spacing': item.spacing + 'em',
        'font-family': item.family || 'sans-serif',
        'font-style': item.italic ? 'italic' : 'normal',
        'font-weight': item.weight,
        'font-size': item.size,
        transform: 'matrix(' + item.matrix.join(' ') + ')',
        'text-anchor': item.anchor,
        ...(item.decoration && { 'text-decoration': item.decoration }),
      };
      for (const [key, value] of Object.entries(attrs)) text.setAttribute(key, String(value));
      for (const [i, value] of item.value.split('\n').entries()) {
        const line = doc.createElementNS('http://www.w3.org/2000/svg', 'tspan');
        line.setAttribute('x', item.x);
        line.setAttribute('y', item.y + i * item.size * item.lineSpacing);
        line.textContent = value;
        text.appendChild(line);
      }
      if (item.guide) {
        const guide = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
        guide.id = 'guide-' + doc.querySelectorAll('text').length;
        guide.setAttribute('d', item.guide.d);
        guide.setAttribute('display', 'none');
        doc.documentElement.appendChild(guide);
        const label = doc.createElementNS('http://www.w3.org/2000/svg', 'textPath');
        label.setAttribute('href', '#' + guide.id);
        label.setAttribute('startOffset', item.guide.offset + (item.guide.percent ? '%' : ''));
        label.textContent = item.value;
        text.removeAttribute('transform');
        text.setAttribute('font-size', item.size * Math.hypot(item.matrix[0], item.matrix[1]));
        text.replaceChildren(label);
      }
      doc.documentElement.appendChild(text);
    }
    return new XMLSerializer().serializeToString(doc.documentElement);
  }

  // This measures division before the editor's dash, white paint and wireframe processing.
  // Both sides use the same viewport. The image decoder keeps scripts and linked resources inert.
  const width = visual ? 400 : 480;
  const height = visual ? 200 : 360;
  async function render(inputs) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, width, height);
    for (const input of inputs) {
      if (input.startsWith('data:image/png;base64,')) {
        const image = new Image();
        image.src = input;
        await image.decode();
        ctx.drawImage(image, 0, 0, width, height);
        continue;
      }
      const doc = new DOMParser().parseFromString(input, 'image/svg+xml');
      const root = doc.documentElement;
      root.setAttribute('width', String(width));
      root.setAttribute('height', String(height));
      const src = URL.createObjectURL(
        new Blob([new XMLSerializer().serializeToString(root)], { type: 'image/svg+xml' }),
      );
      try {
        const image = new Image();
        image.src = src;
        await image.decode();
        ctx.drawImage(image, 0, 0);
      } finally {
        URL.revokeObjectURL(src);
      }
    }
    return ctx.getImageData(0, 0, width, height).data;
  }
  const original = await render([xml]);
  const converted = await render(await Promise.all([result.parts.colors, result.parts.strokes].map(markup)));
  const expected = reference ? await render(['data:image/png;base64,' + reference]) : undefined;
  let referenceChanged = 0;
  let changed = 0;
  let ink = 0;
  for (let i = 0; i < original.length; i += 4) {
    let error = 0;
    for (let j = i; j < i + 3; j++) error = Math.max(error, Math.abs(original[j] - converted[j]));
    if (error > 24) changed++;
    if (expected && [i, i + 1, i + 2].some((j) => Math.abs(expected[j] - converted[j]) > 24)) referenceChanged++;
    if (Math.min(original[i], original[i + 1], original[i + 2]) < 231) ink++;
  }
  return {
    engine: 'wasm',
    skipped,
    texts,
    ...extra,
    changed,
    ink,
    pixels: width * height,
    referenceChanged: expected && referenceChanged,
  };
}

try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', (route) => {
    if (
      route
        .request()
        .url()
        .startsWith(origin + '/')
    )
      return route.continue();
    return route.abort();
  });
  await page.addInitScript(() => {
    window.Worker = new Proxy(window.Worker, {
      construct(target, args) {
        const worker = Reflect.construct(target, args);
        worker.addEventListener('message', ({ data }) => {
          if (data?.ok === false) window.lastReason = data.detail?.slice(0, 100);
        });
        return worker;
      },
    });
  });
  await page.goto(origin + '/svg-preprocess-test.html');
  await page.waitForFunction(() => window.preprocessSvg);
  // Optionally supply the suite's own images/ directory as an explicit fixture.
  // Only serve known paths from the test archive, never arbitrary document paths.
  if (images) {
    await page.exposeFunction('readSuiteImage', (href) => {
      const match = href.match(/^\.\.\/images\/((?:PngSuite\/)?[\w.-]+\.(?:svg|png|gif|jpe?g|css))$/i);
      const file = match && join(images, match[1]);
      return file && existsSync(file) ? readFileSync(file, 'base64') : null;
    });
  }
  const failures = [];
  for (const [id, body] of Object.entries({ ...cases, ...fallback })) {
    const row = await page.evaluate(check, { xml: fixture(body), visual: true });
    console.log(JSON.stringify({ fixture: id, ...row }));
    if (id in fallback ? !row.reason : !row.ink || row.changed > 0) failures.push(id);
  }
  // Pattern coverage, transparent gaps, blur and the vector stroke must
  // survive as distinct content, even if a PNG happens to decode successfully.
  const effects = await page.evaluate(
    async (xml) => {
      const result = await window.preprocessSvg(xml, false, true);
      if (!result.rasterized || !result.parts?.bitmap) return { reason: result.reason ?? 'no-bitmap' };
      const bitmap = await createImageBitmap(result.parts.bitmap);
      const { width, height } = bitmap;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      const pixels = context.getImageData(0, 0, width, height).data;
      let edges = 0;
      let ink = false;
      let blur = 0;
      for (let x = 0; x < width; ++x) {
        const i = 4 * (Math.floor(height / 2) * width + x);
        const alpha = pixels[i + 3];
        if (x < width / 2) {
          if (alpha > 128 !== ink) edges++;
          ink = alpha > 128;
        } else if (alpha > 5 && alpha < 250 && pixels[i] > 160) blur++;
      }
      const stroke = await result.parts.strokes?.text();
      const vector = Boolean(stroke?.includes('<path'));
      return { width, height, edges, blur, vector, offset: result.parts.bitmapOffset };
    },
    fixture(`<defs>
    <pattern id="p" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="4"/></pattern>
    <filter id="blur"><feGaussianBlur stdDeviation="0.5"/></filter>
    </defs><rect x="4" y="4" width="16" height="12" stroke="red" fill="url(#p)"/>
    <circle cx="30" cy="10" r="4" fill="red" filter="url(#blur)"/>`),
  );
  console.log(JSON.stringify({ fixture: 'pattern-filter', ...effects }));
  if (!effects.vector || effects.edges < 7 || effects.blur < 4 || !effects.offset?.every((v) => Math.abs(v - 40) < 2))
    failures.push('pattern-filter');
  if (directory) {
    for (const name of readdirSync(directory)
      .filter((file) => /\.svgz?$/i.test(file))
      .sort()) {
      const data = readFileSync(join(directory, name));
      const xml = (/\.svgz$/i.test(name) ? gunzipSync(data) : data).toString('utf8');
      try {
        const png = join(directory, '..', 'png', name.replace(/\.svgz?$/i, '.png'));
        const reference = existsSync(png) ? readFileSync(png, 'base64') : undefined;
        const row = await page.evaluate(check, { xml, visual: false, reference, linked: Boolean(images) });
        console.log(JSON.stringify({ name, ...row }));
      } catch (error) {
        console.log(JSON.stringify({ name, error: error.message.split('\n')[0] }));
        failures.push(name);
      }
    }
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
