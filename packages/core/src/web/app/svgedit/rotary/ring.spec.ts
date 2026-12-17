import { RotaryType } from '@core/app/constants/addOn';
import type { DocumentState } from '@core/interfaces/Preference';

import { parseRotary, serializeRotary } from './document';
import {
  axialWidth,
  chuckDiameter,
  contactDiameter,
  defaults,
  exceedsLength,
  obscured,
  overlaps,
  project,
  withOffset,
} from './geometry';
import { defaultRing, innerSetup, outerDiameter, validRing } from './ring';
import { ringSize, ringSizes } from './ringSizes';

const ring = { ...defaultRing, preset: 'jp:13' };
const object = { ...defaults, offsetX: 9, ring, shape: 'ring' as const };

test('size labels are scoped to a system and refer to the inner diameter', () => {
  expect(ringSize('jp:13')?.diameter).toBe(17);
  expect(ringSize('jp:35')?.diameter).toBe(24.33);
  expect(ringSize('tw:13')?.diameter).toBe(17.5);
  expect(ringSize('us:7')?.diameter).toBe(17.3);
  expect(ringSize('hk:15')?.diameter).toBe(17.3);
  expect(ringSize('uk:N')?.diameter).toBe(17.3);
  expect(ringSize('eu:52')!.diameter * Math.PI).toBeCloseTo(52, 9);

  for (const sizes of Object.values(ringSizes)) {
    expect(new Set(sizes.map((entry) => entry.size)).size).toBe(sizes.length);
    sizes.forEach(({ diameter }, i) => expect(diameter).toBeGreaterThan(sizes[i - 1]?.diameter ?? 0));
  }
});

test('outer wall drives the mesh, band width limits placement, roller and other objects keep their dimensions', () => {
  const value = { diameter: 80, object };
  const p = project(value, true, 4);

  expect(p).toMatchObject({ autoWarp: true, diameter: 20, innerDiameter: 17, length: 6, offsetX: 0, right: 20 });
  expect(exceedsLength(p, 7)).toBe(true);

  const shifted = withOffset(object, 1);

  expect(shifted.offsetX).toBe(9);
  expect(shifted.ring?.offsetX).toBe(1);
  expect(exceedsLength(project({ ...value, object: shifted }, true, 4), 4)).toBe(false);
  expect(exceedsLength(project({ ...value, object: shifted }, true, 4), 4.01)).toBe(true);
  expect(project(value, false, 4)).toMatchObject({ diameter: 80, offsetX: 0, shape: 'cylinder' });
  expect(project({ ...value, object: { ...shifted, shape: 'cylinder' } }, true, 4)).toMatchObject({
    diameter: 80,
    offsetX: 9,
  });
  expect(outerDiameter(ring)).toBe(20);
  expect(validRing({ ...ring, thickness: 0 })).toBe(false);
});

test('preserves saved dimensions, drops obsolete labels and refuses invalid bores', () => {
  const raw = serializeRotary({
    'rotary-chuck-obj-d': 80,
    'rotary-object': object,
    'rotary-type': RotaryType.Chuck,
  } as DocumentState);
  const read = (next: unknown) => parseRotary(JSON.stringify({ ...JSON.parse(raw), ring: next }))['rotary-object'];

  expect(parseRotary(raw)['rotary-object']).toEqual(object);
  expect(read({ ...ring, innerDiameter: 17.1 })?.ring).toEqual({ ...ring, innerDiameter: 17.1, preset: null });
  expect(read({ ...ring, preset: 'unknown:13' })?.ring?.preset).toBeNull();
  expect(read({ ...ring, width: -1 })).toBeUndefined();
  expect(read({ ...ring, thickness: -1 })).toBeUndefined();
  expect(read({ ...ring, innerDiameter: 0 })).toBeUndefined();
  expect(read({ ...ring, tilt: 90 })).toBeUndefined();
  expect(read({ ...ring, tilt: -5 })).toBeUndefined();
  expect(read({ ...ring, entry: 'right' })?.ring?.entry).toBe('right');
  expect(read({ ...ring, entry: 'top' })).toBeUndefined();
  expect(read({ ...ring, surface: 'edge' })).toBeUndefined();
  expect(read({ ...ring, entry: undefined, surface: undefined, tilt: undefined })?.ring?.surface).toBe('outer');
  expect(read(undefined)).toBeUndefined();
});

test('inner and outer travel use the respective diameter, independently of the tilt', () => {
  const outer = { ...object, ring: { ...ring, surface: 'outer' as const } };
  const art = { height: 56, width: 4, x: 0, y: 0 };
  const inside = project({ diameter: 80, object }, true, art.width);
  const outside = project({ diameter: 80, object: outer }, true, art.width);

  expect(chuckDiameter(80, object)).toBe(contactDiameter(inside));
  expect(chuckDiameter(80, outer)).toBe(contactDiameter(outside));
  expect(inside.ringTilt).toBe(-25);
  expect(outside.ringTilt).toBeUndefined();
  expect(overlaps(inside, art)).toBe(true);
  expect(overlaps(outside, art)).toBe(false);
  expect(obscured(outside, 4)).toBe(false);
});

test('the raised end controls how much of the inner wall is reachable at an offset', () => {
  const testRing = { ...ring, entry: 'right' as const, offsetX: 1, tilt: 15 };
  const p = project({ diameter: 80, object: { ...object, ring: testRing } }, true, 4);
  const left = { ...testRing, entry: 'left' as const };
  const opposite = project({ diameter: 80, object: { ...object, ring: left } }, true, 4);
  const setup = innerSetup(left, 4);

  expect(innerSetup(testRing, 4).minimum).toBe(13.3);
  expect(setup.minimum).toBe(19.5);
  expect(setup.heightChange).toBeCloseTo(1.0353);
  expect(opposite.ringTilt).toBe(-15);
  expect(obscured(p, 4)).toBe(false);
  expect(obscured(opposite, 4)).toBe(true);
  expect(obscured({ ...opposite, ringTilt: -setup.minimum }, 4)).toBe(false);
  expect(obscured({ ...p, ringTilt: 0 }, 4)).toBe(true);
});

it.each(['left', 'right'] as const)(
  'uses actual wall width for raw and compensated inner engraving from the %s',
  (entry) => {
    const setup = { ...ring, entry, tilt: 30, warp: false };
    const raw = project({ diameter: 80, object: { ...object, ring: setup } }, true, 4);
    const fixed = { ...raw, autoWarp: true };

    expect(axialWidth(raw, 4)).toBeCloseTo(4.618802, 5);
    expect(axialWidth(fixed, 4)).toBe(4);
    expect(innerSetup(setup, 4).heightChange).toBeCloseTo(2.3094);
    expect(exceedsLength(raw, 5.5)).toBe(true);
    expect(exceedsLength(fixed, 5.5)).toBe(false);

    const minimum = innerSetup(setup, 4).minimum;

    expect(obscured({ ...raw, ringTilt: minimum - 0.1 }, 4)).toBe(true);
    expect(obscured({ ...raw, ringTilt: minimum }, 4)).toBe(false);
    expect(validRing({ ...setup, warp: 'invalid' } as unknown as typeof setup)).toBe(false);
  },
);
