// Dimensions are millimetres. A size identifies the bore. The active engraving surface determines travel.
export interface Ring {
  entry: 'left' | 'right';
  innerDiameter: number;
  offsetX: number;
  preset: null | string;
  surface: 'inner' | 'outer';
  thickness: number;
  tilt: number;
  warp?: boolean;
  width: number;
}

export const defaultRing: Ring = {
  entry: 'left',
  innerDiameter: 17,
  offsetX: 0,
  preset: null,
  surface: 'inner',
  thickness: 1.5,
  tilt: 25,
  warp: true,
  width: 6,
};

export const outerDiameter = (ring: Ring) => ring.innerDiameter + 2 * ring.thickness;
export const validRing = (ring: Ring) =>
  ['inner', 'outer'].includes(ring.surface) &&
  ['left', 'right'].includes(ring.entry) &&
  Number.isFinite(ring.tilt) &&
  ring.tilt >= 0 &&
  ring.tilt <= 89 &&
  (ring.warp === undefined || typeof ring.warp === 'boolean') &&
  [ring.innerDiameter, ring.thickness, ring.width].every((v) => typeof v === 'number' && v >= 0.01 && v <= 10000) &&
  outerDiameter(ring) <= 10000 &&
  Number.isFinite(ring.offsetX) &&
  Math.abs(ring.offsetX) <= 10000 &&
  (ring.preset === null || (typeof ring.preset === 'string' && ring.preset.length <= 16));

// Positive tilt raises the right opening. Depth is measured along the spindle
// from the raised lip to the farthest point on the inside of the band.
export const radians = (degrees: number) => (degrees * Math.PI) / 180;
export const signedTilt = (ring: Ring) => (ring.entry === 'right' ? ring.tilt : -ring.tilt);
export const reach = (bore: number, angle: number) => bore * Math.tan(radians(Math.abs(angle)));
export const farEdge = (band: number, width: number, offset: number, angle: number) =>
  (band + width) / 2 - (angle < 0 || Object.is(angle, -0) ? -offset : offset);

export function innerSetup(ring: Ring, artWidth: number) {
  const tilt = signedTilt(ring);
  // Uncompensated artwork spans w / cos(a). Solve d sin(a) > edge cos(a) + w/2
  // for the limiting angle instead of reusing the width at the current tilt.
  const raw = ring.warp === false;
  const edge = artWidth ? farEdge(ring.width, raw ? 0 : artWidth, ring.offsetX, tilt) : ring.width;
  const half = raw ? artWidth / 2 : 0;
  const limit =
    Math.atan2(edge, ring.innerDiameter) + Math.asin(Math.min(1, half / Math.hypot(edge, ring.innerDiameter)));
  const minimum = Math.max(0, (limit * 180) / Math.PI);

  return {
    heightChange: artWidth * (raw ? Math.tan(radians(ring.tilt)) : Math.sin(radians(ring.tilt))),
    minimum: (Math.floor(minimum * 10) + 1) / 10,
  };
}
