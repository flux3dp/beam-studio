import { getWorkarea } from '@core/app/constants/workarea-constants';
import { useDocumentStore } from '@core/app/stores/documentStore';

/** Overshoot in mm in bed coordinates. No new warning if no padding was needed. */
export function bedOverflow(image: SVGImageElement, changes: Record<string, number>): Array<[string, number]> {
  if (!changes.width) return [];

  const root = image.closest<SVGSVGElement>('#svgcontent')?.getCTM();
  const matrix = image.getCTM?.();

  if (!root || !matrix) return [];

  const { a, b, c, d, e, f } = root.inverse().multiply(matrix);
  const { height, width, x, y } = changes;
  const { pxHeight, pxWidth } = getWorkarea(useDocumentStore.getState().workarea);
  const xs: number[] = [];
  const ys: number[] = [];

  for (const u of [x, x + width]) {
    for (const v of [y, y + height]) {
      xs.push(a * u + c * v + e);
      ys.push(b * u + d * v + f);
    }
  }

  const edges: Array<[string, number]> = [
    ['←', -Math.min(...xs) / 10],
    ['→', (Math.max(...xs) - pxWidth) / 10],
    ['↑', -Math.min(...ys) / 10],
    ['↓', (Math.max(...ys) - pxHeight) / 10],
  ];

  return edges.filter(([, amount]) => amount > 1e-6);
}
