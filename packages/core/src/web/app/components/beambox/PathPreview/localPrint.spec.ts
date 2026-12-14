import type { WorkAreaModel } from '@core/app/constants/workarea-constants';

import { collectLayers } from './localVectors';

jest.mock('@core/app/stores/globalPreferenceStore', () => ({}));
jest.mock('@core/app/svgedit/canvases/scope', () => ({}));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({}));
jest.mock('@core/app/svgedit/selection/tempGroupFreeScene', () => ({}));
jest.mock('@core/app/svgedit/text/outlineGlyphs', () => ({}));
jest.mock('@core/helpers/svgPreprocessingPreference', () => ({}));
jest.mock('@core/helpers/svg-preprocessing/client', () => ({}));

const root = (body: string) =>
  new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -400 3600 2800">${body}</svg>`,
    'image/svg+xml',
  ).documentElement;
const collect = (svg: Element, model: WorkAreaModel) => collectLayers(svg, new AbortController().signal, { model });

it('renders the Ador cartridge settings and removes display-only tint on a detached copy', async () => {
  const svg =
    root(`<g class="layer" data-module="5" data-color="#e6007e" data-speed="20" data-ink="3" data-multipass="2" data-printingSpeed="65" data-repeat="2" clip-path="url(#scene_mask)">
    <image href="data:image/png;base64,iVBORw0KGgo=" filter="url(#filter#E6007E)" width="100" height="100"/>
  </g>`);
  const original = svg.outerHTML;
  const [print] = await collect(svg, 'ado1');

  expect(print).toMatchObject({
    printing: { channel: 1, flags: 4, module: 5, passes: 2, top: -40 },
    repeat: 2,
    speed: 65,
  });
  expect(print.engraving).toBeUndefined();

  const scene = new TextDecoder().decode(print.xml);

  expect(scene).not.toContain('scene_mask');
  expect(scene).not.toContain('filter#');
  expect(svg.outerHTML).toBe(original);
});

it('keeps a mixed beamo II layer stack in order with only reachable SVG definitions', async () => {
  const svg = root(`<defs>
      <symbol id="stale"><image href="blob:stale"/></symbol>
      <symbol id="art"><rect width="25" height="35" fill="url(#blue)"/></symbol>
      <linearGradient id="blue"><stop offset="0" stop-color="#0ff"/></linearGradient>
    </defs>
    <g class="layer" data-module="15"><path d="M1 2H21"/></g>
    <g class="layer" data-module="7" data-fullcolor="1" data-cRatio="60" data-ink="70" data-halftone="2"><use href="#art"/></g>`);
  const layers = await collect(svg, 'fbm2');

  expect(layers).toHaveLength(2);
  expect(layers[0].printing).toMatchObject({ channel: -1, flags: 5, ink: 70, module: 7, ratios: [0.6, 1, 1, 1, 1] });

  const text = new TextDecoder().decode(layers[0].xml);

  expect(text).toContain('linearGradient');
  expect(text).not.toContain('stale');
  expect(layers[1].printing).toBeUndefined();
});

it.each([
  '<g class="layer" data-module="5"><path d="M10 10h2"/></g>',
  '<g class="layer" data-module="7" data-multipass="0"><rect width="10" height="10"/></g>',
  '<g class="layer" data-module="7"><image href="https://example.org/art.png"/></g>',
  '<g class="layer" data-module="7"><use href="#missing"/></g>',
  '<g class="layer" data-module="9"><path d="M1 2h1"/></g>',
])('defers a mixed task when a print layer is incompatible', async (body) => {
  await expect(
    collect(root('<g class="layer" data-module="15"><path d="M5 5H33"/></g>' + body), 'fbm2'),
  ).rejects.toHaveProperty('name', 'NotSupportedError');
});

it('preserves the overflow rule of Beam symbols outside their original artboard', async () => {
  const svg = root(
    '<defs><symbol id="piece"><style>*[data-color] path {vector-effect: non-scaling-stroke} #piece {overflow: visible}</style>' +
      '<rect x="3800" y="100" fill="cyan" width="60" height="20"/></symbol></defs>' +
      '<g class="layer" data-module="7"><use href="#piece" x="-2800"/></g>',
  );
  const [print] = await collect(svg, 'fbm2');
  const scene = new TextDecoder().decode(print.xml);

  expect(scene).toContain('overflow="visible"');
  expect(scene).not.toContain('<style');
  expect(svg.querySelector('symbol')!.getAttribute('overflow')).toBeNull();
});
