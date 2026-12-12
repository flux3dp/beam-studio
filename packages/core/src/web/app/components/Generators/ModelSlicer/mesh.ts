import type { XYZ } from './types';
import { MAX_BYTES, MAX_FACES, SliceError } from './types';

export interface Mesh {
  faces: XYZ[];
  size: XYZ;
  vertices: XYZ[];
}

/**
 * Weld identical STL vertices, then require two opposite directed uses of each edge.
 * Walking each vertex's link also catches two otherwise valid shells pinched at a point.
 * Faces and vertices share dense numeric ids so sections can join by edge, not proximity.
 */
export function meshFromTriangles(triangles: Iterable<XYZ[]>): Mesh {
  const vertices: XYZ[] = [];
  const ids = new Map<string, number>();
  const links: Array<Map<number, number>> = [];
  const faces: XYZ[] = [];
  const min: XYZ = [Infinity, Infinity, Infinity];
  const max: XYZ = [-Infinity, -Infinity, -Infinity];
  const id = (point: XYZ) => {
    const key = point.join(',');
    const known = ids.get(key);

    if (known !== undefined) return known;

    if (point.some((v) => !Number.isFinite(v))) throw new SliceError('mesh');

    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], point[i]);
      max[i] = Math.max(max[i], point[i]);
    }
    ids.set(key, vertices.length);
    links.push(new Map());

    return vertices.push([...point]) - 1;
  };

  for (const triangle of triangles) {
    if (faces.length >= MAX_FACES) throw new SliceError('limit');

    const [a, b, c] = triangle;
    const u = b.map((v, i) => v - a[i]);
    const v = c.map((n, i) => n - a[i]);
    const area = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);

    if (!area || !Number.isFinite(area)) throw new SliceError('mesh');

    const face: XYZ = [id(a), id(b), id(c)];

    for (let j = 0; j < 3; j++) {
      const adjacent = links[face[j]];
      const first = face[(j + 1) % 3];

      if (adjacent.has(first)) throw new SliceError('open');

      adjacent.set(first, face[(j + 2) % 3]);
    }
    faces.push(face);
  }

  if (!faces.length) throw new SliceError('mesh');

  for (const adjacent of links) {
    const start = adjacent.keys().next().value!;
    let current = start;

    do {
      const next = adjacent.get(current);

      if (next === undefined) throw new SliceError('open');

      adjacent.delete(current);
      current = next;
    } while (current !== start);

    if (adjacent.size) throw new SliceError('open');
  }

  const size: XYZ = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];

  if (size.some((value) => !Number.isFinite(value) || value <= 0)) throw new SliceError('mesh');

  for (const point of vertices) {
    for (let j = 0; j < 3; j++) point[j] -= min[j] + size[j] / 2;
  }

  return { faces, size, vertices };
}

function* binary(data: DataView, count: number) {
  const vertex = (i: number): XYZ => [
    data.getFloat32(i, true),
    data.getFloat32(i + 4, true),
    data.getFloat32(i + 8, true),
  ];

  for (let i = 0; i < count; i++) {
    const offset = 84 + 50 * i + 12;

    yield [vertex(offset), vertex(offset + 12), vertex(offset + 24)];
  }
}

function* ascii(source: string) {
  const number = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?`;
  const point = '(' + number + ')\\s+(' + number + ')\\s+(' + number + ')';
  const facet = new RegExp(
    'facet\\s+normal\\s+' +
      point +
      '\\s+outer\\s+loop' +
      ('\\s+vertex\\s+' + point).repeat(3) +
      '\\s+endloop\\s+endfacet\\s*',
    'iy',
  );
  const header = /^\s*solid\b[^\r\n]*\s+/i.exec(source);

  if (!header) throw new SliceError('mesh');

  facet.lastIndex = header[0].length;
  while (facet.lastIndex < source.length) {
    const offset = facet.lastIndex;
    const match = facet.exec(source);

    if (!match) {
      if (/^endsolid\b[^\r\n]*\s*$/i.test(source.slice(offset))) return;

      throw new SliceError('mesh');
    }

    const vertex = (i: number): XYZ => [Number(match[i]), Number(match[i + 1]), Number(match[i + 2])];

    yield [vertex(4), vertex(7), vertex(10)];
  }
  throw new SliceError('mesh');
}

// Validate byte counts before allocating mesh data, including binary headers starting with "solid".
export function parseSTL(buffer: ArrayBuffer) {
  if (!buffer.byteLength || buffer.byteLength > MAX_BYTES) throw new SliceError('file');

  const view = new DataView(buffer);
  const count = view.byteLength >= 84 ? view.getUint32(80, true) : -1;

  if (count >= 0 && view.byteLength === 84 + 50 * count) {
    if (count > MAX_FACES) throw new SliceError('limit');

    return meshFromTriangles(binary(view, count));
  }

  return meshFromTriangles(ascii(new TextDecoder().decode(buffer)));
}

// Original faceted spindle, built and sliced through exactly the same pipeline as a local file.
export function sampleMesh() {
  const facets = 32;
  const profiles = [12, 18, 23, 25, 24, 20, 15, 11, 10, 13, 16];
  const triangles: XYZ[][] = [];
  const rings = profiles.map((radius, i) =>
    Array.from({ length: facets }, (_, j): XYZ => {
      const a = (j * 2 * Math.PI) / facets;
      const r = radius * (1 + 0.08 * Math.sin(5 * a + i * 0.6));

      return [Math.cos(a) * r, Math.sin(a) * r, i * 6];
    }),
  );

  for (let j = 0; j < facets; j++) {
    const k = (j + 1) % facets;
    const top = rings[rings.length - 1];

    triangles.push([[0, 0, 0], rings[0][k], rings[0][j]], [[0, 0, 60], top[j], top[k]]);
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1];
      const b = rings[i];

      triangles.push([a[j], a[k], b[j]], [a[k], b[k], b[j]]);
    }
  }

  return meshFromTriangles(triangles);
}
