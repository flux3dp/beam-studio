/** An arbitrary SVG polygon has no center or regular side count to edit. */
export const hasPolygonConstruction = (element: Element): boolean => {
  const sides = Number(element.getAttribute('sides'));

  return (
    Number.isSafeInteger(sides) &&
    sides >= 3 &&
    ['cx', 'cy'].every((key) => element.hasAttribute(key) && Number.isFinite(Number(element.getAttribute(key))))
  );
};

// Recover the transformed axes from the current vertices. Resizing can stretch
// the two axes independently, so the original edge length alone is insufficient.
export const resamplePolygon = (points: SVGPointList, cx: number, cy: number, sides: number): string => {
  const count = points.numberOfItems;
  const first = points.getItem(0);
  const second = points.getItem(1);
  const last = points.getItem(count - 1);
  const step = (2 * Math.PI) / count;
  const ux = first.x - cx;
  const uy = first.y - cy;
  const vx = (second.x - last.x) / (2 * Math.sin(step));
  const vy = (second.y - last.y) / (2 * Math.sin(step));
  // Keep the original side-length convention when the number of sides changes.
  const scale = Math.sin(Math.PI / count) / Math.sin(Math.PI / sides);

  return Array.from({ length: sides }, (_, i) => {
    const angle = (2 * Math.PI * i) / sides;
    const u = scale * Math.cos(angle);
    const v = scale * Math.sin(angle);

    return `${cx + ux * u + vx * v},${cy + uy * u + vy * v}`;
  }).join(' ');
};
