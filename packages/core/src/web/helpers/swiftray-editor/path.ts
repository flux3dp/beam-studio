import { SVGPathData as SVG, SVGPathDataParser, SVGPathDataTransformer as transform } from 'svg-pathdata';

import type { Engine, PreviewResult, Request } from './engine';

type Path = Extract<Request, { type: 'path' }>;
type Command = SVG['commands'][number];
type Point = { x: number; y: number };
type Vertex = Command & Point;

const maxRun = 128;
const stride = 7;
const maxCommands = 500_000;

const same = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const nodes = (path: Vertex[], closed: boolean) =>
  path.length - Number(closed && path.length > 1 && same(path[0], path[path.length - 1]));

// Signed area from the integral of x dy - y dx. Protect thin traced rings
// against changes in winding or collapse, even when they contain curves.
function area(path: Vertex[]) {
  const origin = path[0];
  const cross = (p: Point, q: Point) => (p.x - origin.x) * (q.y - origin.y) - (p.y - origin.y) * (q.x - origin.x);
  let sum = 0;

  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1];
    const q = path[i];

    if (q.type === SVG.CURVE_TO) {
      const a = { x: q.x1, y: q.y1 };
      const b = { x: q.x2, y: q.y2 };

      sum += 0.6 * (cross(p, a) + cross(b, q)) + 0.3 * (cross(p, b) + cross(a, b) + cross(a, q)) + 0.1 * cross(p, q);
    } else if (q.type === SVG.QUAD_TO) {
      const a = { x: q.x1, y: q.y1 };

      sum += (2 * (cross(p, a) + cross(a, q)) + cross(p, q)) / 3;
    } else if (q.type === SVG.ARC) {
      // The SVG spec omits an arc whose endpoints coincide. The converter
      // has no ellipse center in this case, so its subdivision count is NaN.
      if (same(p, q)) continue;

      // Only the area check needs this approximation. Keep the original A command.
      const arc = new SVG([{ relative: false, type: SVG.MOVE_TO, x: p.x, y: p.y }, { ...q }]).aToC();

      sum += cross(p, q) + area(arc.commands as Vertex[]);
    } else {
      sum += cross(p, q);
    }
  }

  return sum;
}

function createFitter(engine: Engine) {
  const input = new Float64Array(engine.memory.buffer, engine.pathInput(), stride * maxRun);
  const output = new Float64Array(engine.memory.buffer, engine.pathOutput(), stride * maxRun);

  return (path: Vertex[], closed: boolean, strength: number) => {
    const before = nodes(path, closed);

    if (before < (closed ? 4 : 3)) return path;

    let extent = 0;

    for (const p of path) extent = Math.max(extent, Math.abs(p.x - path[0].x), Math.abs(p.y - path[0].y));

    if (!extent) return path;

    const tolerance = Math.min(0.5, extent * 0.01) * strength;
    const result: Vertex[] = [path[0]];

    for (let i = 1; i < path.length; ) {
      const start = i;
      const { type } = path[i];

      if ((type !== SVG.LINE_TO && type !== SVG.CURVE_TO) || type !== path[i + 1]?.type) {
        result.push(path[i++]);
        continue;
      }

      while (path[i]?.type === type && i - start < maxRun) {
        const cmd = path[i];
        const idx = (i - start) * stride;
        const curve = cmd.type === SVG.CURVE_TO;

        input[idx] = curve ? cmd.x1 : 0;
        input[idx + 1] = curve ? cmd.y1 : 0;
        input[idx + 2] = curve ? cmd.x2 : 0;
        input[idx + 3] = curve ? cmd.y2 : 0;
        input[idx + 4] = cmd.x;
        input[idx + 5] = cmd.y;
        input[idx + 6] = Number(curve);
        i++;
      }

      const anchor = path[start - 1];
      const size = engine.simplifyRun(anchor.x, anchor.y, i - start, tolerance);

      if (size < 1 || size > i - start) throw new Error('Invalid path run');

      if (size === i - start) {
        result.push(...path.slice(start, i));
        continue;
      }

      for (let j = 0; j < size * stride; j += stride) {
        const x = output[j + 4];
        const y = output[j + 5];

        if (output[j + 6]) {
          result.push({
            relative: false,
            type: SVG.CURVE_TO,
            x,
            x1: output[j],
            x2: output[j + 2],
            y,
            y1: output[j + 1],
            y2: output[j + 3],
          });
        } else {
          result.push({ relative: false, type: SVG.LINE_TO, x, y });
        }
      }
    }

    if (result.length >= path.length) return path;

    if (closed) {
      const ratio = area(result) / area(path);

      if (nodes(result, true) < 3 || !(ratio >= 0.9 && ratio <= 1.1)) return path;
    }

    return result;
  };
}

function preview(engine: Engine, { matrix, source, strength }: Path): PreviewResult {
  if (source.length > 16 * 1024 * 1024) return 'too_large';

  if (!matrix.every(Number.isFinite) || !Number.isFinite(strength) || strength <= 0) return 'unavailable';

  const parser = new SVGPathDataParser();
  const abs = transform.TO_ABS();
  const hv = transform.NORMALIZE_HVZ(false);
  const smooth = transform.NORMALIZE_ST();
  const map = transform.MATRIX(...matrix);
  const bounds = transform.CALCULATE_BOUNDS();
  const fit = createFitter(engine);
  const parts: string[] = [];
  let before = 0;
  let after = 0;
  let count = 0;
  let contour: Vertex[] = [];
  let start: undefined | Vertex;

  function finish(closed: boolean) {
    if (!contour.length) return;

    const result = fit(contour, closed, strength);

    before += nodes(contour, closed);
    after += nodes(result, closed);

    // Beam's node editor expects an explicit edge before Z.
    const first = contour[0];

    if (closed && !same(first, result[result.length - 1])) {
      result.push({ relative: false, type: SVG.LINE_TO, x: first.x, y: first.y });
    }

    parts.push(SVG.encode(result) + (closed ? 'Z' : ''));

    if (result !== contour) {
      for (const cmd of result) bounds(map({ ...cmd }));
    }

    for (const cmd of contour) bounds(map(cmd));
    contour = [];
  }

  // Retain parser state across chunks. Bound memory even on paths made of
  // millions of very short commands, and never split strings on relative m.
  const chunk = 32768;

  for (let i = 0; i < source.length; i += chunk) {
    const commands = parser.parse(source.slice(i, i + chunk));

    if (i + chunk >= source.length) parser.finish(commands);

    count += commands.length;

    if (count > maxCommands) return 'too_large';

    for (const raw of commands) {
      const cmd: Command = smooth(hv(abs(raw)));

      if (cmd.type === SVG.CLOSE_PATH) {
        finish(true);
        continue;
      }

      if (!('x' in cmd && 'y' in cmd) || !Number.isFinite(cmd.x) || !Number.isFinite(cmd.y)) return 'unavailable';

      if ('x1' in cmd && (!Number.isFinite(cmd.x1) || !Number.isFinite(cmd.y1))) return 'unavailable';

      if ('x2' in cmd && (!Number.isFinite(cmd.x2) || !Number.isFinite(cmd.y2))) return 'unavailable';

      if (cmd.type === SVG.ARC && ![cmd.rX, cmd.rY, cmd.xRot].every(Number.isFinite)) return 'unavailable';

      if (cmd.type === SVG.MOVE_TO) {
        finish(false);
        start = { ...cmd };
      } else if (!contour.length) {
        if (!start) return 'unavailable';

        contour.push({ ...start });
      }

      contour.push(cmd);
    }
  }
  finish(false);

  const { maxX, maxY, minX, minY } = bounds;
  const pad = Math.max(maxX - minX, maxY - minY) * 0.045;

  if (!Number.isFinite(pad) || pad <= 0) return 'unavailable';

  return {
    after,
    before,
    box: { height: maxY - minY + 2 * pad, width: maxX - minX + 2 * pad, x: minX - pad, y: minY - pad },
    d: after < before ? parts.join('') : source,
  };
}

export function simplifyPath(engine: Engine, request: Path): PreviewResult {
  try {
    return preview(engine, request);
  } catch {
    return 'unavailable';
  }
}
