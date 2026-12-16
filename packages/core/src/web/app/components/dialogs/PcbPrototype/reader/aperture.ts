import type { Point, Polygon } from '../types';

import { type Budget, check, type Coordinates } from './common';
import { circle, stroke } from './shapes';

export interface Aperture {
  // Each group is one exposure. Nested contours in a group are holes.
  flash: (center: Point) => Polygon[][];
  radius?: number;
}

function rectangle(x: number, y: number, a: number, b: number) {
  return [
    { x: x - a, y: y - b },
    { x: x + a, y: y - b },
    { x: x + a, y: y + b },
    { x: x - a, y: y + b },
  ];
}

export function aperture(
  type: string,
  parameters: string,
  coords: Coordinates,
  macros: Map<string, string[]>,
  budget: Budget,
): Aperture {
  const values = parameters.split('X');
  const macro = macros.get(type);

  if (macro) return additiveMacro(macro, values, coords, budget);

  check(
    /^[CROP]$/.test(type) && values.every((v) => /^-?(?:\d+\.?\d*|\.\d+)$/.test(v)),
    'Unsupported aperture ' + type,
  );

  if (type === 'P') check(Math.abs(Number(values[2] || 0)) <= 360, 'Invalid polygon rotation.');

  const r = coords.size(values[0]) / 2;
  const h = type === 'R' || type === 'O' ? coords.size(values[1]) / 2 : r;
  const fields = type === 'C' ? 1 : type === 'P' ? 3 : 2;
  const hole = values[fields] && Number(values[fields]) !== 0 ? coords.size(values[fields]) / 2 : 0;

  check(hole < Math.min(r, h) && values.length <= fields + 1, 'Unsupported aperture opening.');

  return {
    flash(center) {
      const { x, y } = center;
      let polygon: Polygon;

      if (type === 'C') {
        polygon = circle(center, r);
      } else if (type === 'R') {
        polygon = rectangle(x, y, r, h);
      } else if (type === 'P') {
        const n = Number(values[1]);

        check(Number.isInteger(n) && n >= 3 && n <= 12, 'Invalid polygon aperture.');
        polygon = circle(center, r, n, (Number(values[2] || 0) * Math.PI) / 180);
      } else {
        const d = Math.min(r, h);

        polygon = stroke({ x: x - r + d, y: y - h + d }, { x: x + r - d, y: y + h - d }, d);
      }

      return [hole ? [polygon, circle(center, hole)] : [polygon]];
    },
    radius: type === 'C' && !hole ? r : undefined,
  };
}

// KiCad rounded rectangles use overlapping circles, outlines and vector lines.
// Accept additive primitives and sums of parameters only. Never evaluate source as JS.
function additiveMacro(commands: string[], values: string[], coords: Coordinates, budget: Budget): Aperture {
  check(commands.length <= 64, 'Macro exceeds preview limit.');

  const scale = coords.size('1');
  const shapes: Polygon[] = [];

  function evaluate(field: string) {
    const n = field.split('+').reduce((sum, term) => {
      const value = /^\$\d+$/.test(term) ? values[Number(term.slice(1)) - 1] : term;

      check(value && /^-?\d*\.?\d+$/.test(value), 'Unsupported macro expression.');

      return sum + Number(value);
    }, 0);

    check(Math.abs(n) < 10000, 'Macro dimension out of range.');

    return n;
  }

  for (const command of commands) {
    if (command.startsWith('0')) continue;

    const [id, on, ...args] = command.split(',').map(evaluate);

    check(on === 1 && args.length <= 256, 'Unsupported macro exposure.');

    const radians = ((id === 1 && args.length === 3 ? 0 : args.pop()!) * Math.PI) / 180;
    const point = (x: number, y: number) => ({
      x: scale * (x * Math.cos(radians) - y * Math.sin(radians)),
      y: scale * (x * Math.sin(radians) + y * Math.cos(radians)),
    });
    const [w, x, y, a, b] = args;

    if (id === 1 && args.length === 3 && w > 0) {
      shapes.push(circle(point(x, y), (w * scale) / 2));
    } else if (
      id === 4 &&
      Number.isInteger(w) &&
      w >= 3 &&
      args.length === 3 + w * 2 &&
      args[1 + w * 2] === x &&
      args[2 + w * 2] === y
    ) {
      shapes.push(Array.from({ length: w }, (_, i) => point(args[1 + 2 * i], args[2 + 2 * i])));
    } else if (id === 20 && args.length === 5 && w > 0) {
      const length = Math.hypot(a - x, b - y);

      if (!length) continue;

      const dx = ((b - y) * w) / length / 2;
      const dy = ((x - a) * w) / length / 2;

      shapes.push([point(x + dx, y + dy), point(a + dx, b + dy), point(a - dx, b - dy), point(x - dx, y - dy)]);
    } else {
      throw new Error('Unsupported aperture macro primitive ' + id);
    }

    budget.consume(shapes[shapes.length - 1].length);
  }

  check(shapes.length > 0, 'Empty aperture macro.');

  return {
    flash: (center) => shapes.map((polygon) => [polygon.map(({ x, y }) => ({ x: x + center.x, y: y + center.y }))]),
  };
}
