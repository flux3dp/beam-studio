import paper from 'paper';

import { circle } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { part } from '../parts';
import type { Builder } from '../types';

import { contour, gap, plan, rect, swivel } from './geometry';

export const box: Builder = ({ values: { depth, play, post, rings, stock, wall, width } }) => {
  const radius = (post + play) / 2;
  const rail = 2 * (wall + radius);
  const cavity = width - rail - wall;
  const inside = depth - 2 * wall;

  if (cavity < 15 || inside < 15) return null;

  const holes: paper.Path[] = [];
  const parts: paper.Path[] = [];
  const columns = Math.ceil(Math.sqrt(((rings + 2) * depth * 1.5) / width));

  for (let i = 0; i < rings + 2; i++) {
    const x = (i % columns) * (width + gap);
    const y = Math.floor(i / columns) * (depth + gap);

    holes.push(circle(x + rail / 2, y + depth / 2, radius));

    if (i < rings) holes.push(rect(x + rail, y + wall, cavity, inside, 5));

    parts.push(rect(x, y, width, depth, wall + 5));
  }

  // All rings precede the two solid plates in the flat layout. Each ring has
  // both a pivot and a cavity, each plate only the pivot.
  const first = holes.length;
  const base = first + rings;
  const lid = swivel('Lid', [first - 1, base + 1], stock, rings + 1, [(rail - width) / 2, 0], Math.PI / 6);

  return {
    ...plan(parts, holes),
    parts: [
      part('Base', [first - 2, base], stock, [0, 0, stock / 2]),
      ...Array.from({ length: rings }, (_, i) =>
        part(`Ring ${i + 1}`, [2 * i, 2 * i + 1, first + i], stock, [0, 0, (i + 1.5) * stock]),
      ),
      { ...lid, color: '#92235e', opacity: 0.8 },
    ],
  };
};

export const dividers: Builder = ({ values: { columns, depth, fit, height, rows, stock, width } }) => {
  // N cells share N - 1 dividers. Kerf adjustment changes the slot width only, never the pitch.
  const across = (width + stock) / columns;
  const along = (depth + stock) / rows;

  if (Math.min(across, along) - stock < 8 - 1e-9) return null;

  const strips: paper.Path[] = [];
  const strip = (length: number, count: number, pitch: number) => {
    const y = strips.length * (height + gap);
    let d = `M0 ${y}`;

    for (let i = 1; i < count; i++) {
      const left = i * pitch - stock - fit / 2;

      d += `H${left}V${y + height / 2}h${stock + fit}V${y}`;
    }
    strips.push(contour(d + `H${length}v${height}H0`));
  };

  for (let i = 1; i < rows; i++) strip(width, columns, across);
  for (let i = 1; i < columns; i++) strip(depth, rows, along);

  // Centre on the same 0.001 mm grid used by the cut mesh. The second set
  // is turned upside down, so the two half-depth slots meet at mid-height.
  const offset = (i: number, pitch: number, length: number) =>
    Math.round(((i + 1) * pitch - stock / 2) * 1000) / 1000 - length / 2;
  const a = Math.SQRT1_2;

  return {
    ...plan(strips),
    parts: [
      ...Array.from({ length: rows - 1 }, (_, i) =>
        part(`Row ${i + 1}`, [i], stock, [0, offset(i, along, depth), height / 2], [a, 0, 0, a]),
      ),
      ...Array.from({ length: columns - 1 }, (_, i) => ({
        ...part(
          `Column ${i + 1}`,
          [rows - 1 + i],
          stock,
          [offset(i, across, width), 0, height / 2],
          [-0.5, -0.5, 0.5, 0.5],
        ),
        color: '#16acac',
        opacity: 0.85,
      })),
    ],
  };
};

export const earrings: Builder = ({ values: { fit, hole, pairs, pitch, rows, spacing, stock } }) => {
  const width = Math.max(54, pairs * pitch + 12);
  const height = 38 + rows * spacing;
  const baseY = height + stock + gap;
  const baseDepth = Math.max(44, height * 0.32);
  const holes: paper.Path[] = [];
  const tab = Math.min(24, width / 5);
  const shoulder = width / 4 - tab / 2;
  const mid = width / 2;

  for (let row = 0; row < rows; row++) {
    const y = 24 + (row + 0.5) * spacing;

    for (let pair = 0; pair < pairs; pair++) {
      const x = mid + (pair - (pairs - 1) / 2) * pitch;
      const offset = pitch / 5;

      holes.push(circle(x - offset, y, hole / 2), circle(x + offset, y, hole / 2));
    }
  }

  // Shallow elliptical crown. Both tabs and mortises start a shoulder's width from the ends.
  let panel = `M0 24A${mid} 24 0 0 1 ${width} 24V${height}`;

  for (const x of [width - shoulder - tab, shoulder]) {
    panel += `H${x + tab}v${stock}h-${tab}V${height}`;
    holes.push(rect(x, baseY + (baseDepth - stock - fit) / 2, tab, stock + fit));
  }

  const first = holes.length;
  const panelCuts = [...Array.from({ length: first - 2 }, (_, i) => i), first];
  const a = Math.SQRT1_2;
  const finish = { color: '#eab3b3', opacity: 0.88 };

  return {
    ...plan([contour(panel + 'H0'), rect(0, baseY, width, baseDepth, 7)], holes),
    parts: [
      { ...part('Base', [first - 2, first - 1, first + 1], stock, [0, 0, stock / 2]), ...finish },
      { ...part('Display', panelCuts, stock, [0, 0, (height + stock) / 2], [a, 0, 0, a]), ...finish },
    ],
  };
};

export const phoneStand: Builder = ({ values: { fit, height, phone, span, stock } }) => {
  const width = span + 38;
  const depth = 90;
  const tabs = [16, 60];
  const tabLength = 14;
  const holes: paper.Path[] = [];
  const parts: paper.Path[] = [];

  // The support face leans 15 degrees back. Measure the pocket perpendicular to it.
  const angle = Math.PI / 12;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const seat = (forward: number, up: number) =>
    `${32 - cos * forward + sin * up} ${height - 20 - sin * forward - cos * up}`;
  const top = 32 + Math.tan(angle) * (height - 20);
  const pocket = phone + 1;

  let side = `M${seat(0, 0)} L${top} 0 h5 Q${top + 9} 0 ${top + 10} 5`;

  side += `L${depth - 4} ${height - 16} Q${depth} ${height - 11} ${depth} ${height - 6} V${height}`;

  for (const x of [...tabs].reverse()) {
    side += `H${x + tabLength}v${stock}h-${tabLength}V${height}`;
    for (const center of [19, 19 + span]) {
      holes.push(rect(center - (stock + fit) / 2, x, stock + fit, tabLength));
    }
  }

  side += `H0 L${seat(pocket + 6, 6)} Q${seat(pocket + 6, 9)} ${seat(pocket + 3, 9)} L${seat(pocket, 9)} L${seat(pocket, 0)}`;

  const support = contour(side);
  const second = contour(side);

  second.translate(new paper.Point(depth + gap, 0));
  parts.push(support, second, rect(2 * (depth + gap), 0, width, depth, 8));
  for (const slot of holes) slot.translate(new paper.Point(2 * (depth + gap), 0));

  const z = (height + stock) / 2;

  return {
    ...plan(parts, holes),
    parts: [
      part('Base', [0, 1, 2, 3, 6], stock, [0, 0, stock / 2]),
      part('Left', [4], stock, [-span / 2, 0, z], [0.5, 0.5, 0.5, 0.5]),
      part('Right', [5], stock, [span / 2, 0, z], [0.5, 0.5, 0.5, 0.5]),
    ],
  };
};
