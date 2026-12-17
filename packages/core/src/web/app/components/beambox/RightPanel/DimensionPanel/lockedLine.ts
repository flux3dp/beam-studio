// Move one endpoint along the original line. On a horizontal/vertical line
// there is no possible change along the constant axis with the other end fixed.
export const lockedLinePosition = (line: Element, key: string, value: number): Record<string, number> => {
  const axis = key[0];
  const other = axis === 'x' ? 'y' : 'x';
  const fixed = key[1] === '1' ? '2' : '1';
  const paired = other + key[1];
  const current = Number(line.getAttribute(key));
  const anchor = Number(line.getAttribute(axis + fixed));
  const base = Number(line.getAttribute(other + fixed));
  const span = current - anchor;

  if (Math.abs(span) < 1e-8 || value === anchor) return { [key]: current };

  const partner = base + ((value - anchor) / span) * (Number(line.getAttribute(paired)) - base);

  return Number.isFinite(partner) ? { [key]: value, [paired]: partner } : { [key]: current };
};
