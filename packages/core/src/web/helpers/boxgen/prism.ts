import { Box2, Euler, Quaternion, Shape, Vector2 } from 'three';

import type { Pose } from '@core/app/components/beambox/PathPreview/AssemblyLab/types';
import { nutPocketDepth, nutPocketWidth } from '@core/app/constants/boxgen-constants';
import type { IController, IPlaneShape } from '@core/interfaces/IBoxgen';

import type { BoxRole } from './boxKitData';
import { toothCount } from './shapeHelper';

interface Panel extends IPlaneShape {
  pose: Pose;
  text: BoxRole;
}

export function boxInsets({ cover, sheetThickness, sides }: IController) {
  return {
    height: (cover ? 2 : 1) * sheetThickness,
    width: 2 * sheetThickness * (sides === undefined ? 1 : Math.tan(Math.PI / sides)),
  };
}

export function prismDimensions(data: IController) {
  const { height, joint, sheetThickness: thickness, sides, teethLength, width } = data;

  if (!sides || !Number.isInteger(sides) || sides < 3 || sides > 12 || joint === 't-slot') return null;

  if (![width, height, thickness].every((v) => Number.isFinite(v) && v > 0)) return null;

  if (joint === 'finger' && !(Number.isFinite(teethLength) && teethLength >= 1)) return null;

  const turn = (2 * Math.PI) / sides;
  const apothem = width / (2 * Math.tan(turn / 2));
  const inset = boxInsets(data);
  const insideHeight = height - inset.height;
  const half = (width - inset.width) / 2;
  // Work from the intersection of the two inner planes. At an obtuse interior corner
  // the projecting end's inner tip determines where the neighbouring wall must stop.
  // For triangles limit the tip itself to the neighbour's outer plane.
  const reach = sides === 3 ? thickness / Math.sin(turn) : inset.width / 2;
  const trim = sides <= 4 ? 0 : reach * Math.cos(turn);
  const span = 2 * (half - trim);
  const minimum = joint === 'finger' ? 6 : 1;

  if (span < minimum || insideHeight < minimum || thickness < 0.1 || Math.max(width, height) > 10000) return null;

  return { apothem, half, insideHeight, reach, sides, span, trim, turn };
}

export function prismFingerLimit(data: IController) {
  const dimensions = prismDimensions({ ...data, joint: 'edge' });

  if (!dimensions) return 0;

  const minimum = Math.min(dimensions.span, dimensions.insideHeight);

  return minimum < 6 ? 0 : minimum - 2;
}

// Symmetric fingers shared by caps and walls. Leave at least 1 mm of stock between cuts.
function tabs(span: number, length: number): Array<[number, number]> {
  const size = Math.min(length, span - 2);
  const count = Math.min(250, Math.max(1, Math.floor((span + size - 2) / (2 * size))));

  return Array.from({ length: count }, (_, i) => {
    const start = (2 * i - count + 0.5) * size;

    return [start, start + size];
  });
}

function profile(points: Vector2[]) {
  const bounds = new Box2().setFromPoints(points);
  const center = bounds.getCenter(new Vector2());
  const { x: width, y: height } = bounds.getSize(new Vector2());
  // SVG +Y points down. Assembly Lab reflects it back up when building the mesh.
  const mm = (n: number) => Math.round(n * 1000) / 1000;
  const shape = new Shape(points.map(({ x, y }) => new Vector2(mm(x - center.x), mm(center.y - y))));

  shape.closePath();

  return { center, height, shape, width };
}

export function prismPanels(data: IController): Panel[] {
  const dimensions = prismDimensions(data);

  if (!dimensions) return [];

  const { apothem, half, insideHeight, reach, sides, span, trim, turn } = dimensions;
  const { cover, height, joint, sheetThickness: t, teethLength, width } = data;
  // Allow for rounding each of the mating vertices to the 0.001 mm contour grid.
  // Without clearance, diagonal contacts can turn into tiny overlaps after import.
  const clearance = 0.005;
  const fingers = joint === 'finger';
  const capTabs = fingers ? tabs(span, teethLength) : [];
  const rim: Vector2[] = [];

  for (let i = 0; i < sides; i++) {
    const angle = turn * i;
    const point = (x: number, y = 0) => {
      rim.push(new Vector2(x, y - apothem).rotateAround(new Vector2(), angle));
    };

    point(-width / 2);
    for (const [a, b] of capTabs) {
      point(a - clearance);
      point(a - clearance, t + clearance);
      point(b + clearance, t + clearance);
      point(b + clearance);
    }
  }

  const cap = profile(rim);
  const z = (height - t) / 2;
  const panels: Panel[] = [
    { ...cap, pose: { position: [0, cap.center.y, -z], rotation: [0, 1, 0, 0] }, text: 'Bottom' },
  ];

  if (cover) panels.unshift({ ...cap, pose: { position: [0, cap.center.y, z], rotation: [0, 0, 0, 1] }, text: 'Top' });

  const edge: Vector2[] = [];
  const point = (x: number, y: number) => edge.push(new Vector2(x, y));
  const bottom = t - height / 2;
  const top = bottom + insideHeight;
  const short = half - trim - clearance;
  const long = half + reach - clearance;
  const vertical = fingers ? tabs(insideHeight, teethLength) : [];
  const mid = (top + bottom) / 2;

  point(-short, bottom);
  for (const [a, b] of capTabs) {
    point(a, bottom);
    point(a, bottom - t);
    point(b, bottom - t);
    point(b, bottom);
  }
  point(long, bottom);
  for (const [a, b] of vertical) {
    point(long, mid + a - clearance);
    point(short, mid + a - clearance);
    point(short, mid + b + clearance);
    point(long, mid + b + clearance);
  }
  point(long, top);

  if (cover) {
    for (const [a, b] of capTabs) {
      point(-a, top);
      point(-a, top + t);
      point(-b, top + t);
      point(-b, top);
    }
  }

  point(-short, top);
  for (const [a, b] of vertical) {
    point(-short, mid - a);
    point(-long, mid - a);
    point(-long, mid - b);
    point(-short, mid - b);
  }

  const wall = profile(edge);

  for (let i = 0; i < sides; i++) {
    const angle = turn * i;
    const center = new Vector2(wall.center.x, t / 2 - apothem).rotateAround(new Vector2(), angle);
    const rotation = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, angle, 'ZYX'));

    panels.push({
      ...wall,
      pose: {
        position: [center.x, center.y, wall.center.y],
        rotation: [rotation.x, rotation.y, rotation.z, rotation.w],
      },
      text: `Side ${i + 1}`,
    });
  }

  return panels;
}

// The front/back panel has concave slots on adjacent edges. Compare the
// nearest screw and nut rectangles in the same corner coordinate system.
function crossingSlots(data: IController) {
  const { depth, height, sheetThickness, teethLength, tSlotDiameter, tSlotLength } = data;
  const nearest = (size: number) => size / 2 - (toothCount(size, sheetThickness, teethLength) - 1) * teethLength;
  const x = nearest(depth);
  const y = nearest(height);
  const neck = tSlotLength - nutPocketDepth(tSlotDiameter);
  const sections = [
    { end: neck, radius: tSlotDiameter / 2, start: sheetThickness },
    { end: tSlotLength, radius: nutPocketWidth(tSlotDiameter) / 2, start: neck },
  ];

  return sections.some((a) =>
    sections.some(
      (b) => x + a.radius >= b.start && x - a.radius <= b.end && y + b.radius >= a.start && y - b.radius <= a.end,
    ),
  );
}

export function prismWarning(
  data: IController,
  { canvasHeight, canvasWidth }: { canvasHeight: number; canvasWidth: number },
) {
  if (data.sides === undefined) {
    if (data.joint === 't-slot' && data.tSlotLength <= data.sheetThickness + nutPocketDepth(data.tSlotDiameter)) {
      return 'tSlot_length_warning';
    }

    if (data.joint === 't-slot') {
      const shortest = Math.min(data.width, data.depth, data.height);

      if (toothCount(shortest, data.sheetThickness, data.teethLength) < data.tSlotCount) {
        return 'polygon_size_warning';
      }
    }

    // The front and back each have opposing side slots, plus opposing
    // vertical slots with a lid. A through-cut would split the panel.
    if (
      data.joint === 't-slot' &&
      (data.tSlotLength * 2 >= data.depth ||
        data.tSlotLength * (data.cover ? 2 : 1) >= data.height ||
        crossingSlots(data))
    ) {
      return 'tSlot_overlap_warning';
    }

    const inset = boxInsets(data);

    return data.width > inset.width && data.depth > inset.width && data.height > inset.height
      ? undefined
      : 'polygon_size_warning';
  }

  const panels = prismPanels(data);

  if (!panels.length) return 'polygon_size_warning';

  if (panels.some(({ height, width }) => height > canvasHeight || width > canvasWidth)) return 'polygon_fit_warning';

  return undefined;
}
