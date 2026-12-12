import { Box3, ExtrudeGeometry, type Shape, type Vector2 } from 'three';

import { closedContours, makeShapes } from '../ObjectPreview/geometry';
import type { Point } from '../ObjectPreview/types';

import { bendSheet } from './bend';
import type { CutLayer, Part, Sheet, Source } from './types';

const precision = 1000;

// Canonical winding start and local coordinates make references independent of SVG
// path command spelling, layout translation, or an editor's choice of first vertex.
function signature(sheets: Sheet[]) {
  let hash = 2166136261;
  const add = (value: number) => {
    hash = Math.imul(hash ^ Math.round(value * precision), 16777619);
  };

  for (const sheet of sheets) {
    add(sheet.thickness);
    for (const points of sheet.contours) {
      let first = 0;

      for (let i = 1; i < points.length; i++) {
        if (points[i][0] < points[first][0] || (points[i][0] === points[first][0] && points[i][1] < points[first][1])) {
          first = i;
        }
      }
      add(points.length);
      for (let i = 0; i < points.length; i++) {
        const [x, y] = points[(first + i) % points.length];

        add(x);
        add(y);
      }
    }
  }

  return (hash >>> 0).toString(36);
}

// Move the complete panel, including its apertures, in integer contour space. Converting
// bed coordinates to Float32 first can turn a 100 mm panel at x=441.96 into 100.00003 mm.
function centerPanel(rings: ReturnType<typeof closedContours>) {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;

  for (const ring of rings) {
    for (const { X, Y } of ring) {
      left = Math.min(left, X);
      right = Math.max(right, X);
      top = Math.min(top, Y);
      bottom = Math.max(bottom, Y);
    }
  }

  const x = Math.round((left + right) / 2);
  const y = Math.round((top + bottom) / 2);

  for (const ring of rings) {
    for (const point of ring) {
      point.X -= x;
      point.Y -= y;
    }
  }

  return { x: x / precision, y: y / precision };
}

interface Level {
  layer: CutLayer;
  origin?: { x: number; y: number };
  shapes: Shape[];
}

export function buildParts(sources: Source[], canvasIds: string[]): Part[] {
  const parts: Part[] = [];
  const eligible = new Set<string>();
  const counts = new Map<string, number>();
  let bytes = 0;
  let vertices = 0;

  for (const source of sources) {
    const levels: Level[] = [];

    const template = source.kit?.id.startsWith('template/');

    for (const layer of source.layers) {
      const rings = closedContours(layer.outlines, undefined, template, source.kit?.stitchMm);

      vertices += rings.reduce((n, ring) => n + ring.length, 0);

      if (vertices > 120000) throw new RangeError('Part outline budget exceeded');

      const origin = source.kit && source.layers.length === 1 && rings.length ? centerPanel(rings) : undefined;

      const shapes = makeShapes(rings);

      if (shapes.length) levels.push({ layer, origin, shapes });
    }

    if (!levels.length) continue;

    const emit = (stack: Level[], group: boolean, parentId?: string) => {
      const depth = stack.reduce((sum, level) => sum + level.layer.thickness, 0);
      const box = new Box3();
      let z = -depth / 2;
      const sheets = stack.map(({ layer, origin, shapes }) => {
        const mesh = new ExtrudeGeometry(shapes, { bevelEnabled: false, depth: 1, steps: 1 });
        const positions = mesh.getAttribute('position').array as Float32Array;
        const normals = mesh.getAttribute('normal').array as Float32Array;
        const contours = shapes.flatMap((shape) =>
          [shape, ...shape.holes].map((path) => path.getPoints().map((p: Vector2): Point => [p.x, p.y])),
        );

        box.union(new Box3().setFromArray(positions));
        mesh.dispose();
        bytes += positions.byteLength + normals.byteLength;

        const { color, material, opacity, thickness } = layer;
        const sheet: Sheet = { color, contours, material, normals, opacity, positions, thickness, z };

        if (layer.art && origin) {
          const [a, b, c, d, e, f] = layer.outlines[0].matrix;
          const determinant = a * d - b * c;

          if (Math.abs(determinant) > 1e-10) {
            const uv = new Float32Array((positions.length / 3) * 2);

            for (let i = 0, j = 0; i < positions.length; i += 3) {
              const x = positions[i] + origin.x - e;
              const y = -positions[i + 1] + origin.y - f;

              uv[j++] = (d * x - c * y) / determinant / layer.art.width;
              uv[j++] = 1 - (a * y - b * x) / determinant / layer.art.height;
            }
            sheet.art = layer.art;
            sheet.uv = uv;
            bytes += uv.byteLength;
          }
        }

        z += thickness;

        return sheet;
      });

      if (bytes > 64000000 || parts.length >= 1024) throw new RangeError('Part mesh budget exceeded');

      const x = (box.max.x + box.min.x) / 2;
      const y = (box.max.y + box.min.y) / 2;
      const width = box.max.x - box.min.x;
      const height = box.max.y - box.min.y;

      if (!(width > 0 && height > 0 && depth > 0 && Number.isFinite(x + y + width + height + depth))) {
        throw new RangeError('Degenerate part');
      }

      for (const sheet of sheets) {
        for (let i = 0; i < sheet.positions.length; i += 3) {
          sheet.positions[i] -= x;
          sheet.positions[i + 1] -= y;
        }
        for (const ring of sheet.contours) {
          for (const point of ring) {
            point[0] -= x;
            point[1] -= y;
          }
        }
      }

      const { canvasId, kit, name } = source;
      const base = kit ? source.id : [canvasId, group ? 'g' : 'p', signature(sheets)].join('/');
      const index = counts.get(base) ?? 0;

      counts.set(base, index + 1);

      const id = base + '/' + index;

      const part = { canvasId, depth, group, height, id, kit, name, parentId, sheets, width };

      if (template && kit?.bend && sheets.length === 1) {
        const sheet = sheets[0];
        const bounds = bendSheet(sheet, kit.bend);

        bytes += sheet.positions.byteLength + sheet.normals.byteLength + (sheet.uv?.byteLength ?? 0);

        if (bytes > 64000000) throw new RangeError('Curved part mesh budget exceeded');

        part.width = bounds.max.x - bounds.min.x;
        part.height = bounds.max.y - bounds.min.y;
        part.depth = bounds.max.z - bounds.min.z;
      }

      parts.push(part);
      eligible.add(canvasId);

      return id;
    };

    if (source.kit) {
      emit(levels, false);
      continue;
    }

    const grouped = source.group && levels.reduce((n, level) => n + level.shapes.length, 0) > 1;
    const parentId = grouped ? emit(levels, true) : undefined;

    for (const { layer, shapes } of levels) {
      for (const shape of shapes) emit([{ layer, shapes: [shape] }], false, parentId);
    }
  }

  return canvasIds.every((id) => eligible.has(id)) ? parts : [];
}
