import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

import { readPaths } from '@core/app/svgedit/dashes/geometry';

import type { Source } from './scene';
import type { JointTrial } from './types';

export type Region = { height: number; width: number; x: number; y: number };
export type Part = { d: string; dx?: number; dy?: number; fill?: boolean; rule?: string; text?: Source };
export type Cell = { label: string; parts: Part[]; value: number };
export const round = (n: number) => Math.round(n * 1000) / 1000;
export const letter = (i: number) => String.fromCharCode(65 + i);

export function move(part: Part, x: number, y: number): Part {
  return {
    ...part,
    d: new SVG(part.d).toAbs().translate(x, y).round(1e5).encode(),
    dx: (part.dx ?? 0) + x,
    dy: (part.dy ?? 0) + y,
  };
}

export function clipArtwork(sources: Source[], rect: Region) {
  const { height, width, x, y } = rect;
  const out: Part[] = [];
  let partialText = false;

  for (const s of sources) {
    if (s.x + s.width < x || s.y + s.height < y || s.x > x + width || s.y > y + height) continue;

    const rule = s.element.getAttribute('fill-rule') ?? getComputedStyle(s.element).fillRule;

    if (
      s.x >= x - 1e-6 &&
      s.y >= y - 1e-6 &&
      s.x + s.width <= x + width + 1e-6 &&
      s.y + s.height <= y + height + 1e-6
    ) {
      out.push(move({ d: s.d, fill: s.fill, rule, text: s.textMatrix ? s : undefined }, -x, -y));
      continue;
    }

    if (s.textMatrix) {
      partialText = true;
      continue;
    }

    const drawing = readPaths(s.d);
    const area = new paper.Rectangle(x, y, width, height);
    const fence = new paper.Path.Rectangle({ insert: false, rectangle: area });

    if (s.fill) {
      drawing.fillRule = rule === 'evenodd' ? 'evenodd' : 'nonzero';

      const result = drawing.intersect(fence, { insert: false });

      if (result.pathData) out.push(move({ d: result.pathData, fill: true, rule }, -x, -y));

      continue;
    }

    // Split strokes only at the crop boundary. A boolean intersection would add a cut around the crop.
    for (const path of drawing.children as paper.Path[]) {
      if (area.contains(path.bounds)) {
        out.push(move({ d: path.pathData }, -x, -y));
        continue;
      }

      const fragments: string[] = [];
      let segment: paper.Path | undefined;

      for (const curve of path.curves) {
        const times = [
          0,
          ...fence.curves.flatMap((edge) => curve.getIntersections(edge).map((loc) => loc.time)),
          1,
        ].sort((a, b) => a - b);

        for (let i = 1; i < times.length; i++) {
          const a = times[i - 1],
            b = times[i];

          if (b - a < 1e-8) continue;

          if (!area.contains(curve.getPointAtTime((a + b) / 2))) {
            if (segment) fragments.push(segment.pathData);

            segment = undefined;
            continue;
          }

          const part = curve.getPart(a, b);

          if (!segment) {
            segment = new paper.Path({ insert: false });
            segment.moveTo(part.point1);
          }

          segment.cubicCurveTo(part.point1.add(part.handle1), part.point2.add(part.handle2), part.point2);
        }
      }

      if (segment) fragments.push(segment.pathData);

      if (fragments.length) out.push(move({ d: fragments.join('') }, -x, -y));
    }
  }

  return { partialText, parts: out };
}

export const stops = (n: number, center: number, step: number) =>
  Array.from({ length: n }, (_, i) => round(center + (i - (n - 1) / 2) * step));

export function coupons(values: number[], source: Part[], region: Region, trial?: JointTrial) {
  const length = trial?.length ?? 0;
  const pitch = trial ? length + 9 : region.width + 4;
  const width = round(trial ? pitch * values.length + 4 : pitch * values.length);
  const wall = round(Math.max(...values) + 9);
  const height = round(trial ? wall + trial.thickness + 17 : region.height + 4);
  const cells: Cell[] = values.map((value, i) => {
    const x = round(i * pitch + (trial ? 6 : 2));
    const parts = trial
      ? [{ d: 'M' + x + ' 5h' + length + 'v' + value + 'h-' + length + 'Z' }]
      : source.map((p) => move(p, x, 2));

    return { label: letter(i), parts, value };
  });
  const edges: Part[] = [];

  if (trial) {
    // A single unambiguous orientation mark and a matching loose male gauge.
    edges.push({ d: 'M3 0H' + width + 'V' + wall + 'H0V3Z' });

    const top = round(wall + 3);
    const base = round(top + trial.thickness);

    edges.push({ d: 'M4 ' + base + 'V' + top + 'h' + length + 'V' + base + 'h4v10H0V' + base + 'Z' });
  }

  return { cells, edges, height, width };
}
