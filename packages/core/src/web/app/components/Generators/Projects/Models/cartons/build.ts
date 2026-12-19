import { SVGPathData as SVG } from 'svg-pathdata';

import { SCENE_PER_MM } from '../../../../dialogs/RecipeGenerator/constants';
import type { RecipePart } from '../../../../dialogs/RecipeGenerator/types';
import { part } from '../../parts';
import type { Builder, Values } from '../../types';

import { apron, capGap, check, polygon, tuck } from './catalog';

type Point = [number, number];
type Face = NonNullable<RecipePart['panels']>[number];
type WindowFace = 'Front' | 'Top';

const scene = (d: string) => new SVG(d).scale(SCENE_PER_MM).round(10000).encode();
const perimeter = (vertices: Point[]) => 'M' + vertices.map(([x, y]) => `${x} ${y}`).join('L') + 'Z';

const half = Math.SQRT1_2;

function opening(cx: number, cy: number, w: number, h: number, kind: number) {
  if (!kind) return '';

  const radius = Math.min(w, h) * 0.29;
  const arc = `a${radius} ${radius} 0 0 1 `;

  if (kind === 1) return `M${cx - radius} ${cy}${arc}${radius * 2} 0${arc}${-radius * 2} 0Z`;

  const r = Math.min(w * 0.32, h * 0.4);
  const base = cy + h * 0.3;

  return `M${cx - r} ${base}V${base - h * 0.6 + r}a${r} ${r} 0 0 1 ${2 * r} 0V${base}Z`;
}

// Only the exterior surfaces become 3D faces. Glue flaps and tongues remain integral to the net.
function shell(
  w: number,
  d: number,
  h: number,
  kind: number,
  windowFace: WindowFace,
  lid: boolean,
  sleeve: boolean,
  t: number,
) {
  const faces: Face[] = [];
  const add = (
    name: string,
    width: number,
    height: number,
    position: Face['position'],
    rotation: Face['rotation'] = [0, 0, 0, 1],
  ) => {
    const hole = name === windowFace ? opening(width / 2, height / 2, width, height, kind) : '';
    const d = scene(`M0 0H${width}V${height}H0Z` + hole);

    faces.push({ d, name, position, rotation });
  };

  if (!sleeve) {
    add('Front', w, h, [0, -(d - t) / 2, h / 2], [half, 0, 0, half]);
    add('Back', w, h, [0, (d - t) / 2, h / 2], [0, half, half, 0]);
  }

  const side = sleeve ? d : d - 2 * t;

  for (const sign of [-1, 1]) {
    add(sign < 0 ? 'Left' : 'Right', side, h, [(sign * (w - t)) / 2, 0, h / 2], [0.5, sign / 2, sign / 2, 0.5]);
  }

  add('Bottom', w, d, [0, 0, -t / 2]);

  if (lid) add('Top', w, d, [0, 0, h + t / 2]);

  return faces;
}

class Blank {
  outer: Point[] = [];
  holes: string[] = [];
  folds: string[] = [];
  panels: Face[] = [];
  spread?: RecipePart['spread'];
  constructor(
    readonly name: string,
    readonly color = '#efbc85',
  ) {}

  fold([x, y]: Point, [endX, endY]: Point) {
    const dx = endX - x;
    const dy = endY - y;
    const relief = 0.6 / Math.hypot(dx, dy);

    this.folds.push(`M${x + relief * dx} ${y + relief * dy}L${endX - relief * dx} ${endY - relief * dy}`);
  }

  slot(x: number, y: number, w: number, h: number) {
    this.holes.push(`M${x - w / 2} ${y - h / 2}h${w}v${h}h${-w}Z`);
  }
}

function tongue(blank: Blank, x: number, y: number, w: number, length: number, sign: number, stock: number): Point[] {
  const inset = Math.max(1, 2 * stock);

  blank.fold([x + inset, y], [x + w - inset, y]);

  return [
    [x, y],
    [x + inset, y],
    [x + inset, y + sign * (length - 2)],
    [x + inset + 2, y + sign * length],
    [x + w - inset - 2, y + sign * length],
    [x + w - inset, y + sign * (length - 2)],
    [x + w - inset, y],
    [x + w, y],
  ];
}

function carton({ depth: d, height: h, stock, style, tab: t, width: w, window: kind }: Values) {
  const blank = new Blank('Carton', style === 7 ? '#ce8563' : undefined);
  const top = t + d;
  const end = 2 * (w + d);
  const edge = (y: number, sign: number): Point[] => {
    const lock = style === 7 && sign === 1;
    const dust = lock ? Math.min(d * 0.5, w * 0.2 - 1) : Math.min(d * 0.5, w * 0.5 - 1);
    const ear = (x: number): Point[] => {
      blank.fold([x, y], [x + d, y]);

      return [
        [x + 1.5, y + sign * dust],
        [x + d - 1.5, y + sign * dust],
        [x + d, y],
      ];
    };

    blank.fold([t, y], [t + w, y]);

    const front: Point[] = lock
      ? [
          [t + 1, y + 0.75 * d],
          [t + w - 1, y + 0.75 * d],
        ]
      : tongue(blank, t, y + sign * d, w, t, sign, stock);
    const rear: Point[] = [];

    if (lock) {
      // The dust flaps end before the slot. The two shoulders pass it one at a time.
      const x = t + w + d;
      const mid = x + w / 2;
      const halfSlot = Math.min(w * 0.22, 18);
      const neck = y + d / 2;
      const lip = Math.min(t, d * 0.34);
      const wing = halfSlot + 0.7;

      blank.fold([x, y], [x + w, y]);
      blank.slot(t + w / 2, neck, 2 * halfSlot, stock + 0.35);
      rear.push(
        [x + 1, neck - 1.5],
        [mid - halfSlot + 0.5, neck - 1.5],
        [mid - halfSlot + 0.5, neck + stock],
        [mid - wing, neck + stock],
        [mid - halfSlot + 1.5, neck + lip],
        [mid + halfSlot - 1.5, neck + lip],
        [mid + wing, neck + stock],
        [mid + halfSlot - 0.5, neck + stock],
        [mid + halfSlot - 0.5, neck - 1.5],
        [x + w - 1, neck - 1.5],
      );
    }

    return [
      ...(lock ? [[t, y] as Point] : []),
      ...front,
      ...(lock ? [[w + t, y] as Point] : []),
      ...ear(t + w),
      ...rear,
      [end + t - d, y],
      ...ear(end + t - d),
    ];
  };

  for (const x of [0, w, w + d, end - d]) blank.fold([x + t, top], [x + t, top + h]);
  blank.outer = [[0, top + 2], ...edge(top, -1), ...edge(top + h, 1).reverse(), [0, top + h - 2]];
  blank.holes.push(opening(t + w / 2, top + h / 2, w, h, kind));
  blank.panels = shell(w, d, h, kind, 'Front', true, false, stock);

  return blank;
}

// The tab wraps outside the wall. Its neck meets a slot on the adjacent face at the same elevation.
function tray(values: Values, cap = false) {
  const { height, stock, style, tab: t } = values;
  const gap = cap ? capGap(values) : 0;
  const w = values.width + 2 * gap;
  const d = values.depth + 2 * gap;
  const h = cap ? apron(height) : height;
  const hinged = style === 2;
  const blank = new Blank(cap ? 'Lid' : 'Tray', cap ? '#67aba7' : undefined);
  const y = hinged ? t + d : 0;
  const left = h;
  const right = h + w;
  const back = y + h;
  const front = back + d;
  const bottom = front + h;
  const edge = (x: number, s: number): Point[] => {
    const corner = (a: number, b: number, sign: number): Point[] => {
      const middle = (a + b) / 2;
      const halfSlot = Math.min(7, h * 0.225);
      const neck = t * 0.56;
      const reach = neck - stock / 2;
      const head = halfSlot + Math.min(0.65, t * 0.13);
      const shoulder = halfSlot - 0.45;
      const at = (distance: number, offset: number): Point => [x + s * distance, middle + offset];

      blank.fold([x, a], [x, b]);
      blank.slot(x + (s * h) / 2, (sign === 1 ? back : front) + sign * reach, 2 * halfSlot, stock + 0.3);

      return [
        [x, a],
        at(neck - 1, -shoulder),
        at(neck + stock * 0.5, -shoulder),
        at(neck + stock * 0.5, -head),
        at(t, 1.2 - halfSlot),
        at(t, halfSlot - 1.2),
        at(neck + stock * 0.5, head),
        at(neck + stock * 0.5, shoulder),
        at(neck - 1, shoulder),
        [x, b],
      ];
    };

    blank.fold([x, back], [x, front]);

    return [...corner(y, back, 1), [x + s * h, back], [x + s * h, front], ...corner(front, bottom, -1)];
  };
  const outer = edge(left, -1).reverse();

  if (hinged) {
    blank.fold([left, y], [right, y]);

    // Relieve the hinge at each corner so the ears fold between the locked walls.
    const inset = 2 * stock + 0.25;

    for (const x of [left + inset, right - inset]) blank.fold([x, t], [x, y - 1]);
    outer.push(
      [left + inset, y - 1],
      [left + inset - t, y - 3],
      [left + inset - t, t + 3],
      ...tongue(blank, left + inset, t, w - 2 * inset, t, -1, stock),
      [right - inset + t, t + 3],
      [right - inset + t, y - 3],
      [right - inset, y - 1],
    );
  }

  blank.fold([left, back], [right, back]);
  blank.fold([left, front], [right, front]);
  outer.push(...edge(right, 1));

  const win = style === 3 || (style === 6 && !cap) ? 0 : values.window;

  blank.outer = outer;

  if (cap) {
    blank.holes.push(opening(left + w / 2, back + d / 2, w, d, win));
  } else {
    blank.holes.push(
      hinged ? opening(left + w / 2, t + d / 2, w, d, win) : opening(left + w / 2, front + h / 2, w, h, win),
    );
  }

  blank.panels = shell(w, d, h, cap ? 0 : win, hinged ? 'Top' : 'Front', hinged, false, stock);

  if (cap) {
    for (const panel of blank.panels) panel.position[2] = height - panel.position[2];

    const top = blank.panels.at(-1)!;

    top.name = 'Top';

    if (win) top.d += scene(opening(w / 2, d / 2, w, d, win));

    blank.spread = [0, 0, h + 12];
  }

  if (style === 3) blank.spread = [0, -0.72 * d, 0];

  return blank;
}

function sleeve(values: Values) {
  const { depth: d, height: h, stock, tab: t, window: kind } = values;
  const blank = new Blank('Sleeve', '#6bada7');
  const gap = capGap(values);
  const sw = values.width + 2 * gap;
  const sh = h + 2 * (stock + values.allowance);
  const end = 2 * (sw + sh);

  for (const x of [sw, sw + sh, end - sh, end]) blank.fold([x, 0], [x, d]);
  blank.outer = [
    [0, 0],
    [end, 0],
    [end + t, 2],
    [end + t, d - 2],
    [end, d],
    [0, d],
  ];
  blank.holes.push(opening(sw * 1.5 + sh, d / 2, sw, d, kind));
  blank.panels = shell(sw, d, sh, kind, 'Top', true, true, stock);
  for (const panel of blank.panels) panel.position[2] -= (sh - h) / 2;

  return blank;
}

// Each edge has its own tangent and outward normal. All folds, faces and eyelets share this frame.
function radial(values: Values, cap = false) {
  const { diameter, height, sides, stock, style } = values;
  const tie = style === 5;
  const h = cap ? apron(height) : height;
  const a = Math.PI / sides;
  const radius = diameter / 2 + (cap ? capGap(values) / Math.cos(a) : 0);
  const apothem = radius * Math.cos(a);
  const halfWidth = radius * Math.sin(a);
  const blank = new Blank(cap ? 'Lid' : tie ? 'Pyramid' : 'Base', cap ? '#6bada7' : tie ? '#90aea3' : undefined);
  const base: Point[] = [];
  // A narrow flat at each tip avoids a fragile apex. Preserve the specified vertical height.
  const tip = Math.max(1.2, stock * Math.tan(a) + 0.5);
  const run = apothem * (1 - tip / halfWidth);
  const rise = tie ? Math.hypot(run, h) : h;
  const tilt = tie ? Math.atan2(run, h) : 0;
  const lean = Math.sin(tilt);
  const up = Math.cos(tilt);
  const slope = (halfWidth - tip) / rise;
  // Account for edge slope when reserving a 1 mm bridge around the 2 mm eyelet.
  const eyeInset = Math.max(2.2, (2.1 * Math.hypot(1, slope) + stock * up * Math.tan(a) - tip) / slope);
  const eye = (x: number, y: number) => `M${x - 1} ${y}a1 1 0 0 1 2 0a1 1 0 0 1 -2 0Z`;

  for (let i = 0; i < sides; i++) {
    const angle = 2 * i * a;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const point = (x: number, y: number): Point => [x * c + (apothem + y) * s, x * s - (apothem + y) * c];
    const start = point(-halfWidth, 0);
    const end = point(halfWidth, 0);

    base.push(start);
    blank.fold(start, end);
    blank.outer.push(start);

    if (tie) {
      blank.outer.push(point(-tip, rise), point(tip, rise));
      blank.holes.push(eye(...point(0, rise - eyeInset)));
    } else {
      // Keep the tapered glue ear inside the angular gap between adjacent unfolded walls.
      const ear = Math.min(10, halfWidth * 0.72, h * 0.75 * Math.tan(a));

      blank.outer.push(
        point(-halfWidth, h),
        point(halfWidth, h),
        point(halfWidth + ear, h - 1.5),
        point(halfWidth + ear, 0.4 * h),
      );
      blank.fold(end, point(halfWidth, h));
    }
    // Centre a mitre-clear outer skin on each hinge. Tilt tied facets inwards about that hinge.

    const r = apothem - (rise * lean + stock * up) / 2;
    // Leave one contour grid unit of hinge relief for non-integral projected edges.
    const z = (rise * up + stock * lean) / 2 + (tie ? 0.001 : 0);
    const edge = halfWidth - stock * up * Math.tan(a) - 0.01;
    const top = tie ? tip - stock * up * Math.tan(a) - 0.01 : edge;
    const d =
      perimeter([
        [-edge, 0],
        [edge, 0],
        [top, -rise],
        [-top, -rise],
      ]) + (tie ? eye(0, -(rise - eyeInset)) : '');
    const sin = Math.sin(Math.PI / 4 - tilt / 2);
    const cos = Math.cos(Math.PI / 4 - tilt / 2);
    const u = Math.cos(angle / 2);
    const v = Math.sin(angle / 2);

    blank.panels.push({
      d: scene(d),
      name: `Wall ${i + 1}`,
      position: [r * s, -r * c, cap ? height - z : z],
      rotation: [u * sin, v * sin, v * cos, u * cos],
    });
  }

  const win = cap ? opening(0, 0, apothem * 1.6, apothem * 1.6, values.window) : '';

  blank.holes.push(win);

  const ys = base.map(([, y]) => y);
  const offset = (Math.min(...ys) + Math.max(...ys)) / 2;

  blank.panels.push({
    d: scene(perimeter(base.map(([x, y]) => [x, -y])) + win),
    name: cap ? 'Top' : 'Bottom',
    position: [0, offset, cap ? height + stock / 2 : -stock / 2],
    rotation: [0, 0, 0, 1],
  });

  if (cap) blank.spread = [0, 0, h + 12];

  return blank;
}

function nets(values: Values) {
  if (tuck(values)) return [carton(values)];

  if (polygon(values)) return values.style === 4 ? [radial(values), radial(values, true)] : [radial(values)];

  const blanks = [tray(values)];

  if (values.style === 3) blanks.push(sleeve(values));

  if (values.style === 6) blanks.push(tray(values, true));

  return blanks;
}

export const build: Builder = ({ values }) => {
  if (check(values)) return null;

  const { crease, dash, gap, stock, style } = values;
  const cut: string[] = [];
  const paths: string[] = [];
  const parts: RecipePart[] = [];
  let widthMm = 0;
  let heightMm = 0;

  for (const blank of nets(values)) {
    const xs = blank.outer.map(([x]) => x);
    const ys = blank.outer.map(([, y]) => y);
    const x = widthMm && style !== 3 ? widthMm + 3 : 0;
    const y = heightMm && style === 3 ? heightMm + 3 : 0;
    const dx = x - Math.min(...xs);
    const dy = y - Math.min(...ys);
    // Assembly Lab recentres each face on a 1 μm grid relative to the first cut.
    const place = (d: string) => new SVG(d).translate(dx, dy).scale(SCENE_PER_MM).round(100).encode();
    const cuts = [...blank.holes.filter(Boolean), perimeter(blank.outer)].map((d) => cut.push(place(d)) - 1);

    paths.push(...blank.folds.map(place));
    parts.push({
      ...part(blank.name, cuts, stock, [0, 0, 0]),
      color: blank.color,
      panels: blank.panels,
      spread: blank.spread,
    });
    widthMm = Math.max(widthMm, Math.max(...xs) + dx);
    heightMm = Math.max(heightMm, Math.max(...ys) + dy);
  }

  return {
    cut,
    engrave: [],
    heightMm,
    parts,
    score: { dash: crease ? undefined : [dash * SCENE_PER_MM, gap * SCENE_PER_MM], paths },
    widthMm,
  };
};
