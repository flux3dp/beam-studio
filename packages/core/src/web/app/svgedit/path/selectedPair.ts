import constant from '@core/app/actions/beambox/constant';
import { matrixToCanvas } from '@core/app/svgedit/text/curve/model';
import { cornerAttribute } from '@core/app/svgedit/vertexCorners/model';
import type { ISegment, ISVGPath } from '@core/interfaces/ISVGPath';

const selectedPair = (path: ISVGPath) => {
  if (!path.elem.isConnected || path.selected_pts.length !== 2 || path.selectedControlPoint) return null;

  const [a, b] = path.selected_pts.map((index) => path.nodePoints[index]);

  return a && b && a !== b ? { a, b } : null;
};

export const selectedDistanceMm = (path: ISVGPath): null | number => {
  const pair = selectedPair(path);

  if (!pair) return null;

  // A displacement has no translation. Stop at #svgcontent, before the view zoom.
  const dx = pair.b.x - pair.a.x;
  const dy = pair.b.y - pair.a.y;
  const { a, b, c, d } = matrixToCanvas(path.elem);
  const mm = Math.hypot(a * dx + c * dy, b * dx + d * dy) / constant.dpmm;

  return Number.isFinite(mm) ? mm : null;
};

export const selectedSegment = (path: ISVGPath): ISegment | null => {
  const pair = selectedPair(path);

  if (!pair || path.elem.hasAttribute(cornerAttribute)) return null;

  // A closed two-node contour has both a forward and a return edge. Even if only one is a
  // curve, the two selected nodes alone cannot tell us which edge the user intended.
  const { a, b } = pair;
  const forward = a.nextSeg?.endPoint === b ? a.nextSeg : null;
  const backward = b.nextSeg?.endPoint === a ? b.nextSeg : null;
  const segment = forward ?? backward;

  if ((forward && backward) || (a.x === b.x && a.y === b.y)) return null;

  return segment;
};

export const selectedCubic = (path: ISVGPath): ISegment | null => {
  const segment = selectedSegment(path);

  return segment?.type === 6 && !path.elem.closest('.lock, [data-lock="true"]') ? segment : null;
};
