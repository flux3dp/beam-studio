import paper from 'paper';

import { compound, fitInto, isSoundGeometry, roundedRect } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { Builder } from '../types';

// Find a short connection from a dot or accent to the silhouette. Refining both
// ends on the curves avoids diagonal spikes from arbitrary Bézier endpoints.
const bridge = (loose: paper.Path, body: paper.Path, thickness: number, maxGap: number) => {
  let distance = Infinity;
  let start = loose.firstSegment.point;
  let end = body.firstSegment.point;

  for (let i = 0; i < 12; i++) {
    const sample = loose.getPointAt((loose.length * i) / 12);
    const a = loose.getNearestPoint(body.getNearestPoint(sample));
    const b = body.getNearestPoint(a);
    const gap = a.getDistance(b);

    if (gap < distance) {
      start = a;
      end = b;
      distance = gap;
    }
  }

  if (distance > maxGap || !Number.isFinite(distance)) return null;

  const radius = thickness / 2;
  const bar = roundedRect(
    { height: thickness, width: distance + thickness, x: start.x - radius, y: start.y - radius },
    radius,
  );

  bar.rotate(end.subtract(start).angle, start);

  return bar;
};

export const joined: Builder = ({ lines: [word], outline, values: { bridge: bridgeMm, spine, width } }) => {
  if (!word) return null;

  const w = width * 10;
  const t = spine * 10;
  const text = compound(outline(word));
  const raw = text.bounds.clone();
  const em = Math.min(1000, w * 0.7);

  if (text.children.length > 100 || !fitInto(text, { height: em, width: w - 60, x: 30, y: 0 })) return null;

  const { height, top } = text.bounds;

  if (height < Math.max(115, t * 1.8)) return null;

  // Outline coordinates put the baseline at y=0 before scaling. Place the
  // rail just above it so descenders still show below the connected line.
  const baseline = top + height * Math.min(1, Math.max(0.65, -raw.top / raw.height));
  const rail = roundedRect({ height: t, width: w, x: 0, y: baseline - Math.min(t * 0.4, height * 0.045) }, t / 2);
  // Kerning can make adjacent outlines cross (e.g. the v and y in Ivy).
  // Normalize those intersections before joining the lettering to its support.
  const lettering = text.unite(text, { insert: false });
  let result = rail.unite(lettering, { insert: false });
  let previous = Infinity;

  while (true) {
    result.reorient(true, true);

    const paths = result instanceof paper.Path ? [result] : (result.children as paper.Path[]);
    const outer = paths.filter((p) => p.clockwise);
    const body = outer.find((p) => p.contains(new paper.Point(t / 2, rail.bounds.center.y)));

    if (!body || outer.length >= previous || outer.length > 17) return null;

    if (outer.length === 1) {
      result.translate(result.bounds.topLeft.multiply(-1));

      const cuts = [...paths.filter((p) => p !== body), body];

      if (
        !isSoundGeometry(cuts, []) ||
        cuts.some((p) => !p.closed || Math.abs(p.area) < 1 || p.getCrossings(p).length > 0)
      ) {
        return null;
      }

      return {
        cut: cuts.map((p) => p.pathData),
        engrave: [],
        heightMm: result.bounds.height / 10,
        widthMm: result.bounds.width / 10,
      };
    }

    previous = outer.length;

    const loose = outer.filter((p) => p !== body).sort((a, b) => b.bounds.bottom - a.bounds.bottom)[0];
    const thickness = bridgeMm ? bridgeMm * 10 : Math.min(22, t * 0.65, Math.max(12, height * 0.046));
    const bar = bridge(loose, body, thickness, height * 0.38);

    if (!bar) return null;

    result = result.unite(bar, { insert: false });
  }
};
