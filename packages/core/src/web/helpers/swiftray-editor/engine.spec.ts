import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { vertexList } from '@core/app/svgedit/vertexCorners/utils/geometry';
import grayscale from '@core/helpers/grayscale';

import { type Engine, loadEngine, type Matrix } from './engine';
import { simplifyPath } from './path';

let engine: Engine;
const identity: Matrix = [1, 0, 0, 1, 0, 0];
const preview = (source: string, strength = 1, matrix = identity) => {
  const value = simplifyPath(engine, { matrix, source, strength, type: 'path' });

  if (typeof value === 'string') throw new Error(value);

  return value;
};

beforeAll(async () => {
  const bytes = readFileSync(resolve(__dirname, '../../assets/assets/swiftray-editor/swiftray-editor.wasm'));

  engine = await loadEngine(Uint8Array.from(bytes).buffer);
});

it('fits many cubic contours while preserving winding, the seam, tangent and tiny holes', () => {
  const ring = 'M0 0' + 'c1 0 2 0 3 0'.repeat(16) + 'v20h-48z';
  const hole = 'M3 3v1h1v-1z';
  const source = (ring + hole).repeat(1200);
  const { after, before, d } = preview(source);

  expect(before).toBe(1200 * 23);
  expect(after).toBe(1200 * 8);
  expect(vertexList(d)).toHaveLength(after);
  expect(d).toBe('M0 0C16 0 32 0 48 0L48 20L0 20L0 0ZM3 3L3 4L4 4L4 3L3 3Z'.repeat(1200));
});

it('handles a dense open cubic parabola and retains curved geometry with exact endpoints', () => {
  const path = Array.from({ length: 64 }, (_, i) => {
    const x = i + 1;

    return (
      'C' + [i + 1 / 3, (i * i + (2 * i) / 3) / 64, x - 1 / 3, (x * x - (2 * x) / 3) / 64, x, (x * x) / 64].join(' ')
    );
  });
  const { after, before, d } = preview('M0 0' + path.join(''));

  expect(before).toBe(65);
  expect(after).toBeLessThan(10);
  expect(d).toMatch(/^M0 0C.* 64 64$/);
  expect(d).not.toMatch(/[LZ]/);
});

it('preserves mixed isolated curves, subpath order, closure and noninteger anchors', () => {
  const head = 'M0 0C0.1234 5 10 5 10.1234 0';
  const tail = 'Q194.1234 4.4567 210 0A4.9876 5.6789 30 0 1 220.1234 0L225.6789 0Q230.1234 10.4567 240 0';
  const source = head + 'L12 0L13 0L191.2345 0' + tail + 'Zm4 1l1 0h1';
  const result = preview(source);

  expect(result.d).toBe(head + 'L191.2345 0' + tail + 'L0 0ZM4 1L6 1');
  expect(vertexList(source)).toHaveLength(result.before);
  expect(vertexList(result.d)).toHaveLength(result.after);
});

it('keeps an empty arc from making a valid closed path unavailable', () => {
  const result = preview('M0 0h1h1h1A10 10 0 0 1 3 0V5H0Z');

  expect(result.d).toBe('M0 0L3 0A10 10 0 0 1 3 0L3 5L0 5L0 0Z');
});

it('keeps turns, reversals and exact local anchors and transforms only the padded bounds', () => {
  const result = preview('M0 0h10h20h-10v5v10', 3, [0, 1, -1, 0, 20, 40]);

  expect(result.d).toBe('M0 0L30 0L20 0L20 15');
  expect(result.box).toEqual({ height: 32.7, width: 17.7, x: 3.6500000000000004, y: 38.65 });
});

it('treats the current point after Z as the start of an implicit subpath', () => {
  const source = 'M1 2h4v4H1Zl1 0l1 0l1 0';
  const result = preview(source);

  expect(result.d).toBe('M1 2L5 2L5 6L1 6L1 2ZM1 2L4 2');
  expect(vertexList(source)).toHaveLength(result.before);
  expect(vertexList(result.d)).toHaveLength(result.after);
});

it('returns the untouched original when a path cannot be reduced', () => {
  const source = 'm2 2 h1 v1 h-1 z m2 2 q5 4 10 0 t10 0';

  expect(preview(source)).toMatchObject({ after: 7, before: 7, d: source });
});

it.each(['', 'M0 0L', 'M0 0L1e999 5', 'M0 0', 'M1 2C1e999 4 5 6 7 8'])(
  'rejects malformed or degenerate data %s',
  (source) => {
    expect(() => preview(source)).toThrow('unavailable');
  },
);

it('bounds command count during parsing', () => {
  expect(() => preview('M0 0' + 'Z'.repeat(500_000))).toThrow('too_large');
});

it('handles streams larger than the old length and count limits without recursing over the entire path', () => {
  const result = preview('M0 0' + 'l1 0'.repeat(130_000));

  expect(result.before).toBe(130001);
  expect(result.after).toBeLessThan(1100);
  expect(result.d).toMatch(/L130000 0$/);
});

it('applies the table to native BGRA bytes and converts the result to RGBA without changing alpha', () => {
  const pixels = new Uint8Array(engine.memory.buffer, engine.rgbaInput(), 8);
  const table = Uint8Array.from({ length: 256 }, (_, i) => Math.round((i * 55) / 255));

  pixels.set([10, 0, 255, 255, 77, 77, 77, 250]);
  new Uint8Array(engine.memory.buffer, engine.colorTable(), 256).set(table);
  expect(engine.editPixels(2, 0, 1)).toBe(5);
  expect([...pixels]).toEqual([55, 0, 2, 255, 17, 17, 17, 250]);
});

it.each([0, 1, 127, 128, 254, 255, 256])(
  'matches editor grayscale at threshold %d for alpha and LUT edge cases',
  (threshold) => {
    const bytes = Uint8Array.from({ length: 4096 }, (_, i) => (i * i + 79 * i + Math.floor(i / 4)) % 256);
    const pixels = new Uint8Array(engine.memory.buffer, engine.rgbaInput(), bytes.length);
    const table = Uint8Array.from({ length: 256 }, (_, i) => Math.floor(i / 2));

    new Uint8Array(engine.memory.buffer, engine.colorTable(), 256).set(table);

    for (const invert of [0, 1]) {
      const expected = bytes.map((b, i) => (i % 4 === 3 ? b : invert ? 255 - b : table[b]));

      for (const shading of [0, 1]) {
        pixels.set(bytes);

        const flags = engine.editPixels(bytes.length / 4, invert, 0);
        const display = grayscale(expected, { is_shading: !!shading, threshold });

        expect(Buffer.from(pixels).equals(expected)).toBe(true);
        expect(flags).toBe(7);

        const visible = engine.grayscalePixels(bytes.length / 4, shading, threshold);

        expect(Buffer.from(pixels).equals(display)).toBe(true);
        expect(Boolean(visible)).toBe(display.some((b, i) => i % 4 === 3 && b > 0));
      }
    }
  },
);
