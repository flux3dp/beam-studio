import { SVGPathData as SVG } from 'svg-pathdata';

import NS from '@core/app/constants/namespaces';
import round from '@core/helpers/math/round';
import * as BezierFitCurve from '@core/helpers/path/bezier-fit-curve';

interface Point {
  x: number;
  y: number;
}

interface Rotation {
  angle: number;
  cx: number;
  cy: number;
}

/**
 * Bezier-fit a ring of points into a single `M…Z` SVG subpath. Output
 * coordinates are rounded to `roundFactor`; when fitting yields no segments the
 * ring is emitted as straight lines. Returns '' for an empty ring.
 */
export const simplifyPathPoints = (points: Point[], roundFactor: number): string => {
  if (points.length === 0) return '';

  const pointsToFit = points.map(({ x, y }) => ({
    x: Math.round(x * roundFactor) / roundFactor,
    y: Math.round(y * roundFactor) / roundFactor,
  }));
  const segments = BezierFitCurve.fitPath(pointsToFit);
  let pathData = 'M';

  if (segments.length === 0) {
    // Fallback: if fitPath yields no segments, draw straight lines
    pathData += `${pointsToFit[0].x},${pointsToFit[0].y}`;
    pathData += pointsToFit
      .slice(1)
      .map(({ x, y }) => `L${x},${y}`)
      .join('');
  } else {
    pathData += `${segments[0].points[0].x},${segments[0].points[0].y}`;
    segments.forEach((segment) => {
      const pointsString = segment.points
        .slice(1)
        .map(({ x, y }) => `${x},${y}`)
        .join(' ');

      pathData += `${segment.type}${pointsString}`;
    });
  }

  return pathData + 'Z';
};

/**
 * Bezier-fit every straight run in a path `d` string, leaving existing curve and
 * move/close commands untouched. `rotation` orients the segmentation; line runs
 * are fitted with `fitPath` (length measured per subpath), degenerate segments
 * dropped, and output coordinates rounded to 2 decimals. Returns the new `d`.
 */
export const simplifyPathD = (d: string, rotation: Rotation, strength = 1): string => {
  const _round = (val: number) => round(val, 2);
  const measurer = document.createElementNS(NS.SVG, 'path');
  const path = new SVG(d).toAbs().normalizeHVZ(false).normalizeST();

  if (rotation.angle) path.rotate((rotation.angle * Math.PI) / 180, rotation.cx, rotation.cy);

  // Normalize the whole path before splitting so relative subpaths still
  // refer to the correct point. Keep existing curves (including arcs) exact.
  const result: string[] = [];

  for (const contour of path.encode().split(/(?=M)/)) {
    if (!contour) continue;

    measurer.setAttribute('d', contour);

    const length = measurer.getTotalLength();
    let start: Point;
    let points: Point[] = [];
    const flush = () => {
      if (points.length < 2) return;

      let last = points[0];

      for (const segment of BezierFitCurve.fitPath(points, length, strength)) {
        const end = segment.points.at(-1)!;

        if (segment.type === 'L' && _round(end.x - last.x) === 0 && _round(end.y - last.y) === 0) continue;

        const coords = segment.points.slice(1).map(({ x, y }) => `${_round(x)},${_round(y)}`);

        result.push(segment.type + coords.join(' '));
        last = end;
      }
    };

    for (const command of SVG.parse(contour)) {
      if (command.type === SVG.LINE_TO) {
        points.push({ x: command.x, y: command.y });
        continue;
      }

      if (command.type === SVG.CLOSE_PATH) {
        if (points.length > 1) points.push(start!);

        flush();
        result.push('Z');
        points = [start!];
      } else if ('x' in command && 'y' in command) {
        flush();
        result.push(SVG.encode([command]));
        points = [{ x: command.x, y: command.y }];

        if (command.type === SVG.MOVE_TO) start = points[0];
      }
    }

    flush();
  }

  return result.join('');
};
