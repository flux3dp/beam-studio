import Shape from '@doodle3d/clipper-js';

import { ringWidth, subtract } from '../geometry';
import { validContours } from '../geometry/outline';
import { circle } from '../reader/shapes';
import type { Geometry, Hole, Point, Polygon, Side } from '../types';

export interface StockHole extends Point {
  diameter: number;
  intent: 'NPTH' | 'PTH';
  pad: number;
}

export interface Stock {
  height: number;
  id: string;
  outline: 'rectangle' | Polygon[];
  revision: string;
  vias: StockHole[];
  width: number;
}

// Numerical agreement of source exports, in mm. Physical registration still needs verification.
const epsilon = 0.001;
const sides: Side[] = ['top', 'bottom'];
const close = (a: number, b: number) => Math.abs(a - b) <= epsilon + 1e-9;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const positive = (v: number) => Number.isFinite(v) && v > 0 && v <= 1000;
const label = (v: string) => typeof v === 'string' && v.trim().length > 0 && v.length <= 128 && !/[\r\n\t]/.test(v);

// Stored ZIP contours are relative to the lower-left bounds of the blank.
// Reject malformed or partial shapes instead of silently restoring a rectangle.
function validOutline(outline: Polygon[], width: number, height: number): boolean {
  if (!Array.isArray(outline) || !outline.length || outline.length > 1024) return false;

  let vertices = 0;

  for (const path of outline) {
    if (!Array.isArray(path) || path.length < 3) return false;

    vertices += path.length;

    if (vertices > 4096) return false;

    for (const p of path) {
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;

      if (p.x < 0 || p.y < 0 || p.x > width || p.y > height) return false;
    }
  }

  const paths = outline.map((path) => path.map(({ x, y }) => ({ X: Math.round(x * 1e6), Y: Math.round(y * 1e6) })));

  if (!validContours(paths)) return false;

  const shape = new Shape(paths).simplify('pftEvenOdd');

  if (shape.paths.length !== paths.length || shape.areas().filter((area) => area > 0).length !== 1) return false;

  const { bottom, left, right, top } = shape.shapeBounds();

  return left === 0 && top === 0 && right / 1e6 === width && bottom / 1e6 === height;
}

export function validStock(value: unknown): value is Stock {
  if (!value || typeof value !== 'object') return false;

  const { height, id, outline, revision, vias, width } = value as Stock;

  if (!label(id) || !label(revision) || !positive(width) || !positive(height)) return false;

  if (!Array.isArray(vias) || !vias.length || vias.length > 1024) return false;

  if (outline !== 'rectangle' && !validOutline(outline, width, height)) return false;

  let plated = false;

  for (let i = 0; i < vias.length; i++) {
    const v = vias[i];

    if (!v || !positive(v.x) || !positive(v.y) || !positive(v.diameter) || !positive(v.pad)) return false;

    if (v.intent === 'PTH') {
      if (v.pad <= v.diameter) return false;

      plated = true;
    } else if (v.intent !== 'NPTH' || v.pad !== v.diameter) {
      return false;
    }

    if (Math.min(v.x, v.y, width - v.x, height - v.y) < v.pad / 2) return false;

    if (outline !== 'rectangle' && ringWidth(outline, { ...v, diameter: v.pad, tool: '' }) < 0) return false;

    // Protected disks must remain disjoint under even-odd clipping.
    for (let j = 0; j < i; j++) {
      if (distance(v, vias[j]) <= (v.pad + vias[j].pad) / 2 + 2 * epsilon) return false;
    }
  }

  return plated;
}

export const sensorStock: Stock = {
  height: 24,
  id: 'Sensor example',
  outline: 'rectangle',
  revision: '1',
  vias: [4, 32].flatMap((x) => [6, 10, 14, 18].map((y) => ({ diameter: 0.8, intent: 'PTH' as const, pad: 1.4, x, y }))),
  width: 36,
};

function clearance(p: Point, hole: Hole) {
  const a = hole.end;

  if (!a) return distance(p, hole) - hole.diameter / 2;

  const dx = a.x - hole.x;
  const dy = a.y - hole.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 ? Math.max(0, Math.min(1, ((p.x - hole.x) * dx + (p.y - hole.y) * dy) / length2)) : 0;

  return Math.hypot(p.x - hole.x - dx * t, p.y - hole.y - dy * t) - hole.diameter / 2;
}

function exclusion(center: Point, radius: number) {
  // Circumscribe to keep the entire outer pad inside the exclusion.
  const n = circle(center, radius).length;

  return circle(center, radius / Math.cos(Math.PI / n), n, Math.PI / n);
}

export function inspectStock(stock: Stock, holes: Hole[], faces: Record<Side, Geometry>) {
  const issues: string[] = [];
  const existing: number[] = [];
  const protect: Polygon[] = [];
  const unused: Point[] = [];
  const report = { existing, issues, protect, unused };
  const { bounds } = faces.top;
  const fmt = (n: number) => Number(n.toFixed(4));
  const location = (p: Point) => '(' + fmt(p.x - bounds.x) + ', ' + fmt(p.y - bounds.y) + ') mm';
  let totalIssues = 0;
  const issue = (message: string) => {
    if (totalIssues++ < 8) issues.push(message);
  };

  if (!validStock(stock)) {
    issue('Invalid stock. Import a template with disjoint, plated holes.');

    return report;
  }

  if (sides.some((side) => !faces[side].board.length || !faces[side].copper.length)) {
    issue('Pre-plated stock requires an outline and both copper faces.');

    return report;
  }

  if (
    sides.some(
      (side) => !close(faces[side].bounds.width, stock.width) || !close(faces[side].bounds.height, stock.height),
    )
  ) {
    issue(
      'Stock measures ' +
        stock.width +
        ' × ' +
        stock.height +
        ' mm. Board measures ' +
        fmt(bounds.width) +
        ' × ' +
        fmt(bounds.height) +
        ' mm. Select matching stock.',
    );

    return report;
  }

  const { height, width } = stock;
  const blank =
    stock.outline === 'rectangle'
      ? [
          [
            { x: 0, y: 0 },
            { x: width, y: 0 },
            { x: width, y: height },
            { x: 0, y: height },
          ],
        ]
      : stock.outline;
  const available = blank.map((path) => path.map(({ x, y }) => ({ x: x + bounds.x, y: y + bounds.y })));

  if (subtract(faces.top.board, available).length) {
    issue('Stock is missing material inside the design. Check the blank outline and cutouts.');

    return report;
  }

  const matched = new Set<number>();

  for (const via of stock.vias) {
    const p = { x: bounds.x + via.x, y: bounds.y + via.y };
    const probe: Hole = { ...p, diameter: 0, intent: via.intent, tool: '' };
    const radius = via.pad / 2;
    const at = location(p);
    let used = false;

    protect.push(via.intent === 'NPTH' ? circle(p, radius) : exclusion(p, radius));

    if (ringWidth(faces.top.board, probe) < radius) issue('Stock hole ' + at + ' crosses the outline or a cutout.');

    for (let i = 0; i < holes.length; i++) {
      const hole = holes[i];

      if (clearance(p, hole) > radius + epsilon) continue;

      if (hole.end || distance(p, hole) > epsilon + 1e-9) {
        issue('Hole ' + (i + 1) + ' overlaps stock ' + at + '. Correct its position in CAD.');
      } else if (hole.intent !== via.intent || !close(hole.diameter, via.diameter)) {
        issue(
          'Hole ' +
            (i + 1) +
            ' at ' +
            at +
            ' requires ' +
            via.intent +
            ' Ø' +
            via.diameter +
            ' mm. Check plating and diameter.',
        );
      } else if (used || matched.has(i)) {
        issue('Duplicate drill assignment at ' + at + '. Select one drill file.');
      } else {
        existing.push(i);
        matched.add(i);
        used = true;
      }
    }

    if (!used) unused.push(p);

    for (const side of sides) {
      const edge = ringWidth(faces[side].keep, probe);

      if (!used || via.intent === 'NPTH') {
        if (edge >= -radius - epsilon) {
          issue('Stock ' + at + ' touches retained ' + side + ' copper. Clear around the hole or revise the layout.');
        }
      } else if (edge < radius - epsilon) {
        issue('The ' + side + ' pad at ' + at + ' does not cover the stock ring. Check the pad size and alignment.');
      }
    }
  }

  holes.forEach((hole, i) => {
    if (hole.intent === 'PTH' && !matched.has(i)) {
      issue(
        'No matching plated hole for ' +
          (i + 1) +
          ' at ' +
          location(hole) +
          '. Check the template revision or use plain stock.',
      );
    }
  });

  if (totalIssues > issues.length) issues.push(String(totalIssues - issues.length) + ' additional stock conflicts.');

  existing.sort((a, b) => a - b);

  return report;
}
