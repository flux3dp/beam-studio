import getClipperLib from '@core/helpers/clipper/getClipperLib';
import type { IPoint } from '@core/interfaces/ISVGCanvas';

import { bounds, transformPoint } from './placement';
import { strokeEnvelope } from './strokeEnvelope';

const point = (x: number, y: number) => ({ x, y });
const integer = ({ x, y }: IPoint) => ({ X: Math.round(x * 1e5), Y: Math.round(y * 1e5) });
const contains = (ring: IPoint[], p: IPoint) =>
  getClipperLib().Clipper.PointInPolygon(integer(p), ring.map(integer)) !== 0;

test('reserves 1 mm for dots, zero-length segments and thin horizontal or vertical strokes', () => {
  const a = point(20, 30);
  const dot = strokeEnvelope([[a]]);

  expect(dot).toHaveLength(4);
  expect(bounds(dot)).toEqual({ maxX: 25, maxY: 35, minX: 15, minY: 25 });
  expect(strokeEnvelope([[a, a]])).toEqual(dot);
  expect(bounds(strokeEnvelope([[a, point(90, 30)]], 1))).toEqual({ maxX: 95, maxY: 35, minX: 15, minY: 25 });
  expect(bounds(strokeEnvelope([[a, point(20, 0)]]))).toEqual({ maxX: 25, maxY: 35, minX: 15, minY: -5 });
});

test('respects a wider diagonal stroke along its normal and beyond both ends', () => {
  const line = strokeEnvelope([[point(0, 0), point(60, 80)]], 20);

  expect(line).toHaveLength(4);
  expect(contains(line, point(-6, -8))).toBe(true);
  expect(contains(line, point(66, 88))).toBe(true);
  expect(contains(line, point(22, 46))).toBe(true);
  expect(contains(line, point(38, 34))).toBe(true);
  expect(contains(line, point(39, 34))).toBe(false);
});

test('L and U strokes keep their open side and protect the joints', () => {
  const path = [point(0, 0), point(0, 80), point(80, 80), point(80, 0)];

  for (const stroke of [path.slice(0, 3), path, [path[0], ...path, ...path.toReversed()]]) {
    const ring = strokeEnvelope([stroke]);

    expect(contains(ring, point(40, 40))).toBe(false);
    expect(contains(ring, point(40, 0))).toBe(false);
    expect(contains(ring, point(-3, 84))).toBe(true);
    expect(contains(ring, point(40, 75))).toBe(true);
    expect(new Set(ring.map(({ x, y }) => [x, y].join(','))).size).toBe(ring.length);
  }
});

test('simplifies a dense semicircle while keeping the full stroke on both sides', () => {
  const arc = (i: number, r: number) => point(r * Math.cos((i * Math.PI) / 4096), r * Math.sin((i * Math.PI) / 4096));
  const ring = strokeEnvelope([Array.from({ length: 4097 }, (_, i) => arc(i, 100))]);

  expect(ring.length).toBeLessThan(512);
  expect(contains(ring, point(0, 0))).toBe(false);
  for (let i = 0; i <= 4096; i += 16) {
    expect(contains(ring, arc(i, 95))).toBe(true);
    expect(contains(ring, arc(i, 105))).toBe(true);
  }
});

test('unions crossing subpaths and conservatively covers disconnected marks in one part', () => {
  const bar = [point(-50, 0), point(50, 0)];
  const cross = strokeEnvelope([bar, [point(0, -60), point(0, 60)]]);

  expect(contains(cross, point(0, 0))).toBe(true);
  expect(contains(cross, point(30, 30))).toBe(false);

  const detached = strokeEnvelope([bar, [], [point(0, 60)]]);

  expect(contains(detached, point(-55, 0))).toBe(true);
  expect(contains(detached, point(0, 65))).toBe(true);
});

test('reserves an enclosed loop while keeping the space beside its tail available', () => {
  const stroke = [point(0, 0), point(60, 0), point(60, 60), point(0, 60), point(0, 0), point(-30, 0)];
  const ring = strokeEnvelope([stroke]);

  expect(contains(ring, point(30, 30))).toBe(true);
  expect(contains(ring, point(-30, 5))).toBe(true);
  expect(contains(ring, point(-30, 30))).toBe(false);
});

test('keeps all extrema when a detailed zigzag exceeds the offset budget', () => {
  const path = Array.from({ length: 5001 }, (_, i) => point(i, i % 2 ? 0 : 20));
  const ring = strokeEnvelope([path]);

  expect(ring.length).toBeLessThanOrEqual(2048);
  expect(bounds(ring)).toEqual({ maxX: 5005, maxY: 25, minX: -5, minY: -5 });
});

test('the envelope follows quarter turns and translations, including fractional offsets', () => {
  const path = [point(4.25, 0), point(66, 0), point(75, -37), point(-23, -52)];
  const outline = strokeEnvelope([path]);

  for (const rotation of [90, 180, 270]) {
    const move = (p: IPoint) => transformPoint(p, { id: 0, rotation, x: 183.45678, y: -33.67891 });
    const moved = strokeEnvelope([path.map(move)]);

    expect(moved).toHaveLength(outline.length);
    for (const { x, y } of outline.map(move)) {
      expect(moved.some((p) => Math.hypot(p.x - x, p.y - y) < 0.001)).toBe(true);
    }
  }
});

test('rejects missing or non-finite strokes before offsetting', () => {
  expect(() => strokeEnvelope([[]])).toThrow();
  expect(() => strokeEnvelope([[point(1, Number.NaN)]])).toThrow();
});
