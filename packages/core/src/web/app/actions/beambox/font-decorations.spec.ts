import type { Font } from 'fontkit';

import { appendDecorationPaths, type DecorationAdvance, decorationLines } from './font-decorations';

const face = {
  ascent: 800,
  'OS/2': { yStrikeoutPosition: 300, yStrikeoutSize: 20 },
  underlinePosition: -100,
  underlineThickness: 40,
  unitsPerEm: 1000,
  xHeight: 500,
};
const lines = decorationLines('underline overline line-through', face, 100);
const advance = (x1: number, x2: number, y = 0): DecorationAdvance => ({
  angle: 0,
  end: { x: x2, y },
  start: { x: x1, y },
});

it('maps the font metrics to the downward SVG y axis and supplies missing post / OS2 metrics', () => {
  expect(lines).toEqual([
    { offset: 10, width: 4 },
    { offset: -78, width: 4 },
    { offset: -30, width: 2 },
  ]);

  const fallback = { unitsPerEm: 1000 } as Font;

  expect(decorationLines('underline line-through', fallback, 100)).toEqual([
    { offset: 10, width: 5 },
    { offset: -25, width: 5 },
  ]);
  expect(decorationLines('none', face, 100)).toEqual([]);
});

it('merges adjacent glyphs while keeping baselines and gaps separate', () => {
  const paths = ['A', 'B', 'C', 'D'];

  appendDecorationPaths(
    paths,
    [advance(0, 10), advance(10, 20), advance(0, 10, 30), advance(40, 50, 30)],
    lines.slice(0, 1),
    false,
  );
  expect(paths).toEqual([
    'A',
    'B',
    'C',
    'D',
    'M0 8L20 8L20 12L0 12Z M0 38L10 38L10 42L0 42Z M40 38L50 38L50 42L40 42Z',
  ]);
});

it('handles RTL and keeps one entry per glyph, including off-path characters', () => {
  const paths = ['A', 'B', ''];

  appendDecorationPaths(paths, [advance(20, 10), advance(10, 0), undefined], lines.slice(0, 1), true);
  expect(paths).toEqual(['A M10 8L20 8L20 12L10 12Z', 'B M0 8L10 8L10 12L0 12Z', '']);
});

it('rotates the decoration around the textPath glyph origin and keeps single-line fonts open', () => {
  const paths = ['A'];

  appendDecorationPaths(
    paths,
    [{ angle: Math.PI / 2, end: { x: 20, y: 40 }, start: { x: 20, y: 10 } }],
    lines.slice(0, 1),
    false,
    true,
  );
  expect(paths).toEqual(['A', 'M10 10L10 40']);
});

it('coalesces fractional browser kerning overlaps and continuous RTL lines', () => {
  const paths: string[] = [];

  appendDecorationPaths(paths, [advance(0, 10.092), advance(10, 20)], lines.slice(0, 1), false);
  appendDecorationPaths(paths, [advance(20, 10), advance(10, 0)], lines.slice(0, 1), false);
  expect(paths).toEqual(['M0 8L20 8L20 12L0 12Z', 'M0 8L20 8L20 12L0 12Z']);
});
