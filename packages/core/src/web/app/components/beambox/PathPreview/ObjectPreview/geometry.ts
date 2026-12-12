import { SVGPathData as SVG } from 'svg-pathdata';
import { Box3, ExtrudeGeometry, Path, Shape, Vector2 } from 'three';

import getClipperLib from '@core/helpers/clipper/getClipperLib';

import type { Bounds, ModelData, Outline, Point } from './types';

interface Vertex {
  X: number;
  Y: number;
}

interface Node {
  Childs(): Node[];
  Contour(): Vertex[];
}

type Owner = Pick<Outline, 'layer' | 'sourceId'>;

function mergeOwners(previous: Owner | undefined, next: Owner): Owner {
  if (!previous) return next;

  return {
    layer: previous.layer === next.layer ? next.layer : undefined,
    sourceId: previous.sourceId === next.sourceId ? next.sourceId : undefined,
  };
}

const precision = 1000;
const maxPoints = 60000;
const vertex = (x: number, y: number) => ({ X: Math.round(x * precision), Y: Math.round(y * precision) });
const vectors = (node: Node) => node.Contour().map(({ X, Y }) => new Vector2(X / precision, -Y / precision));

// Some verified parts (e.g. the village fence) are one perimeter split into
// unordered, sometimes reversed paths. Only accept a cycle of mutually unique
// endpoint matches within this part. A branch or missing edge invalidates it.
function stitchContours(fragments: Vertex[][], tolerance: number): Vertex[][] {
  // Bound the pairwise search independently of the vertex budget.
  if (fragments.length < 2 || fragments.length > 512 || !(tolerance > 0 && tolerance <= 0.31)) return [];

  const ends = fragments.flatMap((path) => [path[0], path.at(-1)!]);
  const mates = ends.map((point, i) => {
    let match = -1;

    for (const [j, other] of ends.entries()) {
      if (i === j || Math.hypot(other.X - point.X, other.Y - point.Y) > tolerance * precision) continue;

      if (match !== -1) return -1;

      match = j;
    }

    return match;
  });
  const visited = new Set<number>();
  const rings: Vertex[][] = [];

  for (let start = 0; start < ends.length; start += 2) {
    let entry = start;
    const ring: Vertex[] = [];

    while (!visited.has(entry >> 1)) {
      const index = entry >> 1;
      const path = fragments[index];
      const exit = entry ^ 1;
      const next = mates[exit];

      visited.add(index);

      if (next === -1 || mates[next] !== exit) break;

      for (const point of entry % 2 ? path.reverse() : path) {
        if (point.X !== ring.at(-1)?.X || point.Y !== ring.at(-1)?.Y) ring.push(point);
      }

      if (next === start && ring.length >= 3) rings.push(ring);

      entry = next;
    }
  }

  return rings;
}

/** Approximate transformed curves to 0.04 mm. Never close an open score just because it has three points. */
export function closedContours(
  outlines: Outline[],
  owners?: Map<string, Owner>,
  template = false,
  stitchMm = 0.1,
): Vertex[][] {
  const result: Vertex[][] = [];
  const fragments: Vertex[][] = [];
  const seen = template ? new Set<string>() : undefined;
  const same = (a: Vertex, b: Vertex) => a.X === b.X && a.Y === b.Y;
  let budget = maxPoints;

  for (const { d, layer, matrix, sourceId } of outlines) {
    if (d.length > 2000000) throw new RangeError('Path is too large');

    const commands = new SVG(d)
      .toAbs()
      .normalizeST()
      .normalizeHVZ(false)
      .qtToC()
      .matrix(...matrix)
      .annotateArcs().commands;
    let ring: Vertex[] = [];
    let x = 0;
    let y = 0;

    const finish = (closed: boolean) => {
      if (ring.length >= 3) {
        const first = ring[0];
        const last = ring[ring.length - 1];

        // A verified template can contain a rounded-off endpoint, or a panel
        // that traces its first edge twice before following the perimeter.
        if (template && !closed && ring.length >= 5 && same(first, ring[2]) && same(ring[1], last)) {
          ring.shift();
          closed = true;
        }

        const gap = Math.hypot(first.X - last.X, first.Y - last.Y);

        if (closed || gap <= (template ? precision * 0.2 : 0)) {
          if (seen) {
            const key = ring.map(({ X, Y }) => X + ',' + Y).join(' ');

            if (seen.has(key)) {
              ring = [];

              return;
            }

            seen.add(key);
          }

          result.push(ring);

          if (owners && layer) {
            for (const { X, Y } of ring) {
              const key = X + ',' + Y;
              const previous = owners.get(key);

              owners.set(key, mergeOwners(previous, { layer, sourceId }));
            }
          }
        } else if (template) {
          fragments.push(ring);
        }
      } else if (template && !closed && ring.length === 2 && !same(ring[0], ring[1])) {
        fragments.push(ring);
      }

      ring = [];
    };

    for (const cmd of commands) {
      if (cmd.type === SVG.CLOSE_PATH) {
        finish(true);
        continue;
      }

      if (!('x' in cmd && 'y' in cmd)) continue;

      if (cmd.type === SVG.MOVE_TO) {
        if (template && ring.length > 1 && same(ring[ring.length - 1], vertex(cmd.x, cmd.y))) continue;

        finish(false);
      }

      if (cmd.type === SVG.ARC && (x !== cmd.x || y !== cmd.y)) {
        // Sample in mm. svg-pathdata 6's aToC applies the SVG rotation in degrees
        // as radians, distorting even circles when the packer rotates a sheet.
        const radians = Math.PI / 180;
        const angle = cmd.xRot * radians;
        const start = cmd.phi1! * radians;
        const sweep = cmd.phi2! * radians - start;
        const radius = Math.max(cmd.rX, cmd.rY);
        // Keep the midpoint, including the extremum of a half ellipse.
        const count = 2 * Math.ceil((Math.abs(sweep) / 2) * Math.sqrt(radius / (8 * 0.04)));

        if (!Number.isFinite(count) || count > budget) throw new RangeError('Invalid or excessive arc');

        for (let i = 1; i < count; i++) {
          const phi = start + (sweep * i) / count;
          const dx = cmd.rX * Math.cos(phi);
          const dy = cmd.rY * Math.sin(phi);

          ring.push(
            vertex(
              cmd.cX! + dx * Math.cos(angle) - dy * Math.sin(angle),
              cmd.cY! + dx * Math.sin(angle) + dy * Math.cos(angle),
            ),
          );
          budget -= 1;
        }
      }

      if (cmd.type === SVG.CURVE_TO) {
        const bend = Math.max(
          Math.hypot(x - 2 * cmd.x1 + cmd.x2, y - 2 * cmd.y1 + cmd.y2),
          Math.hypot(cmd.x1 - 2 * cmd.x2 + cmd.x, cmd.y1 - 2 * cmd.y2 + cmd.y),
        );
        const count = Math.min(256, Math.ceil(Math.sqrt((0.75 * bend) / 0.04)));

        for (let i = 1; i < count; i += 1) {
          const t = i / count;
          const s = 1 - t;
          const cubic = (a: number, b: number, c: number, end: number) =>
            s ** 3 * a + 3 * s * s * t * b + 3 * s * t * t * c + t ** 3 * end;

          ring.push(vertex(cubic(x, cmd.x1, cmd.x2, cmd.x), cubic(y, cmd.y1, cmd.y2, cmd.y)));
          budget -= 1;
        }
      }

      x = cmd.x;
      y = cmd.y;
      ring.push(vertex(x, y));
      budget -= 1;

      if (budget < 0 || !Number.isFinite(x + y) || Math.max(Math.abs(x), Math.abs(y)) > 100000) {
        throw new RangeError('Invalid or excessive preview geometry');
      }
    }

    finish(false);
  }

  return fragments.length ? result.concat(stitchContours(fragments, stitchMm)) : result;
}

// Even-odd nesting works across independent SVG elements regardless of their winding.
export function makeShapes(rings: Vertex[][]): Shape[] {
  if (!rings.length) return [];

  const lib = getClipperLib();
  const clipper = new lib.Clipper();
  const tree: Node = new lib.PolyTree();

  clipper.AddPaths(rings, lib.PolyType.ptSubject, true);
  clipper.Execute(lib.ClipType.ctUnion, tree);

  const shapes: Shape[] = [];
  const pending = [...tree.Childs()];
  let remaining = maxPoints;

  while (pending.length) {
    const node = pending.pop()!;
    const shape = new Shape(vectors(node));

    remaining -= node.Contour().length;

    for (const hole of node.Childs()) {
      shape.holes.push(new Path(vectors(hole)));
      remaining -= hole.Contour().length;
      pending.push(...hole.Childs());
    }

    if (remaining < 0) throw new RangeError('Too many intersections');

    shapes.push(shape);
  }

  return shapes;
}

export function buildModel(art: Bounds, outlines: Outline[], stock?: Point[]): ModelData {
  const owners = new Map<string, Owner>();
  const shapes = makeShapes(stock ? [stock.map(([x, y]) => vertex(x, y))] : closedContours(outlines, owners));
  // Clipper reorders paths, can reverse them, and nests holes from other layers.
  // Recover ownership from the outer boundary alone. A mixed boundary remains individually paintable.
  const layers = (stock ? [] : shapes).map((shape) => {
    let owner: Owner | undefined;

    for (const point of shape.getPoints()) {
      const { X, Y } = vertex(point.x, -point.y);
      const pointOwner = owners.get(X + ',' + Y);

      if (pointOwner) owner = mergeOwners(owner, pointOwner);
    }

    return owner;
  });

  if (!shapes.length) {
    if (stock) throw new Error('Unusable contour');

    // A bitmap or an open engraving gets a flat blank at its actual document size.
    const { height, width, x, y } = art;

    shapes.push(
      new Shape([
        new Vector2(x, -y),
        new Vector2(x + width, -y),
        new Vector2(x + width, -y - height),
        new Vector2(x, -y - height),
      ]),
    );
  }

  // Unit depth lets the inspector change thickness without triangulating a second time.
  const geometry = new ExtrudeGeometry(shapes, { bevelEnabled: false, depth: 1, steps: 1 });
  // ExtrudeGeometry emits adjacent cap and wall groups for each input shape.
  const pieces = layers.map((owner, i) => {
    const { count, start } = geometry.groups[2 * i];

    return { count: count + geometry.groups[2 * i + 1].count, ...owner, start };
  });
  const position = geometry.getAttribute('position');
  const box = new Box3().setFromArray(position.array);
  const bounds = { height: box.max.y - box.min.y, width: box.max.x - box.min.x, x: box.min.x, y: -box.max.y };

  if (!(bounds.width > 0 && bounds.height > 0)) throw new Error('Empty model');

  const uv = new Float32Array(position.count * 2);

  for (let i = 0; i < position.count; i += 1) {
    uv[2 * i] = (position.getX(i) - art.x) / art.width;
    uv[2 * i + 1] = 1 - (-position.getY(i) - art.y) / art.height;
  }

  return {
    bounds,
    normals: geometry.getAttribute('normal').array as Float32Array,
    pieces,
    positions: position.array as Float32Array,
    uv,
  };
}
