export type Point = [number, number];
export interface Tray {
  depth: number;
  // Joint centers as fractions of each wall's length.
  front: number[];
  height: number;
  length: number;
  rimX: number;
  rimY: number;
  side: number[];
  slot: number;
  thickness: number;
  width: number;
}

export const mm = (value: number) => Math.round(value * 1000) / 1000;
export const inner = ({ rimX, thickness, width }: Tray) => mm(width - 2 * (rimX + thickness));

export function changeThickness(tray: Tray, thickness: number, lockInside: boolean): Tray {
  const width = tray.width + (lockInside ? 2 * (thickness - tray.thickness) : 0);

  return { ...tray, slot: thickness, thickness, width: mm(width) };
}

export function dimensions({ depth, rimX, rimY, thickness, width }: Tray) {
  return { frontWidth: mm(width - 2 * rimX), sideWidth: mm(depth - 2 * (rimY + thickness)) };
}

const corners = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export function slots(tray: Tray): Point[][] {
  const { depth, front, length, rimX, rimY, side, slot, thickness, width } = tray;
  const { frontWidth, sideWidth } = dimensions(tray);
  const xOffset = rimX + thickness / 2;
  const yOffset = rimY + thickness / 2;

  return [
    ...[yOffset, depth - yOffset].flatMap((y) =>
      front.map((p) => corners(rimX + p * frontWidth - length / 2, y - slot / 2, length, slot)),
    ),
    ...[xOffset, width - xOffset].flatMap((x) =>
      side.map((p) => corners(x - slot / 2, rimY + thickness + p * sideWidth - length / 2, slot, length)),
    ),
  ];
}

export function wall(w: number, height: number, thickness: number, length: number, centers: number[]): Point[] {
  const shoulder = height - thickness;
  const outline: Point[] = [
    [0, 0],
    [w, 0],
    [w, shoulder],
  ];

  for (const p of [...centers].reverse()) {
    const left = p * w - length / 2;
    const right = left + length;

    outline.push([right, shoulder], [right, height], [left, height], [left, shoulder]);
  }
  outline.push([0, shoulder]);

  return outline;
}

// Validate before creating paths. A negative clearance can be intentional for a press fit.
export function valid(tray: Tray): boolean {
  const { depth, front, height, length, side, slot, thickness, width } = tray;
  const { frontWidth, sideWidth } = dimensions(tray);
  // Check the same precision as the final SVG, including near-touching features.
  const fits = ([a, b]: number[], w: number) =>
    mm(a * w - length / 2) > 0 && mm(b * w + length / 2) < w && mm(a * w + length / 2) < mm(b * w - length / 2);

  if (
    ![depth, height, length, slot, thickness, width, inner(tray), sideWidth].every(
      (n) => Number.isFinite(n) && n > 0,
    ) ||
    height <= thickness ||
    length <= slot ||
    length <= thickness ||
    !fits(front, frontWidth) ||
    !fits(side, sideWidth)
  ) {
    return false;
  }

  const holes = slots(tray).map((loop) => loop.map<Point>(([x, y]) => [mm(x), mm(y)]));

  return holes.every(
    ([[x, y], , [right, bottom]], i) =>
      x > 0 &&
      y > 0 &&
      x < right &&
      y < bottom &&
      right < width &&
      bottom < depth &&
      holes.slice(0, i).every(([[a, b], , [r, d]]) => right < a || bottom < b || x > r || y > d),
  );
}

function path(loops: Point[][], dx: number, dy: number) {
  return loops.map((points) => 'M' + points.map(([x, y]) => `${mm(x + dx)} ${mm(y + dy)}`).join('L') + 'Z').join('');
}

export function layout(tray: Tray) {
  const { depth, front, height, length, side, thickness, width } = tray;
  const { frontWidth, sideWidth } = dimensions(tray);
  const base = [corners(0, 0, width, depth), ...slots(tray)];
  const long = [wall(frontWidth, height, thickness, length, front)];
  const short = [wall(sideWidth, height, thickness, length, side)];
  const gap = 5;
  const margin = 3;
  const panel = (loops: Point[][], left: number, top: number, w: number, h: number) => {
    const x = left + margin;
    const y = top + margin;

    return { d: path(loops, x, y), h, w, x, y };
  };
  const panels = [
    panel(base, 0, 0, width, depth),
    panel(long, 0, depth + gap, frontWidth, height),
    panel(long, 0, depth + 2 * gap + height, frontWidth, height),
    panel(short, width + gap, 0, sideWidth, height),
    panel(short, width + gap, height + gap, sideWidth, height),
  ];

  return {
    height: mm(2 * margin + depth + 2 * (gap + height)),
    panels,
    width: mm(2 * margin + width + gap + sideWidth),
  };
}
