import { RotaryType } from '@core/app/constants/addOn';
import type { DocumentState } from '@core/interfaces/Preference';

import { resample } from '../warp/utils/raster';

import { dimensions, isChuck, isRotary, parseRotary, serializeRotary } from './document';
import {
  axialWidth,
  defaults,
  diameterAt,
  exceedsLength,
  levelAngle,
  overlaps,
  project,
  projectionScale,
  rotaryField,
  touchesPole,
} from './geometry';

const object = { ...defaults, length: 120, rightDiameter: 40, shape: 'cone' as const };
const settings = { diameter: 80, object };
const cone = project(settings, true, 120);
const box = { height: 200, width: 1200, x: 200, y: 300 };

test('the same physical height survives both tapers, both sides of the centre and any preview offset', () => {
  const reverse = { ...cone, diameter: 40, offsetX: 10, right: 80 };

  for (const [p, width] of [
    [cone, 1200],
    [reverse, 800],
  ] as const) {
    const field = rotaryField(p, { ...box, width });

    for (const u of [0, 0.25, 0.5, 1]) {
      for (const v of [0, 0.5, 1]) {
        const { x, y } = field.map(u, v);
        const d = diameterAt(p, (x - box.x - width / 2) / 10);
        const arc = (((y - 400) / 10) * d) / p.diameter;

        expect(x).toBeCloseTo(box.x + width * u);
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

test('sphere compensation preserves the arc at both ends independently of preview placement', () => {
  expect(sphere.autoWarp).toBe(true);

  const field = rotaryField(sphere, sphereBox);

  expect(field.map(0, 0)).toEqual({ x: 200, y: 275 });
  expect(field.map(0.5, 0)).toEqual({ x: 500, y: 300 });
  expect(field.map(1, 1)).toEqual({ x: 800, y: 525 });

  for (const offsetX of [-10, 0, 10]) {
    const shifted = rotaryField({ ...sphere, offsetX }, sphereBox);

    for (const u of [0, 0.15, 0.5, 0.85, 1]) {
      const { x, y } = shifted.map(u, 1);

      expect(x).toBeCloseTo(200 + u * 600);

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
    expect(() => rotaryField(pole, sphereBox)).not.toThrow();
    expect(() => rotaryField(pole, { ...sphereBox, width: 1000 })).toThrow(RangeError);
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

it.each([
  [80, 40, 9.5],
  [40, 80, -9.5],
  [80, 80, 0],
])('projects %d to %d mm around the contact midpoint with either pitch sign', (diameter, right, level) => {
  const blank = { ...cone, diameter, right };

  expect(levelAngle(blank)).toBe(level);
  for (const coneTilt of [level, -24.7, 17, 0]) {
    const tilted = project({ diameter, object: { ...object, coneTilt, rightDiameter: right } }, true, 120);
    const field = rotaryField(tilted, box);
    const angle = (coneTilt * Math.PI) / 180;
    const scale = Math.cos(angle) - ((right - diameter) * Math.sin(angle)) / 240;

    expect(tilted.autoWarp).toBe(right !== diameter || coneTilt !== 0);
    expect(field.map(0.5, 0.5)).toEqual({ x: 800, y: 400 });
    for (const u of [0, 0.1, 0.9, 1]) {
      const position = (u - 0.5) * 120;
      const { x, y } = field.map(u, 1);
      const local = diameterAt(tilted, position);

      expect((x - 800) / (10 * scale)).toBeCloseTo(position, 6);
      expect(((y - 400) * local) / diameter).toBeCloseTo(100);
    }
    expect(axialWidth(tilted, 120)).toBe(120);
    expect(axialWidth({ ...tilted, autoWarp: false }, 120)).toBeCloseTo(120 / scale);
  }
});

it('matches tilted raster and vector bounds, including the projected axial width', () => {
  const p = { ...cone, coneTilt: levelAngle(cone) };
  const field = rotaryField(p, box);
  const src = { data: new Uint8ClampedArray(120 * 20 * 4).fill(255), height: 20, width: 120 };
  const { box: out } = resample(
    src,
    field,
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ],
    0.1,
  );

  expect(out.width).toBeCloseTo(1200 * projectionScale(p));
  expect(out.x).toBeCloseTo(field.map(0, 0).x);
  expect(out.x + out.width).toBeCloseTo(field.map(1, 1).x);
  expect(out.height).toBeCloseTo(400);
});

it('validates signed cone angles and keeps old, roller and spherical profiles level', () => {
  const raw = { ...object, diameter: 80, type: RotaryType.Chuck, version: 1 };
  const read = (coneTilt: unknown) => parseRotary(JSON.stringify({ ...raw, coneTilt }))['rotary-object'];

  expect(read(undefined)?.coneTilt).toBe(0);
  for (const value of [-30, 0, 12.3, 30]) expect(read(value)?.coneTilt).toBe(value);
  for (const value of [-31, 30.1, null, '9']) expect(read(value)).toBeUndefined();

  const tilted = { ...object, coneTilt: -29 };

  expect(project({ diameter: 80, object: tilted }, false, 120).coneTilt).toBeUndefined();
  expect(project({ diameter: 80, object: { ...tilted, shape: 'sphere' } }, true, 20).coneTilt).toBeUndefined();

  const hidden = { ...cone, coneTilt: -30, length: 5 };

  expect(projectionScale(hidden)).toBeLessThan(0);
  expect(() => rotaryField(hidden, { ...box, width: 20 })).toThrow(RangeError);
});
