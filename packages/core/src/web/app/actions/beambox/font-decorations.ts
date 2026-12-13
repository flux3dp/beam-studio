import type { Font, Os2Table } from 'fontkit';

interface Point {
  x: number;
  y: number;
}

export interface DecorationAdvance {
  angle: number;
  end: Point;
  start: Point;
}

interface Line {
  offset: number;
  width: number;
}

type Metrics = Pick<Font, 'ascent' | 'underlinePosition' | 'underlineThickness' | 'unitsPerEm' | 'xHeight'> & {
  'OS/2'?: Pick<Os2Table, 'yStrikeoutPosition' | 'yStrikeoutSize'>;
};

// Font coordinates point upwards. The browser has already applied anchoring,
// baseline positions, kerning and tracking to the glyph advances.
export function decorationLines(value: null | string, font: Metrics, size: number): Line[] {
  if (!value || value === 'none') return [];

  const scale = size / font.unitsPerEm;
  const metric = (units: number | undefined, fallback: number) =>
    units && Number.isFinite(units) && units > 0 ? units * scale : fallback;
  const width = metric(font.underlineThickness, size * 0.05);
  const lines: Line[] = [];
  const names = value.split(/\s+/);

  if (names.includes('underline')) lines.push({ offset: metric(-font.underlinePosition, size * 0.1), width });

  if (names.includes('overline')) lines.push({ offset: -metric(font.ascent, size * 0.8) + width / 2, width });

  if (names.includes('line-through')) {
    const os = font['OS/2'];

    lines.push({
      offset: -metric(os?.yStrikeoutPosition, metric(font.xHeight, size * 0.5) / 2),
      width: metric(os?.yStrikeoutSize, width),
    });
  }

  return lines;
}

const point = ({ x, y }: Point) => `${x} ${y}`;

function contours(advances: Array<DecorationAdvance | undefined>, { offset, width }: Line, open: boolean) {
  const paths: string[] = [];
  const upper: Point[] = [];
  const lower: Point[] = [];
  let previous: DecorationAdvance | undefined;

  const finish = () => {
    if (!upper.length) return;

    const edge = open ? upper : [...upper, ...lower.reverse()];

    paths.push('M' + edge.map(point).join('L') + (open ? '' : 'Z'));
    upper.length = lower.length = 0;
  };

  for (const glyph of advances) {
    if (!glyph) {
      finish();
      previous = undefined;
      continue;
    }

    const { angle, end, start } = glyph;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const length = (end.x - start.x) * dx + (end.y - start.y) * dy;

    if (!Number.isFinite(length) || Math.abs(length) < 1e-6) continue;

    const left = length > 0 ? start : end;
    const right = length > 0 ? end : start;
    const shift = (origin: Point, y: number) => ({ x: origin.x - dy * y, y: origin.y + dx * y });
    const top = offset - (open ? 0 : width / 2);
    const bottom = offset + width / 2;
    // Chromium rounds adjacent advances independently. Merge fractional
    // overlaps along one baseline while keeping different lines separate.
    const join =
      previous &&
      Math.cos(previous.angle - angle) > 0.8 &&
      Math.hypot(previous.end.x - left.x, previous.end.y - left.y) <= width / 2 &&
      (previous.angle !== angle || Math.abs(dx * (previous.end.y - left.y) - dy * (previous.end.x - left.x)) < 0.001);

    if (!join) {
      finish();
      upper.push(shift(left, top));

      if (!open) lower.push(shift(left, bottom));
    } else if (previous && previous.angle === angle) {
      upper.pop();

      if (!open) lower.pop();
    }

    upper.push(shift(right, top));

    if (!open) lower.push(shift(right, bottom));

    previous = { angle, end: right, start: left };
  }

  finish();

  return paths.join(' ');
}

// One closed ribbon per continuous run, or a centerline for single-line fonts.
// Per-character conversion must keep glyph and path indices aligned.
export function appendDecorationPaths(
  paths: string[],
  advances: Array<DecorationAdvance | undefined>,
  lines: Line[],
  perChar: boolean,
  open = false,
) {
  if (!lines.length || !advances.length) return;

  const render = (items: Array<DecorationAdvance | undefined>) =>
    lines
      .map((line) => contours(items, line, open))
      .filter(Boolean)
      .join(' ');

  if (!perChar) {
    const rtl = advances.every((g) => g && g.angle === 0 && g.start.x >= g.end.x);
    const shape = render(rtl ? [...advances].reverse() : advances);

    if (shape) paths.push(shape);

    return;
  }

  const first = paths.length - advances.length;

  advances.forEach((glyph, index) => {
    if (!glyph) return;

    const shape = render([glyph]);

    if (shape) paths[first + index] += ' ' + shape;
  });
}
