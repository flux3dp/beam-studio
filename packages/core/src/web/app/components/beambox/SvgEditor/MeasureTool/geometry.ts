import paper from 'paper';

import { dpmm } from '@core/app/actions/beambox/constant';
import { readPaths, shapePath } from '@core/app/svgedit/dashes/geometry';
import { dashShapes } from '@core/app/svgedit/dashes/pattern';

type Point = { x: number; y: number };
export type Mark = Point & { kind: 'center' | 'free' | 'intersection' | 'node' };
export interface Hit {
  contour?: paper.Path;
  mark: Mark;
}

export const formatLength = (value: number, inch: boolean, signed = false): string => {
  const rounded = (value / dpmm / (inch ? 25.4 : 1)).toFixed(inch ? 3 : 2);
  const sign = signed && Number(rounded) > 0 ? '+' : '';

  return `${sign}${Number(rounded) === 0 ? rounded.replace('-', '') : rounded} ${inch ? 'in' : 'mm'}`;
};

export const measure = (start: Point, end: Point, inch: boolean) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.hypot(dx, dy);
  const degrees = (Math.atan2(dy, dx) * 180) / Math.PI;

  return {
    angle: distance ? `${Number(degrees.toFixed(2)).toFixed(2)}°` : '—',
    distance: formatLength(distance, inch),
    dx: formatLength(dx, inch, true),
    dy: formatLength(dy, inch, true),
  };
};

const ignored =
  'defs,clipPath,mask,symbol,pattern,[data-imageborder],[data-text-guide],[data-stl],[display="none"],[visibility="hidden"]';

// The frame of #svgcontent is axis-aligned. Individual vectors can have any affine
// transform, including those inherited from imported groups and nested viewports.
export function indexArtwork(content: SVGSVGElement, inverse: DOMMatrix) {
  const targets: Array<{ from: Point; getPaths: (inverse: DOMMatrix) => paper.Path[]; round: boolean; to: Point }> = [];

  for (const elem of content.querySelectorAll<SVGGeometryElement>(dashShapes)) {
    if (elem.closest(ignored)) continue;

    // A masked canvas or an ancestor with display:none has no rendered bounds.
    const box = elem.getBoundingClientRect();

    if (!(box.width || box.height) || getComputedStyle(elem).visibility === 'hidden') continue;

    const from = inverse.transformPoint({ x: box.left, y: box.top });
    const to = inverse.transformPoint({ x: box.right, y: box.bottom });
    let paths: paper.Path[] | undefined;

    targets.push({
      from,
      getPaths: (screenInverse: DOMMatrix) => {
        if (paths) return paths;

        paths = [];

        const ctm = elem.getScreenCTM();

        if (!ctm) return paths;

        const { a, b, c, d, e, f } = screenInverse.multiply(ctm);

        try {
          const shape = readPaths(shapePath(elem));

          shape.transform(new paper.Matrix(a, b, c, d, e, f));
          paths = shape.children as paper.Path[];
        } catch {
          // A malformed imported shape must not block free measurement.
        }

        return paths;
      },
      round: elem.localName === 'ellipse' || elem.localName === 'circle',
      to,
    });
  }

  return targets;
}

export function findHit(
  targets: ReturnType<typeof indexArtwork>,
  point: Point,
  inverse: DOMMatrix,
  hover: boolean,
): Hit {
  const radius = 8 * inverse.a;
  const cursor = new paper.Point(point.x, point.y);
  const hit: Hit = { mark: { kind: 'free', x: point.x, y: point.y } };
  const nearby: paper.Curve[] = [];
  let best = radius ** 2;
  let nearestEdge = radius * 0.6;
  const snap = ({ x, y }: Point, kind: Mark['kind']) => {
    const distance = (x - point.x) ** 2 + (y - point.y) ** 2;

    if (distance > best) return;

    best = distance;
    hit.mark = { kind, x, y };
  };

  for (const { from, getPaths, round, to } of targets) {
    if (point.x < from.x - radius || point.x > to.x + radius) continue;

    if (point.y < from.y - radius || point.y > to.y + radius) continue;

    for (const path of getPaths(inverse)) {
      if (round) snap(path.bounds.center, 'center');

      for (const curve of path.curves) {
        const { bottom, left, right, top } = curve.bounds;

        if (point.x < left - radius || point.x > right + radius) continue;

        if (point.y < top - radius || point.y > bottom + radius) continue;

        snap(curve.point1, 'node');
        snap(curve.point2, 'node');

        // Bound pairwise work in dense traces. Endpoints remain available regardless.
        if (nearby.length < 16 && curve.isStraight()) {
          for (const other of nearby) {
            for (const cross of curve.getIntersections(other)) {
              if (cross.isCrossing()) snap(cross.point, 'intersection');
            }
          }
          nearby.push(curve);
        }

        if (hover) {
          const { distance } = curve.getNearestLocation(cursor);

          if (distance < nearestEdge) {
            nearestEdge = distance;
            hit.contour = path;
          }
        }
      }
    }
  }

  return hit;
}
