import { diameterAt, type Projection } from '@core/app/svgedit/rotary/geometry';

import { rotaryMesh } from './rotary';

it.each<Projection['shape']>(['cylinder', 'cone', 'sphere'])(
  'models the complete %s about X with a separate seam',
  (shape) => {
    const p = {
      autoWarp: false,
      diameter: 80,
      length: shape === 'sphere' ? 80 : 120,
      offsetX: 0,
      right: shape === 'cone' ? 40 : 80,
      shape,
    };
    const { bounds, normals, pieces, positions, uv } = rotaryMesh(p);

    expect(bounds.width).toBe(p.length);
    expect(bounds.height).toBe(80);
    expect(pieces).toEqual([]);
    expect(uv).toContain(-0.5);
    expect(uv).toContain(0.5);
    expect(uv.includes(2)).toBe(shape !== 'sphere');
    for (let i = 0; i < uv.length / 2; i += 113) {
      const [x, y, z] = positions.slice(i * 3, i * 3 + 3);
      const turn = uv[i * 2 + 1];

      expect(Math.hypot(...normals.slice(i * 3, i * 3 + 3))).toBeCloseTo(1);

      if (turn === 2) continue;

      expect(Math.hypot(y, z) * 2).toBeCloseTo(diameterAt(p, x), 3);
      expect(uv[i * 2]).toBeCloseTo(x);
      expect(z).toBeCloseTo((Math.cos(2 * Math.PI * turn) * diameterAt(p, x)) / 2, 3);
    }
  },
);

test('hollow ring has a real bore, exterior winding and unprinted inner faces', () => {
  const { bounds, normals, positions, uv } = rotaryMesh({
    autoWarp: false,
    diameter: 20,
    innerDiameter: 17,
    length: 6,
    offsetX: 0,
    right: 20,
    shape: 'ring',
  });

  expect(bounds).toEqual({ height: 20, width: 6, x: -3, y: -10 });

  let bore = false;
  let exterior = false;

  for (let i = 0; i < uv.length / 2; i += 41) {
    const [x, y, z] = positions.slice(i * 3, i * 3 + 3);
    const r = Math.hypot(y, z);
    const radial = (normals[i * 3 + 1] * y + normals[i * 3 + 2] * z) / r;

    expect(r).toBeGreaterThan(8.499);
    expect(Math.abs(x)).toBeLessThanOrEqual(3);

    if (radial < -0.99) {
      expect(r).toBeCloseTo(8.5);
      expect(uv[i * 2 + 1]).toBeGreaterThan(1);
      bore = true;
    } else if (radial > 0.99) {
      expect(r).toBeCloseTo(10);
      expect(Math.abs(uv[i * 2 + 1])).toBeLessThanOrEqual(0.5);
      exterior = true;
    }
  }
  expect(bore && exterior).toBe(true);
});

test('inner engraving is centred on the opposite wall with an upright tangent and clean exterior', () => {
  const { normals, positions, uv } = rotaryMesh({
    autoWarp: false,
    diameter: 20,
    innerDiameter: 17,
    length: 6,
    offsetX: 0,
    right: 20,
    ringTilt: 25,
    shape: 'ring',
  });
  let count = 0;

  for (let i = 0; i < uv.length / 2; i += 31) {
    const [, y, z] = positions.slice(i * 3, i * 3 + 3);
    const turn = uv[i * 2 + 1];
    const radial = normals[i * 3 + 1] * y + normals[i * 3 + 2] * z;

    if (radial >= 0) {
      expect(turn).toBe(3);
    } else if (radial < -8) {
      expect(y).toBeCloseTo(8.5 * Math.sin(turn * 2 * Math.PI), 4);
      expect(z).toBeCloseTo(-8.5 * Math.cos(turn * 2 * Math.PI), 4);
      count++;
    }
  }
  expect(count).toBeGreaterThan(0);
});
