import paper from 'paper';
import { SVGPathData as SVG } from 'svg-pathdata';

import { withPaperProject } from '../../dialogs/RecipeGenerator/builders/geometry';

export interface Outline {
  d: string;
  height: number;
  /** The source also contained holes, separate islands or open strokes. */
  omitted?: boolean;
  width: number;
}

interface Grid {
  height: number;
  points: Array<{ x: number; y: number }>;
  width: number;
}

// The picker can validate many thumbnails. Only sample a perimeter after
// selection, and release its grid along with the immutable selection.
const verified = new WeakMap<Outline, Grid | null>();

// Resolve relative moves before splitting. A drawing command after Z starts
// another subpath at the previous M, even when there is no explicit new M.
function contours(d: string) {
  const { commands } = new SVG(d).toAbs().normalizeHVZ(false).normalizeST();
  const paths: Array<SVG['commands']> = [];
  let path: SVG['commands'] = [];

  if (commands.length > 4096) return [];

  for (const command of commands) {
    if (Object.values(command).some((v) => typeof v === 'number' && !(Math.abs(v) <= 1e6))) return [];

    if (command.type === SVG.MOVE_TO) {
      path = [command];
      paths.push(path);
    } else {
      if (path.at(-1)?.type === SVG.CLOSE_PATH) {
        if (command.type === SVG.CLOSE_PATH) continue;

        path = [{ ...path[0] }];
        paths.push(path);
      }

      const previous = path.at(-1);

      if (
        previous &&
        (command.type === SVG.LINE_TO || command.type === SVG.ARC) &&
        'x' in previous &&
        'y' in previous &&
        command.x === previous.x &&
        command.y === previous.y
      ) {
        continue;
      }

      path.push(command);
    }
  }

  return paths;
}

/** Use a single simple perimeter. Interior cuts belong to the layered artwork. */
export function makeOutline(d: string): null | Outline {
  if (!d || d.length > 256_000) return null;

  try {
    const paths = contours(d);

    return withPaperProject(() => {
      let largest = 0;
      let outline: null | Outline = null;

      for (const commands of paths) {
        const first = commands[0];
        const last = commands.at(-1)!;

        if (first.type !== SVG.MOVE_TO || commands.length < 2) continue;

        if (last.type !== SVG.CLOSE_PATH) {
          if (!('x' in last && 'y' in last) || Math.hypot(first.x - last.x, first.y - last.y) > 1e-7) continue;

          last.x = first.x;
          last.y = first.y;
          commands.push({ type: SVG.CLOSE_PATH });
        }

        // SVG scales radii that cannot reach the arc endpoint. Check the
        // effective ellipse too, before any further scaling or subdivision.
        const path = new SVG(commands).annotateArcs();

        if (
          path.commands.some(
            (c) =>
              c.type === SVG.ARC &&
              !(Math.min(c.rX, c.rY) >= 1e-7 && Math.max(c.rX, c.rY) <= 1e6 && Number.isFinite(c.cX! + c.cY!)),
          )
        ) {
          return null;
        }

        const shape = new paper.Path({ insert: false, pathData: path.encode() });
        const area = Math.abs(shape.area);

        if (!(area > largest) || !Number.isFinite(area)) continue;

        // Bound the worst case for Paper's pairwise curve intersection test.
        if (shape.segments.length > 2048 || shape.intersects(shape)) continue;

        // Keep the original arc and Bézier commands in the exported perimeter.
        // Paper approximates ellipses with cubics, so measure the SVG itself.
        const { maxX, maxY, minX, minY } = path.getBounds();

        largest = area;
        outline = {
          d: path.translate(-minX, -minY).encode().replace(/z$/, 'Z'),
          height: maxY - minY,
          omitted: paths.length > 1,
          width: maxX - minX,
        };
      }

      if (!outline) return null;

      const short = Math.min(outline.width, outline.height);
      const long = Math.max(outline.width, outline.height);

      if (!(short >= 1e-4 && long <= Math.min(1e6, short * 6 + 1e-9))) return null;

      verified.set(Object.freeze(outline), null);

      return outline;
    });
  } catch {
    return null;
  }
}

/** A copied settings object must describe the same closed loop and extent
 * the inset will be calculated against. The picker already validated its own. */
export function isValidOutline(outline: null | Outline): boolean {
  if (!outline) return false;

  if (verified.has(outline)) return true;

  const check = makeOutline(outline.d);

  if (!check || check.omitted || !/z\s*$/i.test(outline.d)) return false;

  const { minX, minY } = new SVG(outline.d).getBounds();

  return Math.hypot(minX, minY, check.width - outline.width, check.height - outline.height) < 1e-7;
}

/** Only the inset is sampled. Use square cells and keep the fractional extent
 * of the shorter side, so even a tall narrow panel has the exact chosen ratio. */
export function sampleOutline(outline: Outline): Grid {
  const cached = verified.get(outline);

  if (cached) return cached;

  const { d, height, width } = outline;
  const factor = Math.min(384 / Math.max(width, height), 240 / Math.sqrt(width * height));

  const grid = withPaperProject(() => {
    const path = new paper.Path({ insert: false, pathData: d });

    path.scale(factor, new paper.Point(0, 0));
    path.flatten(0.04);

    const points = path.segments.map(({ point: { x, y } }) => ({ x, y }));

    return { height: height * factor, points, width: width * factor };
  });

  if (verified.has(outline)) verified.set(outline, grid);

  return grid;
}
