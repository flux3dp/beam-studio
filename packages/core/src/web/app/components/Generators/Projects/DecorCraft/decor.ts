import paper from 'paper';

import { circle, compound, fitInto } from '../../../dialogs/RecipeGenerator/builders/geometry';
import { MIN_TEXT_HEIGHT_MM } from '../../../dialogs/RecipeGenerator/constants';
import { part } from '../parts';
import type { Builder } from '../types';
import { contour, gap, plan, rect } from '../Workshop/geometry';

export const clock: Builder = ({ values: { diameter, inset, length, shaft } }) => {
  const r = diameter / 2;
  const inner = r - inset - length;

  if (inner < Math.max(12, shaft / 2 + 4)) return null;

  const center = new paper.Point(r, r);
  const marks: paper.Path[] = [];
  // At noon the double mark reaches 1.5 weights from the centreline
  // and its neighbouring dot another 0.42. Leave clearance within one tick.
  const tickSpacing = (r - inset) * Math.sin(Math.PI / 30);
  const weight = Math.min(3, r / 28, tickSpacing / 2.3);

  for (let i = 0; i < 60; i++) {
    const angle = i * 6;

    if (i === 0) {
      for (const dx of [-weight, weight]) {
        marks.push(rect(r + dx - weight / 2, inset, weight, length, weight * 0.42));
      }
    } else {
      const w = i % 15 === 0 ? weight * 1.6 : weight;
      const mark =
        i % 5 === 0 ? rect(r - w / 2, inset, w, length, w * 0.42) : circle(r, inset + weight / 2, weight * 0.42);

      mark.rotate(angle, center);
      marks.push(mark);
    }
  }

  return plan([circle(r, r, r)], [circle(r, r, shaft / 2)], marks);
};

export const flowerGrid: Builder = ({ values: { hole, mouth, rim, web } }) => {
  const r = mouth / 2 + rim;
  const pitch = hole + web;
  const holes: paper.Path[] = [];
  const reach = (mouth - hole) / 2;
  const dy = (pitch * Math.sqrt(3)) / 2;
  const rows = Math.floor(reach / dy);

  // Stagger odd rows by half a pitch. Include only full cells clear of the vase lip.
  for (let row = -rows; row <= rows; row++) {
    const y = row * dy;
    const xMax = Math.sqrt(Math.max(0, reach ** 2 - y ** 2));
    const offset = row % 2 ? 0.5 : 0;
    const last = Math.floor(xMax / pitch - offset + 1e-8);

    for (let col = -last - 2 * offset; col <= last; col++) {
      if (holes.length >= 250) return null;

      holes.push(circle(r + (col + offset) * pitch, r + y, hole / 2));
    }
  }

  return holes.length >= 7 ? plan([circle(r, r, r)], holes) : null;
};

export const ornament: Builder = ({ values: { fit, height, hole, stock, width } }) => {
  const r = width / 2;
  const h = height / 2;
  const s = (stock + fit) / 2;
  const cap = Math.min(13, r * 0.5);
  const inset = s + 3;
  const holes = [-1, 1].map((side) => circle(r + (side * (s + cap)) / 2, 6, hole / 2));

  // The second sheet occupies the centerline all the way to the top. Balance the two cord holes around it.
  if ((cap - Math.max(s, stock / 2)) / 2 < hole / 2 + 1.6 || cap <= inset + 2) return null;

  const parts: paper.Path[] = [];

  for (let i = 0; i < 2; i++) {
    const x = r + i * (width + gap);
    const body = contour(`M${x - s} ${height}V${h}h${2 * s}V${height}H${x + cap}v-11
      C${x + cap} ${height - 15} ${x + r} ${h * 1.55} ${x + r} ${h}
      S${x + cap} 15 ${x + cap} 11V0H${x - cap}V11
      C${x - cap} 15 ${x - r} ${h * 0.45} ${x - r} ${h}
      S${x - cap} ${height - 15} ${x - cap} ${height - 11}V${height}`);

    if (i) body.rotate(180, new paper.Point(x, h));

    parts.push(body);
    for (const sign of [1, -1]) {
      const top = Math.max(14, h * 0.4);
      const aperture = contour(`M${x + inset} ${top}Q${x + r} ${h} ${x + inset} ${height - top}
        C${x + inset + 2} ${h * 1.3} ${x + inset + 2} ${h * 0.7} ${x + inset} ${top}`);

      aperture.scale(sign, 1, new paper.Point(x, h));
      holes.push(aperture);
    }
  }

  // plan() writes the cord holes and two pairs of apertures before the panels.
  // Both flat drawings already have their slots opening at opposite ends.
  const a = Math.SQRT1_2;

  return {
    ...plan(parts, holes),
    parts: [
      part('Cord panel', [0, 1, 2, 3, 6], stock, [0, 0, h], [a, 0, 0, a]),
      part('Cross panel', [4, 5, 7], stock, [0, 0, h], [0.5, 0.5, 0.5, 0.5]),
    ],
  };
};

export const rack: Builder = ({ values: { fit, height, opening, pitch, stock, tubes } }) => {
  if (tubes > 1 && pitch - opening < 5 - 1e-7) return null;

  const depth = opening + 30;
  const width = (tubes - 1) * pitch + opening + 42;
  const slot = stock + fit;
  const holes: paper.Path[] = [];
  const parts = [rect(0, 0, width, depth, 6)];

  for (let i = 0; i < tubes; i++) {
    holes.push(circle(21 + opening / 2 + i * pitch, depth / 2, opening / 2));
  }

  // Each end panel faces along the shelf. Its two 9 mm tabs straddle the open arch.
  for (const [index, center] of [9, width - 9].entries()) {
    for (const z of [5, depth - 14]) holes.push(rect(center - slot / 2, z, slot, 9));

    const x = index * (depth + gap);
    const y = depth + gap + stock;
    const arch = Math.min(height * 0.65, depth);

    parts.push(
      contour(`M${x} ${y}h5v${-stock}h9v${stock}h${depth - 28}v${-stock}h9v${stock}h5
      v${height}h-9v${-arch / 2}c0 ${-arch * 0.67} ${18 - depth} ${-arch * 0.67} ${18 - depth} 0v${arch / 2}h-9`),
    );
  }

  const shelf = holes.length;
  const x = width / 2 - 9;
  const z = (height + stock) / 2;

  return {
    ...plan(parts, holes),
    parts: [
      part(
        'Shelf',
        Array.from({ length: shelf + 1 }, (_, i) => i),
        stock,
        [0, 0, height + stock / 2],
      ),
      part('Left', [shelf + 1], stock, [-x, 0, z], [0.5, -0.5, -0.5, 0.5]),
      part('Right', [shelf + 2], stock, [x, 0, z], [0.5, 0.5, 0.5, 0.5]),
    ],
  };
};

export const rosette: Builder = ({ values: { diameter, hub, petals, rim } }) => {
  const r = diameter / 2;
  const inner = hub / 2;
  const outer = r - rim;
  const split = inner + (outer - inner) * 0.43;
  const center = new paper.Point(r, r);
  const holes: paper.Path[] = [];
  const angle = Math.PI / petals;

  if (outer - inner < 17 || inner * Math.sin(angle) < 1.25) return null;

  // Keep each pair of Bézier controls inside its own wedge. Stagger the rings by half a petal.
  for (const [start, end, offset] of [
    [inner, split - 1.5, 0],
    [split + 1.5, outer, 0.5],
  ]) {
    const length = end - start;
    const w = Math.min(length * 0.53, (start + length * 0.38) * Math.tan(angle) - 1.2);

    if (w < 1.4) return null;

    for (let i = 0; i < petals; i++) {
      const petal = contour(`M${r} ${r - start}c${w * 0.65} ${-length * 0.38} ${w} ${-length * 0.73} 0 ${-length}
        c${-w} ${length * 0.27} ${-w * 0.65} ${length * 0.62} 0 ${length}`);

      petal.rotate(((i + offset) * 360) / petals, center);
      holes.push(petal);
    }
  }

  // Shorter arcs avoid ambiguous intersection tests near the tips of the broadest petals.
  const frame = circle(r, r, r);

  for (const curve of [...frame.curves]) curve.divideAtTime(0.5);

  return plan([frame], holes);
};

export const pennant: Builder = ({ lines, outline, values: { gap: thickness, height, slot, width } }) => {
  if (slot <= thickness || width - 2 * (slot + 8) < 8) return null;

  const h = height * 0.7;
  const c = width / 2;
  const body = contour(`M6 0H${width - 6}q6 0 6 6V${h}L${c} ${height}L0 ${h}V6Q0 0 6 0`);
  const holes = [8, width - slot - 8].map((x) => rect(x, 8, slot, thickness, thickness * 0.4));
  const text = compound(outline(lines[0]));
  const y = 14 + thickness;
  const size = Math.min(width * 0.3, height * 0.25);

  if (!fitInto(text, { height: h - y - 5, width: width - 16, x: 8, y }) || text.bounds.height < MIN_TEXT_HEIGHT_MM) {
    return null;
  }

  const peaks = contour('M0 12L9 2L14 8L21 0L32 12H29L21 3L14 11L9 5L3 12');

  fitInto(peaks, { height: size * 0.45, width: size, x: c - size / 2, y: h });

  return plan([body], holes, [text, peaks, circle(c - size * 0.09, h + size * 0.09, size * 0.045)]);
};
