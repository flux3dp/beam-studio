import fontFuncs, { getFontObj } from '@core/app/actions/beambox/font-funcs';
import { getWebFontBuffer } from '@core/app/actions/beambox/font-funcs.util';
import { previewGlyphs } from '@core/app/svgedit/text/outlineGlyphs';

import { closedContours, makeShapes } from './geometry';
import { snapshot } from './snapshot';

jest.mock('@core/app/actions/beambox/font-funcs', () => ({
  __esModule: true,
  default: { getFontOfPostscriptName: jest.fn() },
  getFontObj: jest.fn(),
}));
jest.mock('@core/app/actions/beambox/font-funcs.util', () => ({ getWebFontBuffer: jest.fn() }));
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
  jest.mocked(fontFuncs.getFontOfPostscriptName).mockReset();
  jest.mocked(getFontObj).mockReset();
  jest.mocked(getWebFontBuffer).mockReset();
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

  label.setAttribute('font-postscript', 'Cut-Regular');

  if (tag === 'tspan') label.innerHTML = '<tspan x="0" y="20">O</tspan>';

  const before = document.body.innerHTML;

  jest.mocked(previewGlyphs).mockResolvedValue('M0 0H60V20H0Z M5 5H55V15H5Z');

  const result = await read();

  expect(result.outlines).toHaveLength(1);
  expect(result.outlines[0]).toMatchObject({ matrix: [0.1, 0, 0, 0.1, 0, 0], sourceId: 'letter' });
  expect(makeShapes(closedContours(result.outlines))[0].holes).toHaveLength(1);
  expect(result.engraving).toBeUndefined();
  expect(await markup(result.texture)).not.toContain('<text');
  expect(fontFuncs.getFontOfPostscriptName).not.toHaveBeenCalled();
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

const webFace = {
  family: 'Script & Ink',
  italic: true,
  postscriptName: 'Script-BoldItalic',
  style: 'Bold Italic',
  weight: 700,
};

function webLabel() {
  const label = document.querySelector('text')!;

  label.style.cssText = 'font-family: "Script & Ink"; font-weight: 700; font-style: italic';
  label.setAttribute('font-postscript', webFace.postscriptName);
  jest.mocked(fontFuncs.getFontOfPostscriptName).mockReturnValue(webFace);
  jest.mocked(getWebFontBuffer).mockImplementation((name) => Buffer.from(name));

  return label;
}

it('embeds a delayed web face once for both the material and the engraving mask', async () => {
  const label = webLabel();
  const other = label.cloneNode(true) as SVGTextElement;

  Object.assign(other, { getBBox: label.getBBox, getCTM: label.getCTM });
  label.after(other);
  document.querySelector('.layer')!.innerHTML += '<text font-postscript="Hidden-Regular">hidden</text>';

  const before = document.body.innerHTML;
  let loaded = false;

  jest.mocked(getFontObj).mockImplementation(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    loaded = true;

    return undefined;
  });
  jest.mocked(getWebFontBuffer).mockImplementation((name) => (loaded ? Buffer.from(name) : undefined));

  const result = await read();

  expect(getFontObj).toHaveBeenCalledTimes(1);
  expect(getFontObj).toHaveBeenCalledWith(webFace);
  expect(getWebFontBuffer).toHaveBeenCalledTimes(1);

  for (const blob of [result.texture, result.engraving!]) {
    const svg = new DOMParser().parseFromString(await markup(blob), 'image/svg+xml');
    const css = svg.querySelector('style')?.textContent;

    expect(css).toContain('font-family: "Script & Ink"');
    expect(css).toContain('font-weight: 700');
    expect(css).toContain('font-style: italic');
    expect(css).toContain('data:font/ttf;base64,' + Buffer.from(webFace.postscriptName).toString('base64'));
    expect(svg.querySelector('text')?.style.fontStyle).toBe('italic');
    expect(svg.querySelectorAll('textPath')).toHaveLength(2);
  }
  expect(document.body.innerHTML).toBe(before);
});

it('refreshes the selected face when reopening a print-only preview', async () => {
  const label = webLabel();

  label.parentElement!.setAttribute('data-module', '5');

  const first = await read();

  expect(await markup(first.texture)).toContain('Script &amp; Ink');
  expect(first.engraving).toBeUndefined();

  const next = { ...webFace, family: 'New Face', postscriptName: 'NewFace-BoldItalic' };

  label.style.fontFamily = next.family;
  label.setAttribute('font-postscript', next.postscriptName);
  jest.mocked(fontFuncs.getFontOfPostscriptName).mockReturnValue(next);

  const second = await markup((await read()).texture);

  expect(second).toContain('font-family: "New Face"');
  expect(second).not.toContain('Script');
});

it('keeps available web faces in referenced art beside installed, missing and unavailable faces', async () => {
  const label = webLabel();

  label.setAttribute('font-postscript', 'Unknown');

  const root = document.querySelector('svg')!;

  root.insertAdjacentHTML(
    'afterbegin',
    `<defs><g id="badge">
    <text font-postscript="Script-BoldItalic">A</text>
    <text font-postscript="Local">B</text>
    <text font-postscript="Offline">C</text>
  </g></defs>`,
  );
  label.insertAdjacentHTML('afterend', '<use href="#badge"/>');
  Object.assign(document.querySelector('use')!, { getBBox: label.getBBox, getCTM: label.getCTM });
  jest.mocked(fontFuncs.getFontOfPostscriptName).mockImplementation((name) => {
    if (name === 'Local') return { ...webFace, monospace: false, path: 'local', postscriptName: name, width: 5 };

    if (name === 'Unknown') return { ...webFace, postscriptName: 'StandIn' };

    return { ...webFace, postscriptName: name };
  });
  jest.mocked(getWebFontBuffer).mockImplementation((name) => (name === 'Offline' ? undefined : Buffer.from(name)));

  const result = await read();
  const xml = await markup(result.texture);

  expect(xml.match(/@font-face/g)).toHaveLength(1);
  expect(xml).toContain(Buffer.from(webFace.postscriptName).toString('base64'));
  expect(xml).toContain('<textPath');
  expect(result.outlines).toHaveLength(0);
  expect(getFontObj).toHaveBeenCalledTimes(2);
});

it('discards a snapshot cancelled during a shared font download', async () => {
  webLabel();

  const controller = new AbortController();

  jest.mocked(getFontObj).mockImplementation(async () => {
    controller.abort();

    return undefined;
  });
  await expect(snapshot(controller.signal)).rejects.toHaveProperty('name', 'AbortError');
  expect(getWebFontBuffer).not.toHaveBeenCalled();
});

it('keeps rotary outlines on the texture and in the relief mask without cutting a solid', async () => {
  makeStroke();

  const result = await snapshot(new AbortController().signal, 'rotary');

  expect(result.outlines).toEqual([]);
  expect(previewGlyphs).not.toHaveBeenCalled();
  expect(await markup(result.engraving!)).toContain('<text');
  expect(result.textureBox.width).toBeGreaterThan(result.artwork.width);
});

it.each([
  [42, 496],
  [24, 152],
  [1000, 1000],
  [8, 99000],
])('uses a bounded shared raster grid for %d × %d ring artwork without resizing the design', async (width, height) => {
  const label = makeStroke();

  Object.assign(label, { getBBox: () => ({ height, width, x: 0, y: 0 }) });

  const signal = new AbortController().signal;
  const ring = await snapshot(signal, 'ring');
  const ordinary = await snapshot(signal, 'rotary');
  const size = async (blob: Blob) => {
    const svg = new DOMParser().parseFromString(await markup(blob), 'image/svg+xml').documentElement;

    return [Number(svg.getAttribute('width')), Number(svg.getAttribute('height'))];
  };
  const [w, h] = await size(ring.texture);

  expect(ring.textureBox).toEqual(ordinary.textureBox);
  expect(ring.artwork).toEqual(ordinary.artwork);
  expect(await size(ring.engraving!)).toEqual([w, h]);
  expect(Math.max(w, h)).toBeLessThanOrEqual(4096);
  expect(Math.min(w, h)).toBeGreaterThan(0);
  expect(w * h).toBeLessThanOrEqual(2400000);

  if (width === 42) {
    expect([w, h]).toEqual([377, 4096]);
    expect(await size(ordinary.texture)).toEqual([184, 2000]);
    expect(await size(ordinary.engraving!)).toEqual([37, 400]);
  }
});

function placeSymbol(content: string, placements = '<use id="tag" x="-20" y="30" xlink:href="#display"/>') {
  const label = document.querySelector('text')!;
  const layer = label.parentElement!;

  layer.insertAdjacentHTML(
    'beforebegin',
    `<defs>
      <symbol id="display" data-origin-symbol="original"><image href="blob:screen-only"/></symbol>
      <symbol id="original" data-image-symbol="display"><g fill="none" stroke="red">${content}</g></symbol>
    </defs>`,
  );
  label.insertAdjacentHTML('afterend', placements);
  for (const use of layer.querySelectorAll('use')) {
    Object.assign(use, { getBBox: label.getBBox, getCTM: label.getCTM });
  }
  label.remove();

  return layer;
}

const tagPaths = '<path d="M20 0h60v60h-60Z"/><circle cx="50" cy="10" r="3"/>';

it('builds each placed SVG from its original contours without engraving the cached bitmap', async () => {
  placeSymbol(
    tagPaths + '<g display="none"><rect width="500" height="500"/></g>',
    '<use id="left" x="-20" y="30" xlink:href="#display"/><use id="right" x="80" y="30" href="#display"/>',
  );

  const before = document.body.innerHTML;
  const result = await read();

  expect(result.outlines).toHaveLength(4);
  expect(result.outlines[0]).toMatchObject({ matrix: [0.1, 0, 0, 0.1, -2, 3], sourceId: 'left' });
  expect(result.outlines[2]).toMatchObject({ matrix: [0.1, 0, 0, 0.1, 8, 3], sourceId: 'right' });
  expect(makeShapes(closedContours(result.outlines)).map((piece) => piece.holes.length)).toEqual([1, 1]);
  expect(result.engraving).toBeUndefined();

  const texture = await markup(result.texture);

  expect(texture.match(/href="#original"/g)).toHaveLength(2);
  expect(texture).not.toContain('blob:screen-only');
  expect(document.body.innerHTML).toBe(before);
});

it('keeps surface artwork in a mixed symbol without copying its cut lines into relief', async () => {
  placeSymbol(tagPaths + '<rect width="10" height="5" fill="#333"/><path d="M30 15h22" stroke-dasharray="4 2"/>');

  const result = await read();
  const mask = new DOMParser().parseFromString(await markup(result.engraving!), 'image/svg+xml');

  expect(result.outlines).toHaveLength(2);
  expect(mask.querySelector('svg > rect')).not.toBeNull();
  expect(mask.querySelector('svg > path')?.getAttribute('d')).toBe('M30 15h22');
  expect(mask.querySelector('svg > use, svg > circle')).toBeNull();
});

it.each(['score', 'engraving', 'print', 'bitmap', 'rotary'])('does not cut a %s symbol', async (kind) => {
  const layer = placeSymbol(tagPaths);

  if (kind === 'score') layer.setAttribute('data-template-score', '1');

  if (kind === 'engraving') layer.setAttribute('data-configName', 'wood_engraving');

  if (kind === 'print') layer.setAttribute('data-module', '5');

  if (kind === 'bitmap') layer.querySelector('use')!.setAttribute('data-bitmap', '1');

  const result = await snapshot(new AbortController().signal, kind === 'rotary' ? 'rotary' : 'flat');

  expect(result.outlines).toEqual([]);
  expect(!!result.engraving).toBe(kind !== 'print');
});

it('shows visible zero-pass UV artwork only as ink, leaving other inactive layers out', async () => {
  const layer = placeSymbol(tagPaths);

  layer.setAttribute('data-module', '-1');
  layer.setAttribute('data-repeat', '0');

  const result = await read();

  expect(result.outlines).toEqual([]);
  expect(result.engraving).toBeUndefined();
  expect(result.printing).toBe(true);
  expect(await markup(result.texture)).toContain('href="#original"');
  await expect(snapshot(new AbortController().signal, 'rotary')).rejects.toThrow('Missing artwork');

  layer.setAttribute('data-pnc-hidden', '1');
  await expect(read()).rejects.toThrow('Missing artwork');
  layer.removeAttribute('data-pnc-hidden');
  layer.setAttribute('data-module', '15');
  await expect(read()).rejects.toThrow('Missing artwork');
  layer.setAttribute('data-repeat', '1');
  layer.setAttribute('data-strength', '0');
  await expect(read()).rejects.toThrow('Missing artwork');
});
