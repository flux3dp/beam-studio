import { KerfError } from '@core/app/svgedit/kerf/error';

import { collectLayers, restoreSymbolReferences, vectorSimulation } from './localVectors';

const mockSimulate = jest.fn();
const mockOutlineText = jest.fn();
const mockPreviewGlyphs = jest.fn();

jest.mock('@core/app/svgedit/text/outlineGlyphs', () => ({
  previewGlyphs: (...args: unknown[]) => mockPreviewGlyphs(...args),
}));

jest.mock('@core/helpers/svg-preprocessing/text', () => ({
  outlineText: (doc: Document) => mockOutlineText(doc),
}));

jest.mock('@core/app/stores/globalPreferenceStore', () => ({ useGlobalPreferenceStore: { getState: () => ({}) } }));
jest.mock('@core/app/svgedit/canvases/scope', () => ({ pruneToCanvas: jest.fn() }));
jest.mock('@core/app/svgedit/layer/layerManager', () => ({ getCurrentLayerName: () => '' }));
jest.mock('@core/app/svgedit/selection/tempGroupFreeScene', () => ({
  copyForBackgroundSave: (root: Element) => root.cloneNode(true),
}));
jest.mock('@core/helpers/svgPreprocessingPreference', () => ({ isSvgPreprocessingEnabled: () => true }));
jest.mock('@core/helpers/svg-preprocessing/client', () => ({
  simulate: (...args: unknown[]) => mockSimulate(...args),
}));

const scene = (body: string) =>
  new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>', 'image/svg+xml')
    .documentElement;

it('sends compensated paths once and stops before simulation if a hole would collapse', async () => {
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer" data-kerf="0.2"><rect width="100" height="100"/><rect x="10" y="10" width="40" height="40"/></g></svg>';

  const original = document.body.innerHTML;

  mockSimulate.mockResolvedValueOnce({ ok: true, records: new Float64Array() });
  await vectorSimulation(new AbortController().signal, 'fbm1');

  const xml = new TextDecoder().decode(mockSimulate.mock.calls[0][0][0].xml);

  expect(xml).toContain('M-1 -1L101 -1L101 101L-1 101Z');
  expect(xml).toContain('M11 11L49 11L49 49L11 49Z');
  expect(document.body.innerHTML).toBe(original);
  document.querySelector('#svgcontent g')!.setAttribute('data-kerf', '5');
  await expect(vectorSimulation(new AbortController().signal, 'fbm1')).rejects.toThrow(KerfError);
  expect(mockSimulate).toHaveBeenCalledTimes(1);
  document.body.innerHTML = '';
});

it('simulates each shared edge once per pass while keeping the editable strokes', async () => {
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer" data-common-line="1" stroke="black" fill="none" data-repeat="2"><line x2="20"/><path d="M20 0H0"/></g></svg>';

  const original = document.body.innerHTML;

  mockSimulate.mockClear().mockResolvedValueOnce({ ok: true, records: new Float64Array() });
  await vectorSimulation(new AbortController().signal, 'fbm1');

  const [layer] = mockSimulate.mock.calls[0][0];

  expect(layer.repeat).toBe(2);
  expect(scene(new TextDecoder().decode(layer.xml)).querySelectorAll('path')).toHaveLength(1);
  expect(document.body.innerHTML).toBe(original);
  document.body.innerHTML = '';
});

it('matches planner boundaries to the source layers when one layer emitted no moves', async () => {
  document.body.innerHTML = `<svg id="svgcontent">
    <g class="layer" data-color="#113355"><title>Cut@@c-back</title><path d="M1 1H10"/></g>
    <g class="layer"><title>Off bed</title><path d="M-50 0H-10"/></g>
    <g class="layer" data-color="#cc0000" data-repeat="2"><title>Score@@c-back</title><path d="M1 1H5"/></g>
  </svg>`;
  mockSimulate.mockResolvedValueOnce({
    layerEnds: [
      { end: 4, index: 0 },
      { end: 6, index: 2 },
    ],
    ok: true,
    records: new Float64Array(8 * 9),
  });

  const { blob, layerEnds } = await vectorSimulation(new AbortController().signal, 'fbm1');

  expect(blob.size).toBe(8 * 9 * 8);
  expect(layerEnds).toEqual([
    { color: '#cc0000', end: 4, name: 'Score' },
    { color: '#113355', end: 6, name: 'Cut' },
  ]);
  document.body.innerHTML = '';
});

it('outlines legacy material chart labels without changing the source spans or their placement', async () => {
  const svg = scene(`
    <g class="layer"><text text-anchor="undefined" fill="#000">
      <tspan id="svg_668" vector-effect="non-scaling-stroke" x="23" y="17">P50</tspan>
    </text></g>`);
  const original = svg.outerHTML;

  mockOutlineText.mockImplementationOnce((doc: Document) => {
    const span = doc.querySelector('tspan')!;

    expect(span.hasAttribute('id')).toBe(false);
    expect(span.hasAttribute('vector-effect')).toBe(false);
    expect(span.getAttribute('x')).toBe('23');
    expect(span.getAttribute('y')).toBe('17');
    expect(span.textContent).toBe('P50');

    const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');

    path.setAttribute('d', 'M23 17h10v10z');
    path.setAttribute('fill', '#000');
    doc.querySelector('text')!.replaceWith(path);
  });

  const layers = await collectLayers(svg, new AbortController().signal);

  expect(new TextDecoder().decode(layers[0].xml)).toContain('M23 17h10v10z');
  expect(svg.outerHTML).toBe(original);
});

it('keeps layer order, repeats, travel setting and references without mutating the original', async () => {
  const svg = scene(`
    <defs><symbol id="art"><path fill="none" d="M5 0H20"/></symbol></defs>
    <g class="layer" data-speed="9"><path d="M1 2L2 6"/></g>
    <g class="layer" display="none"><image/></g>
    <g class="layer" data-repeat="2" data-speed="15" data-travelSpeed="35">
      <title>Layer</title><filter id="ui-color"/><use href="#art" x="7" transform="scale(2)"/>
    </g>`);
  const original = svg.outerHTML;
  const layers = await collectLayers(svg, new AbortController().signal);

  expect(layers).toHaveLength(2);
  expect(layers[0]).toMatchObject({ repeat: 2, speed: 15, travel: 35 });
  expect(layers[1]).toMatchObject({ repeat: 1, speed: 9, travel: 125 });

  const xml = new TextDecoder().decode(layers[0].xml);

  expect(xml).toContain('scale(2) translate(7 0)');
  expect(xml).toContain('M5 0H20');
  expect(svg.outerHTML).toEqual(original);
});

it('resolves cached bitmap displays to the original vector before dash expansion', async () => {
  const svg = scene(`
    <defs>
      <symbol id="petal"><path d="M10 0L20 5"/></symbol>
      <symbol id="petal_image" data-origin-symbol="petal"><image/></symbol>
    </defs>
    <g class="layer" xmlns:xlink="http://www.w3.org/1999/xlink">
      <use xlink:href="#petal_image"/><use href="#petal_image" x="7"/>
    </g>`);

  restoreSymbolReferences(svg);

  const layers = await collectLayers(svg, new AbortController().signal);
  const xml = new TextDecoder().decode(layers[0].xml);

  expect(xml.match(/M10 0L20 5/g)).toHaveLength(2);
  expect(xml).not.toContain('image');
});

it.each([
  '<image/>',
  '<use href="#undefined"/>',
  '<path fill="url(#gradient)" d="M0 0L5 0Z"/>',
  '<path clip-path="url(#clip)" d="M1 2L5 6"/>',
  '<path filter="url(#offset)" d="M1 2L5 6"/>',
  '<path style="stroke-dasharray:2,3" d="M1 2L5 6"/>',
  '<path stroke-dasharray="2,3" d="M1 2L5 6"/>',
  '<use href="#cycle" id="cycle"/>',
])('refuses the whole estimate for unsupported geometry %s', async (item) => {
  const root = scene('<g class="layer"><line x2="20"/>' + item + '</g>');

  await expect(collectLayers(root, new AbortController().signal)).rejects.toThrow('Unsupported');
});

it('passes through model constraints and resolves resolution per layer', async () => {
  const svg = scene('<g class="layer" data-dpi="high" data-speed="32"><line x2="50"/></g>');
  const layers = await collectLayers(svg, new AbortController().signal, {
    loopMm: 0.1,
    model: 'fbb1b',
    speedLimit: 20,
  });

  expect(layers[0]).toMatchObject({ dpmm: 20, loopMm: 0.1, speed: 32, speedLimit: 20 });
});

it.each([-1, 5, 7, 8, 9])('never omits a printing or UV operation on module %d', async (moduleId) => {
  const svg = scene(
    `<g class="layer"><line x2="40"/></g><g class="layer" data-module="${moduleId}"><line x2="50"/></g>`,
  );

  await expect(collectLayers(svg, new AbortController().signal)).rejects.toMatchObject({ name: 'NotSupportedError' });
});

it('keeps engraving and cuts in the same layer without a second contour for a filled path', async () => {
  const root = scene(`
    <g class="layer" data-speed="80" data-repeat="2" data-owe="1" data-oweRev="1" data-minPadding="3">
      <path d="M10 0H90" fill="none"/>
      <g fill="#333" fill-rule="evenodd"><path d="M10 10H90V90H10Z M30 30H70V70H30Z" stroke="#333"/></g>
      <rect fill="#222" width="50" height="30" data-wireframe="true"/>
    </g>`);
  const original = root.outerHTML;
  const [layer] = await collectLayers(root, new AbortController().signal, {
    model: 'fbb1b',
    reverseY: true,
    segment: false,
    speedLimit: 20,
  });

  expect(layer).toMatchObject({
    engraving: { minimum: 3, oneWay: true, reverseX: true, reverseY: true, segment: false },
    repeat: 2,
    speed: 80,
    speedLimit: 20,
  });

  const result = scene(new TextDecoder().decode(layer.xml));

  expect(result.querySelectorAll('path')).toHaveLength(3);
  expect(result.querySelectorAll('path[fill=black]')).toHaveLength(1);
  expect(result.querySelector('path[fill=black]')?.getAttribute('fill-rule')).toBe('evenodd');
  expect(root.outerHTML).toEqual(original);
});

it('preserves a bitmap placement and defers the whole layer when an effect is unavailable', async () => {
  const root = scene(
    `<g class="layer" data-speed="100"><image href="data:image/png;base64,AA==" x="10" y="20" width="45" height="30" data-shading="true"/><path d="M1 2H20"/></g>`,
  );
  const [layer] = await collectLayers(root, new AbortController().signal);
  const image = scene(new TextDecoder().decode(layer.xml)).querySelector('image');

  expect(image?.getAttribute('data-shading')).toBe('true');
  expect(image?.getAttribute('width')).toBe('45');
  expect(layer.engraving?.pwmLimit).toBe(1500);
  await expect(collectLayers(root, new AbortController().signal, { shrink: true })).rejects.toHaveProperty(
    'name',
    'NotSupportedError',
  );
  root.querySelector('g')!.setAttribute('data-texture', '1');
  await expect(collectLayers(root, new AbortController().signal)).rejects.toHaveProperty('name', 'NotSupportedError');
});

it.each([
  ['ado1', 1, 3200, 15, 2150],
  ['ado1', 2, 3200, 25, 2150],
  ['fbm2', 15, 8000, 10, 0],
] as const)('uses the engraving profile for %s module %i', async (model, id, acceleration, minimum, pwmLimit) => {
  const root = scene(
    `<g class="layer" data-module="${id}"><image href="data:image/jpeg;base64,/9j/" width="10" height="10"/></g>`,
  );
  const [layer] = await collectLayers(root, new AbortController().signal, { model });

  expect(layer.engraving).toMatchObject({ acceleration, minimum, pwmLimit });
  root.firstElementChild!.setAttribute('data-minPaddingOverride', '1');
  root.firstElementChild!.setAttribute('data-minPadding', '12');

  const [override] = await collectLayers(root, new AbortController().signal, { model });

  expect(override.engraving?.minimum).toBe(12);
});

it('keeps unsupported infrared engraving on the native path', async () => {
  const root = scene('<g class="layer" data-module="4"><rect fill="black" width="10" height="10"/></g>');

  await expect(collectLayers(root, new AbortController().signal, { model: 'ado1' })).rejects.toHaveProperty(
    'name',
    'NotSupportedError',
  );
});

it('keeps the live baseline for a scaled em-spaced label and replaces only the simulation copy', async () => {
  document.body.innerHTML =
    '<svg id="svgcontent"><g class="layer"><g transform="scale(4)"><path display="none" id="guide" d="M0 100Q100 0 200 100"/><text id="label" letter-spacing="-0.05em" fill="none" stroke="#333"><textPath href="#guide" startOffset="50%">Helloworld</textPath></text></g></g></svg>';

  const before = document.body.innerHTML;
  const signal = new AbortController().signal;

  mockSimulate.mockClear().mockResolvedValueOnce({ ok: true, records: new Float64Array() });
  mockPreviewGlyphs.mockResolvedValueOnce('M10 20H30V40Z');
  await vectorSimulation(signal, 'fbm1');
  expect(mockPreviewGlyphs).toHaveBeenCalledWith(document.getElementById('label'), signal);

  const xml = new TextDecoder().decode(mockSimulate.mock.calls[0][0][0].xml);

  expect(xml.match(/scale\(4\)/g)).toHaveLength(1);
  expect(xml).toContain('M10 20H30V40Z');
  expect(xml).not.toContain('M0 100');
  expect(xml).not.toContain('<text');
  expect(document.body.innerHTML).toBe(before);
  mockPreviewGlyphs.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
  await expect(vectorSimulation(signal, 'fbm1')).rejects.toHaveProperty('name', 'AbortError');
  expect(document.body.innerHTML).toBe(before);
  expect(mockSimulate).toHaveBeenCalledTimes(1);
  document.body.innerHTML = '';
});
