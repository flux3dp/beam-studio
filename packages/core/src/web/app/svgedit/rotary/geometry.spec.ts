import { RotaryType } from '@core/app/constants/addOn';
import type { DocumentState } from '@core/interfaces/Preference';

import { resample } from '../warp/utils/raster';

import { dimensions, isChuck, isRotary, parseRotary, serializeRotary } from './document';
import { defaults, diameterAt, exceedsLength, overlaps, project, rotaryField, touchesPole } from './geometry';

const object = { ...defaults, length: 120, rightDiameter: 40, shape: 'cone' as const };
const settings = { diameter: 80, object };
const cone = project(settings, true, 120);
const box = { height: 200, width: 1200, x: 200, y: 300 };

test('the same physical height survives both tapers, both sides of the centre and an X shift', () => {
  for (const [p, width] of [
    [cone, 1200],
    [{ ...cone, diameter: 40, offsetX: 10, right: 80 }, 800],
  ] as const) {
    const field = rotaryField(p, { ...box, width });

    for (const u of [0, 0.25, 0.5, 1]) {
      for (const v of [0, 0.5, 1]) {
        const { x, y } = field.map(u, v);
        const d = diameterAt(p, (x - box.x - width / 2) / 10);
        const arc = (((y - 400) / 10) * d) / p.diameter;

        expect(x).toBeCloseTo(box.x + width * u + 10 * p.offsetX);
        expect(arc).toBeCloseTo((v - 0.5) * 20);
      }
    }
  }
  expect(rotaryField(cone, box).map(1, 1)).toEqual({ x: 1400, y: 600 });
  expect(overlaps(cone, { ...box, height: 130, width: 120 })).toBe(true);
  expect(overlaps({ ...cone, autoWarp: false }, { ...box, height: 130, width: 120 })).toBe(false);
});

test('full-height bitmap coverage agrees with the vector field and has a transparent exterior', () => {
  const src = { data: new Uint8ClampedArray(120 * 20 * 4).fill(255), height: 20, width: 120 };
  const { box: out, pixels } = resample(
    src,
    rotaryField(cone, box),
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
    0.1,
  );

  expect(out).toEqual({ height: 400, width: 1200, x: 200, y: 200 });
  expect(pixels.data[3]).toBe(0);
  expect(pixels.data[119 * 4 + 3]).toBe(255);
  expect(pixels.data[(20 * 120 + 1) * 4 + 3]).toBe(255);
});

test('sphere poles, cylinder, equal ends and roller calibration', () => {
  const sphere = project({ ...settings, object: { ...object, shape: 'sphere' } }, true, 80);
  const roller = project({ ...settings, object: { ...object, offsetX: 8, rollerDiameter: 30 } }, false, 20);

  expect(sphere.length).toBe(80);
  expect(diameterAt(sphere, 0)).toBe(80);
  expect(diameterAt(sphere, 40)).toBe(0);
  expect(diameterAt(sphere, -24)).toBe(64);
  expect(exceedsLength(sphere, 80)).toBe(false);
  expect(exceedsLength({ ...sphere, offsetX: 1 }, 80)).toBe(true);
  expect(roller).toMatchObject({ autoWarp: false, diameter: 30, offsetX: 0, shape: 'cylinder' });
  expect(project({ diameter: 40, object }, true, 80).autoWarp).toBe(false);
});

test('the versioned root record restores dimensions without inheriting a previous cone on invalid files', () => {
  const state = {
    'rotary-chuck-obj-d': 80,
    'rotary-object': object,
    'rotary-type': RotaryType.Chuck,
    rotary_mode: true,
    workarea: 'ado1',
  } as DocumentState;
  const raw = serializeRotary(state);
  const restored = { ...state, ...parseRotary(raw) };

  expect(dimensions(restored)).toEqual(settings);
  expect(isRotary(restored)).toBe(true);
  expect(isChuck(restored)).toBe(true);
  expect(isChuck({ ...state, workarea: 'fbb1b' })).toBe(false);
  expect(isRotary({ ...state, rotary_mode: false })).toBe(false);
  for (const bad of [
    null,
    '',
    'bad',
    raw.replace('"diameter":80', '"diameter":0'),
    raw.replace('"version":1', '"version":2'),
  ]) {
    expect(dimensions({ ...state, ...parseRotary(bad) }).object).toEqual(defaults);
  }
});

const sphere = project({ diameter: 100, object: { ...defaults, shape: 'sphere' } }, true, 60);
const sphereBox = { ...box, width: 600 };

test('sphere compensation preserves the arc at both ends and re-evaluates it at the shifted position', () => {
  expect(sphere.autoWarp).toBe(true);

  const field = rotaryField(sphere, sphereBox);

  expect(field.map(0, 0)).toEqual({ x: 200, y: 275 });
  expect(field.map(0.5, 0)).toEqual({ x: 500, y: 300 });
  expect(field.map(1, 1)).toEqual({ x: 800, y: 525 });

  for (const offsetX of [-10, 0, 10]) {
    const shifted = rotaryField({ ...sphere, offsetX }, sphereBox);

    for (const u of [0, 0.15, 0.5, 0.85, 1]) {
      const { x, y } = shifted.map(u, 1);

      expect(x).toBeCloseTo(200 + u * 600 + offsetX * 10);

      const local = diameterAt(sphere, (x - 500) / 10);

      expect(((y - 400) * local) / 100).toBeCloseTo(100);
    }
  }
});

test('the sphere bitmap follows the same bowed edges as the paths, preserving the transparent corners of the gap', () => {
  const src = { data: new Uint8ClampedArray(60 * 20 * 4).fill(255), height: 20, width: 60 };
  const { box: out, pixels } = resample(
    src,
    rotaryField(sphere, sphereBox),
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
    0.1,
  );

  expect(out).toEqual({ ...sphereBox, height: 250, y: 275 });
  expect(pixels.data[3]).toBe(255);
  expect(pixels.data[59 * 4 + 3]).toBe(255);
  expect(pixels.data[30 * 4 + 3]).toBe(0);
  expect(pixels.data[(5 * 60 + 30) * 4 + 3]).toBe(255);
});

test('only compensated spheres must clear both zero-circumference poles', () => {
  for (const offsetX of [-20, 20]) {
    const pole = { ...sphere, offsetX };

    expect(touchesPole(pole, 60)).toBe(true);
    expect(touchesPole({ ...pole, autoWarp: false }, 60)).toBe(false);
    expect(() => rotaryField(pole, sphereBox)).toThrow(RangeError);
  }
  expect(touchesPole(sphere, 99.98)).toBe(false);
  expect(overlaps(sphere, { ...sphereBox, height: 260, width: 60 })).toBe(true);
  expect(overlaps({ ...sphere, autoWarp: false }, { ...sphereBox, height: 260, width: 60 })).toBe(false);
});

test('old spheres keep natural projection while new files store each switch independently', () => {
  const saved = { ...defaults, autoWarp: false, diameter: 100, shape: 'sphere', type: RotaryType.Chuck, version: 1 };
  const read = (data: object) => parseRotary(JSON.stringify(data))['rotary-object'];

  expect(read(saved)).toMatchObject({ autoWarp: false, sphereWarp: true });
  expect(read({ ...saved, sphereWarp: false })).toMatchObject({ sphereWarp: false });
  expect(read({ ...saved, sphereWarp: undefined })).toMatchObject({ sphereWarp: false });
  expect(read({ ...saved, shape: 'cone', sphereWarp: undefined })).toMatchObject({ sphereWarp: true });
  expect(read({ ...saved, sphereWarp: 'yes' })).toBeUndefined();
  expect(
    project({ diameter: 100, object: { ...defaults, shape: 'sphere', sphereWarp: false } }, true, 60).autoWarp,
  ).toBe(false);
});
