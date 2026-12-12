import { Box3, BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';

import type { SheetBend } from '@core/app/components/dialogs/RecipeGenerator/types';

import type { Sheet } from './types';

type Vertex = [number, number, number, number, number];

// Split on identical longitudinal stations on both sides of the sheet, including faces
// that originally consisted of a single large triangle. Keep flat artwork coordinates.
export function bendSheet(sheet: Sheet, bend: SheetBend) {
  const { angle, axis, end, radius, start } = bend;
  const index = axis === 'x' ? 0 : 1;
  const count = Math.ceil(angle / (Math.PI / 36));
  const positions: number[] = [];
  const slices = new Map<number, number[]>();
  const texture: number[] = [];
  const point = (i: number): Vertex => [
    sheet.positions[3 * i],
    sheet.positions[3 * i + 1],
    sheet.z + sheet.positions[3 * i + 2] * sheet.thickness,
    sheet.uv?.[2 * i] ?? 0,
    sheet.uv?.[2 * i + 1] ?? 0,
  ];
  const write = (v: Vertex) => {
    const u = v[index];
    const t = Math.min(end, Math.max(start, u));
    const phi = (angle * (t - start)) / (end - start);
    const x = (radius - v[2]) * Math.sin(phi) + (u - t) * Math.cos(phi);
    const z = radius - (radius - v[2]) * Math.cos(phi) + (u - t) * Math.sin(phi);

    positions.push(index === 0 ? x : v[0], index === 1 ? x : v[1], z);

    if (sheet.uv) texture.push(v[3], v[4]);
  };
  const emit = (polygon: Vertex[]) => {
    // The existing detector tests straight triangular prisms. Each short chord
    // supplies its own tangent basis and shares the instance ID of the cover.
    const cap = polygon.every((p) => p[2] === sheet.z + sheet.thickness);
    const mean = polygon.reduce((sum, v) => sum + v[index], 0) / polygon.length;
    const segment = Math.min(count, Math.max(-1, Math.floor(((mean - start) * count) / (end - start))));
    const slice = slices.get(segment) ?? [];

    for (let i = 2; i < polygon.length; i++) {
      if (cap) {
        for (const v of [polygon[0], polygon[i - 1], polygon[i]]) {
          const coords = [v[0], v[1], 1];

          if (segment >= 0 && segment < count) {
            const middle = start + ((segment + 0.5) * (end - start)) / count;

            coords[index] = (((v[index] - middle) * count) / (end - start)) * 2 * radius * Math.sin(angle / count / 2);
          } else {
            coords[index] -= segment < 0 ? start : end;
          }

          slice.push(...coords);
        }
        slices.set(segment, slice);
      }

      write(polygon[0]);
      write(polygon[i - 1]);
      write(polygon[i]);
    }

    if (positions.length > 1200000) throw new RangeError('Excessive curved mesh');
  };

  for (let i = 0; i < sheet.positions.length / 3; i += 3) {
    let pending = [point(i), point(i + 1), point(i + 2)];
    const low = Math.min(...pending.map((p) => p[index]));
    const high = Math.max(...pending.map((p) => p[index]));

    for (let j = 0; j <= count; j++) {
      const limit = start + ((end - start) * j) / count;

      if (limit <= low) continue;

      if (limit >= high) break;

      const left: Vertex[] = [];
      const right: Vertex[] = [];

      for (const [k, a] of pending.entries()) {
        const b = pending[(k + 1) % pending.length];

        if (a[index] <= limit) left.push(a);

        if (a[index] >= limit) right.push(a);

        if ((a[index] - limit) * (b[index] - limit) < 0) {
          const mix = (limit - a[index]) / (b[index] - a[index]);
          const vertex = a.map((value, n) => value + (b[n] - value) * mix) as Vertex;

          left.push(vertex);
          right.push(vertex);
        }
      }
      emit(left);
      pending = right;
    }
    emit(pending);
  }

  const geometry = new BufferGeometry();

  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));

  const center = new Box3().setFromArray(positions).getCenter(new Vector3());

  geometry.center();
  geometry.computeVertexNormals();
  sheet.positions = geometry.getAttribute('position').array as Float32Array;
  sheet.normals = geometry.getAttribute('normal').array as Float32Array;
  sheet.bent = Array.from(slices, ([segment, values]) => {
    const straight = segment < 0 || segment >= count;
    const theta = angle * Math.max(0, Math.min(1, (segment + 0.5) / count));
    const factor = straight ? 1 : Math.cos(angle / count / 2);
    const r = (radius - sheet.z) * factor;
    const origin = new Vector3(0, 0, radius - r * Math.cos(theta)).setComponent(index, r * Math.sin(theta)).sub(center);
    const matrix = index === 0 ? new Matrix4().makeRotationY(-theta) : new Matrix4().makeRotationX(theta);

    matrix.setPosition(origin).scale(new Vector3(1, 1, sheet.thickness * factor));

    return { matrix: matrix.elements, positions: new Float32Array(values) };
  });

  if (sheet.uv) sheet.uv = new Float32Array(texture);

  geometry.dispose();

  return new Box3().setFromArray(sheet.positions);
}
