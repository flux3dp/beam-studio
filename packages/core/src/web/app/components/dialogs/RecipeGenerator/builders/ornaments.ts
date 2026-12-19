import paper from 'paper';

import { LIMITS, SCENE_PER_MM } from '../constants';
import type { CoasterForm, CoasterShape, Ornament } from '../types';

import { cartoucheFoot, plateMotif, plateStrip, rimMotif, scenicBase } from './flourishes';
import { circle, compound, roundedRect } from './geometry';

// All dimensions below are scene units (10 per mm). The borders are filled bands, not
// additional cut contours. The inner contour runs backwards to leave the centre open.
export function coasterOutline(shape: CoasterShape, size: number, inset = 0): paper.Path {
  const center = size / 2;
  const radius = center - inset;

  if (shape === 'circle') return circle(center, center, radius);

  if (shape === 'rounded-square') {
    return roundedRect({ height: radius * 2, width: radius * 2, x: inset, y: inset }, Math.max(4, 40 - inset));
  }

  if (shape === 'shield' || shape === 'hexagon') {
    const d =
      shape === 'shield'
        ? 'M0 14 Q26 14 50 0 Q74 14 100 14 L100 52 C100 78 78 92 50 100 C22 92 0 78 0 52 Z'
        : 'M25 0 H75 L100 50 L75 100 H25 L0 50 Z';
    const path = new paper.Path({ insert: false, pathData: d });

    path.scale(radius / 50, new paper.Point(50, 50));
    path.translate(new paper.Point(center - 50, center - 50));

    return path;
  }

  const path = new paper.Path({ insert: false });
  const octagon = shape === 'octagon';
  const count = octagon ? 8 : 24;

  for (let i = 0; i < count; i++) {
    const angle = ((i + (octagon ? 0.5 : 0)) * 2 * Math.PI) / count;
    const r = octagon ? radius / Math.cos(Math.PI / 8) : radius - (i % 2) * size * 0.035;

    path.add(new paper.Point(center + r * Math.cos(angle), center + r * Math.sin(angle)));
  }
  path.closed = true;

  if (!octagon) path.smooth({ type: 'continuous' });

  return path;
}

type Contour = (inset: number) => paper.Path;

const band = (edge: Contour, inset: number, thickness: number) => {
  const inside = edge(inset + thickness);

  inside.reverse();

  return edge(inset).pathData + ' ' + inside.pathData;
};

// Common layout for engraving and controls. Distances in the form use mm,
// layout distances below use scene units. Holes start 4 mm from each end.
export function trimLayout(values: Ornament, width: number, height: number, shape?: CoasterShape, holes = false) {
  const { frame, trim = {} } = values;
  const accent = frame === 'sprig' ? 'laurel' : trim.accent;
  const rule = frame === 'sprig' ? undefined : frame;
  const hasRule = Boolean(rule && rule !== 'none');
  const weight = (trim.weight ?? 0.5) * 10;
  const thickness =
    rule === 'double' ? weight * 1.5 + 6 : rule === 'bead' ? (trim.diameter ?? 1.1) * 10 : hasRule ? weight : 0;
  const holeLimit = holes && hasRule ? Math.floor(35 - thickness) : 35;
  const allowance = height * 0.38 - 25 - thickness;
  const insetMax = accent && !shape ? Math.min(holeLimit, Math.floor(allowance - (hasRule ? 8 : 0))) : holeLimit;
  const inset = Math.min(insetMax, (trim.inset ?? 2) * 10);
  const gapMax = Math.min(40, Math.floor(allowance - inset));
  const defaultGap = trim.position && trim.position !== 'both' ? 2.4 : rule === 'double' ? 2.1 : 1.6;
  const gap = hasRule ? (shape ? 8 : Math.min(gapMax, (trim.gap ?? defaultGap) * 10)) : 0;
  const start = inset + thickness + gap;
  const depthMax = Math.floor(
    Math.min(80, shape ? width * 0.16 - start * 0.45 : Math.min(width * 0.114, height * 0.38 - start)),
  );
  const depth = accent ? Math.min((trim.depth ?? 5.5) * 10, depthMax) : 0;
  const extent = accent ? start + depth : hasRule ? inset + thickness : 0;
  const top = trim.position !== 'bottom';
  const bottom = trim.position !== 'top';

  const spanMax = Math.floor(Math.min(width - 2 * (start + 16), width * 0.88));
  const spanMin = Math.min(spanMax, Math.ceil(depth * 6.4));
  const ratio =
    accent === 'spark' ? (rule === 'bead' ? 0.8 : 2.35) : accent === 'laurel' || accent === 'alpine' ? 5.6 : 5;
  const natural = depth * ratio;
  const bodyMin = Math.ceil(natural * 0.78);
  const bodyMax = Math.min(spanMax, Math.floor(natural * 1.36));

  return {
    accent,
    bodyMax,
    bodyMin,
    bodyWidth: Math.max(
      bodyMin,
      Math.min(bodyMax, trim.bodyWidth === undefined ? Math.round(natural) : trim.bodyWidth * 10),
    ),
    bottom,
    depth,
    depthMax,
    extent,
    gap,
    gapMax,
    hasRule,
    hideLines: trim.hideLines,
    holes,
    inset,
    insetMax,
    pitch: (trim.pitch ?? 3.6) * 10,
    rule,
    span: trim.span,
    spanMax,
    spanMin,
    sparse: trim.sparse,
    start,
    thickness,
    top,
    weight,
  };
}

type Layout = ReturnType<typeof trimLayout>;

// Split at the real corners. The lobes of a scalloped rim each get their own
// centre. A shield's tip and shoulders stay fixed as the spacing changes.
function intervals(guide: paper.Path, shape?: CoasterShape) {
  const length = guide.length;

  if (shape === 'circle' || shape === 'scallop') {
    return Array.from({ length: 12 }, (_, i) => [(i * length) / 12, ((i + 1) * length) / 12]);
  }

  const offsets = guide.segments.map(({ location }) => location.offset);

  return offsets.map((offset, i) => [offset, offsets[i + 1] ?? length]);
}

function beads(edge: Contour, layout: Layout, shape?: CoasterShape) {
  const { inset, pitch, thickness } = layout;
  const guide = edge(inset + thickness / 2);
  const dots: string[] = [];
  const width = thickness / 2;
  const place = (offset: number, r: number) => {
    const p = guide.getPointAt(offset);

    dots.push(circle(p.x, p.y, r).pathData);
  };

  for (const [start, end] of intervals(guide, shape)) {
    const span = end - start;
    const count = Math.max(1, Math.round(span / pitch));

    if (shape === 'scallop' || shape === 'circle') {
      place(start, width);
      for (let i = 1; i < count; i++) place(start + (span * i) / count, width * 0.65);
    } else if (shape === 'shield' || shape === 'octagon' || shape === 'hexagon') {
      place(start, width);
      for (let i = 1; i < count; i++) place(start + (span * i) / count, width * 0.72);
    } else if (span > pitch * 0.68) {
      const vertical = Math.abs(guide.getTangentAt((start + end) / 2).y) > 0.99;

      if (layout.holes && !shape && vertical) {
        // Start at the clearance on both sides of the screw and divide the
        // remaining rail evenly instead of deleting dots from a complete rail.
        const half = span / 2;
        const usable = half - 40 - width;
        const n = Math.max(1, Math.round(usable / pitch + 0.5));

        if (usable < width) continue;

        for (let i = 0; i < n; i++) {
          const distance = half - (usable * (i + 0.5)) / (n - 0.5);

          place(start + half - distance, width);
          place(start + half + distance, width);
        }
      } else {
        for (let i = 0; i < count; i++) place(start + (span * (i + 0.5)) / count, width);
      }
    }
  }

  return dots.join(' ');
}

// A scenic or heraldic composition has two focal points, always upright for
// landscapes. Scale into the inscribed area rather than turning trees around a rim.
function medallion(layout: Layout, shape: CoasterShape, size: number) {
  const { accent, depth, start } = layout;
  const shield = shape === 'shield';
  const inner = size - start * 2;
  const forest = accent === 'alpine';
  const front = compound(plateMotif(forest ? 'alpine' : 'fleur', depth < 40));
  const back = compound(forest ? scenicBase() : cartoucheFoot(depth < 40));
  // The engraved garland follows the shoulders of the shield. Transform the
  // Bézier tangents as well as the points so the scrolls retain smooth joins.
  const heraldic = shield && !forest;

  if (heraldic) {
    for (const [motif, curvature] of [
      [front, 280],
      [back, -265],
    ] as const) {
      for (const path of motif.children as paper.Path[]) {
        for (const { handleIn, handleOut, point } of path.segments) {
          const slope = point.x / curvature;

          point.y += (point.x * slope) / 2;
          handleIn.y += handleIn.x * slope;
          handleOut.y += handleOut.x * slope;
        }
      }
    }
  }

  const y = size / 2;
  const flat = shape === 'hexagon' || shape === 'rounded-square' || shape === 'octagon';
  const scale = Math.min(
    depth / (heraldic ? 60 : front.bounds.height),
    (inner * (shield ? 0.47 : 0.51)) / front.bounds.width,
    (inner * 0.105) / 60,
  );

  front.scale(scale);

  const offset = flat ? 0.42 : 0.355;

  front.position = new paper.Point(y, y - inner * (heraldic ? 0.374 : shield ? 0.316 : offset));

  if (forest && layout.sparse) return [front.pathData];

  back.scale(heraldic ? scale * 0.84 : scale);
  back.position = new paper.Point(y, y + inner * (heraldic ? 0.39 : shield ? 0.334 : offset));

  return [front.pathData, back.pathData];
}

// Two uninterrupted branches rise from the base of the circular wreath.
// Each leaf pair has its own tangent so the gaps follow the curve at all sizes.
function laurelBranches(mid: number, radius: number, depth: number) {
  const count = Math.max(7, Math.min(24, Math.round((Math.PI * radius) / (depth * 1.24))));
  const step = Math.PI / (count + 1);
  const scale = Math.min(depth / 60, (radius * step) / 78);
  const half = scale * 2.8;
  const angle = step * 0.49;
  const x = Math.sin(angle);
  const y = Math.cos(angle);
  const outer = radius + half;
  const inner = radius - half;
  const branch = [
    `M${x * outer} ${y * outer} A${outer} ${outer} 0 0 0 ${x * outer} ${-y * outer} L${x * inner} ${-y * inner} A${inner} ${inner} 0 0 1 ${x * inner} ${y * inner} Z`,
  ];
  const pair = compound('M8 28 Q28 14 25 -22 Q5 -1 8 28 Z M-8 21 Q-30 6 -26 -28 Q-5 -10 -8 21 Z');

  for (let i = 1; i <= count; i++) {
    const leaves = pair.clone({ insert: false });

    leaves.scale(scale * (i === 1 || i === count ? 0.78 : 1), new paper.Point(0, 0));
    leaves.translate(new paper.Point(radius, 0));
    leaves.rotate((i * 180) / (count + 1) - 90, new paper.Point(0, 0));
    branch.push(leaves.pathData);
  }

  const side = compound(branch.join(' '));
  const other = side.clone({ insert: false });

  other.scale(-1, 1, new paper.Point(0, 0));

  const cap = 13 * scale;
  const badge = (v: number) => `M0 ${v - cap} l${cap * 0.7} ${cap} ${-cap * 0.7} ${cap} ${-cap * 0.7} ${-cap} Z`;
  const wreath = compound([side.pathData, other.pathData, badge(radius), badge(-radius)].join(' '));

  wreath.translate(new paper.Point(mid, mid));

  return wreath.pathData;
}

// Every flat side gets its own end treatment. A scalloped rim anchors the
// motifs to the peaks. The local x-axis follows the tangent of the guide.
function wreath(edge: Contour, layout: Layout, shape: CoasterShape, size: number) {
  const { accent, depth, start } = layout;

  if (!accent) return '';

  const guide = edge(start + depth * (accent === 'wave' && shape === 'scallop' ? 0.72 : 0.58));
  const portrait = accent === 'fleur' || accent === 'alpine';
  const paths: string[] = portrait ? medallion(layout, shape, size) : [];
  const master = compound(rimMotif(accent, depth < 46));
  const flower = shape === 'scallop';
  const round = shape === 'circle';
  const at = (offset: number) => guide.getPointAt((offset + guide.length) % guide.length);
  const place = (item: paper.CompoundPath, offset: number, scale: number, flip = false) => {
    const copy = item.clone({ insert: false });
    const origin = new paper.Point(0, 0);
    const tangent = at(offset + 1).subtract(at(offset - 1));

    copy.scale(flip ? -scale : scale, scale, origin);
    copy.rotate(tangent.angle, origin);
    copy.translate(at(offset));
    paths.push(copy.pathData);
  };
  const gem = compound('M-10 0 L0 -15 L10 0 L0 15 Z');
  const sprout = compound(
    'M-37 7 C-16 -2 -9 -28 12 -27 C39 -27 38 8 19 7 C7 6 8 -10 18 -9 C24 -8 21 -2 20 -1 C31 -1 27 -23 10 -20 C-7 -18 -14 7 -37 7 Z M-23 14 C-6 10 -6 -1 2 -5 C1 9 16 14 28 15 C11 24 -6 11 -23 19 Z',
  );
  const mid = size / 2;

  if (round && accent === 'laurel' && !layout.sparse) return laurelBranches(mid, guide.bounds.width / 2, depth);

  if (portrait) {
    // Leave the shoulders free. The two sides grow from the same centreline.
    const side = guide.getNearestLocation(new paper.Point(size, shape === 'shield' ? mid - size * 0.035 : mid)).offset;
    const reach = Math.min(depth * 1.22, size * 0.094);

    if (layout.sparse || accent === 'alpine') return paths.join(' ');

    const space = at(side).y - guide.segments[2].point.y - reach;
    const scroll =
      shape === 'shield' && space > depth * 1.9
        ? compound(
            sprout.pathData +
              ' M-44 6 Q-77 -16 -119 2 Q-85 -27 -44 -1 Z M-48 14 Q-80 23 -94 9 Q-75 11 -61 10 Z M-43 -9 Q-66 -22 -81 -23 Q-48 -30 -43 -9 Z',
          )
        : sprout;

    for (const i of [-1, 0, 1]) {
      const offset = side + i * reach;
      const scale = Math.min(depth / 65, reach / 85);
      const stamp = !i ? gem : scroll;

      place(stamp, offset, scale, i > 0);

      const item = compound(paths[paths.length - 1]);

      item.scale(-1, 1, new paper.Point(mid, mid));
      paths.push(item.pathData);
    }

    return paths.join(' ');
  }

  if (accent === 'spark' && !layout.sparse && layout.rule !== 'bead' && shape === 'rounded-square') {
    const r = Math.min(depth * 0.28, size * 0.025);

    for (const x of [guide.bounds.left, guide.bounds.right]) {
      for (const y of [guide.bounds.top, guide.bounds.bottom]) {
        const mark = gem.clone({ insert: false });

        mark.scale(r / 15);
        mark.position = new paper.Point(x + (x < mid ? r : -r), y + (y < mid ? r : -r));
        paths.push(mark.pathData);
      }
    }
  }

  const sections = intervals(guide, shape);

  for (const [index, [a, b]] of sections.entries()) {
    const span = b - a;

    if (span < depth * 0.94) continue;

    const radial = round || flower;
    const pitch = accent === 'laurel' ? 1.74 : accent === 'wave' ? 3.1 : 4.8;

    if (radial && layout.sparse && index % (accent === 'spark' ? 3 : 2) !== 0) continue;

    if (!radial && layout.sparse && (accent !== 'spark' || layout.rule === 'bead')) {
      // Keep opposite sides paired, even on polygons whose edges are already
      // too short to fit multiple repeats in the full arrangement.
      if (shape === 'octagon' && index % 2 === 0) continue;

      if (shape === 'hexagon' && index % 3 !== 0) continue;

      if (shape === 'rounded-square' && Math.abs(at((a + b) / 2).x - mid) > size / 4) continue;

      if (shape === 'shield' && Math.abs(at((a + b) / 2).x - mid) < size / 4) continue;
    }

    const count = radial || layout.sparse || accent === 'spark' ? 1 : Math.max(1, Math.floor(span / (depth * pitch)));
    const step = span / count;
    const footprint = accent === 'wave' ? (flower || shape === 'rounded-square' ? 234 : 208) : flower ? 125 : 110;
    const scale = Math.min(depth / 60, step / footprint) * (shape === 'shield' ? 0.8 : 1);

    for (let i = 0; i < count; i++) {
      const x = a + step * (i + (radial ? 0 : 0.5));
      const point = at(x);
      const flip = accent === 'laurel' && point.x > mid;
      const anchor = accent === 'laurel' && Math.abs(point.x - mid) < 0.01;

      if (accent === 'spark') {
        if (radial && index % 3 !== 0) {
          place(gem, x, scale * 0.75);
        } else {
          place(master, x, scale);

          if (layout.sparse || (layout.rule === 'bead' && shape === 'rounded-square')) continue;

          for (const direction of [-1, 1]) {
            const p = at(x + direction * Math.min(depth * 0.8, step * 0.32));

            paths.push(circle(p.x, p.y, scale * 5.5).pathData);
          }
        }
      } else if (accent === 'deco') {
        const diagonal = shape === 'octagon' && index % 2 === 0;

        place(master, x, diagonal ? scale * 0.83 : scale);

        const end = Math.min(116, (step * 0.43) / scale);

        if (!layout.sparse && !diagonal && end > 86 && !flower && !round && shape !== 'shield') {
          const marks = compound(`M48 11 H${end - 13} V0 H${end} V5 H${end - 8} V16 H48 Z M62 0 H${end - 20} V5 H62 Z`);

          place(marks, x, scale);
          place(marks, x, scale, true);
        }
      } else if (accent === 'wave') {
        place(master, x, flower && layout.sparse ? Math.min(scale * 1.06, step / 234) : scale);

        if (!flower && !layout.sparse && (radial || i < count - 1)) place(gem, x + step * 0.5, scale * 0.8);
      } else {
        place(anchor ? gem : master, x, scale, flip);

        if (!layout.sparse && (radial || i < count - 1)) {
          const p = at(x + step * 0.5);

          paths.push(circle(p.x, p.y, scale * 5).pathData);
        }
      }
    }
  }

  return paths.join(' ');
}

// Open chamfered corners leave the holes visible. The inset follows
// the bevel and the two arms end before the lettering or centre ornament.
function corners(layout: Layout, width: number, height: number) {
  const { inset, weight } = layout;
  const arm = Math.min(width * 0.125, 180);
  const drop = Math.min(height * 0.21, 115);
  const notch = Math.min(drop * 0.44, 26);
  const corner = compound(
    `M0 ${drop} V${notch} L${notch} 0 H${arm} V${weight} H${notch + weight * 0.4} L${weight} ${notch + weight * 0.4} V${drop} Z`,
  );
  const parts: string[] = [];

  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const item = corner.clone({ insert: false });

      item.scale(sx, sy, new paper.Point(0, 0));
      item.translate(new paper.Point(sx === 1 ? inset : width - inset, sy === 1 ? inset : height - inset));
      parts.push(item.pathData);
    }
  }

  return parts.join(' ');
}

export function stripWidth(layout: Layout, width: number, letteringWidth: number) {
  const proportional = Math.min(width * (layout.accent === 'alpine' ? 0.6 : 0.72), letteringWidth * 1.18);

  return Math.min(
    layout.spanMax,
    Math.max(layout.spanMin, layout.span === undefined ? proportional : layout.span * 10),
  );
}

export function makeFrame(
  layout: Layout,
  edge: Contour,
  width: number,
  height: number,
  shape?: CoasterShape,
  letteringWidth = width,
) {
  const { accent, bottom, depth, inset, rule, start, top, weight } = layout;
  const strokes: string[] = [];

  if (rule === 'corner') strokes.push(corners(layout, width, height));

  if (rule === 'double' || rule === 'line') strokes.push(band(edge, inset, weight));

  if (rule === 'double') strokes.push(band(edge, inset + weight + 6, weight / 2));

  if (rule === 'bead') strokes.push(beads(edge, layout, shape));

  if (!accent) return strokes;

  if (shape) return [...strokes, wreath(edge, layout, shape, width)];

  const spread = layout.hideLines ? undefined : stripWidth(layout, width, letteringWidth);
  const buildStrip = (foot = false) => {
    const motif = plateStrip(accent, spread, depth, foot, rule === 'bead');

    if (layout.hideLines) motif.scale(layout.bodyWidth / motif.bounds.width, 1);

    return motif;
  };
  let strip = buildStrip();
  const y = start + depth / 2;

  strip.position = new paper.Point(width / 2, y);

  if (top) strokes.push(strip.pathData);

  if (bottom) {
    if (accent === 'fleur') {
      strip = buildStrip(true);
    } else if (accent !== 'alpine' && accent !== 'wave') {
      strip.scale(1, -1);
    }

    strip.position = new paper.Point(width / 2, height - y);
    strokes.push(strip.pathData);
  }

  return strokes;
}

// Compute the largest centred disk that leaves the border visible. Ignore the
// name and central motif, which are expected to sit beneath a cup.
export function clearDiameterMm(paths: string[], size: number) {
  const centre = new paper.Point(size / 2, size / 2);
  let radius = size / 2;

  for (const d of paths) {
    const edge = compound(d).getNearestPoint(centre);

    radius = Math.min(radius, edge.getDistance(centre));
  }

  return Math.floor(radius * 2) / SCENE_PER_MM;
}

// A new size can change the number of repeated motifs. Rebuild the actual rim
// before suggesting a whole-mm size and never propose one outside recipe limits.
export function suggestCoasterSize(form: CoasterForm, currentMm: number, diameterMm: number, clearMm: number) {
  const limit = LIMITS.coaster.size.max;
  let sizeMm = currentMm;
  let space = clearMm;

  for (let index = 0; index < 4 && sizeMm < limit && space < diameterMm; index++) {
    sizeMm = Math.min(limit, Math.ceil(sizeMm + (diameterMm - space) / Math.max(0.5, space / sizeMm)));

    const size = sizeMm * SCENE_PER_MM;
    const layout = trimLayout(form, size, size, form.shape);
    const edge = (inset: number) => coasterOutline(form.shape, size, inset);

    space = clearDiameterMm(makeFrame(layout, edge, size, size, form.shape), size);
  }

  return space >= diameterMm ? sizeMm : null;
}
