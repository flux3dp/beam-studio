import type { GalvoConfig, GalvoFieldCorrection } from '@core/helpers/device/galvoConfig';

import type { CapturedCoupon } from './captureGrid';
import type { CalibrationRound, SolveGrid } from './solve';
import {
  buildSolveParams,
  composeFieldCorrection,
  formatSolverNumber,
  formatValidation,
  gridMaxShift,
  suggestScales,
} from './solve';

const captured: CapturedCoupon = {
  blob: new Blob(),
  heightPx: 3600,
  originMm: { x: 10, y: 10 },
  pxPerMm: 20,
  url: 'blob:captured',
  widthPx: 3600,
};

// Built by hand: galvoConfig pulls in device-master, and all this needs is the two axis flags.
const configWith = (invertX: boolean, invertY: boolean): GalvoConfig => ({
  field: { angle: 0, invertX, invertY, offsetX: 0, offsetY: 0, swapXY: false },
  focusHeight: 0,
  galvoParameters: {
    x: { bulge: 1, scale: 100, skew: 1, trapezoid: 1 },
    y: { bulge: 1, scale: 100, skew: 1, trapezoid: 1 },
  },
  redDot: { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1 },
  workarea: 110,
});

const round = (sent: CalibrationRound['sent'], scale_x: null | number, scale_y: null | number): CalibrationRound => ({
  measured: { affine_rms: 0.3, scale_x, scale_y, skew_deg: 0.1 },
  sent,
});

describe('galvoCalibration solve', () => {
  describe('buildSolveParams', () => {
    it('describes the pattern and where the field centre is in the picture', () => {
      const params = buildSolveParams(captured, configWith(true, true), {
        center: { x: 100, y: 100 },
      });

      expect(params).toMatchObject({
        annotate: true,
        arm: [2, 4.5],
        expected_center_px: [1800, 1800],
        grid: 9,
        grid_field: 110,
        grid_size: 17,
        identity: [-44, -51],
        identity_r: 0.5,
        invert: [true, true],
        l_frame: { arm: 8, half: 70 },
        node_r: 1.25,
        pitch: 11,
        px_per_mm: 20,
      });
      expect(params.discovery).toHaveLength(12);
      expect(params.validation).toHaveLength(8);
    });

    it('describes the smaller coupon of a smaller lens', () => {
      const params = buildSolveParams(
        captured,
        { ...configWith(true, true), workarea: 70 },
        { center: { x: 100, y: 100 } },
      );

      expect(params).toMatchObject({ grid: 5, grid_field: 70, identity: [-22, -32], pitch: 11 });
      expect(params.discovery[0]).toEqual([27.5, 27.5]);
      expect(params.validation[4]).toEqual([16.5, 16.5]);
    });

    it("passes the MOPA head's own axis flags", () => {
      const params = buildSolveParams(captured, configWith(false, false), {
        annotate: false,
        center: { x: 50, y: 60 },
      });

      expect(params.invert).toEqual([false, false]);
      expect(params.annotate).toBe(false);
      expect(params.expected_center_px).toEqual([800, 1000]);
    });
  });

  describe('suggestScales', () => {
    it('divides the scale sent by the scale measured, on both axes', () => {
      const suggestion = suggestScales(round({ scaleX: 100, scaleY: 80 }, 1.1, 0.95));

      expect(suggestion.scaleX).toBeCloseTo(100 / 1.1, 2);
      expect(suggestion.scaleY).toBeCloseTo(80 / 0.95, 2);
    });

    it('gives the MOPA 90 lens round of 2026-11-30 what its measurements call for', () => {
      // sent 80.53 / 73.59, measured 1.00377 / 1.00190 from the phone photograph
      expect(suggestScales(round({ scaleX: 80.53, scaleY: 73.59 }, 1.00377, 1.0019))).toEqual({
        scaleX: 80.23,
        scaleY: 73.45,
      });
    });

    it('leaves a scale that measured right where it is', () => {
      expect(suggestScales(round({ scaleX: 87.14, scaleY: 79 }, 1, 1))).toEqual({ scaleX: 87.14, scaleY: 79 });
    });

    it('suggests nothing for a scale the solver could not measure', () => {
      const suggestion = suggestScales(round({ scaleX: 100, scaleY: 100 }, null, null));

      expect(suggestion.scaleX).toBeNull();
      expect(suggestion.scaleY).toBeNull();
    });
  });

  describe('formatting the answer', () => {
    // the shape fluxghost's solve_galvo_coupon returns (galvo_coupon.py, result assembly)
    const validation = { count: 8, max: 0.2346, rms: 0.1234 };

    it('shows a validation result from its fields', () => {
      expect(formatValidation(validation)).toBe('0.123 / 0.235 mm (8 rings)');
      expect(formatValidation(null)).toBe('—');
    });

    it('shows a dash rather than throwing for anything that is not a number', () => {
      expect(formatSolverNumber(1.23456, 2)).toBe('1.23');
      expect(formatSolverNumber(validation)).toBe('—');
      expect(formatSolverNumber('1.2')).toBe('—');
      expect(formatSolverNumber(null)).toBe('—');
      expect(formatSolverNumber(undefined)).toBe('—');
      expect(formatSolverNumber(Number.NaN)).toBe('—');
    });
  });

  describe('composeFieldCorrection', () => {
    const measured = (dx: number[], dy: number[], extra: Partial<SolveGrid> = {}): SolveGrid => ({
      dx,
      dy,
      extrapolated: 0,
      field: 110,
      fit_max_mm: 0.02,
      fit_rms_mm: 0.01,
      size: 2,
      ...extra,
    });

    it('starts from the measurement when the coupon had no correction', () => {
      const correction = composeFieldCorrection(undefined, measured([0.1, 0, 0, -0.2], [0, 0.3, 0, 0]), 'T');

      expect(correction).toEqual({
        createdAt: 'T',
        dx: [0.1, 0, 0, -0.2],
        dy: [0, 0.3, 0, 0],
        field: 110,
        fitRmsMm: 0.01,
        size: 2,
      });
      expect(composeFieldCorrection(null, measured([1, 1, 1, 1], [0, 0, 0, 0]), 'T').dx).toEqual([1, 1, 1, 1]);
    });

    it('adds what is left to the correction the coupon was marked with', () => {
      const marked: GalvoFieldCorrection = { dx: [1, 2, 3, 4], dy: [0, 0, 0, 0], field: 110, size: 2 };
      const correction = composeFieldCorrection(marked, measured([0.1, 0.1, 0.1, 0.1], [0.05, 0, 0, 0]), 'T');

      expect(correction.dx).toEqual([1.1, 2.1, 3.1, 4.1]);
      expect(correction.dy).toEqual([0.05, 0, 0, 0]);
    });

    it('replaces a correction of another size or field instead of adding to it', () => {
      const marked: GalvoFieldCorrection = { dx: [9, 9, 9, 9], dy: [9, 9, 9, 9], field: 70, size: 2 };

      expect(composeFieldCorrection(marked, measured([0, 0, 0, 0], [0, 0, 0, 0]), 'T').dx).toEqual([0, 0, 0, 0]);
    });

    it('measures a table by its largest shift', () => {
      expect(gridMaxShift({ dx: [0.3, 0, -0.6], dy: [0.4, 0.1, 0.8] })).toBeCloseTo(1);
    });
  });
});
