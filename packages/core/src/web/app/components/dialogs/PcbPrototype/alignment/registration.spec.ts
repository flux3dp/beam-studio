import type { Point } from '../types';

import { clearMeasurements, defaultAlignment, solveRegistration, validateAlignment } from './registration';

const bounds = { height: 30, width: 40, x: -5, y: 10 };
const references = [
  { x: 0, y: 15 },
  { x: 30, y: 14 },
  { x: 2, y: 34 },
];
const reflected = references.map(({ x, y }) => ({ x: 30 - x, y }));
const alignment = { ...defaultAlignment(), measured: reflected, references };

describe('PCB flip registration', () => {
  it.each(['x', 'y'] as const)(
    'mirrors %s once about the frame center before fitting rotation and translation',
    (axis) => {
      const transform = ({ x, y }: Point) => {
        const a = axis === 'x' ? 30 - x : x;
        const b = axis === 'y' ? 50 - y : y;
        const angle = 0.13;

        return {
          x: a * Math.cos(angle) - b * Math.sin(angle) + 1.75,
          y: a * Math.sin(angle) + b * Math.cos(angle) - 2.3,
        };
      };
      const measured = references.map(transform);
      const fit = solveRegistration({ ...alignment, axis, measured }, bounds);
      const probe = { x: 4, y: 12 };

      expect(fit.valid).toBe(true);
      expect(fit.markers).toEqual(references);
      expect(fit.residual).toBeCloseTo(0, 10);
      expect(fit.angle).toBeCloseTo((0.13 * 180) / Math.PI, 10);
      expect(fit.map(probe).x).toBeCloseTo(transform(probe).x, 10);
      expect(fit.map(probe).y).toBeCloseTo(transform(probe).y, 10);
    },
  );

  it('rejects a distorted fixture using the largest residual and never fits scale', () => {
    const measured = reflected.map(({ x, y }) => ({ x: x * 1.02, y: y * 1.02 }));
    const fit = solveRegistration({ ...alignment, measured }, bounds);

    expect(fit.valid).toBe(false);
    expect(fit.reason).toBe('tolerance');
    expect(fit.distances).toHaveLength(3);
    expect(fit.residual).toBe(Math.max(...fit.distances));

    const left = fit.map({ x: 0, y: 0 });
    const right = fit.map({ x: 10, y: 0 });

    expect(Math.hypot(right.x - left.x, right.y - left.y)).toBeCloseTo(10);
    expect(solveRegistration({ ...alignment, measured, tolerance: fit.residual }, bounds).valid).toBe(true);
  });

  it('rejects missing, coincident, collinear and unflipped points', () => {
    const line = [
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ];

    expect(solveRegistration(defaultAlignment(), bounds).reason).toBe('references');
    expect(solveRegistration(clearMeasurements(alignment), bounds).reason).toBe('missing');
    expect(solveRegistration({ ...alignment, references: line }, bounds).reason).toBe('line');
    expect(solveRegistration({ ...alignment, measured: line }, bounds).reason).toBe('line');
    expect(
      solveRegistration({ ...alignment, measured: [reflected[0], reflected[1], reflected[1]] }, bounds).valid,
    ).toBe(false);
    expect(solveRegistration({ ...alignment, measured: references }, bounds).reason).toBe('axis');
  });

  it('allows explicit nominal geometry without inventing readings, then drops it on reopen', () => {
    const design = { ...clearMeasurements(alignment), nominal: true };
    const fit = solveRegistration(design, bounds);

    expect(fit.valid).toBe(true);
    expect(fit.distances).toEqual([]);
    expect(fit.map({ x: 0, y: 10 })).toEqual({ x: 30, y: 10 });
    expect(clearMeasurements(design)).toEqual({ ...defaultAlignment(), references });
    expect(clearMeasurements(alignment)).toEqual({ ...defaultAlignment(), references });
  });

  it('validates drafts and rejects malformed or contradictory readings', () => {
    expect(validateAlignment(alignment)).toBe(true);
    expect(validateAlignment(defaultAlignment())).toBe(true);
    for (const patch of [
      { axis: 'z' },
      { nominal: true },
      { references: references.slice(0, 2) },
      { measured: [null, ...reflected] },
      { measured: [{ x: Infinity, y: 2 }, ...reflected.slice(1)] },
      { tolerance: 0 },
      { tolerance: Number.NaN },
    ]) {
      expect(validateAlignment({ ...alignment, ...patch })).toBe(false);
    }
  });
});
