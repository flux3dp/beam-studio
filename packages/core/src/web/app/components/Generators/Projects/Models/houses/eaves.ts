import { part } from '../../parts';
import type { Values } from '../../types';
import { contour, rect } from '../../Workshop/geometry';

// The fascia is normal to the pitched roof. Its two feet follow the same
// transverse axis as the gutter, so a flat blank can produce lifted tips.
export function eaves(
  v: Values,
  sign: number,
  angle: number,
  length: number,
  depth: number,
  sweep: number,
  offset: number,
  roofZ: number,
) {
  const { eave, fit, stock: t } = v;
  const inset = sweep + 2.4 + t / 2;
  const x = length / 2 + sign * (length / 2 - inset);
  const station = (depth - 2 * eave) * 0.18;
  const slots = [-1, 1].map((side) =>
    rect(x - (t + fit) / 2, depth / 2 + side * station - (5 + fit) / 2, t + fit, 5 + fit),
  );
  const half = depth / 2 + 2;
  const span = half * 0.6;
  // Quantize the blank before locating its centre, matching the serialized
  // cut. Keep the lifted ends below the ridge at the minimum roof depth.
  const lip = Math.floor(100 * Math.min(10, (length - inset - t / 2) * Math.tan(angle) - 0.1)) / 100;
  const base = Math.min(3.6, lip - 1.2);
  let edge = `M${-half} -${lip} Q${-span} -${base} 0 -${base} Q${span} -${base} ${half} -${lip} Q${half - 1} 0 ${span} 0`;

  for (const side of [1, -1]) edge += `H${side * station + 2.5}v${t}h-5v-${t}`;

  const body = contour(edge + `H${-span} Q${1 - half} 0 ${-half} -${lip}`);
  const art = [
    contour(
      `M${-span} -${base - 0.6} Q0 ${1.7 - base} ${span} -${base - 0.6} v.58 Q0 ${2.28 - base} ${-span} -${base - 1.18}`,
    ),
  ];
  // Match the roof keys' 2 µm relief at the fascia shoulder.
  const normal = t / 2 - body.bounds.center.y + 0.002;
  const y = offset + sign * ((length / 2 - inset) * Math.cos(angle) + normal * Math.sin(angle));
  const z = roofZ - (length / 2 - inset) * Math.sin(angle) + normal * Math.cos(angle);
  const a = Math.PI / 4 + angle / 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pose = part(
    sign < 0 ? 'Front fascia' : 'Back fascia',
    [],
    t,
    [0, y, z],
    sign < 0 ? [s, 0, 0, c] : [0, s, c, 0],
  );

  return { art, body, pose, slots };
}
