import paper from 'paper';

import { circle } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../parts';
import type { Builder } from '../types';

import { contour, gap, plan, rect } from './geometry';
import { houseCheck } from './validation';

/** Butt-jointed walls. The two roof panels meet on their lower, inner edges at the ridge. */
export const house: Builder = ({ values }) => {
  if (houseCheck(values)) return null;

  const { depth, door, eaves, height, lamp, mode, rise, stock, width, windows } = values;
  const wall = depth - 2 * stock;
  const total = height + rise;
  const x = width / 2;
  const aperture = Math.min(rise * 0.19, width * 0.075);
  const entry = width * 0.22;
  const arch = door ? 0 : entry / 2;
  const jamb = total - height * 0.58 + arch;
  const gable = `M0 ${total}V${rise}L${x} 0L${width} ${rise}V${total}`;
  const lintel = door ? `h-${entry}` : `a${arch} ${arch} 0 0 0 -${entry} 0`;
  const front = contour(`${gable}H${x + entry / 2}V${jamb}${lintel}V${total}`);
  const back = contour(gable);
  const y = total + gap;
  const side = 2 * (width + gap);
  const slope = Math.atan2(rise, x);
  const roofLength = (x + eaves) / Math.cos(slope);
  const roofDepth = depth + 2 * eaves;
  const base = 2 * (roofLength + gap);
  const bodies = [
    front,
    back,
    rect(side, 0, wall, height),
    rect(side + wall + gap, 0, wall, height),
    rect(0, y, roofLength, roofDepth),
    rect(roofLength + gap, y, roofLength, roofDepth),
    rect(base, y, width + 2 * stock, depth + 2 * stock),
  ];

  back.translate(new paper.Point(width + gap, 0));

  const eyeY = rise * 0.67;
  const holes = [circle(x, eyeY, aperture), circle(width + gap + x, eyeY, aperture)];
  const opening = (x: number, y: number, w: number, h: number) =>
    contour(`M${x - w / 2} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}`);

  for (const center of [width * 0.22, width * 0.78]) {
    holes.push(opening(center, rise + height * 0.24, Math.min(width * 0.15, height * 0.24), height * 0.31));
  }

  const interval = wall / windows;
  const windowWidth = Math.min(height * 0.26, interval - 2 * Math.max(2, stock * 0.7));
  const sideHoles = [side, side + wall + gap].map((left) =>
    Array.from({ length: windows }, (_, i) => {
      holes.push(opening(left + (i + 0.5) * interval, height * 0.19, windowWidth, height * 0.52));

      return holes.length - 1;
    }),
  );

  if (mode) holes.push(circle(base + stock + width / 2, y + stock + depth / 2, lamp / 2));

  const first = holes.length;
  const z = stock + total / 2;
  const a = Math.SQRT1_2;
  const roofX = (x + eaves) / 2 + (stock / 2) * Math.sin(slope);
  const roofZ = stock + total - (roofLength / 2) * Math.sin(slope) + (stock / 2) * Math.cos(slope);
  const half = Math.sin(slope / 2);
  const cos = Math.cos(slope / 2);
  const roofColor = '#b75836';

  return {
    ...plan(bodies, holes),
    parts: [
      part('Floor', mode ? [first - 1, first + 6] : [first + 6], stock, [0, 0, stock / 2]),
      part('Front', [0, 2, 3, first], stock, [0, -(depth - stock) / 2, z], [a, 0, 0, a]),
      part('Back', [1, first + 1], stock, [0, (depth - stock) / 2, z], [0, a, a, 0]),
      part(
        'Left',
        [...sideHoles[0], first + 2],
        stock,
        [-(width - stock) / 2, 0, stock + height / 2],
        [0.5, -0.5, -0.5, 0.5],
      ),
      part(
        'Right',
        [...sideHoles[1], first + 3],
        stock,
        [(width - stock) / 2, 0, stock + height / 2],
        [0.5, 0.5, 0.5, 0.5],
      ),
      { ...part('Left roof', [first + 4], stock, [-roofX, 0, roofZ], [0, -half, 0, cos]), color: roofColor },
      { ...part('Right roof', [first + 5], stock, [roofX, 0, roofZ], [0, half, 0, cos]), color: roofColor },
    ],
  };
};
