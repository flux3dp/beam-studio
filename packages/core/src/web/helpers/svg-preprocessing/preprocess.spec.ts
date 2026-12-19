import { divide } from './client';
import type { TextPlacement } from './editableText';
import { preprocessSvg } from './preprocess';

jest.mock('./client', () => ({ divide: jest.fn() }));

const part = { name: 'colors', svg: '<svg/>' };
const success = { height: 20, ok: true as const, parts: [part], shapeCount: 1, width: 10 };
const resolve = jest.fn();

beforeEach(() => jest.resetAllMocks());

it.each([
  ['Artwork', ['A', 'Artwork']],
  ['nolayer', ['nolayer', 'A']],
] as const)('matches the stacking order for the root layer %s', async (name, expected) => {
  jest.mocked(divide).mockResolvedValue({
    ...success,
    parts: [
      { ...part, name },
      { ...part, name: 'A' },
    ],
  });

  const result = await preprocessSvg('<svg/>', true, resolve);

  expect(result.engine === 'wasm' && Object.keys(result.parts)).toEqual(expected);
});

it('maps the returned vector and transparent image offsets to the original importer contract', async () => {
  const bitmap = { offset: [2.75, -1.25] as [number, number], pngBase64: 'iVBORw0KGgo=' };

  jest.mocked(divide).mockResolvedValue({ ...success, bitmap });

  const result = await preprocessSvg('<svg/>', false, resolve);

  expect(result.engine).toBe('wasm');

  if (result.engine === 'wasm') {
    expect(result.parts.colors.type).toBe('image/svg+xml');
    expect(result.parts.bitmap.type).toBe('image/png');
    expect(result.parts.bitmapOffset).toEqual(bitmap.offset);
  }

  expect(resolve).not.toHaveBeenCalled();
});

it.each(['bitmap', '__proto__', 'colors', 'constructor', '', 'bitmapOffset'])(
  'rejects the complete result for duplicate or reserved layers (%s)',
  async (name) => {
    jest.mocked(divide).mockResolvedValue({ ...success, parts: [part, { ...part, name }] });
    await expect(preprocessSvg('<svg/>', true, resolve)).resolves.toEqual({
      engine: 'fallback',
      reason: 'invalid-layer-name',
    });
  },
);

it('rejects missing fonts without submitting partially outlined XML', async () => {
  const xml = '<svg xmlns="http://www.w3.org/2000/svg"><text font-family="Unavailable">Hi</text></svg>';

  expect(await preprocessSvg(xml, false, resolve)).toEqual({ engine: 'fallback', reason: 'text-font' });
  expect(resolve).toHaveBeenCalledWith('Unavailable', 400, false);
  expect(divide).not.toHaveBeenCalled();
});

it('allows large normalized images up to the import limit and skips clearly oversized documents', async () => {
  const prefix = '<svg><image href="data:image/jpeg;base64,';
  const suffix = '"/></svg>';
  const xml = prefix.padEnd(32 * 1024 * 1024 - suffix.length, 'A') + suffix;

  jest.mocked(divide).mockResolvedValue(success);
  expect((await preprocessSvg(xml, false, resolve)).engine).toBe('wasm');
  expect(await preprocessSvg(xml + ' ', false, resolve)).toEqual({ engine: 'fallback', reason: 'input-size' });
  expect(divide).toHaveBeenCalledTimes(1);
});

it('does not fetch external styles', async () => {
  const xml = '<svg xmlns="http://www.w3.org/2000/svg"><style>@import "remote.css"</style></svg>';

  expect(await preprocessSvg(xml, false, resolve)).toEqual({ engine: 'fallback', reason: 'css-at-rule' });
  expect(divide).not.toHaveBeenCalled();
});

it('turns a failed worker into an explicit compatibility result', async () => {
  jest.mocked(divide).mockRejectedValue(new Error('cannot load'));
  expect(await preprocessSvg('<svg/>', true, resolve)).toEqual({ engine: 'fallback', reason: 'cannot load' });
});

it('distinguishes a blank document from missing geometry and malformed results', async () => {
  jest.mocked(divide).mockResolvedValue({ ...success, shapeCount: 0 });
  expect(await preprocessSvg('<svg><!-- empty frame --></svg>', true, resolve)).toMatchObject({
    empty: true,
    engine: 'wasm',
  });
  expect(await preprocessSvg('<svg><rect width="10" height="8"/></svg>', true, resolve)).toEqual({
    engine: 'fallback',
    reason: 'empty',
  });
  jest.mocked(divide).mockResolvedValue({ ...success, parts: [], shapeCount: 0 });
  expect(await preprocessSvg('<svg/>', true, resolve)).toEqual({ engine: 'fallback', reason: 'invalid-parts' });
});

it.each([
  '<text baseline-shift="20">beam</text>',
  '<text font-variant="small-caps">beam</text>',
  '<text text-decoration="line-through">beam</text>',
  '<g text-decoration="underline"><text text-decoration="none">beam</text></g>',
  '<text><tspan text-decoration-line="overline">beam</tspan></text>',
  '<text style="text-decoration:underline">beam</text>',
  '<style>.mark {text-decoration:line-through}</style><text class="mark">beam</text>',
])('routes the entire file to compatibility mode for unsupported text layout %s', async (content) => {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/>${content}</svg>`;

  expect(await preprocessSvg(xml, false, resolve)).toMatchObject({ engine: 'fallback' });
  expect(resolve).not.toHaveBeenCalled();
  expect(divide).not.toHaveBeenCalled();
});

it('preserves the high bytes of a large encoded PNG payload', async () => {
  const prefix = atob('iVBORw0KGgo=');
  const data = prefix + '\x00\x7F\x80\xFF'.repeat(65536);
  const bitmap = { offset: [0, 0] as [number, number], pngBase64: btoa(data) };

  jest.mocked(divide).mockResolvedValue({ ...success, bitmap });

  const result = await preprocessSvg('<svg/>', false, resolve);

  if (result.engine !== 'wasm') throw new Error(result.reason);

  const reader = new FileReader();
  const bytes = await new Promise<ArrayBuffer>((resolveRead, reject) => {
    reader.onload = () => resolveRead(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(result.parts.bitmap);
  });

  expect(bytes.byteLength).toBe(data.length);
  expect(new Uint8Array(bytes).slice(-4)).toEqual(new Uint8Array([0, 127, 128, 255]));
});

it('falls back on an invalid bitmap even if vectors are available', async () => {
  const bitmap = { offset: [0, 0] as [number, number], pngBase64: 'iVBORw0KGgo$' };

  jest.mocked(divide).mockResolvedValue({ ...success, bitmap });
  await expect(preprocessSvg('<svg/>', false, resolve)).resolves.toMatchObject({ engine: 'fallback' });
});

it('reports a blank percentage-only page without sending a real drawing down the same path', async () => {
  const page = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${body}</svg>`;

  jest.mocked(divide).mockResolvedValue({ ok: false, reason: 'viewport' });
  expect(await preprocessSvg(page('<title>Blank</title><g/>'), false, resolve)).toMatchObject({
    empty: true,
    engine: 'wasm',
  });
  expect(await preprocessSvg(page('<rect width="8" height="8"/>'), false, resolve)).toEqual({
    engine: 'fallback',
    reason: 'viewport',
  });
});

it('keeps labels in the correct part without resolving fonts and refuses invalid placements', async () => {
  const xml = '<svg xmlns="http://www.w3.org/2000/svg"><text x="7" y="4">A</text></svg>';
  const label: TextPlacement = {
    anchor: 'start',
    decoration: 'underline overline',
    family: 'Arial',
    fill: 'rgb(0%, 0%, 0%)',
    fillOpacity: 1,
    italic: false,
    lineSpacing: 1,
    matrix: [2, 0, 0, 2, 0, 0],
    opacity: 1,
    size: 16,
    spacing: 0,
    stroke: 'none',
    strokeOpacity: 1,
    strokeWidth: 1,
    value: 'A',
    weight: 400,
    x: 7,
    y: 4,
  };

  jest.mocked(divide).mockResolvedValue({ ...success, parts: [{ ...part, texts: [label] }] });

  const result = await preprocessSvg(xml, false, resolve, true);

  expect(resolve).not.toHaveBeenCalled();
  expect(divide).toHaveBeenCalledWith(expect.stringContaining('<text'), false, true, 'plain');
  expect(result.engine === 'wasm' && result.parts.colors.texts).toEqual([label]);
  for (const index of [0, -1, 2.1, 60000]) {
    const invalid = { ...label, guide: { d: 'M0 0L1 2', index, offset: 0, percent: false } };

    jest.mocked(divide).mockResolvedValue({ ...success, parts: [{ ...part, texts: [invalid] }] });
    expect(await preprocessSvg(xml, false, resolve, true)).toEqual({ engine: 'fallback', reason: 'invalid-text' });
  }

  for (const invalid of [
    { size: Number.NaN },
    { decoration: 'underline url(#paint)' },
    { guide: { d: 'M0 0L2 2', index: -1, offset: 0, percent: false } },
  ]) {
    jest.mocked(divide).mockResolvedValue({ ...success, parts: [{ ...part, texts: [{ ...label, ...invalid }] }] });
    expect(await preprocessSvg(xml, false, resolve, true)).toEqual({ engine: 'fallback', reason: 'invalid-text' });
  }
});

it('retries composited instances locally with outlines before considering a backend', async () => {
  jest.mocked(divide).mockResolvedValueOnce({ ok: false, reason: 'text-composition' }).mockResolvedValueOnce(success);
  expect((await preprocessSvg('<svg/>', true, resolve, true)).engine).toBe('wasm');
  expect(divide).toHaveBeenLastCalledWith('<svg/>', true, false, 'plain');
});

it('forwards local page and geometry warnings even when the only contour is unusable', async () => {
  const xml = '<svg><path d="L4 8"/></svg>';

  jest.mocked(divide).mockResolvedValue({ ...success, estimatedViewport: true, incompleteGeometry: true });
  expect(await preprocessSvg(xml, false, resolve, true)).toMatchObject({
    engine: 'wasm',
    estimatedViewport: true,
    incompleteGeometry: true,
  });
  jest
    .mocked(divide)
    .mockResolvedValue({ ...success, estimatedViewport: true, incompleteGeometry: true, shapeCount: 0 });
  expect(await preprocessSvg(xml, false, resolve, true)).toEqual({
    empty: true,
    engine: 'wasm',
    incompleteGeometry: true,
    parts: expect.anything(),
  });
});

it.each(['underline', 'line-through overline', 'underline overline line-through'])(
  'keeps solid text decoration %s editable',
  async (decoration) => {
    jest.mocked(divide).mockResolvedValue(success);

    const xml = '<svg xmlns="http://www.w3.org/2000/svg"><text text-decoration="' + decoration + '">Hi</text></svg>';

    expect(await preprocessSvg(xml, false, resolve, true)).toMatchObject({ engine: 'wasm' });
    expect(divide).toHaveBeenCalledWith(
      expect.stringContaining('text-decoration="' + decoration + '"'),
      false,
      true,
      'plain',
    );
  },
);

it('keeps source identities through the local outline retry and marks only requested results', async () => {
  const response = { ...success, parts: [{ ...part, svg: '<svg><path data-source-groups="2"/></svg>' }] };

  jest.mocked(divide).mockResolvedValueOnce({ ok: false, reason: 'text-composition' }).mockResolvedValue(response);

  const result = await preprocessSvg('<svg/>', false, resolve, true, 'grouped');

  expect(divide).toHaveBeenNthCalledWith(1, '<svg/>', false, true, 'grouped');
  expect(divide).toHaveBeenNthCalledWith(2, '<svg/>', false, false, 'grouped');
  expect(result.engine === 'wasm' && result.parts.colors.grouped).toBe(true);

  const plain = await preprocessSvg('<svg/>', false, resolve, true);

  expect(plain.engine === 'wasm' && plain.parts.colors.grouped).toBeUndefined();
});

it('retains the source order of integer layer names independently of object enumeration', async () => {
  const names = ['nolayer', '13', '2', '1'];

  jest.mocked(divide).mockResolvedValue({ ...success, parts: names.map((name) => ({ ...part, name })) });

  const result = await preprocessSvg('<svg/>', true, resolve);

  expect(result.engine === 'wasm' && names.map((name) => result.parts[name].layerOrder)).toEqual([0, 1, 2, 3]);
});

it('preserves the wireframe request when retrying with outlined text', async () => {
  jest.mocked(divide).mockResolvedValueOnce({ ok: false, reason: 'text-composition' }).mockResolvedValue(success);
  await preprocessSvg('<svg/>', false, resolve, true, 'wireframe');

  expect(divide).toHaveBeenNthCalledWith(1, '<svg/>', false, true, 'wireframe');
  expect(divide).toHaveBeenNthCalledWith(2, '<svg/>', false, false, 'wireframe');
});
