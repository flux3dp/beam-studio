import { divide } from './client';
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
