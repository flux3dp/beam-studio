import paper from 'paper';

import { circle } from '../../../dialogs/RecipeGenerator/builders/geometry';
import type { Builder } from '../types';
import { contour, gap, plan, rect } from '../Workshop/geometry';

export const earrings: Builder = ({ values: { height, hole, width } }) => {
  if (height < width || hole > width * 0.2 || 2 + hole + 1.5 > height * 0.24) return null;

  const parts: paper.Path[] = [];
  const holes: paper.Path[] = [];

  // The leaf tapers off axis. Reflect both the outline and its sweeping veins around the pair's midpoint.
  for (let i = 0; i < 2; i++) {
    const leaf = contour('M50 0C76 0 100 25 100 48C100 68 64 91 31 100C32 83 0 68 0 48C0 24 27 0 50 0');
    const veins = [
      contour('M44 25C22 39 13 53 39 71Q29 53 44 25'),
      contour('M58 24Q66 46 47 65C79 51 88 42 58 24'),
      contour('M45 76Q68 65 78 56Q73 69 45 82'),
    ];

    for (const item of [leaf, ...veins]) {
      item.scale(width / 100, height / 100, new paper.Point(0, 0));

      if (i) item.scale(-1, 1, new paper.Point(width + gap / 2, 0));
    }
    parts.push(leaf);
    holes.push(circle(leaf.bounds.center.x, 2 + hole / 2, hole / 2), ...veins);
  }

  return plan(parts, holes);
};

export const bobbin: Builder = ({ values: { height, notch, waist, width } }) => {
  const inset = (width - waist) / 2;

  if (inset < 3 || waist < 2 * notch + 8) return null;

  const span = height - 16;
  const body = contour(`M3 0H${width - 3}q3 0 3 3v5
    q${-inset} 0 ${-inset} 4v${span - 8}q0 4 ${inset} 4v5q0 3 -3 3
    H${width * 0.68 + notch / 2}v-5h${-notch}v5H${width * 0.32 + notch / 2}v-5h${-notch}v5
    H3q-3 0 -3 -3v-5q${inset} 0 ${inset} -4v${8 - span}q0 -4 ${-inset} -4V3Q0 0 3 0`);

  return plan([body], [circle(width / 2, 4.5, 2)]);
};

export const loom: Builder = ({ values: { depth, diameter, hole, notches, width } }) => {
  const r = diameter / 2;
  const a = width / 2;
  const root = r - depth;

  if (root * Math.sin(Math.PI / notches) - a < 1 || root - hole / 2 < 5) return null;

  const rim = Math.sqrt(r * r - a * a);

  if (root + a >= rim) return null;

  const edge = new paper.Path({ insert: false });

  for (let i = 0; i < notches; i++) {
    const theta = (2 * Math.PI * i) / notches;
    const point = (x: number, radius: number) =>
      new paper.Point(
        r + radius * Math.sin(theta) + x * Math.cos(theta),
        r - radius * Math.cos(theta) + x * Math.sin(theta),
      );

    // Close on the straight wall of the first notch so SVG rounding cannot fold the final arc back on itself.
    if (!i) {
      edge.moveTo(point(-a, root + a));
    } else {
      edge.arcTo(point(0, r).rotate(-180 / notches, new paper.Point(r, r)), point(-a, rim));
      edge.lineTo(point(-a, root + a));
    }

    edge.arcTo(point(0, root), point(a, root + a));
    edge.lineTo(point(a, rim));
  }

  const center = new paper.Point(r, r);

  edge.arcTo(new paper.Point(r, 0).rotate(-180 / notches, center), new paper.Point(r - a, r - rim));
  edge.closePath();

  // A notch can remove a cardinal extremum. Translate both paths by the resulting offset.
  const shift = edge.bounds.topLeft.multiply(-1);

  edge.translate(shift);

  return plan([edge], [circle(r + shift.x, r + shift.y, hole / 2)]);
};

export const floss: Builder = ({ values: { band, hole, holes, pitch } }) => {
  if (pitch - hole < 5) return null;

  const width = pitch * holes;
  const y = band + hole / 2 + 2;
  const cuts: paper.Path[] = [];
  const marks: paper.Path[] = [];
  let d = `M4 0H${width - 4}q4 0 4 4V${y}`;

  for (let i = 0; i < holes; i++) {
    const x = (i + 0.5) * pitch;

    // Shallow scallops meet at an angle, leaving a single unambiguous cutting path at each valley.
    d += `c${-pitch * 0.12} ${pitch * 0.66} ${-pitch * 0.88} ${pitch * 0.66} ${-pitch} 0`;
    cuts.push(circle(x, y, hole / 2));
    marks.push(rect(x - pitch * 0.3, band - 1, pitch * 0.6, 0.5, 0.2));
  }

  return plan([contour(d + 'V4Q0 0 4 0')], cuts, marks);
};
