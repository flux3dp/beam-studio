import { Quaternion, Vector3 } from 'three';

import { descendants } from './kinematics';
import type { Assembly, Instance, Part, Sheet } from './types';

interface Face {
  area: number;
  center: Vector3;
  normal: Vector3;
  tangent: Vector3;
}

const cell = 3;
const key = (x: number, y: number, z: number) => [x, y, z].join('/');

// In an extrusion each straight side consists of two triangles. Read one per side, using the
// actual outward normals (including hole walls) instead of assuming a particular winding.
function squareFaces(sheet: Sheet, item: Instance, add: (face: Face) => void) {
  if (sheet.bent) return;

  const { contours, normals, positions, thickness, z } = sheet;
  const rotation = new Quaternion(...item.rotation);
  const emit = (center: Vector3, normal: Vector3, tangent: Vector3, area: number) => {
    center.applyQuaternion(rotation).add(new Vector3(...item.position));
    add({ area, center, normal: normal.applyQuaternion(rotation), tangent: tangent.applyQuaternion(rotation) });
  };

  if (contours.length === 1 && contours[0].length === 4) {
    const points = contours[0].map(([x, y]) => new Vector3(x, y, 0));
    const edges = points.map((p, i) => points[(i + 1) % 4].clone().sub(p));
    const side = edges[0].length();

    if (
      side > 0 &&
      side <= 12 &&
      edges.every(
        (edge, i) =>
          Math.abs(edge.length() - side) < 0.04 && Math.abs(edge.dot(edges[(i + 1) % 4])) < 0.01 * side * side,
      )
    ) {
      for (const sign of [-1, 1]) {
        const center = points[0]
          .clone()
          .lerp(points[2], 0.5)
          .setZ(z + (sign > 0 ? thickness : 0));

        emit(center, new Vector3(0, 0, sign), edges[0].clone().normalize(), side * side);
      }
    }
  }

  if (thickness > 12) return;

  for (let i = 0; i < positions.length; i += 9) {
    if (Math.abs(normals[i + 2]) > 1e-5 || positions[i + 2] + positions[i + 5] + positions[i + 8] !== 1) continue;

    const a = positions[i + 2] === 0 ? i : i + 3;
    const b = positions[i + 8] === 0 ? i + 6 : i + 3;
    const width = Math.hypot(positions[a] - positions[b], positions[a + 1] - positions[b + 1]);

    if (Math.abs(width - thickness) > Math.max(0.04, thickness * 0.025)) continue;

    const center = new Vector3(
      (positions[a] + positions[b]) / 2,
      (positions[a + 1] + positions[b + 1]) / 2,
      z + thickness / 2,
    );

    emit(center, new Vector3().fromArray(normals, i), new Vector3(0, 0, 1), width * thickness);
  }
}

export function prepareSnap(assembly: Assembly, library: Map<string, Part>, id: string) {
  const moving = descendants(assembly.joints, id);
  const sources: Face[] = [];
  const targets = new Map<string, Face[]>();
  const index = (face: Face) => {
    const k = key(...cellOf(face.center));
    const bucket = targets.get(k) ?? [];

    bucket.push(face);
    targets.set(k, bucket);
  };

  for (const item of assembly.instances) {
    for (const sheet of library.get(item.partId)?.sheets ?? []) {
      squareFaces(sheet, item, moving.has(item.id) ? (face) => sources.push(face) : index);
    }
  }

  return (offset: Vector3, axis?: Vector3) => {
    let best = cell ** 2;
    let result: undefined | { contact: Vector3; correction: Vector3 };

    for (const source of sources) {
      const next = source.center.clone().add(offset);
      const [x, y, z] = cellOf(next);

      for (let i = x - 1; i <= x + 1; i++) {
        for (let j = y - 1; j <= y + 1; j++) {
          for (let k = z - 1; k <= z + 1; k++) {
            for (const target of targets.get(key(i, j, k)) ?? []) {
              const distance = next.distanceToSquared(target.center);

              if (
                distance >= best ||
                distance > source.area * 0.36 ||
                Math.abs(source.area - target.area) > source.area * 0.025 ||
                source.normal.dot(target.normal) > -0.9999
              ) {
                continue;
              }

              const alignment = Math.abs(source.tangent.dot(target.tangent));

              if (alignment > 0.01 && alignment < 0.9999) continue;

              const correction = target.center.clone().sub(next);

              if (axis) {
                const along = correction.clone().projectOnVector(axis);

                if (along.distanceTo(correction) > 0.025) continue;

                correction.copy(along);
              }

              best = distance;
              result = { contact: target.center, correction };
            }
          }
        }
      }
    }

    return result;
  };
}

function cellOf({ x, y, z }: Vector3): [number, number, number] {
  return [Math.floor(x / cell), Math.floor(y / cell), Math.floor(z / cell)];
}
