import { SVGPathData as SVG } from 'svg-pathdata';

import { nodeEditPath, vertexList } from '@core/app/svgedit/vertexCorners/utils/geometry';
import { simplifyPathD } from '@core/helpers/path/simplifyPath';

export const strengths = { gentle: 0.5, standard: 1, strong: 3 };
export type Strength = keyof typeof strengths;
export type Matrix = [number, number, number, number, number, number];

const local = { angle: 0, cx: 0, cy: 0 };

type Commands = SVG['commands'];

function fitLines(anchor: Commands[number], lines: Commands, strength: Strength): Commands {
  const end = lines.at(-1);

  // The fitter needs five points (the starting anchor plus at least four lines).
  if (lines.length < 4 || end?.type !== SVG.LINE_TO || !('x' in anchor && 'y' in anchor)) return lines;

  // Give the fitter only the straight run with its true starting point. The legacy
  // splitter can carry an earlier anchor across a curve and rounds every coordinate.
  const source = `M${anchor.x} ${anchor.y}${SVG.encode(lines)}`;
  const fitted = SVG.parse(simplifyPathD(source, local, strengths[strength])).slice(1);
  const last = fitted.at(-1);

  if (fitted.length >= lines.length || (last?.type !== SVG.LINE_TO && last?.type !== SVG.CURVE_TO)) return lines;

  // Pin the endpoint so the next curve still starts at the original coordinate.
  last.x = end.x;
  last.y = end.y;

  return fitted;
}

function fitContour(source: string, strength: Strength) {
  const before = vertexList(source).length;
  const unchanged = { after: before, before, d: source };
  const closed = source.endsWith('Z');

  if (before < 3 || !source.includes('L')) return unchanged;

  const commands = SVG.parse(source);
  const result: Commands = [];

  for (let i = 0; i < commands.length; ) {
    if (commands[i].type !== SVG.LINE_TO) {
      result.push(commands[i]);
      i += 1;
      continue;
    }

    const start = i;

    while (commands[i]?.type === SVG.LINE_TO) i += 1;

    result.push(...fitLines(commands[start - 1], commands.slice(start, i), strength));
  }

  if (result.length === commands.length) return unchanged;

  const fitted = SVG.encode(result);
  const d = closed ? nodeEditPath(fitted) : fitted;
  const after = vertexList(d).length;

  return after >= before || (closed && after < 3) ? unchanged : { after, before, d };
}

export function buildPreview(source: string, matrix: Matrix, strength: Strength) {
  // The fitter is synchronous and asks the browser for each straight run's length.
  if (source.length > 500_000) return 'too_large';

  try {
    const path = new SVG(source);

    if (path.commands.length > 12_000) return 'too_large';

    // Clipper consumes explicit absolute coordinate pairs. Normalize shorthand before
    // splitting so that relative moves keep their original reference points.
    const normalized = path.toAbs().normalizeHVZ(false).normalizeST().encode().replaceAll('z', 'Z');

    if (!normalized.startsWith('M') || /Z(?!M|$)|NaN|Infinity/.test(normalized)) return 'unavailable';

    const contours = normalized.split(/(?=M)/);

    if (contours.length > 1000) return 'too_large';

    const fits = contours.map((contour) => fitContour(contour, strength));
    const before = fits.reduce((n, fit) => n + fit.before, 0);
    const after = fits.reduce((n, fit) => n + fit.after, 0);
    const reduced = after < before ? fits.map((fit) => fit.d).join('') : '';
    const { maxX, maxY, minX, minY } = new SVG(normalized + reduced).matrix(...matrix).getBounds();
    const pad = Math.max(maxX - minX, maxY - minY) * 0.045;

    if (!Number.isFinite(pad) || pad <= 0) return 'unavailable';

    return {
      after,
      before,
      box: { height: maxY - minY + pad * 2, width: maxX - minX + pad * 2, x: minX - pad, y: minY - pad },
      d: reduced || source,
    };
  } catch {
    return 'unavailable';
  }
}

export type Preview = Exclude<ReturnType<typeof buildPreview>, string>;
