import type { Box, Field } from '../warp/utils/field';

import { defaultRing, farEdge, outerDiameter, reach, type Ring, signedTilt } from './ring';

export interface RotaryObject {
  autoWarp: boolean;
  length: null | number;
  offsetX: number;
  rightDiameter: null | number;
  ring?: Ring;
  rollerDiameter: number;
  shape: 'cone' | 'cylinder' | 'ring' | 'sphere';
  sphereWarp: boolean;
}

export const defaults: RotaryObject = {
  autoWarp: true,
  length: null,
  offsetX: 0,
  rightDiameter: null,
  rollerDiameter: 80,
  shape: 'cylinder',
  sphereWarp: true,
};

export interface Dimensions {
  diameter: number;
  object: RotaryObject;
}

export interface Projection {
  autoWarp: boolean;
  diameter: number;
  innerDiameter?: number;
  length: number;
  offsetX: number;
  right: number;
  ringTilt?: number;
  shape: RotaryObject['shape'];
}

export const validLength = (n: unknown): n is number => typeof n === 'number' && n >= 0.01 && n <= 10000;

export const ringOf = (object?: RotaryObject) => (object?.shape === 'ring' ? (object.ring ?? defaultRing) : undefined);

export const chuckDiameter = (diameter: number, object?: RotaryObject) => {
  const ring = ringOf(object);

  return ring ? (ring.surface === 'inner' ? ring.innerDiameter : outerDiameter(ring)) : diameter;
};

export function withOffset(object: RotaryObject, offsetX: number): RotaryObject {
  const ring = ringOf(object);

  return ring ? { ...object, ring: { ...ring, offsetX } } : { ...object, offsetX };
}

export function project({ diameter, object }: Dimensions, chuck: boolean, width: number): Projection {
  const shape = chuck ? object.shape : 'cylinder';
  const ring = chuck ? ringOf(object) : undefined;
  const d = ring ? outerDiameter(ring) : chuck ? diameter : object.rollerDiameter;
  const right = shape === 'cone' ? (object.rightDiameter ?? Math.max(0.01, 0.75 * d)) : d;
  const auto = shape === 'cone' ? 150 : Math.max(d * 1.5, width + 20);
  const length = shape === 'sphere' ? d : (chuck && object.length) || auto;

  return {
    autoWarp: shape === 'sphere' ? object.sphereWarp : shape === 'cone' && object.autoWarp && d !== right,
    diameter: d,
    ...(ring && { innerDiameter: ring.innerDiameter }),
    ...(ring?.surface === 'inner' && { ringTilt: signedTilt(ring) }),
    length: ring?.width ?? length,
    offsetX: chuck ? (ring?.offsetX ?? object.offsetX) : 0,
    right,
    shape,
  };
}

// x is measured along the spindle from the centre of the blank, in mm.
export function diameterAt(
  { diameter, length, right, shape }: Pick<Projection, 'diameter' | 'length' | 'right' | 'shape'>,
  x: number,
) {
  if (shape === 'sphere') return Math.sqrt(Math.max(0, diameter ** 2 - 4 * x ** 2));

  return diameter + (right - diameter) * (0.5 + x / length);
}

// The local circumference vanishes at a pole. Leave one slider increment of clearance.
export const poleMargin = (p: Projection) => (p.shape === 'sphere' && p.autoWarp ? 0.01 : 0);

export const exceedsLength = (p: Projection, width: number) => width + 2 * Math.abs(p.offsetX) > p.length + 1e-6;

export const touchesPole = (p: Projection, width: number) =>
  poleMargin(p) > 0 && width + 2 * (Math.abs(p.offsetX) + poleMargin(p)) > p.length + 1e-6;

export const contactDiameter = (p: Projection) => (p.ringTilt === undefined ? p.diameter : p.innerDiameter!);

export const obscured = (p: Projection, width: number) =>
  p.ringTilt !== undefined &&
  farEdge(p.length, width, p.offsetX, p.ringTilt) >= reach(contactDiameter(p), p.ringTilt) - 1e-6;

export function overlaps(p: Projection, { height, width }: Box) {
  const d = p.autoWarp
    ? Math.min(diameterAt(p, p.offsetX - width / 2), diameterAt(p, p.offsetX + width / 2))
    : contactDiameter(p);

  return height > Math.PI * d;
}

// Input coordinates are normalized to the artwork box. Output uses the box's units
// (10 SVG units per mm for jobs). The mapping is shared by vectors and the bitmap worker.
export function rotaryField(p: Projection, box: Box, units = 10): Field {
  const { height, width, x, y } = box;
  const span = width / units;

  if (exceedsLength(p, span) || touchesPole(p, span)) throw new RangeError('Rotary placement');

  const left = p.offsetX - span / 2;
  const minimum = Math.min(diameterAt(p, left), diameterAt(p, left + span));

  if (!(minimum > 0 && Number.isFinite(minimum))) throw new RangeError('Invalid rotary diameter');

  // For g(u) = D / d(left + u * span), bound |g'/g| and |g''/(2g)|.
  // The maxima lie at the smaller end on a cone or nearest the pole on a sphere.
  const h = (height * p.diameter) / minimum;
  const taper = (Math.abs(p.right - p.diameter) * span) / (p.length * minimum);
  let slope = taper;
  let curvature = taper * taper;

  if (p.shape === 'sphere') {
    // g = (1 - s²)^(-1/2) where s = 2x / D.
    const s = (2 * Math.abs(p.offsetX) + span) / p.diameter;
    const k = (2 * span) / (p.diameter * (1 - s * s));

    slope = s * k;
    curvature = (0.5 + s * s) * k * k;
  }

  return {
    first: Math.max(Math.hypot(width, h * slope * 0.5), h),
    map: (u, v) => {
      const d = diameterAt(p, left + span * u);

      if (!(d > 0)) throw new RangeError('Invalid rotary diameter');

      return {
        x: x + width * u + units * p.offsetX,
        y: y + height * (0.5 + ((v - 0.5) * p.diameter) / d),
      };
    },
    second: h * Math.max(slope, curvature),
    straight: false,
  };
}
