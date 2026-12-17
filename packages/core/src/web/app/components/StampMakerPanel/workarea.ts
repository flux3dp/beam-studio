import workareaManager from '@core/app/svgedit/workarea';

/** Overshoot in mm in bed coordinates. No new warning if no padding was needed. */
export function bedOverflow(image: SVGGraphicsElement, changes: Record<string, number>): Array<[string, number]> {
  if (!changes.width) return [];

  const root = image.closest<SVGSVGElement>('#svgcontent')?.getCTM();
  const matrix = image.getCTM?.();

  if (!root || !matrix) return [];

  const { a, b, c, d, e, f } = root.inverse().multiply(matrix);
  const { height, width, x, y } = changes;
  const { maxX, maxY, minX, minY } = workareaManager.boundary;
  const xs: number[] = [];
  const ys: number[] = [];

  for (const u of [x, x + width]) {
    for (const v of [y, y + height]) {
      xs.push(a * u + c * v + e);
      ys.push(b * u + d * v + f);
    }
  }

  const edges: Array<[string, number]> = [
    ['←', (minX - Math.min(...xs)) / 10],
    ['→', (Math.max(...xs) - maxX) / 10],
    ['↑', (minY - Math.min(...ys)) / 10],
    ['↓', (Math.max(...ys) - maxY) / 10],
  ];

  return edges.filter(([, amount]) => amount > 1e-6);
}
