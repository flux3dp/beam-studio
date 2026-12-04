import type { GalvoConfig, GalvoFieldCorrection } from '../galvoConfig';
import {
  COUPON_PITCH,
  couponLayout,
  DISCOVERY_ARM,
  IDENTITY_RADIUS,
  L_FRAME,
  NODE_ARM,
  NODE_RADIUS,
} from '../galvoCoupon';

import type { CapturedCoupon } from './captureGrid';
import { toCanvasPx } from './captureGrid';

/**
 * The solving half: what fluxghost's `solve_galvo_coupon` is told about the picture, what it
 * answers, and how the answer turns into the next scaleX / scaleY to try.
 */

/** Everything the solver needs to know about the picture and the pattern (PRD §7.8). */
export interface SolveParams {
  annotate: boolean;
  arm: [number, number];
  discovery: Array<[number, number]>;
  /** Where the lens centre is in the image, px. */
  expected_center_px: [number, number];
  grid: number;
  /** The field the proposed correction table spans, mm: the lens's, not the coupon's. */
  grid_field: number;
  /** Points per axis of the proposed correction table. */
  grid_size: number;
  identity: [number, number];
  identity_r: number;
  /** The axis mirroring the card applies, as a first guess at which way the pattern lies. */
  invert: [boolean, boolean];
  l_frame: { arm: number; half: number };
  /** Find the coupon first; px_per_mm and expected_center_px are then only a starting point. */
  locate?: boolean;
  node_r: number;
  pitch: number;
  px_per_mm: number;
  /** 'auto' tries the four ways up and keeps the one whose identity ring lands where it belongs. */
  rotate?: 'auto' | 'none';
  /** 'affine' for a stitched capture; 'auto' lets a hand-held photograph's perspective through. */
  ruler_model?: 'affine' | 'auto' | 'projective';
  validation: Array<[number, number]>;
}

export const buildSolveParams = (
  captured: CapturedCoupon,
  config: GalvoConfig,
  {
    annotate = true,
    center,
    photograph = false,
  }: {
    annotate?: boolean;
    center: { x: number; y: number };
    /** The image is a photograph from elsewhere, of unknown scale and perspective, not a capture. */
    photograph?: boolean;
  },
): SolveParams => {
  const centerPx = toCanvasPx(center, captured.originMm, captured.pxPerMm);
  // the coupon on the sheet is the one for the lens in the settings
  const { features, grid, identity } = couponLayout(config.workarea);
  const of = (kind: 'discovery' | 'validation'): Array<[number, number]> =>
    features.filter((f) => f.kind === kind).map(({ x, y }) => [x, y]);

  return {
    annotate,
    arm: [...NODE_ARM],
    discovery: of('discovery'),
    expected_center_px: [centerPx.x, centerPx.y],
    grid,
    grid_field: config.workarea,
    grid_size: GRID_TABLE_SIZE,
    identity: [identity.x, identity.y],
    identity_r: IDENTITY_RADIUS,
    invert: [Boolean(config.field.invertX), Boolean(config.field.invertY)],
    l_frame: { arm: L_FRAME.arm, half: L_FRAME.half },
    node_r: NODE_RADIUS,
    pitch: COUPON_PITCH,
    px_per_mm: captured.pxPerMm,
    validation: of('validation'),
    ...(photograph ? { locate: true, rotate: 'auto' as const, ruler_model: 'auto' as const } : {}),
  };
};

/** `DISCOVERY_ARM` is not sent: the solver finds those marks from the nodes, it never measures them. */
export const discoveryArm = DISCOVERY_ARM;

export interface SolveRuler {
  /** 'affine' or 'projective': what the ruler was fitted as. */
  model?: string;
  px_per_mm_x: number;
  px_per_mm_y: number;
  rms_mm: number;
  vertices_used: number;
}

/** What the solver answers on success (PRD §7.9); a quantity it could not measure is null. */
export interface SolveResult {
  affine_max: null | number;
  affine_rms: null | number;
  /** The lens centre in the L frame's coordinates, mm relative to the designed centre. */
  field_center_mm: [number, number] | null;
  /**
   * The proposed field correction table: where each point of a grid over the field lands minus where it
   * was commanded, with translation and rotation taken out. Absent from an older fluxghost, null
   * with too few nodes to fit.
   */
  grid?: null | SolveGrid;
  /** Where the solver found the coupon when asked to locate it (a photograph). */
  located?: null | { center_px: [number, number]; px_per_mm: number };
  /** The affine map turned the pattern over (det < 0): an axis is mirrored relative to the guess. */
  mirrored?: boolean;
  nodes_found: number;
  orientation?: { identity_distance_mm: null | number; matches_invert: boolean; source: 'identity' | 'invert' };
  raw_max: null | number;
  raw_rms: null | number;
  /** How the image was turned before solving, degrees clockwise; 0 unless `rotate: 'auto'` turned it. */
  rotated_deg?: number;
  /** The galvo axes' angle relative to the L frame, degrees; what field.angle would take out. */
  rotation_deg?: null | number;
  ruler: SolveRuler;
  scale_x: null | number;
  scale_y: null | number;
  skew_deg: null | number;
  /** The validation rings against the affine / bilinear fit; null when none was found. */
  validation_affine: null | SolveValidation;
  validation_bilinear: null | SolveValidation;
}

/** Residuals at the validation rings, mm, and how many rings went into them. */
export interface SolveValidation {
  count: number;
  max: number;
  rms: number;
}

export interface SolveGrid {
  dx: number[];
  dy: number[];
  /** Grid points outside the coupon's nodes, whose values the cubic extrapolates. */
  extrapolated: number;
  field: number;
  fit_max_mm: null | number;
  fit_rms_mm: null | number;
  size: number;
}

/**
 * Points per axis of the field correction table. 17 rather than 9: the table is interpolated
 * bilinearly, and on the measured cubic field a 13.75 mm cell strays 0.05 mm from it where a
 * 6.9 mm one strays 0.013 mm.
 */
export const GRID_TABLE_SIZE = 17;

// || 0: a -0 from rounding a tiny negative reads as noise in the stored JSON
const round4 = (value: number): number => Math.round(value * 1e4) / 1e4 || 0;

/**
 * The field correction to apply after a coupon marked with `marked` (the correction Beam Studio
 * pre-distorted that coupon with; null or absent for none) measured `measured`. What a coupon
 * measures is what that correction left, so it adds to it: to first order the correction's model
 * of the field becomes the field. One of another size or field cannot be added to and is replaced.
 */
export const composeFieldCorrection = (
  marked: GalvoFieldCorrection | null | undefined,
  measured: SolveGrid,
  createdAt = new Date().toISOString(),
): GalvoFieldCorrection => {
  const base = marked && marked.size === measured.size && marked.field === measured.field ? marked : null;
  const add = (from: number[] | undefined, d: number[]) => d.map((v, i) => round4((from?.[i] ?? 0) + v));

  return {
    createdAt,
    dx: add(base?.dx, measured.dx),
    dy: add(base?.dy, measured.dy),
    field: measured.field,
    ...(measured.fit_rms_mm === null ? {} : { fitRmsMm: measured.fit_rms_mm }),
    size: measured.size,
  };
};

/** The largest displacement in a table, mm: a one-glance size for the settings to show. */
export const gridMaxShift = (grid: Pick<GalvoFieldCorrection, 'dx' | 'dy'>): number =>
  grid.dx.reduce((max, dx, i) => Math.max(max, Math.hypot(dx, grid.dy[i] ?? 0)), 0);

/** One marked-and-solved coupon, for the secant estimate of the next round. */
export interface CalibrationRound {
  measured: Pick<SolveResult, 'affine_rms' | 'scale_x' | 'scale_y' | 'skew_deg'>;
  /** The scale values the coupon was marked with. */
  sent: { scaleX: number; scaleY: number };
}

export interface ScaleSuggestion {
  scaleX: null | number;
  scaleY: null | number;
}

const roundScale = (value: number): number => Math.round(value * 100) / 100;

/**
 * The next scaleX / scaleY to mark with: the scale sent, divided by the scale measured. That
 * takes the size marked to be proportional to the card's scale, which is what every round with
 * its measurements kept shows to within about a tenth of the step (CO2 110 lens 2026-10-29,
 * MOPA 90 lens 2026-11-30), so each round leaves about a tenth of the error before it.
 *
 * Not the factory document's fixed slope of 0.007753 per unit (correction.html, "scaleX 的換算"):
 * it is about two thirds of every slope measured here, one of its three points was the identity
 * grid mode rather than a scaleX value, and the points themselves were not kept. Nor a secant
 * through the last two rounds: near convergence that divides one small, noisy difference by
 * another. PRD §7.9.
 *
 * A scale the solver could not measure gets no suggestion.
 */
export const suggestScales = ({ measured, sent }: CalibrationRound): ScaleSuggestion => {
  const next = (scale: number, measuredScale: null | number): null | number =>
    measuredScale === null || !(measuredScale > 0) ? null : roundScale(scale / measuredScale);

  return { scaleX: next(sent.scaleX, measured.scale_x), scaleY: next(sent.scaleY, measured.scale_y) };
};

/**
 * A number from the solver for display, or a dash for anything that is not one. The answer is
 * JSON from another process: a field it could not measure is null, and a field whose shape is
 * not what this side expects (validation_* are objects) used to reach `toFixed` and throw.
 */
export const formatSolverNumber = (value: unknown, digits = 4): string =>
  typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '—';

/** A validation result as "rms / max mm (n rings)", or a dash when there was none. */
export const formatValidation = (value: null | SolveValidation | undefined): string =>
  value ? `${formatSolverNumber(value.rms, 3)} / ${formatSolverNumber(value.max, 3)} mm (${value.count} rings)` : '—';
