import { previewGlyphs } from '@core/app/svgedit/text/outlineGlyphs';

import { closedContours, makeShapes } from './geometry';
import { snapshot } from './snapshot';

jest.mock('@core/app/svgedit/text/outlineGlyphs', () => ({ previewGlyphs: jest.fn() }));

const read = () => snapshot(new AbortController().signal);
const markup = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

const fromMatrix = DOMMatrix.fromMatrix;

beforeEach(() => {
  jest.mocked(previewGlyphs).mockReset();
  DOMMatrix.fromMatrix = () => {
    const matrix = new DOMMatrix();

    matrix.transformPoint = (point) => point as DOMPoint;

    return matrix;
  };
  document.body.innerHTML = `<svg id="svgcontent" xmlns="http://www.w3.org/2000/svg">
    <g class="layer" data-strength="0.00" data-configName="acrylic_5mm_cutting">
      <title>Guides</title>
      <rect width="10000" height="10000"/>
      <path id="guide" d="M0 20Q20 5 60 20" stroke="red" fill="none"/>
    </g>
    <g class="layer">
      <title>Label</title>
      <text><textPath href="#guide">BEAM</textPath></text>
    </g>
  </svg>`;

  const root = document.querySelector('svg')!;
  const label = document.querySelector('text')!;

  // Only the label has measurable geometry. Asking for a guide's bounds would fail this test.
  Object.assign(root, { getCTM: () => ({ inverse: () => ({ multiply: () => new DOMMatrix() }) }) });
  Object.assign(label, { getBBox: () => ({ height: 20, width: 60, x: 0, y: 0 }), getCTM: () => new DOMMatrix() });
});

afterEach(() => {
  DOMMatrix.fromMatrix = fromMatrix;
  document.body.replaceChildren();
});

it.each([true, false])(
  'keeps text layout without giving a zero-power guide a surface or outline (hidden %s)',
  async (hidden) => {
    if (hidden) document.querySelector('.layer')!.setAttribute('display', 'none');

    const before = document.body.innerHTML;
    const result = await read();

    expect(result.artwork).toEqual({ height: 2, width: 6, x: 0, y: 0 });
    expect(result.outlines).toEqual([]);
    expect(result.thickness).toBe(3);
    for (const blob of [result.texture, result.engraving!]) {
      const svg = new DOMParser().parseFromString(await markup(blob), 'image/svg+xml');
      const guide = svg.querySelector('defs > path')!;

      expect(guide.getAttribute('d')).toBe('M0 20Q20 5 60 20');
      expect(guide.hasAttribute('stroke')).toBe(false);
      expect(svg.querySelector('textPath')?.getAttribute('href')).toBe('#' + guide.id);
      expect(svg.querySelector('svg > path, rect')).toBeNull();
    }
    expect(document.body.innerHTML).toBe(before);
  },
);

it.each(['5', '7', '-1', '8', '9'])(
  'retains ink module %s regardless of its unused power setting',
  async (moduleId) => {
    const layer = document.querySelector('text')!.parentElement!;

    layer.setAttribute('data-module', moduleId);
    layer.setAttribute('data-strength', '0');

    const result = await read();

    expect(result.printing).toBe(true);
    expect(result.engraving).toBeUndefined();
  },
);

const makeStroke = () => {
  const label = document.querySelector('text')!;

  label.id = 'letter';
  label.style.cssText = 'fill:none; stroke:#333; stroke-opacity:1; stroke-dasharray:none';

  return label;
};

it.each(['tspan', 'textPath'])('cuts a stroked %s with a counter without engraving a second copy', async (tag) => {
  const label = makeStroke();

  if (tag === 'tspan') label.innerHTML = '<tspan x="0" y="20">O</tspan>';

  const before = document.body.innerHTML;

  jest.mocked(previewGlyphs).mockResolvedValue('M0 0H60V20H0Z M5 5H55V15H5Z');

  const result = await read();

  expect(result.outlines).toHaveLength(1);
  expect(result.outlines[0]).toMatchObject({ matrix: [0.1, 0, 0, 0.1, 0, 0], sourceId: 'letter' });
  expect(makeShapes(closedContours(result.outlines))[0].holes).toHaveLength(1);
  expect(result.engraving).toBeUndefined();
  expect(await markup(result.texture)).not.toContain('<text');
  expect(document.body.innerHTML).toBe(before);
});

it.each(['score', 'engraving', 'dashed', 'filled', 'print', 'zero'])(
  'does not outline text for %s artwork',
  async (kind) => {
    const label = makeStroke();
    const layer = label.parentElement!;

    if (kind === 'score') layer.setAttribute('data-template-score', '1');

    if (kind === 'engraving') layer.setAttribute('data-configName', 'wood_engraving');

    if (kind === 'dashed') label.style.strokeDasharray = '5 3';

    if (kind === 'filled') label.style.fill = '#333';

    if (kind === 'print') layer.setAttribute('data-module', '5');

    if (kind === 'zero') layer.setAttribute('data-strength', '0');

    if (kind === 'zero') {
      await expect(read()).rejects.toThrow('Missing artwork');
    } else {
      const result = await read();

      expect(result.outlines).toHaveLength(0);
      expect(!!result.engraving).toBe(kind !== 'print');
    }

    expect(previewGlyphs).not.toHaveBeenCalled();
  },
);

it('keeps open glyph strokes and falls back to the label for a missing font', async () => {
  makeStroke();
  jest.mocked(previewGlyphs).mockResolvedValueOnce('M0 0L5 10').mockRejectedValueOnce(new Error('Missing font'));

  const open = await read();

  expect(closedContours(open.outlines)).toHaveLength(0);
  expect(open.engraving).toBeDefined();

  const missing = await read();

  expect(missing.outlines).toHaveLength(0);
  expect(await markup(missing.engraving!)).toContain('<textPath');
});

it('propagates cancellation during font resolution', async () => {
  makeStroke();

  const controller = new AbortController();

  jest.mocked(previewGlyphs).mockImplementation(async () => {
    controller.abort();
    throw controller.signal.reason;
  });
  await expect(snapshot(controller.signal)).rejects.toHaveProperty('name', 'AbortError');
});
