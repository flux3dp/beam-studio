import { SVGPathData as SVG } from 'svg-pathdata';

type Arc = Extract<SVG['commands'][number], { type: typeof SVG.ARC }>;
type CubicSink = (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => void;

const degrees = Math.PI / 180;

// SVGPathData's aToC treats the axis angle as radians. Apply the SVG
// rotation in degrees and keep the exact endpoint so contours close.
// Dashes need 30° pieces to limit length error on large circles. Clipper
// retains its usual 90° pieces to keep sampling costs bounded.
export function emitArcCubics(arc: Arc, emit: CubicSink, maxSweep: 30 | 90 = 30) {
  const sweep = arc.phi2! - arc.phi1!;
  const pieces = Math.ceil(Math.abs(sweep) / maxSweep);

  if (!Number.isFinite(pieces) || pieces < 1 || pieces > 12) throw new Error('Invalid SVG arc');

  const rotation = arc.xRot * degrees;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const step = (sweep * degrees) / pieces;
  const handle = (4 / 3) * Math.tan(step / 4);
  let u = Math.cos(arc.phi1! * degrees);
  let v = Math.sin(arc.phi1! * degrees);

  for (let i = 1; i <= pieces; i++) {
    const angle = arc.phi1! * degrees + i * step;
    const x1 = arc.rX * (u - handle * v);
    const y1 = arc.rY * (v + handle * u);

    u = Math.cos(angle);
    v = Math.sin(angle);

    const x2 = arc.rX * (u + handle * v);
    const y2 = arc.rY * (v - handle * u);

    emit(
      arc.cX! + cos * x1 - sin * y1,
      arc.cY! + sin * x1 + cos * y1,
      arc.cX! + cos * x2 - sin * y2,
      arc.cY! + sin * x2 + cos * y2,
      i === pieces ? arc.x : arc.cX! + cos * arc.rX * u - sin * arc.rY * v,
      i === pieces ? arc.y : arc.cY! + sin * arc.rX * u + cos * arc.rY * v,
    );
  }
}

export function arcsToCubics(source: string): string {
  return new SVG(source)
    .toAbs()
    .normalizeHVZ(false)
    .normalizeST()
    .annotateArcs()
    .transform((cmd) => {
      if (cmd.type !== SVG.ARC) return cmd;

      if (!cmd.rX || !cmd.rY) return { relative: false, type: SVG.LINE_TO, x: cmd.x, y: cmd.y };

      if (cmd.phi1 === cmd.phi2 || !Number.isFinite(cmd.phi1)) return [];

      const curves: SVG['commands'] = [];

      emitArcCubics(
        cmd,
        (x1, y1, x2, y2, x, y) => {
          curves.push({ relative: false, type: SVG.CURVE_TO, x, x1, x2, y, y1, y2 });
        },
        90,
      );

      return curves;
    })
    .encode();
}
