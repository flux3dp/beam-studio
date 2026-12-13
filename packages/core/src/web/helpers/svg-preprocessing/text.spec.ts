import type { Font } from 'fontkit';
import { SVGPathData } from 'svg-pathdata';

import { divide } from './client';
import type * as LocalGlyphs from './localGlyphs';
import { preprocessSvg } from './preprocess';
import { outlineText } from './text';

jest.mock('./client', () => ({ divide: jest.fn() }));

const mockTerminate = jest.fn();
const mockWorker = jest.fn();
const mockCreateWorker = () => ({
  onmessage: null as ((event: { data: { d: string } }) => void) | null,
  postMessage(image: ImageData) {
    const { traceGlyph } = jest.requireActual('./traceGlyph');

    this.onmessage?.({ data: { d: traceGlyph(image) } });
  },
  terminate: mockTerminate,
});

jest.mock('./createGlyphWorker', () => ({
  createGlyphWorker: () => {
    mockWorker();

    return mockCreateWorker();
  },
}));

// The Jest CJS environment cannot run a dynamic import. Exercise the same renderer through require.
jest.mock('./loadLocalGlyphs', () => ({
  loadLocalGlyphs: () => jest.requireActual<typeof LocalGlyphs>('./localGlyphs').createLocalGlyphs(),
}));

const svg = (text: string) => `<svg xmlns="http://www.w3.org/2000/svg">${text}</svg>`;
const parse = (source: string) => new DOMParser().parseFromString(source, 'image/svg+xml');
const resolve = jest.fn();
const rendered = jest.fn();
const savedCanvas = Object.getOwnPropertyDescriptor(globalThis, 'OffscreenCanvas');

// A synthetic hollow glyph. The fake surface supplies deterministic pixels and metrics only.
// The real trace and placement code runs in jsdom, with no font installed or network access.
class Surface {
  constructor(
    public width: number,
    public height: number,
  ) {}

  getContext() {
    let current = '';

    return {
      canvas: this,
      clearRect: jest.fn(),
      fillText: (value: string) => {
        current = value;
        rendered(value);
      },
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4);

        for (let y = 12; y < 20; y++) {
          for (let x = 12; x < 18; x++) {
            // The missing glyph and X render as a solid block. Y is entirely blank.
            const hole = !['X', '\u{10FFFF}'].includes(current) && x >= 14 && x < 16 && y >= 14 && y < 18;

            if (current !== 'Y' && !hole) data[4 * (width * y + x) + 3] = 255;
          }
        }

        if (current === 'Z') data[3] = 255;

        return { data, height, width };
      },
      measureText: (s: string) => ({
        actualBoundingBoxAscent: 8,
        actualBoundingBoxDescent: 0,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 6,
        width: s.length * 10,
      }),
      resetTransform: jest.fn(),
      setTransform: jest.fn(),
    };
  }
}

beforeEach(() => {
  jest.resetAllMocks();
  Object.defineProperty(globalThis, 'OffscreenCanvas', { configurable: true, value: Surface });
  jest.mocked(divide).mockResolvedValue({
    height: 30,
    ok: true,
    parts: [{ name: 'colors', svg: '<svg/>' }],
    shapeCount: 1,
    width: 40,
  });
});

afterEach(() => {
  if (savedCanvas) Object.defineProperty(globalThis, 'OffscreenCanvas', savedCanvas);
  else Reflect.deleteProperty(globalThis, 'OffscreenCanvas');
});

test('keeps inherited preserved spacing, paint, counters and matrix, caching repeated outlines per file', async () => {
  const source = svg(`<g xml:space="preserve"><text transform="translate(2 3)" fill="#234" x="10" y="100"
    font-family="'Local Face'" font-size="224">  A  <tspan dx="2" fill="#931"> A</tspan></text></g>`);

  expect(await preprocessSvg(source, false, resolve)).toMatchObject({ engine: 'wasm', tracedText: true });
  expect(resolve).toHaveBeenCalledWith('Local Face', 400, false);
  expect(rendered.mock.calls.map(([char]) => char)).toEqual(['\u{10FFFF}', 'A']);

  const doc = parse(jest.mocked(divide).mock.calls[0][0]);
  const paths = Array.from(doc.querySelectorAll('path'));

  expect(doc.querySelector('text,image')).toBeNull();
  expect(paths).toHaveLength(2);
  expect(paths[0].parentElement!.getAttribute('transform')).toBe('translate(2 3)');
  expect(paths[0].parentElement!.getAttribute('fill')).toBe('#234');
  expect(paths[1].getAttribute('fill')).toBe('#931');

  for (const [index, path] of paths.entries()) {
    const shape = new SVGPathData(path.getAttribute('d')!);

    expect(path.getAttribute('fill-rule')).toBe('evenodd');
    expect(shape.commands.filter(({ type }) => type === SVGPathData.CLOSE_PATH)).toHaveLength(2);
    expect(shape.getBounds().minX).toBeCloseTo(index ? 72 : 30, 0);
  }
});

test('supports an omitted family and retains both Chinese runs, including the second dx', async () => {
  const doc = parse(svg('<text font-size="224" x="3" y="12">匯入<tspan dx="2">文字</tspan></text>'));

  await expect(outlineText(doc, resolve)).resolves.toBe(true);
  expect(resolve).not.toHaveBeenCalled();
  expect(mockWorker).toHaveBeenCalledTimes(1);
  expect(mockTerminate).toHaveBeenCalledTimes(1);
  expect(rendered.mock.calls.map(([char]) => char)).toEqual(['\u{10FFFF}', '匯', '入', '文', '字']);
  expect(new SVGPathData(doc.querySelectorAll('path')[1].getAttribute('d')!).getBounds().minX).toBeCloseTo(25, 0);
});

test('positions labels using the local viewport and em size before outlining', async () => {
  const outline = async (position: string) => {
    const doc = parse(svg(`<svg viewBox="0 0 480 360"><text font-size="224" ${position}>A</text></svg>`));

    await outlineText(doc, resolve);

    return doc.querySelector('path')!.getAttribute('d')!;
  };

  expect(await outline('x="50%" y="1em"')).toEqual(await outline('x="240" y="224"'));
});

test('rotates a traced label along a local guide and applies the percentage offset', async () => {
  const doc = parse(
    svg(
      '<defs><path id="arc" d="M5 0V100"/></defs><text font-size="224"><textPath href="#arc" startOffset="10%">A</textPath></text>',
    ),
  );

  Object.assign(doc.getElementById('arc')!, {
    getPointAtLength: (s: number) => ({ x: 5, y: s }),
    getTotalLength: () => 100,
  });

  await expect(outlineText(doc, resolve)).resolves.toBe(true);

  const outline = new SVGPathData(doc.querySelector('svg > path')!.getAttribute('d')!).getBounds();

  expect(outline.minY).toBeCloseTo(10, 0);
  expect(outline.maxX).toBeCloseTo(13, 0);
});

test('uses the exact face without a tracing notice and collapses default spaces', async () => {
  const path = {
    scale: jest.fn().mockReturnThis(),
    toSVG: jest.fn(() => 'M0 0L2 1L1 2Z'),
    translate: jest.fn().mockReturnThis(),
  };
  const layout = jest.fn(() => ({
    direction: 'ltr',
    glyphs: [{ id: 1, path }],
    positions: [{ xAdvance: 500, xOffset: 0, yOffset: 0 }],
  }));

  resolve.mockResolvedValue({ layout, unitsPerEm: 1000 } as unknown as Font);

  const result = await preprocessSvg(svg('<text font-family="Known">  A   B  </text>'), false, resolve);

  expect(result.engine).toBe('wasm');
  expect(result).not.toHaveProperty('tracedText');
  expect(layout).toHaveBeenCalledWith('A B');
  expect(rendered).not.toHaveBeenCalled();
});

test('rejects a mapped non-space character without vector ink even if other glyphs have paths', async () => {
  const vector = (d: string) => ({
    scale: jest.fn().mockReturnThis(),
    toSVG: () => d,
    translate: jest.fn().mockReturnThis(),
  });
  const position = { xAdvance: 500, xOffset: 0, yOffset: 0 };

  resolve.mockResolvedValue({
    layout: () => ({
      direction: 'ltr',
      glyphs: [
        { codePoints: [65], id: 1, path: vector('M0 0L2 1L1 2Z') },
        { codePoints: [66], id: 2, path: vector('') },
      ],
      positions: [position, position],
    }),
    unitsPerEm: 1000,
  });

  const result = await preprocessSvg(svg('<text font-family="Known">AB</text>'), false, resolve);

  expect(result).toEqual({ engine: 'fallback', reason: 'text-glyph' });
  expect(divide).not.toHaveBeenCalled();
});

test.each([
  ['X', 'text-glyph'],
  ['Y', 'text-glyph'],
  ['Z', 'text-glyph-clipped'],
  ['\u{1F600}', 'text-layout'],
  ['مرحبا', 'text-layout'],
  ['A'.repeat(4097), 'text-layout'],
  ['<textPath href="#unknown">A</textPath>', 'text-reference'],
])('rejects the whole detached document on unsafe or missing outlines (case %#)', async (content, reason) => {
  const source = svg(`<text font-size="224">A</text><text font-size="224">${content}</text>`);

  await expect(preprocessSvg(source, false, resolve)).resolves.toEqual({ engine: 'fallback', reason });
  expect(divide).not.toHaveBeenCalled();
});

test('does not use a URL as a canvas font family or load an external font', async () => {
  const source = svg('<text font-family="url(https://example.org/f.woff)">A</text>');

  await expect(preprocessSvg(source, false, resolve)).resolves.toEqual({ engine: 'fallback', reason: 'text-font' });
  expect(resolve).not.toHaveBeenCalled();
  expect(rendered).not.toHaveBeenCalled();
  expect(divide).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

test('releases the tracing worker after a later glyph fails', async () => {
  const doc = parse(svg('<text font-size="224">AX</text>'));

  await expect(outlineText(doc, resolve)).rejects.toThrow('text-glyph');
  expect(mockWorker).toHaveBeenCalledTimes(1);
  expect(mockTerminate).toHaveBeenCalledTimes(1);
});

it('primes bundled artwork fonts once for offline path conversion without resolving arbitrary families', async () => {
  const doc = parse(
    svg('<g font-family="Lobster"><text>A</text><text>B</text></g><text font-family="User font">C</text>'),
  );
  const load = jest.fn();

  await expect(outlineText(doc, load, true)).resolves.toBe(false);
  expect(load).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledWith('Lobster', 400, false);
  expect(doc.querySelectorAll('text')).toHaveLength(3);
});
