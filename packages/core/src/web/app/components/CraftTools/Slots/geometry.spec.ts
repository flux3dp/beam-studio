import { SVGPathData as SVG } from 'svg-pathdata';

import type { Piece } from '../types';

import { resize, scan, type Settings, stationaryEdges } from './geometry';

const slot = 'M10 10H20V13H23V10H40V40H10Z';
const tab = 'M10 10H20V7H30V10H40V40H10Z';
const hole = 'M20 20H23V30H20Z';
const bed = { height: 100, width: 100 };
const defaults = { depth: true, original: 3, slot: 4.2, tab: true, target: 4, tolerance: 0.1, width: true };
const inspect = (d: string) => scan([{ d, id: 'part' } as Piece]);
const adjust = (d: string, options: Partial<Settings> = {}) =>
  resize(inspect(d), { ...defaults, ...options }, new Set(), bed);

it('moves the bottom of an open slot and widens both sides about the center', () => {
  const { changes, highlights, issue } = adjust(slot);

  expect(issue).toBeNull();
  expect(highlights).toHaveLength(1);
  expect(changes.part).toBe('M10 10L19.4 10L19.4 14L23.6 14L23.6 10L40 10L40 40L10 40z');
});

it('retains a curved boundary and adjusts only the rectangular cutout of a compound path', () => {
  const outer = 'M10 10C14 8 36 8 40 10V40H10Z';
  const { changes, issue } = adjust(outer + hole);

  expect(issue).toBeNull();
  expect(changes.part).toBe('M10 10C14 8 36 8 40 10L40 40L10 40zM19.4 20L23.6 20L23.6 30L19.4 30z');
});

it('moves a tab face with either winding, even across explicit closure', () => {
  expect(adjust(tab).changes.part).toContain('L20 6L30 6');

  const reversed = 'M30 7H20V10H10V40H40V10H30V7Z';
  const { changes, issue } = adjust(reversed);

  expect(issue).toBeNull();
  expect(changes.part).toBe('M30 6L20 6L20 10L10 10L10 40L40 40L40 10L30 10L30 6z');
  expect(adjust(reversed, { tab: false }).changes).toEqual({});
});

it('works in the rotated local basis and includes the tolerance boundary', () => {
  const path = new SVG(slot.replace('H23', 'H23.1'))
    .normalizeHVZ(false)
    .rotate(Math.PI / 4)
    .translate(40, 0)
    .encode();
  const { changes, issue } = adjust(path, { depth: false });

  expect(issue).toBeNull();
  expect(inspect(changes.part)[0].features[0].width).toBeCloseTo(4.2);
  expect(adjust(path, { depth: false, tolerance: 0.09 }).changes).toEqual({});
});

it('supports independent slot depth, with shared walls adjusted only once', () => {
  const fingers = 'M10 10H15V13H20V10H25V13H30V10H40V40H10Z';
  const { changes, issue, shared } = adjust(fingers);

  expect(issue).toBeNull();
  expect(shared).toBe(1);
  expect(changes.part).toContain('L15 14L20 14L20 10L25 10L25 14L30 14');
  expect(adjust(fingers, { depth: false }).changes.part).toContain('L20 9L25 9');
});

it('does not mutate the source between edits and respects excluded joints', () => {
  const source = inspect(slot + hole);
  const first = resize(source, defaults, new Set(), bed);
  const second = resize(source, defaults, new Set([first.highlights[0].feature.id]), bed);

  expect(second.changes.part).toContain('L20 10L20 13L23 13L23 10');
  expect(resize(source, defaults, new Set(), bed)).toEqual(first);
});

it('protects against collapsed, crossing, off-bed and open contours', () => {
  expect(adjust(slot, { slot: 24 }).issue).toBe('collapse');
  expect(adjust(slot + hole, { target: 15 }).issue).toBe('cross');
  expect(adjust(slot + 'M21 16H22V17H21Z', { target: 10 }).issue).toBe('cross');
  expect(adjust(tab, { target: 12 }).issue).toBe('outside');
  expect(adjust(slot.slice(0, -1)).changes).toEqual({});
  expect(adjust('M0 0H3V3H0Z').changes).toEqual({});
});

it('extends both tabs instead of deepening the long space between them', () => {
  const { changes, highlights } = adjust('M10 10H15V7H20V10H45V7H50V10H60V40H10Z');

  expect(highlights.map((item) => item.feature.kind)).toEqual(['tab', 'tab']);
  expect(changes.part).toContain('L15 6L20 6L20 10L45 10L45 6L50 6');
});

it('checks unselected neighbors without editing them or decoding distant drawings', () => {
  const neighbor = {
    d: 'M23.25 25h10v10h-10Z',
    height: 10,
    id: 'obstacle',
    selected: false,
    width: 10,
    x: 23.25,
    y: 25,
  };
  const distant = { ...neighbor, id: 'far', x: 90 };
  const read = jest.fn(() => neighbor.d);

  Object.defineProperty(distant, 'd', { get: read });

  const obstacles = stationaryEdges([neighbor, distant] as Piece[]);
  const result = resize(inspect(hole), defaults, new Set(), bed, obstacles);

  expect(result.issue).toBe('cross');
  expect(Object.keys(result.changes)).toEqual(['part']);
  expect(read).not.toHaveBeenCalled();
});

it('adjusts the width across shared shoulders without moving their depth twice', () => {
  const part = 'M10 10H20V7H30V10H33V7H43V10H53V30H10Z';

  expect(adjust(part, { slot: 4 }).changes.part).toContain('L29.5 6L29.5 10L33.5 10L33.5 6');
  expect(adjust(part, { depth: false, slot: 4 }).changes.part).toEqual(adjust(part, { slot: 4 }).changes.part);
});

it('keeps collinear anchors on the wall of a resized mortise', () => {
  const { changes, highlights } = adjust('M20 20H23V25V30H20Z', { slot: 4 });

  expect(highlights.map((h) => h.feature.kind)).toEqual(['hole']);
  expect(changes.part).toBe('M19.5 20L23.5 20L23.5 25L23.5 30L19.5 30z');
});
