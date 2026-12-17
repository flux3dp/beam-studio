import { SVGPathData as SVG } from 'svg-pathdata';

export type CornerStyle = 'chamfer' | 'round';

export interface Corner {
  size: number;
  style: CornerStyle;
}

export interface CornerModel {
  corners: Record<number, Corner>;
  source: string;
  version: 1;
}

type Point = { x: number; y: number };
type Command = InstanceType<typeof SVG>['commands'][number];
type Endpoint = Command & Point;

interface Contour {
  closed: boolean;
  closing?: Endpoint;
  vertices: Endpoint[];
}

const line = ({ x, y }: Point): Endpoint => ({ relative: false, type: SVG.LINE_TO, x, y });
const encode = (command: Command) => SVG.encode([command]);

function contours(source: Command[] | string): Contour[] {
  const commands =
    typeof source === 'string' ? new SVG(source).toAbs().normalizeHVZ(false).normalizeST().commands : source;
  const result: Contour[] = [];
  let contour: Contour | undefined;

  for (const command of commands) {
    if (command.type === SVG.MOVE_TO) {
      contour = { closed: false, vertices: [command] };
      result.push(contour);
    } else if (contour && command.type === SVG.CLOSE_PATH) {
      // A redundant Z must not replace an explicit curved return with a line.
      if (contour.closed) continue;

      contour.closed = true;

      const first = contour.vertices[0];
      const last = contour.vertices.at(-1)!;

      if (contour.vertices.length > 1 && first.x === last.x && first.y === last.y) {
        contour.closing = contour.vertices.pop();
      } else {
        contour.closing = line(first);
      }
    } else if (contour && 'x' in command && 'y' in command) {
      if (contour.closed) {
        contour = { closed: false, vertices: [contour.vertices[0]] };
        result.push(contour);
      }

      contour.vertices.push(command);
    }
  }

  return result;
}

/** Path.init expects an explicit final edge to the M point before Z. */
export function nodeEditPath(source: string): string {
  return contours(source)
    .map(({ closed, closing, vertices }) => vertices.map(encode).join('') + (closed ? encode(closing!) + 'Z' : ''))
    .join('');
}

function cornerAngle({ closed, closing, vertices }: Contour, index: number) {
  const count = vertices.length;
  const current = vertices[index];
  const previous = vertices[(index + count - 1) % count];
  const next = vertices[(index + 1) % count];
  const incoming = index === 0 ? closing : current;
  const outgoing = index === count - 1 ? closing : next;

  if (
    (!closed && (index === 0 || index === count - 1)) ||
    incoming?.type !== SVG.LINE_TO ||
    outgoing?.type !== SVG.LINE_TO
  ) {
    return null;
  }

  const lengthIn = Math.hypot(previous.x - current.x, previous.y - current.y);
  const lengthOut = Math.hypot(next.x - current.x, next.y - current.y);

  if (!lengthIn || !lengthOut) return null;

  const before = { x: (previous.x - current.x) / lengthIn, y: (previous.y - current.y) / lengthIn };
  const after = { x: (next.x - current.x) / lengthOut, y: (next.y - current.y) / lengthOut };
  const cross = before.x * after.y - before.y * after.x;

  if (Math.abs(cross) < 1e-10) return null;

  const dot = before.x * after.x + before.y * after.y;
  // Equivalent half-angle identities; choose the one without subtractive cancellation.
  const cotHalf = dot >= 0 ? (1 + dot) / Math.abs(cross) : Math.abs(cross) / (1 - dot);

  return { after, before, cotHalf, lengthIn, lengthOut, sweep: cross < 0 ? 1 : 0 };
}

export function eligibleCorners(commands: Command[]): Set<number> {
  const indices = new Set<number>();
  let index = 0;

  for (const contour of contours(commands)) {
    for (let i = 0; i < contour.vertices.length; i++) {
      if (cornerAngle(contour, i)) indices.add(index);

      index++;
    }
  }

  return indices;
}

export const vertexList = (source: string) =>
  contours(source).flatMap((contour) =>
    contour.vertices.map(({ x, y }, i) => ({ eligible: Boolean(cornerAngle(contour, i)), x, y })),
  );

function cornerCuts(contour: Contour, corners: CornerModel['corners'], offset: number) {
  const cuts = contour.vertices.map((_, i) => {
    const corner = corners[offset + i];
    const angle = corner?.size > 0 && cornerAngle(contour, i);

    if (!angle) return null;

    const trim = corner.size * (corner.style === 'round' ? angle.cotHalf : 1);

    return { ...angle, corner, trim };
  });

  return cuts.map((cut, i) => {
    if (!cut) return null;

    const previous = cuts[(i + cuts.length - 1) % cuts.length];
    const next = cuts[(i + 1) % cuts.length];
    const scale = Math.min(
      1,
      cut.lengthIn / (cut.trim + (previous?.trim ?? 0)),
      cut.lengthOut / (cut.trim + (next?.trim ?? 0)),
    );

    return { ...cut, scale };
  });
}

/** Use the same neighboring trims as the renderer, including unselected chamfers. */
export function limitedRadii({ corners, source }: CornerModel, indices: number[]) {
  if (!indices.some((i) => corners[i]?.style === 'round')) return null;

  const selected = new Set(indices);
  let count = 0;
  let min = Infinity;
  let max = 0;
  let offset = 0;

  for (const contour of contours(source)) {
    cornerCuts(contour, corners, offset).forEach((cut, i) => {
      if (!cut || cut.corner.style !== 'round' || cut.scale >= 1 - 1e-10 || !selected.has(offset + i)) return;

      const radius = cut.corner.size * cut.scale;

      count += 1;
      min = Math.min(min, radius);
      max = Math.max(max, radius);
    });
    offset += contour.vertices.length;
  }

  return count ? { count, max, min } : null;
}

export function renderCorners({ corners, source }: CornerModel): string {
  if (!Object.values(corners).some((corner) => corner.size > 0)) return source;

  let offset = 0;

  return contours(source)
    .map((contour) => {
      const { closed, closing, vertices } = contour;
      const cuts = cornerCuts(contour, corners, offset);

      offset += vertices.length;

      const joins = vertices.map((p, i) => {
        const cut = cuts[i];

        if (!cut) return { entry: p, exit: p, join: '' };

        const { scale } = cut;
        const trim = cut.trim * scale;
        const entry = { x: p.x + trim * cut.before.x, y: p.y + trim * cut.before.y };
        const exit = { x: p.x + trim * cut.after.x, y: p.y + trim * cut.after.y };
        const radius = cut.corner.size * scale;
        const join =
          cut.corner.style === 'round'
            ? `A${radius} ${radius} 0 0 ${cut.sweep} ${exit.x} ${exit.y}`
            : encode(line(exit));

        return { entry, exit, join };
      });

      const first = joins[0];
      const output = [`M${first.exit.x} ${first.exit.y}`];
      const appendEdge = (edge: Endpoint, index: number) => {
        const { entry, join } = joins[index];

        output.push(encode(edge.type === SVG.LINE_TO ? line(entry) : edge), join);
      };

      for (let i = 1; i < vertices.length; i++) appendEdge(vertices[i], i);

      if (closed) {
        appendEdge(closing!, 0);
        output.push('Z');
      }

      return output.join('');
    })
    .join('');
}

export function transformSource(source: string, matrix: Pick<DOMMatrix, 'a' | 'b' | 'c' | 'd' | 'e' | 'f'>): string {
  return new SVG(source)
    .toAbs()
    .normalizeHVZ(false)
    .normalizeST()
    .matrix(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f)
    .encode();
}

/** Moving nodes preserves ordinal identity. Rebuilding topology preserves only unambiguous surviving anchors. */
export function editSource(model: CornerModel, source: string, topologyChanged: boolean): CornerModel {
  const vertices = vertexList(source);
  const corners: CornerModel['corners'] = {};
  const key = (p: Point) => `${p.x},${p.y}`;
  const positions = new Map<string, number>();
  const old = topologyChanged ? vertexList(model.source) : [];

  if (topologyChanged) {
    vertices.forEach((p, i) => positions.set(key(p), positions.has(key(p)) ? -1 : i));

    const seen = new Set<string>();

    for (const p of old) {
      if (seen.has(key(p))) positions.delete(key(p));

      seen.add(key(p));
    }
  }

  for (const [index, corner] of Object.entries(model.corners)) {
    const i = topologyChanged ? positions.get(key(old[Number(index)])) : Number(index);

    if (i !== undefined && vertices[i]?.eligible) corners[i] = corner;
  }

  return { ...model, corners, source };
}

/** Split a source ellipse in its own coordinate system, retaining both SVG arc flags. */
export function splitArc(start: Point, arcD: string, fraction: number) {
  const arc = new SVG(`M${start.x} ${start.y}${arcD}`).toAbs().annotateArcs().commands[1];

  if (arc.type !== SVG.ARC || arc.phi1 === undefined || arc.phi2 === undefined) return null;

  const extent = arc.phi2 - arc.phi1;
  const angle = ((arc.phi1 + extent * fraction) * Math.PI) / 180;
  const rotation = (arc.xRot * Math.PI) / 180;
  const dx = arc.rX * Math.cos(angle);
  const dy = arc.rY * Math.sin(angle);

  return {
    firstLarge: Math.abs(extent * fraction) > 180,
    rX: arc.rX,
    rY: arc.rY,
    secondLarge: Math.abs(extent * (1 - fraction)) > 180,
    x: arc.cX! + dx * Math.cos(rotation) - dy * Math.sin(rotation),
    y: arc.cY! + dx * Math.sin(rotation) + dy * Math.cos(rotation),
  };
}
