import type { Bounds, Point } from '../types';

type Reading = { x: null | number; y: null | number };

export interface Alignment {
  axis: 'x' | 'y';
  measured: Reading[];
  nominal: boolean;
  references: Reading[];
  tolerance: number;
}

const empty = (): Reading[] => Array.from({ length: 3 }, () => ({ x: null, y: null }));

export function defaultAlignment(): Alignment {
  return { axis: 'x', measured: empty(), nominal: false, references: empty(), tolerance: 0.1 };
}

export function clearMeasurements(a: Alignment): Alignment {
  return { ...a, measured: empty(), nominal: false };
}

const coordinate = (value: unknown) =>
  value === null || (typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 100000);

function readings(value: unknown): value is Reading[] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((p) => p && typeof p === 'object' && 'x' in p && 'y' in p && coordinate(p.x) && coordinate(p.y))
  );
}

export function validateAlignment(value: unknown): value is Alignment {
  if (!value || typeof value !== 'object') return false;

  const a = value as Partial<Alignment>;

  return (
    (a.axis === 'x' || a.axis === 'y') &&
    typeof a.tolerance === 'number' &&
    Number.isFinite(a.tolerance) &&
    a.tolerance > 0 &&
    a.tolerance <= 100000 &&
    readings(a.references) &&
    readings(a.measured) &&
    typeof a.nominal === 'boolean' &&
    (!a.nominal || a.measured.every(({ x, y }) => x === null && y === null))
  );
}

const complete = (p: Reading): p is Point => p.x !== null && p.y !== null;
const difference = (p: Point, q: Point) => ({ x: p.x - q.x, y: p.y - q.y });
const cross = (p: Point, q: Point) => p.x * q.y - p.y * q.x;
const dot = (p: Point, q: Point) => p.x * q.x + p.y * q.y;

function orientation([a, b, c]: Point[]): number {
  const ab = difference(b, a);
  const ac = difference(c, a);
  const bc = difference(c, b);
  const area = cross(ab, ac);
  const spanSquared = Math.max(dot(ab, ab), dot(ac, ac), dot(bc, bc));

  return Math.abs(area) <= spanSquared * 1e-8 ? 0 : Math.sign(area);
}

function centroid([a, b, c]: Point[]): Point {
  return { x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 };
}

export const errors = {
  axis: 'The measured point order does not match the flipped board.',
  invalid: 'Check the registration coordinates and tolerance.',
  line: 'Use three distinct, non-collinear points.',
  missing: 'Enter three measured points after the flip.',
  references: 'Choose three CAD references.',
  tolerance: 'Maximum registration error exceeds tolerance.',
};

type Reason = keyof typeof errors;

interface Registration {
  angle: number;
  distances: number[];
  error: string;
  map: (point: Point) => Point;
  markers: Point[];
  reason?: Reason;
  residual: number;
  valid: boolean;
}

export function mirror(point: Point, axis: Alignment['axis'], bounds: Bounds): Point {
  return axis === 'x'
    ? { x: 2 * bounds.x + bounds.width - point.x, y: point.y }
    : { x: point.x, y: 2 * bounds.y + bounds.height - point.y };
}

export function centerShift(fit: Registration, b: Bounds) {
  const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 };

  return difference(fit.map(center), center);
}

export function solveRegistration(a: Alignment, b: Bounds): Registration {
  const flip = (p: Point) => mirror(p, a.axis, b);
  const result: Registration = {
    angle: 0,
    distances: [],
    error: '',
    map: flip,
    markers: [],
    residual: 0,
    valid: true,
  };
  const reject = (reason: Reason): Registration => ({ ...result, error: errors[reason], reason, valid: false });

  if (!validateAlignment(a) || ![b.x, b.y, b.width, b.height].every(Number.isFinite) || b.width <= 0 || b.height <= 0) {
    return reject('invalid');
  }

  result.markers = a.references.filter(complete);

  if (result.markers.length !== 3) return reject('references');

  const expected = result.markers.map(flip);
  const sign = orientation(expected);

  if (!sign) return reject('line');

  if (a.nominal) return result;

  if (!a.measured.every(complete)) return reject('missing');

  const measuredSign = orientation(a.measured);

  if (!measuredSign) return reject('line');

  if (sign !== measuredSign) return reject('axis');

  // Fit one proper rotation and a translation to the reflected CAD points.
  // Never absorb scale or another reflection into the registration.
  const origin = centroid(expected);
  const target = centroid(a.measured);
  let sine = 0;
  let cosine = 0;

  for (let i = 0; i < 3; i++) {
    const p = difference(expected[i], origin);
    const q = difference(a.measured[i], target);

    sine += cross(p, q);
    cosine += dot(p, q);
  }

  const radians = Math.atan2(sine, cosine);
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);

  result.angle = (radians * 180) / Math.PI;
  result.map = (p) => {
    const { x, y } = difference(flip(p), origin);

    return { x: target.x + cos * x - sin * y, y: target.y + sin * x + cos * y };
  };
  result.distances = a.measured.map((point, i) => {
    const delta = difference(point, result.map(result.markers[i]));

    return Math.hypot(delta.x, delta.y);
  });
  result.residual = Math.max(...result.distances);

  return result.residual > a.tolerance + 1e-10 ? reject('tolerance') : result;
}
