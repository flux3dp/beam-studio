import { lineEndpoints } from '@core/app/svgedit/transform/line';

// Move one endpoint along the original line. On a horizontal/vertical line
// there is no possible change along the constant axis with the other end fixed.
export const lockedLinePosition = (
  line: Element,
  key: string,
  value: number,
  points: Record<string, number> = lineEndpoints(line),
): Record<string, number> => {
  const axis = key[0];
  const other = axis === 'x' ? 'y' : 'x';
  const fixed = key[1] === '1' ? '2' : '1';
  const paired = other + key[1];
  const current = points[key];
  const anchor = points[axis + fixed];
  const base = points[other + fixed];
  const span = current - anchor;

  if (Math.abs(span) < 1e-8 || value === anchor) return { [key]: current };

  const partner = base + ((value - anchor) / span) * (points[paired] - base);

  return Number.isFinite(partner) ? { [key]: value, [paired]: partner } : { [key]: current };
};
