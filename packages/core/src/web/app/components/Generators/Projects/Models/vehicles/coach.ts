import type { Values } from '../../types';

type Point = [number, number];
export interface Panel {
  angle: number;
  key: number;
  name: string;
  run: number;
  x: number;
  y: number;
}

interface Dimensions {
  cab?: { right: number; tab: number; y: number };
  crown: number;
  height: number;
  roofEnd: number;
  roofStart: number;
}

// Work in side elevation, starting at the tail and walking clockwise.
// A segment's tangent is the long axis of its blank. Its normal always
// points outside. Derive the two side tenons and both edge notches from
// this one profile, including the setbacks along concave folds.
export function coach(v: Values, dims: Dimensions) {
  const { length: l, stock: t, style } = v;
  const { cab, crown, height: h, roofEnd: f, roofStart: r } = dims;
  const sill = h - 18 - t;
  const toe = h - 3;
  const front = cab?.right ?? f;
  const offset = cab?.y ?? 0;
  const pickup = style === 1;
  const trunk = [0, 3, 4].includes(style);
  const bonnet = ![2, 10].includes(style);
  const rearX = style === 8 ? r - 5 : r;
  const rearKnee = style === 0 ? l * 0.15 : r - l * 0.113;
  const frontKnee = cab
    ? l - 14
    : style === 7
      ? l - 13
      : style === 1
        ? f + l * 0.105
        : style === 3
          ? f + l * 0.13
          : style === 4
            ? f + l * 0.178
            : style === 8
              ? f + l * 0.14
              : l * 0.79;
  const panels: Panel[] = [];
  let outline = `M0 ${toe}`;
  const line = ([x, y]: Point) => {
    outline += `L${x} ${y}`;
  };
  const shoulder = (name: string, [x, y]: Point, [end, bottom]: Point, before = 0, after = 0) => {
    const angle = Math.atan2(bottom - y, end - x);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const run = Math.hypot(end - x, bottom - y) - before - after;
    const mid = before + run / 2;
    const key = Math.min(6, Math.max(2.6, run - 5.6));
    const point = (d: number, height: number): Point => [x + d * c + height * s, y + d * s - height * c];

    for (const [d, rise] of [
      [-key / 2, 0],
      [-key / 2, t],
      [key / 2, t],
      [key / 2, 0],
    ]) {
      line(point(mid + d, rise));
    }
    line([end, bottom]);

    const [cx, cy] = point(mid, t / 2 + 0.002);

    panels.push({ angle, key, name, run, x: cx, y: cy });
  };
  const seam = (p: Point, q: Point, r: Point) => {
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const b = Math.atan2(r[1] - q[1], r[0] - q[0]);

    return t * Math.tan(Math.max(0, a - b) / 2) + 0.01;
  };
  const rear: Point = [0, style === 0 ? sill - 1 : pickup ? sill - 5 : sill];
  const peak: Point = [rearX, 0];

  if (cab) {
    shoulder('Rear fascia', [0, toe], [0, 0]);
    line(peak);
  } else {
    shoulder('Rear fascia', [0, toe], rear);

    if (trunk) {
      const knee: Point = [rearKnee, style === 0 ? sill - 4 : sill];
      const trim = seam(rear, knee, peak);

      shoulder('Rear deck', rear, knee, 0, trim);
      shoulder('Rear window', knee, peak, trim);
    } else if (pickup) {
      line([r, sill - 5]);
      shoulder('Rear window', [r, sill - 5], peak, t + 0.01);
    } else {
      shoulder('Rear window', rear, peak);
    }
  }

  // The roof drops into open edge sockets. Leave the raised SUV
  // rails continuous, with their original closed mortises below them.
  const roofSocket = (x: number, y: number) => {
    const a = (6 + v.fit) / 2;

    line([x - a, y]);
    line([x - a, y + t + v.fit]);
    line([x + a, y + t + v.fit]);
    line([x + a, y]);
  };

  if (!crown) {
    roofSocket(r + (f - r) * 0.25, 0);
    roofSocket(f - (f - r) * 0.25, 0);
  }

  if (crown) {
    line([r + 2, 0]);
    line([r + 4, -crown]);
    line([f - 4, -crown]);
    line([f - 2, 0]);
  }

  line([f, 0]);

  if (cab) {
    line([f, offset]);
    roofSocket(cab.tab, offset);
    line([front, offset]);
  }

  const roof: Point = [front, offset];
  const nose: Point = [l, sill];

  if (bonnet) {
    const knee: Point = [frontKnee, style === 0 ? sill - 4 : style === 1 || cab ? sill : sill - 2];
    const trim = seam(roof, knee, nose);

    shoulder('Front window', roof, knee, 0, trim);
    shoulder('Bonnet', knee, nose, trim);
  } else {
    shoulder('Front window', roof, nose);
  }

  shoulder('Front fascia', nose, [l, toe]);
  line([l - 3, h]);
  line([3, h]);

  return { outline, panels };
}
